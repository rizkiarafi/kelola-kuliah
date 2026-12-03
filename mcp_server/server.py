from __future__ import annotations

import asyncio
import json
import sys
from pathlib import Path
from typing import Any, Literal, Optional

# Ensure repository root is importable regardless of the caller's working directory
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from dotenv import load_dotenv

# Env vars provided by MCP client config take precedence over local .env
load_dotenv(dotenv_path=PROJECT_ROOT / ".env", override=False)

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from mcp_server.client import (
    AdminClientError,
    ApiAdminClient,
    DirectAdminClient,
    create_admin_client,
    load_image_inputs,
)

mcp = FastMCP(
    name="kelola-kuliah-admin",
    instructions=(
        "MCP server dengan hak akses penuh Admin untuk aplikasi KelolaKuliah "
        "(manajemen mata kuliah beserta link pengumpulan Google Drive, tugas kuliah dengan zona waktu WIB Asia/Jakarta "
        "dan opsi pengumpulan via Google Drive, akun PJ Mata Kuliah, jadwal kuliah read-only, dan lampiran gambar Supabase Storage). "
        "Catatan hak akses: sinkronisasi jadwal BAAK (/schedule/sync) adalah fitur khusus Superadmin dan tidak tersedia di MCP Admin ini. "
        "Selalu panggil list_courses terlebih dahulu jika membutuhkan course_id atau gdrive_link_id. "
        "Format deadline menggunakan ISO-8601 WIB (contoh: '2026-12-05T23:59' atau '2026-12-05T23:59:00+07:00'). "
        "Hati-hati dengan delete_course karena akan menghapus seluruh tugas, link Google Drive, akun PJ, dan gambar terkait."
    ),
)

_client: Optional[ApiAdminClient | DirectAdminClient] = None


def _get_client() -> ApiAdminClient | DirectAdminClient:
    global _client
    if _client is None:
        _client = create_admin_client()
    return _client


READ_ONLY_ANNOTATIONS = ToolAnnotations(
    readOnlyHint=True,
    destructiveHint=False,
    idempotentHint=True,
    openWorldHint=False,
)
CREATE_ANNOTATIONS = ToolAnnotations(
    readOnlyHint=False,
    destructiveHint=False,
    idempotentHint=False,
    openWorldHint=False,
)
UPDATE_ANNOTATIONS = ToolAnnotations(
    readOnlyHint=False,
    destructiveHint=False,
    idempotentHint=True,
    openWorldHint=False,
)
DESTRUCTIVE_ANNOTATIONS = ToolAnnotations(
    readOnlyHint=False,
    destructiveHint=True,
    idempotentHint=False,
    openWorldHint=False,
)


# ---------------------------------------------------------------------------
# System & Dashboard Summary
# ---------------------------------------------------------------------------


@mcp.tool(
    description=(
        "Cek status koneksi MCP Admin KelolaKuliah, verifikasi autentikasi admin, "
        "waktu server WIB saat ini, dan ringkasan statistik dashboard "
        "(jumlah mata kuliah, tugas aktif/expired/urgent/kritis, akun PJ, dan total gambar)."
    ),
    annotations=READ_ONLY_ANNOTATIONS,
)
async def get_admin_status() -> dict[str, Any]:
    client = _get_client()
    health, auth, courses, tasks, pj_accounts = await asyncio.gather(
        client.get_health(),
        client.verify_admin(),
        client.list_courses(),
        client.list_tasks(),
        client.list_pj_accounts(),
    )

    active_tasks = [t for t in tasks if t.get("status") == "active"]
    expired_tasks = [t for t in tasks if t.get("status") == "expired"]
    urgent_tasks = [t for t in active_tasks if t.get("is_urgent")]
    critical_tasks = [t for t in active_tasks if t.get("is_critical")]
    total_images = sum(len(t.get("image_urls") or []) for t in tasks)
    total_gdrive_links = sum(len(c.get("gdrive_links") or []) for c in courses)

    return {
        "mode": client.mode,
        "api_base": client.api_base,
        "health": health,
        "admin": {
            "authenticated": bool(auth.get("authenticated", True)),
            "username": auth.get("username"),
            "role": auth.get("role"),
        },
        "summary": {
            "total_courses": len(courses),
            "total_gdrive_links": total_gdrive_links,
            "total_tasks": len(tasks),
            "active_tasks": len(active_tasks),
            "expired_tasks": len(expired_tasks),
            "urgent_tasks_under_24h": len(urgent_tasks),
            "critical_tasks_under_3h": len(critical_tasks),
            "total_pj_accounts": len(pj_accounts),
            "total_attached_images": total_images,
        },
    }


