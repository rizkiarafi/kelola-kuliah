from __future__ import annotations

import asyncio
import base64
import mimetypes
import os
import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional
from zoneinfo import ZoneInfo

import httpx

try:
    WIB_TZ = ZoneInfo("Asia/Jakarta")
except Exception:
    WIB_TZ = timezone(timedelta(hours=7))

ALLOWED_IMAGE_TYPES: dict[str, str] = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}
EXT_TO_CONTENT_TYPE: dict[str, str] = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024


class AdminClientError(RuntimeError):
    """Raised when an admin operation fails with a clear user-facing message."""

    def __init__(self, message: str, status_code: Optional[int] = None) -> None:
        super().__init__(message)
        self.status_code = status_code


def _detect_image_content_type(filename: str, explicit_content_type: Optional[str] = None) -> str:
    if explicit_content_type:
        ct = explicit_content_type.strip().lower()
        if ct in ALLOWED_IMAGE_TYPES:
            return ct
    ext = Path(filename).suffix.lower()
    if ext in EXT_TO_CONTENT_TYPE:
        return EXT_TO_CONTENT_TYPE[ext]
    guessed, _ = mimetypes.guess_type(filename)
    if guessed and guessed.lower() in ALLOWED_IMAGE_TYPES:
        return guessed.lower()
    raise AdminClientError(
        f"Format file '{filename}' tidak didukung. Gunakan JPG, PNG, atau WEBP.",
        status_code=400,
    )


def load_image_inputs(
    file_paths: Optional[list[str]] = None,
    base64_images: Optional[list[dict[str, str]]] = None,
) -> list[tuple[str, bytes, str]]:
    """Load and validate images from local file paths and/or base64 payloads."""
    items: list[tuple[str, bytes, str]] = []

    for raw_path in file_paths or []:
        path = Path(raw_path).expanduser()
        if not path.is_file():
            raise AdminClientError(f"File gambar tidak ditemukan: {raw_path}", status_code=400)
        data = path.read_bytes()
        if not data:
            raise AdminClientError(f"File gambar kosong: {raw_path}", status_code=400)
        if len(data) > MAX_UPLOAD_BYTES:
            raise AdminClientError(
                f"Ukuran file '{path.name}' melebihi batas maksimal 5 MB ({len(data)} bytes).",
                status_code=400,
            )
        content_type = _detect_image_content_type(path.name)
        items.append((path.name, data, content_type))

    for idx, entry in enumerate(base64_images or [], start=1):
        raw_b64 = (entry.get("data_base64") or "").strip()
        if not raw_b64:
            raise AdminClientError(f"Item base64_images[{idx}] tidak memiliki data_base64.", status_code=400)
        explicit_ct = entry.get("content_type")
        if raw_b64.startswith("data:") and "," in raw_b64:
            header, raw_b64 = raw_b64.split(",", 1)
            if not explicit_ct and ";" in header:
                explicit_ct = header[5:].split(";", 1)[0]
        try:
            data = base64.b64decode(raw_b64, validate=True)
        except Exception as exc:
            raise AdminClientError(f"Data base64 tidak valid pada item #{idx}: {exc}", status_code=400) from exc
        if not data:
            raise AdminClientError(f"Data gambar base64 kosong pada item #{idx}.", status_code=400)
        if len(data) > MAX_UPLOAD_BYTES:
            raise AdminClientError(
                f"Ukuran gambar base64 item #{idx} melebihi batas maksimal 5 MB.",
                status_code=400,
            )
        filename = (entry.get("filename") or f"upload-{idx}.png").strip()
        content_type = _detect_image_content_type(filename, explicit_ct)
        items.append((filename, data, content_type))

    return items