# ---------------------------------------------------------------------------
# Courses (Mata Kuliah) — Full Admin CRUD
# ---------------------------------------------------------------------------


@mcp.tool(
    description=(
        "Ambil daftar semua mata kuliah. Set include_stats=True untuk menyertakan "
        "jumlah tugas aktif, tugas expired, dan akun PJ pada masing-masing mata kuliah."
    ),
    annotations=READ_ONLY_ANNOTATIONS,
)
async def list_courses(include_stats: bool = False) -> dict[str, Any]:
    client = _get_client()
    if not include_stats:
        courses = await client.list_courses()
        return {"count": len(courses), "courses": courses}

    courses, tasks, pj_accounts = await asyncio.gather(
        client.list_courses(),
        client.list_tasks(),
        client.list_pj_accounts(),
    )

    active_by_course: dict[int, int] = {}
    expired_by_course: dict[int, int] = {}
    for task in tasks:
        cid = int(task["course_id"])
        if task.get("status") == "active":
            active_by_course[cid] = active_by_course.get(cid, 0) + 1
        else:
            expired_by_course[cid] = expired_by_course.get(cid, 0) + 1

    pj_by_course: dict[int, int] = {}
    for pj in pj_accounts:
        cid = int(pj["course_id"])
        pj_by_course[cid] = pj_by_course.get(cid, 0) + 1

    enriched: list[dict[str, Any]] = []
    for course in courses:
        cid = int(course["id"])
        active_cnt = active_by_course.get(cid, 0)
        expired_cnt = expired_by_course.get(cid, 0)
        enriched.append(
            {
                **course,
                "active_task_count": active_cnt,
                "expired_task_count": expired_cnt,
                "total_task_count": active_cnt + expired_cnt,
                "pj_account_count": pj_by_course.get(cid, 0),
                "gdrive_link_count": len(course.get("gdrive_links") or []),
            }
        )
    return {"count": len(enriched), "courses": enriched}


@mcp.tool(
    description=(
        "Ambil detail satu mata kuliah berdasarkan course_id beserta daftar tugas "
        "dan akun PJ yang terhubung ke mata kuliah tersebut."
    ),
    annotations=READ_ONLY_ANNOTATIONS,
)
async def get_course(course_id: int) -> dict[str, Any]:
    client = _get_client()
    courses, tasks, all_pj = await asyncio.gather(
        client.list_courses(),
        client.list_tasks(course_id=course_id),
        client.list_pj_accounts(),
    )
    course = next((c for c in courses if int(c["id"]) == course_id), None)
    if not course:
        raise AdminClientError(f"Mata kuliah dengan id={course_id} tidak ditemukan.", status_code=404)

    pj_accounts = [pj for pj in all_pj if int(pj["course_id"]) == course_id]
    return {
        **course,
        "tasks": tasks,
        "pj_accounts": pj_accounts,
    }


@mcp.tool(
    description=(
        "Tambah mata kuliah baru (akses Admin). Field name wajib, code opsional, "
        "dan dapat langsung menyertakan gdrive_links (daftar objek {title, url})."
    ),
    annotations=CREATE_ANNOTATIONS,
)
async def create_course(
    name: str,
    code: Optional[str] = None,
    gdrive_links: Optional[list[dict[str, str]]] = None,
) -> dict[str, Any]:
    clean_name = name.strip()
    if not clean_name:
        raise AdminClientError("Nama mata kuliah tidak boleh kosong.", status_code=400)
    clean_code = code.strip() if code and code.strip() else None
    normalized_links: Optional[list[dict[str, str]]] = None
    if gdrive_links is not None:
        normalized_links = []
        for idx, item in enumerate(gdrive_links, start=1):
            link_title = (item.get("title") or "").strip()
            link_url = (item.get("url") or "").strip()
            if not link_title or not link_url:
                raise AdminClientError(
                    f"Item gdrive_links[{idx}] harus memiliki title dan url yang tidak kosong.",
                    status_code=400,
                )
            normalized_links.append({"title": link_title, "url": link_url})
    return await _get_client().create_course(clean_name, clean_code, gdrive_links=normalized_links)


@mcp.tool(
    description=(
        "Perbarui nama dan/atau kode mata kuliah yang ada (akses Admin). "
        "Mendukung pembaruan parsial: field yang tidak diisi akan mempertahankan nilai lama. "
        "Set clear_code=True untuk menghapus kode mata kuliah."
    ),
    annotations=UPDATE_ANNOTATIONS,
)
async def update_course(
    course_id: int,
    name: Optional[str] = None,
    code: Optional[str] = None,
    clear_code: bool = False,
) -> dict[str, Any]:
    client = _get_client()
    courses = await client.list_courses()
    existing = next((c for c in courses if int(c["id"]) == course_id), None)
    if not existing:
        raise AdminClientError(f"Mata kuliah dengan id={course_id} tidak ditemukan.", status_code=404)

    new_name = name.strip() if name is not None else existing["name"]
    if not new_name:
        raise AdminClientError("Nama mata kuliah tidak boleh kosong.", status_code=400)

    if clear_code:
        new_code = None
    elif code is not None:
        new_code = code.strip() or None
    else:
        new_code = existing.get("code")

    return await client.update_course(course_id, new_name, new_code)


@mcp.tool(
    description=(
        "Hapus mata kuliah secara permanen (akses Admin). PERINGATAN: Menghapus mata kuliah "
        "akan ikut menghapus semua tugas, link Google Drive, akun PJ, dan lampiran gambar di Storage yang terhubung."
    ),
    annotations=DESTRUCTIVE_ANNOTATIONS,
)
async def delete_course(course_id: int) -> dict[str, Any]:
    return await _get_client().delete_course(course_id)


# ---------------------------------------------------------------------------
# Course Google Drive Links — Full Admin CRUD
# ---------------------------------------------------------------------------


@mcp.tool(
    description=(
        "Ambil daftar semua link Google Drive pengumpulan tugas dari setiap mata kuliah. "
        "Dapat difilter berdasarkan course_id."
    ),
    annotations=READ_ONLY_ANNOTATIONS,
)
async def list_gdrive_links(course_id: Optional[int] = None) -> dict[str, Any]:
    links = await _get_client().list_gdrive_links(course_id=course_id)
    return {"count": len(links), "gdrive_links": links}


@mcp.tool(
    description=(
        "Tambahkan link Google Drive baru ke suatu mata kuliah (akses Admin). "
        "Judul dan URL link wajib diisi (format http:// atau https://). Bisa menambahkan sebanyak yang dimau."
    ),
    annotations=CREATE_ANNOTATIONS,
)
async def add_course_gdrive_link(course_id: int, title: str, url: str) -> dict[str, Any]:
    clean_title = title.strip()
    clean_url = url.strip()
    if not clean_title:
        raise AdminClientError("Judul link Google Drive tidak boleh kosong.", status_code=400)
    if not clean_url:
        raise AdminClientError("URL link Google Drive tidak boleh kosong.", status_code=400)
    return await _get_client().create_gdrive_link(course_id, clean_title, clean_url)


@mcp.tool(
    description=(
        "Perbarui judul dan/atau URL link Google Drive milik mata kuliah (akses Admin). "
        "Mendukung pembaruan parsial: field yang tidak diisi mempertahankan nilai lama."
    ),
    annotations=UPDATE_ANNOTATIONS,
)
async def update_course_gdrive_link(
    course_id: int,
    link_id: int,
    title: Optional[str] = None,
    url: Optional[str] = None,
) -> dict[str, Any]:
    client = _get_client()
    links = await client.list_gdrive_links(course_id=course_id)
    existing = next((l for l in links if int(l["id"]) == link_id), None)
    if not existing:
        raise AdminClientError(
            f"Link Google Drive dengan id={link_id} pada mata kuliah id={course_id} tidak ditemukan.",
            status_code=404,
        )
    new_title = title.strip() if title is not None else existing["title"]
    new_url = url.strip() if url is not None else existing["url"]
    if not new_title:
        raise AdminClientError("Judul link Google Drive tidak boleh kosong.", status_code=400)
    if not new_url:
        raise AdminClientError("URL link Google Drive tidak boleh kosong.", status_code=400)
    return await client.update_gdrive_link(course_id, link_id, new_title, new_url)