class ApiAdminClient:
    """Admin client that communicates with the KelolaKuliah FastAPI HTTP API using Admin JWT auth."""

    mode = "api"

    def __init__(self, base_url: str, username: str, password: str, timeout: float = 30.0) -> None:
        cleaned = base_url.strip().rstrip("/")
        if cleaned.endswith("/api"):
            self.api_base = cleaned
            self.base_url = cleaned[:-4]
        else:
            self.base_url = cleaned
            self.api_base = f"{cleaned}/api"
        self.username = username
        self.password = password
        self.timeout = timeout
        self._token: Optional[str] = None
        self._token_expires_at: float = 0.0
        self._auth_lock = asyncio.Lock()
        self._http: Optional[httpx.AsyncClient] = None

    def _get_http(self) -> httpx.AsyncClient:
        if self._http is None or self._http.is_closed:
            self._http = httpx.AsyncClient(timeout=self.timeout, follow_redirects=True)
        return self._http

    def _extract_error(self, resp: httpx.Response) -> str:
        try:
            payload = resp.json()
            if isinstance(payload, dict):
                detail = payload.get("detail") or payload.get("message")
                if detail:
                    return str(detail)
        except Exception:
            pass
        text = resp.text.strip()
        return text or f"HTTP {resp.status_code}"

    async def _login(self, client: httpx.AsyncClient) -> str:
        if not self.username or not self.password:
            raise AdminClientError(
                "ADMIN_USERNAME dan ADMIN_PASSWORD belum dikonfigurasi untuk login admin.",
                status_code=500,
            )
        resp = await client.post(
            f"{self.api_base}/auth/login",
            json={"username": self.username, "password": self.password},
        )
        if resp.status_code >= 400:
            raise AdminClientError(
                f"Gagal login sebagai admin: {self._extract_error(resp)}",
                status_code=resp.status_code,
            )
        data = resp.json()
        if data.get("role") not in ("admin", "superadmin"):
            raise AdminClientError(
                f"Akun '{self.username}' bukan role admin (role saat ini: {data.get('role')}).",
                status_code=403,
            )
        token = data.get("access_token")
        if not token:
            raise AdminClientError("Respons login tidak menyertakan access_token.", status_code=500)
        expires_hours = float(data.get("expires_in_hours", 24))
        self._token = token
        # Refresh 10 minutes before expiry
        self._token_expires_at = time.time() + max(60.0, expires_hours * 3600.0 - 600.0)
        return token

    async def _get_token(self, client: httpx.AsyncClient, force_refresh: bool = False) -> str:
        if not force_refresh and self._token and time.time() < self._token_expires_at:
            return self._token
        async with self._auth_lock:
            if not force_refresh and self._token and time.time() < self._token_expires_at:
                return self._token
            return await self._login(client)

    async def _request(
        self,
        method: str,
        path: str,
        *,
        auth: bool = False,
        params: Optional[dict[str, Any]] = None,
        json_body: Optional[Any] = None,
        files: Optional[Any] = None,
    ) -> Any:
        url = f"{self.api_base}/{path.lstrip('/')}"
        client = self._get_http()
        for attempt in range(2):
            headers: dict[str, str] = {}
            if auth:
                token = await self._get_token(client, force_refresh=(attempt == 1))
                headers["Authorization"] = f"Bearer {token}"
            try:
                resp = await client.request(
                    method=method,
                    url=url,
                    headers=headers,
                    params=params,
                    json=json_body,
                    files=files,
                )
            except httpx.HTTPError as exc:
                raise AdminClientError(f"Gagal menghubungi API KelolaKuliah ({url}): {exc}") from exc

            if auth and resp.status_code == 401 and attempt == 0:
                self._token = None
                continue

            if resp.status_code >= 400:
                raise AdminClientError(self._extract_error(resp), status_code=resp.status_code)

            if not resp.text:
                return None
            return resp.json()

        raise AdminClientError("Autentikasi admin gagal setelah mencoba ulang.", status_code=401)

    async def get_health(self) -> dict[str, Any]:
        return await self._request("GET", "/health")

    async def verify_admin(self) -> dict[str, Any]:
        return await self._request("GET", "/auth/verify", auth=True)

    async def list_courses(self) -> list[dict[str, Any]]:
        return await self._request("GET", "/courses")

    async def create_course(
        self,
        name: str,
        code: Optional[str],
        gdrive_links: Optional[list[dict[str, Any]]] = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {"name": name, "code": code}
        if gdrive_links:
            payload["gdrive_links"] = gdrive_links
        return await self._request("POST", "/courses", auth=True, json_body=payload)

    async def update_course(self, course_id: int, name: str, code: Optional[str]) -> dict[str, Any]:
        return await self._request(
            "PUT",
            f"/courses/{course_id}",
            auth=True,
            json_body={"name": name, "code": code},
        )

    async def delete_course(self, course_id: int) -> dict[str, Any]:
        return await self._request("DELETE", f"/courses/{course_id}", auth=True)

    async def list_gdrive_links(self, course_id: Optional[int] = None) -> list[dict[str, Any]]:
        params = {"course_id": course_id} if course_id is not None else None
        return await self._request("GET", "/gdrive-links", params=params)

    async def create_gdrive_link(self, course_id: int, title: str, url: str) -> dict[str, Any]:
        return await self._request(
            "POST",
            f"/courses/{course_id}/gdrive-links",
            auth=True,
            json_body={"title": title, "url": url},
        )

    async def update_gdrive_link(self, course_id: int, link_id: int, title: str, url: str) -> dict[str, Any]:
        return await self._request(
            "PUT",
            f"/courses/{course_id}/gdrive-links/{link_id}",
            auth=True,
            json_body={"title": title, "url": url},
        )

    async def delete_gdrive_link(self, course_id: int, link_id: int) -> dict[str, Any]:
        return await self._request(
            "DELETE",
            f"/courses/{course_id}/gdrive-links/{link_id}",
            auth=True,
        )

    async def get_schedule(self, class_code: str = "1IA06") -> dict[str, Any]:
        return await self._request("GET", "/schedule", params={"class_code": class_code})

    async def list_tasks(
        self,
        course_id: Optional[int] = None,
        week: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        params: dict[str, Any] = {}
        if course_id is not None:
            params["course_id"] = course_id
        if week is not None:
            params["week"] = week
        return await self._request("GET", "/tasks", params=params or None)

    async def create_task(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request("POST", "/tasks", auth=True, json_body=payload)

    async def update_task(self, task_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request("PUT", f"/tasks/{task_id}", auth=True, json_body=payload)

    async def delete_task(self, task_id: int) -> dict[str, Any]:
        return await self._request("DELETE", f"/tasks/{task_id}", auth=True)

    async def list_pj_accounts(self) -> list[dict[str, Any]]:
        return await self._request("GET", "/pj-accounts", auth=True)

    async def create_pj_account(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request("POST", "/pj-accounts", auth=True, json_body=payload)

    async def update_pj_account(self, pj_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request("PUT", f"/pj-accounts/{pj_id}", auth=True, json_body=payload)

    async def delete_pj_account(self, pj_id: int) -> dict[str, Any]:
        return await self._request("DELETE", f"/pj-accounts/{pj_id}", auth=True)

    async def upload_images(self, images: list[tuple[str, bytes, str]]) -> dict[str, Any]:
        if not images:
            raise AdminClientError("Tidak ada file gambar yang dikirim.", status_code=400)
        multipart = [("files", (filename, data, content_type)) for filename, data, content_type in images]
        return await self._request("POST", "/upload", auth=True, files=multipart)


class DirectAdminClient:
    """Fallback admin client that calls api.index.DatabaseAdapter directly using local .env."""

    mode = "direct"

    def __init__(self) -> None:
        self.base_url = "direct://database"
        self.api_base = "direct://database"

    def _idx(self) -> Any:
        import api.index as idx

        return idx

    def _wrap_call(self, fn: Any, *args: Any, **kwargs: Any) -> Any:
        from fastapi import HTTPException

        try:
            return fn(*args, **kwargs)
        except HTTPException as exc:
            raise AdminClientError(str(exc.detail), status_code=exc.status_code) from exc

    async def get_health(self) -> dict[str, Any]:
        idx = self._idx()
        return {
            "status": "ok",
            "timezone": "Asia/Jakarta",
            "server_time_wib": idx.now_wib().isoformat(),
            "storage_engine": "sqlalchemy" if idx._ensure_sqlalchemy() else "supabase_rest",
        }

    async def verify_admin(self) -> dict[str, Any]:
        idx = self._idx()
        return {
            "authenticated": True,
            "username": idx.ADMIN_USERNAME,
            "role": "admin",
            "pj_id": None,
            "course_id": None,
            "course_name": None,
            "full_name": "Admin",
        }

    async def list_courses(self) -> list[dict[str, Any]]:
        idx = self._idx()
        return self._wrap_call(idx.DatabaseAdapter.list_courses)

    async def create_course(
        self,
        name: str,
        code: Optional[str],
        gdrive_links: Optional[list[dict[str, Any]]] = None,
    ) -> dict[str, Any]:
        idx = self._idx()
        return self._wrap_call(idx.DatabaseAdapter.create_course, name, code, gdrive_links=gdrive_links)

    async def update_course(self, course_id: int, name: str, code: Optional[str]) -> dict[str, Any]:
        idx = self._idx()
        return self._wrap_call(idx.DatabaseAdapter.update_course, course_id, name, code)

    async def delete_course(self, course_id: int) -> dict[str, Any]:
        idx = self._idx()
        self._wrap_call(idx.DatabaseAdapter.delete_course, course_id)
        return {"deleted": True, "id": course_id}

    async def list_gdrive_links(self, course_id: Optional[int] = None) -> list[dict[str, Any]]:
        idx = self._idx()
        courses = self._wrap_call(idx.DatabaseAdapter.list_courses)
        courses_by_id = {int(c["id"]): c for c in courses}
        links = self._wrap_call(idx.DatabaseAdapter.list_gdrive_links, course_id=course_id)
        enriched = [idx.enrich_gdrive_link(link, courses_by_id) for link in links]
        enriched.sort(key=lambda item: (item["course_name"].lower(), int(item["id"])))
        return enriched

    async def create_gdrive_link(self, course_id: int, title: str, url: str) -> dict[str, Any]:
        idx = self._idx()
        course = self._wrap_call(idx.DatabaseAdapter.get_course, course_id)
        if not course:
            raise AdminClientError("Mata kuliah tidak ditemukan", status_code=404)
        created = self._wrap_call(idx.DatabaseAdapter.create_gdrive_link, course_id, title, url)
        return idx.enrich_gdrive_link(created, {int(course["id"]): course})

    async def update_gdrive_link(self, course_id: int, link_id: int, title: str, url: str) -> dict[str, Any]:
        idx = self._idx()
        course = self._wrap_call(idx.DatabaseAdapter.get_course, course_id)
        if not course:
            raise AdminClientError("Mata kuliah tidak ditemukan", status_code=404)
        existing = self._wrap_call(idx.DatabaseAdapter.get_gdrive_link, link_id)
        if not existing or int(existing["course_id"]) != course_id:
            raise AdminClientError("Link Google Drive tidak ditemukan", status_code=404)
        updated = self._wrap_call(idx.DatabaseAdapter.update_gdrive_link, link_id, title, url)
        return idx.enrich_gdrive_link(updated, {int(course["id"]): course})

    async def delete_gdrive_link(self, course_id: int, link_id: int) -> dict[str, Any]:
        idx = self._idx()
        course = self._wrap_call(idx.DatabaseAdapter.get_course, course_id)
        if not course:
            raise AdminClientError("Mata kuliah tidak ditemukan", status_code=404)
        existing = self._wrap_call(idx.DatabaseAdapter.get_gdrive_link, link_id)
        if not existing or int(existing["course_id"]) != course_id:
            raise AdminClientError("Link Google Drive tidak ditemukan", status_code=404)
        self._wrap_call(idx.DatabaseAdapter.delete_gdrive_link, link_id)
        return {"deleted": True, "id": link_id, "course_id": course_id}

    async def get_schedule(self, class_code: str = "1IA06") -> dict[str, Any]:
        idx = self._idx()
        return self._wrap_call(idx._format_schedule_response, class_code, include_sync_meta=False)

    async def list_tasks(
        self,
        course_id: Optional[int] = None,
        week: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        idx = self._idx()
        courses = self._wrap_call(idx.DatabaseAdapter.list_courses)
        courses_by_id = {c["id"]: c for c in courses}
        raw_tasks = self._wrap_call(idx.DatabaseAdapter.list_raw_tasks, course_id=course_id, week=week)
        current_wib = idx.now_wib()
        enriched = [idx.enrich_task(t, courses_by_id, current_wib) for t in raw_tasks]
        active = sorted([t for t in enriched if t["status"] == "active"], key=lambda x: x["deadline"])
        expired = sorted([t for t in enriched if t["status"] == "expired"], key=lambda x: x["deadline"], reverse=True)
        return active + expired

    async def create_task(self, payload: dict[str, Any]) -> dict[str, Any]:
        idx = self._idx()
        course = self._wrap_call(idx.DatabaseAdapter.get_course, payload["course_id"])
        if not course:
            raise AdminClientError("Mata kuliah tidak ditemukan", status_code=404)
        try:
            deadline_wib = idx.parse_wib_datetime(payload["deadline"])
        except ValueError as exc:
            raise AdminClientError("Format tanggal deadline tidak valid", status_code=400) from exc
        submit_via_gdrive, gdrive_link_id = self._wrap_call(
            idx._resolve_task_gdrive_fields,
            course,
            bool(payload.get("submit_via_gdrive", False)),
            payload.get("gdrive_link_id"),
        )
        created = self._wrap_call(
            idx.DatabaseAdapter.create_task,
            {
                "course_id": payload["course_id"],
                "title": payload["title"].strip(),
                "description": payload.get("description").strip()
                if payload.get("description") and payload.get("description").strip()
                else None,
                "week": payload["week"],
                "deadline": deadline_wib.isoformat(),
                "image_urls": idx._normalize_image_urls(payload.get("image_urls")),
                "submit_via_gdrive": submit_via_gdrive,
                "gdrive_link_id": gdrive_link_id,
            },
        )
        return idx.enrich_task(created, {course["id"]: course}, idx.now_wib())

    async def update_task(self, task_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        idx = self._idx()
        existing = self._wrap_call(idx.DatabaseAdapter.get_task, task_id)
        if not existing:
            raise AdminClientError("Tugas tidak ditemukan", status_code=404)
        course = self._wrap_call(idx.DatabaseAdapter.get_course, payload["course_id"])
        if not course:
            raise AdminClientError("Mata kuliah tidak ditemukan", status_code=404)
        try:
            deadline_wib = idx.parse_wib_datetime(payload["deadline"])
        except ValueError as exc:
            raise AdminClientError("Format tanggal deadline tidak valid", status_code=400) from exc

        submit_via_gdrive, gdrive_link_id = self._wrap_call(
            idx._resolve_task_gdrive_fields,
            course,
            bool(payload.get("submit_via_gdrive", False)),
            payload.get("gdrive_link_id"),
        )

        old_urls = set(idx._normalize_image_urls(existing.get("image_urls")))
        new_urls = idx._normalize_image_urls(payload.get("image_urls"))
        removed_urls = list(old_urls - set(new_urls))
        idx._delete_storage_urls(removed_urls)

        updated = self._wrap_call(
            idx.DatabaseAdapter.update_task,
            task_id,
            {
                "course_id": payload["course_id"],
                "title": payload["title"].strip(),
                "description": payload.get("description").strip()
                if payload.get("description") and payload.get("description").strip()
                else None,
                "week": payload["week"],
                "deadline": deadline_wib.isoformat(),
                "image_urls": new_urls,
                "submit_via_gdrive": submit_via_gdrive,
                "gdrive_link_id": gdrive_link_id,
            },
        )
        return idx.enrich_task(updated, {course["id"]: course}, idx.now_wib())

    async def delete_task(self, task_id: int) -> dict[str, Any]:
        idx = self._idx()
        existing = self._wrap_call(idx.DatabaseAdapter.get_task, task_id)
        if not existing:
            raise AdminClientError("Tugas tidak ditemukan", status_code=404)
        idx._delete_storage_urls(idx._normalize_image_urls(existing.get("image_urls")))
        self._wrap_call(idx.DatabaseAdapter.delete_task, task_id)
        return {"deleted": True, "id": task_id}

    async def list_pj_accounts(self) -> list[dict[str, Any]]:
        idx = self._idx()
        courses = self._wrap_call(idx.DatabaseAdapter.list_courses)
        courses_by_id = {c["id"]: c for c in courses}
        rows = self._wrap_call(idx.DatabaseAdapter.list_pj_accounts)
        return [idx.enrich_pj_account(r, courses_by_id) for r in rows]

    async def create_pj_account(self, payload: dict[str, Any]) -> dict[str, Any]:
        idx = self._idx()
        course = self._wrap_call(idx.DatabaseAdapter.get_course, payload["course_id"])
        if not course:
            raise AdminClientError("Mata kuliah tidak ditemukan", status_code=404)
        username = self._wrap_call(idx._normalize_pj_username, payload["username"])
        password = payload.get("password") or ""
        if len(password) < 6:
            raise AdminClientError("Password minimal 6 karakter", status_code=400)
        created = self._wrap_call(
            idx.DatabaseAdapter.create_pj_account,
            course_id=payload["course_id"],
            username=username,
            password_hash=idx._hash_password(password),
            full_name=payload.get("full_name"),
        )
        return idx.enrich_pj_account(created, {course["id"]: course})

    async def update_pj_account(self, pj_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        idx = self._idx()
        course = self._wrap_call(idx.DatabaseAdapter.get_course, payload["course_id"])
        if not course:
            raise AdminClientError("Mata kuliah tidak ditemukan", status_code=404)
        username = self._wrap_call(idx._normalize_pj_username, payload["username"])
        password_hash: Optional[str] = None
        if payload.get("password"):
            if len(payload["password"]) < 6:
                raise AdminClientError("Password baru minimal 6 karakter", status_code=400)
            password_hash = idx._hash_password(payload["password"])
        updated = self._wrap_call(
            idx.DatabaseAdapter.update_pj_account,
            pj_id=pj_id,
            course_id=payload["course_id"],
            username=username,
            full_name=payload.get("full_name"),
            password_hash=password_hash,
        )
        return idx.enrich_pj_account(updated, {course["id"]: course})

    async def delete_pj_account(self, pj_id: int) -> dict[str, Any]:
        idx = self._idx()
        self._wrap_call(idx.DatabaseAdapter.delete_pj_account, pj_id)
        return {"deleted": True, "id": pj_id}

    async def upload_images(self, images: list[tuple[str, bytes, str]]) -> dict[str, Any]:
        if not images:
            raise AdminClientError("Tidak ada file gambar yang dikirim.", status_code=400)
        idx = self._idx()
        uploaded_urls: list[str] = []
        async with httpx.AsyncClient(timeout=30.0) as client:
            for filename, data, content_type in images:
                ext = ALLOWED_IMAGE_TYPES[content_type]
                safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "-", os.path.splitext(filename or "image")[0])[:40] or "image"
                object_path = (
                    f"tasks/{datetime.now(WIB_TZ).strftime('%Y%m%d')}/{uuid.uuid4().hex[:10]}-{safe_stem}.{ext}"
                )
                upload_url = f"{idx.SUPABASE_URL}/storage/v1/object/{idx.STORAGE_BUCKET}/{object_path}"
                resp = await client.post(
                    upload_url,
                    headers=idx._supabase_auth_headers(
                        {
                            "Content-Type": content_type,
                            "x-upsert": "true",
                        }
                    ),
                    content=data,
                )
                if resp.status_code >= 400:
                    raise AdminClientError(
                        f"Gagal mengunggah gambar ke Storage: {resp.text}",
                        status_code=resp.status_code,
                    )
                uploaded_urls.append(
                    f"{idx.SUPABASE_URL}/storage/v1/object/public/{idx.STORAGE_BUCKET}/{object_path}"
                )
        return {"url": uploaded_urls[0], "urls": uploaded_urls}


def create_admin_client() -> ApiAdminClient | DirectAdminClient:
    """Create the appropriate admin client based on environment variables."""
    api_url = (os.getenv("KELOLA_KULIAH_API_URL") or "").strip()
    if api_url:
        username = os.getenv("ADMIN_USERNAME", "admin")
        password = os.getenv("ADMIN_PASSWORD", "")
        return ApiAdminClient(base_url=api_url, username=username, password=password)
    return DirectAdminClient()