@mcp.tool(
    description="Hapus link Google Drive tertentu dari suatu mata kuliah (akses Admin).",
    annotations=DESTRUCTIVE_ANNOTATIONS,
)
async def delete_course_gdrive_link(course_id: int, link_id: int) -> dict[str, Any]:
    return await _get_client().delete_gdrive_link(course_id, link_id)


# ---------------------------------------------------------------------------
# Class Schedule (Read-Only for Admin; sync is Superadmin-only)
# ---------------------------------------------------------------------------


@mcp.tool(
    description=(
        "Ambil jadwal perkuliahan mingguan tersimpan untuk kelas tertentu (default '1IA06'). "
        "Hanya baca (sinkronisasi jadwal BAAK adalah hak akses khusus Superadmin)."
    ),
    annotations=READ_ONLY_ANNOTATIONS,
)
async def get_schedule(class_code: str = "1IA06") -> dict[str, Any]:
    clean_code = (class_code or "1IA06").strip().upper()
    return await _get_client().get_schedule(clean_code)


# ---------------------------------------------------------------------------
# Tasks (Tugas Kuliah) — Full Admin CRUD + Filtering
# ---------------------------------------------------------------------------


@mcp.tool(
    description=(
        "Ambil daftar tugas kuliah dengan filter opsional berdasarkan course_id, "
        "week (1-16), status ('active', 'expired', 'urgent' <24 jam, 'critical' <3 jam), "
        "dan kata kunci pencarian (search pada judul, deskripsi, nama/kode mata kuliah)."
    ),
    annotations=READ_ONLY_ANNOTATIONS,
)
async def list_tasks(
    course_id: Optional[int] = None,
    week: Optional[int] = None,
    status: Optional[Literal["active", "expired", "urgent", "critical"]] = None,
    search: Optional[str] = None,
) -> dict[str, Any]:
    if week is not None and not (1 <= week <= 16):
        raise AdminClientError("Parameter week harus antara 1 sampai 16.", status_code=400)

    tasks = await _get_client().list_tasks(course_id=course_id, week=week)

    if status == "active":
        tasks = [t for t in tasks if t.get("status") == "active"]
    elif status == "expired":
        tasks = [t for t in tasks if t.get("status") == "expired"]
    elif status == "urgent":
        tasks = [t for t in tasks if t.get("is_urgent")]
    elif status == "critical":
        tasks = [t for t in tasks if t.get("is_critical")]

    if search and search.strip():
        needle = search.strip().lower()
        tasks = [
            t
            for t in tasks
            if needle in (t.get("title") or "").lower()
            or needle in (t.get("description") or "").lower()
            or needle in (t.get("course_name") or "").lower()
            or needle in (t.get("course_code") or "").lower()
        ]

    return {"count": len(tasks), "tasks": tasks}


@mcp.tool(
    description="Ambil detail lengkap satu tugas berdasarkan task_id.",
    annotations=READ_ONLY_ANNOTATIONS,
)
async def get_task(task_id: int) -> dict[str, Any]:
    tasks = await _get_client().list_tasks()
    task = next((t for t in tasks if int(t["id"]) == task_id), None)
    if not task:
        raise AdminClientError(f"Tugas dengan id={task_id} tidak ditemukan.", status_code=404)
    return task


@mcp.tool(
    description=(
        "Buat tugas kuliah baru (akses Admin). "
        "week bernilai 1-16. deadline dalam format ISO-8601 WIB (contoh: '2026-12-05T23:59' atau '2026-12-05T23:59:00+07:00'). "
        "Set submit_via_gdrive=True jika tugas dikumpulkan melalui Google Drive (isi gdrive_link_id jika mata kuliah punya >1 link; "
        "jika hanya 1 link akan dipilih otomatis). "
        "Bisa langsung melampirkan local_image_paths (akan diunggah otomatis ke Supabase Storage) dan/atau image_urls."
    ),
    annotations=CREATE_ANNOTATIONS,
)
async def create_task(
    course_id: int,
    title: str,
    week: int,
    deadline: str,
    description: Optional[str] = None,
    image_urls: Optional[list[str]] = None,
    local_image_paths: Optional[list[str]] = None,
    submit_via_gdrive: bool = False,
    gdrive_link_id: Optional[int] = None,
) -> dict[str, Any]:
    clean_title = title.strip()
    if not clean_title:
        raise AdminClientError("Judul tugas tidak boleh kosong.", status_code=400)
    if not (1 <= week <= 16):
        raise AdminClientError("Minggu perkuliahan (week) harus antara 1 sampai 16.", status_code=400)

    client = _get_client()
    final_urls: list[str] = [u.strip() for u in (image_urls or []) if u and u.strip()]

    if local_image_paths:
        loaded = load_image_inputs(file_paths=local_image_paths)
        upload_res = await client.upload_images(loaded)
        final_urls.extend(upload_res.get("urls") or [])

    payload = {
        "course_id": course_id,
        "title": clean_title,
        "week": week,
        "deadline": deadline.strip(),
        "description": description.strip() if description and description.strip() else None,
        "image_urls": final_urls,
        "submit_via_gdrive": bool(submit_via_gdrive),
        "gdrive_link_id": gdrive_link_id if submit_via_gdrive else None,
    }
    return await client.create_task(payload)


@mcp.tool(
    description=(
        "Perbarui tugas kuliah yang sudah ada secara parsial atau penuh (akses Admin). "
        "Field yang tidak diisi akan mempertahankan nilai lama. "
        "Mendukung pembaruan submit_via_gdrive dan gdrive_link_id. "
        "Untuk mengelola lampiran gambar: isi image_urls untuk mengganti daftar lengkap, "
        "atau gunakan add_local_image_paths untuk menambah foto dari file lokal dan remove_image_urls untuk menghapus URL tertentu "
        "(gambar yang dihapus otomatis dibersihkan dari Supabase Storage)."
    ),
    annotations=UPDATE_ANNOTATIONS,
)
async def update_task(
    task_id: int,
    course_id: Optional[int] = None,
    title: Optional[str] = None,
    week: Optional[int] = None,
    deadline: Optional[str] = None,
    description: Optional[str] = None,
    clear_description: bool = False,
    image_urls: Optional[list[str]] = None,
    add_local_image_paths: Optional[list[str]] = None,
    remove_image_urls: Optional[list[str]] = None,
    submit_via_gdrive: Optional[bool] = None,
    gdrive_link_id: Optional[int] = None,
) -> dict[str, Any]:
    client = _get_client()
    existing = await get_task(task_id)

    new_course_id = course_id if course_id is not None else int(existing["course_id"])
    new_title = title.strip() if title is not None else existing["title"]
    if not new_title:
        raise AdminClientError("Judul tugas tidak boleh kosong.", status_code=400)

    new_week = week if week is not None else int(existing["week"])
    if not (1 <= new_week <= 16):
        raise AdminClientError("Minggu perkuliahan (week) harus antara 1 sampai 16.", status_code=400)

    new_deadline = deadline.strip() if deadline is not None else existing["deadline"]

    if clear_description:
        new_description = None
    elif description is not None:
        new_description = description.strip() or None
    else:
        new_description = existing.get("description")

    if image_urls is not None:
        new_urls = [u.strip() for u in image_urls if u and u.strip()]
    else:
        new_urls = list(existing.get("image_urls") or [])

    if remove_image_urls:
        to_remove = {u.strip() for u in remove_image_urls if u and u.strip()}
        new_urls = [u for u in new_urls if u not in to_remove]

    if add_local_image_paths:
        loaded = load_image_inputs(file_paths=add_local_image_paths)
        upload_res = await client.upload_images(loaded)
        new_urls.extend(upload_res.get("urls") or [])

    new_submit_via_gdrive = (
        bool(submit_via_gdrive)
        if submit_via_gdrive is not None
        else bool(existing.get("submit_via_gdrive"))
    )
    if not new_submit_via_gdrive:
        new_gdrive_link_id = None
    elif gdrive_link_id is not None:
        new_gdrive_link_id = gdrive_link_id
    elif new_course_id == int(existing["course_id"]):
        new_gdrive_link_id = existing.get("gdrive_link_id")
    else:
        new_gdrive_link_id = None

    payload = {
        "course_id": new_course_id,
        "title": new_title,
        "week": new_week,
        "deadline": new_deadline,
        "description": new_description,
        "image_urls": new_urls,
        "submit_via_gdrive": new_submit_via_gdrive,
        "gdrive_link_id": new_gdrive_link_id,
    }
    return await client.update_task(task_id, payload)


@mcp.tool(
    description="Hapus tugas secara permanen beserta seluruh file gambar lampirannya di Supabase Storage (akses Admin).",
    annotations=DESTRUCTIVE_ANNOTATIONS,
)
async def delete_task(task_id: int) -> dict[str, Any]:
    return await _get_client().delete_task(task_id)


# ---------------------------------------------------------------------------
# PJ Mata Kuliah Accounts — Full Admin CRUD
# ---------------------------------------------------------------------------


@mcp.tool(
    description=(
        "Ambil daftar semua akun PJ Mata Kuliah (khusus Admin). "
        "Dapat difilter berdasarkan course_id. Tidak pernah mengembalikan password atau hash."
    ),
    annotations=READ_ONLY_ANNOTATIONS,
)
async def list_pj_accounts(course_id: Optional[int] = None) -> dict[str, Any]:
    rows = await _get_client().list_pj_accounts()
    if course_id is not None:
        rows = [r for r in rows if int(r["course_id"]) == course_id]
    return {"count": len(rows), "pj_accounts": rows}


@mcp.tool(
    description="Ambil detail satu akun PJ Mata Kuliah berdasarkan pj_id (khusus Admin).",
    annotations=READ_ONLY_ANNOTATIONS,
)
async def get_pj_account(pj_id: int) -> dict[str, Any]:
    rows = await _get_client().list_pj_accounts()
    pj = next((r for r in rows if int(r["id"]) == pj_id), None)
    if not pj:
        raise AdminClientError(f"Akun PJ dengan id={pj_id} tidak ditemukan.", status_code=404)
    return pj


@mcp.tool(
    description=(
        "Buat akun PJ Mata Kuliah baru (khusus Admin). "
        "username 3-50 karakter (huruf, angka, titik, underscore, atau strip; tidak boleh sama dengan username Admin). "
        "password minimal 6 karakter."
    ),
    annotations=CREATE_ANNOTATIONS,
)
async def create_pj_account(
    course_id: int,
    username: str,
    password: str,
    full_name: Optional[str] = None,
) -> dict[str, Any]:
    if len(password) < 6:
        raise AdminClientError("Password PJ minimal 6 karakter.", status_code=400)
    payload = {
        "course_id": course_id,
        "username": username.strip(),
        "password": password,
        "full_name": full_name.strip() if full_name and full_name.strip() else None,
    }
    return await _get_client().create_pj_account(payload)


@mcp.tool(
    description=(
        "Perbarui akun PJ Mata Kuliah secara parsial (khusus Admin): dapat mengubah mata kuliah, "
        "username, nama lengkap, atau reset password (isi password jika ingin mengganti, minimal 6 karakter). "
        "Set clear_full_name=True untuk mengosongkan nama lengkap."
    ),
    annotations=UPDATE_ANNOTATIONS,
)
async def update_pj_account(
    pj_id: int,
    course_id: Optional[int] = None,
    username: Optional[str] = None,
    full_name: Optional[str] = None,
    clear_full_name: bool = False,
    password: Optional[str] = None,
) -> dict[str, Any]:
    client = _get_client()
    existing = await get_pj_account(pj_id)

    new_course_id = course_id if course_id is not None else int(existing["course_id"])
    new_username = username.strip() if username is not None else existing["username"]
    if clear_full_name:
        new_full_name = None
    elif full_name is not None:
        new_full_name = full_name.strip() or None
    else:
        new_full_name = existing.get("full_name")

    payload: dict[str, Any] = {
        "course_id": new_course_id,
        "username": new_username,
        "full_name": new_full_name,
    }
    if password is not None and password != "":
        if len(password) < 6:
            raise AdminClientError("Password baru minimal 6 karakter.", status_code=400)
        payload["password"] = password

    return await client.update_pj_account(pj_id, payload)


@mcp.tool(
    description="Hapus akun PJ Mata Kuliah secara permanen (khusus Admin).",
    annotations=DESTRUCTIVE_ANNOTATIONS,
)
async def delete_pj_account(pj_id: int) -> dict[str, Any]:
    return await _get_client().delete_pj_account(pj_id)


# ---------------------------------------------------------------------------
# Images & Media Gallery
# ---------------------------------------------------------------------------


@mcp.tool(
    description=(
        "Unggah satu atau lebih gambar lampiran tugas (JPG, PNG, WEBP, maks 5 MB per file) "
        "ke Supabase Storage bucket task-images (akses Admin). "
        "Mendukung file_paths (path file lokal) dan/atau base64_images "
        "(daftar objek {filename, content_type, data_base64}). Mengembalikan URL publik siap pakai untuk create_task/update_task."
    ),
    annotations=CREATE_ANNOTATIONS,
)
async def upload_task_images(
    file_paths: Optional[list[str]] = None,
    base64_images: Optional[list[dict[str, str]]] = None,
) -> dict[str, Any]:
    images = load_image_inputs(file_paths=file_paths, base64_images=base64_images)
    if not images:
        raise AdminClientError(
            "Berikan minimal satu file pada file_paths atau base64_images.",
            status_code=400,
        )
    return await _get_client().upload_images(images)


@mcp.tool(
    description=(
        "Ambil daftar semua media/gambar yang terlampir di tugas (seperti Galeri Media di aplikasi), "
        "dengan filter opsional course_id, week (1-16), dan status ('active' atau 'expired')."
    ),
    annotations=READ_ONLY_ANNOTATIONS,
)
async def list_media(
    course_id: Optional[int] = None,
    week: Optional[int] = None,
    status: Optional[Literal["active", "expired"]] = None,
) -> dict[str, Any]:
    tasks_res = await list_tasks(course_id=course_id, week=week, status=status)
    media_items: list[dict[str, Any]] = []
    for task in tasks_res["tasks"]:
        urls = task.get("image_urls") or []
        for idx, url in enumerate(urls, start=1):
            media_items.append(
                {
                    "url": url,
                    "image_index": idx,
                    "task_id": task["id"],
                    "task_title": task["title"],
                    "course_id": task["course_id"],
                    "course_name": task.get("course_name"),
                    "course_code": task.get("course_code"),
                    "week": task["week"],
                    "deadline": task["deadline"],
                    "status": task["status"],
                }
            )
    return {"count": len(media_items), "media": media_items}


# ---------------------------------------------------------------------------
# MCP Resources (Read-Only Live Snapshots)
# ---------------------------------------------------------------------------


@mcp.resource("kelola://summary", name="KelolaKuliah Dashboard Summary", mime_type="application/json")
async def resource_summary() -> str:
    data = await get_admin_status()
    return json.dumps(data, ensure_ascii=False, indent=2)


@mcp.resource("kelola://courses", name="KelolaKuliah Courses", mime_type="application/json")
async def resource_courses() -> str:
    data = await list_courses(include_stats=True)
    return json.dumps(data, ensure_ascii=False, indent=2)


@mcp.resource("kelola://tasks/active", name="KelolaKuliah Active Tasks", mime_type="application/json")
async def resource_active_tasks() -> str:
    data = await list_tasks(status="active")
    return json.dumps(data, ensure_ascii=False, indent=2)


@mcp.resource("kelola://pj-accounts", name="KelolaKuliah PJ Accounts", mime_type="application/json")
async def resource_pj_accounts() -> str:
    data = await list_pj_accounts()
    return json.dumps(data, ensure_ascii=False, indent=2)


@mcp.resource("kelola://gdrive-links", name="KelolaKuliah Google Drive Links", mime_type="application/json")
async def resource_gdrive_links() -> str:
    data = await list_gdrive_links()
    return json.dumps(data, ensure_ascii=False, indent=2)


def main() -> None:
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
