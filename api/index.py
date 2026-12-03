import base64
import hashlib
import hmac
import html as html_lib
import json
import os
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from typing import Any, Optional
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

import httpx
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, Header, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import Boolean, JSON, Column, DateTime, ForeignKey, Integer, String, Text, create_engine, func, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

load_dotenv()

try:
    WIB_TZ = ZoneInfo("Asia/Jakarta")
except Exception:
    WIB_TZ = timezone(timedelta(hours=7))

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Heogia123!")
SUPERADMIN_USERNAME = os.getenv("SUPERADMIN_USERNAME", "").strip()
SUPERADMIN_PASSWORD = os.getenv("SUPERADMIN_PASSWORD", "")
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "kelola_kuliah_default_secret_key_change_in_prod_32ch")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = 24
PBKDF2_ITERATIONS = 260000
PJ_USERNAME_RE = re.compile(r"^[a-zA-Z0-9._-]{3,50}$")

DATABASE_URL = os.getenv("DATABASE_URL", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
BACKEND_RPC_SECRET = os.getenv("BACKEND_RPC_SECRET", "").strip()
FIRECRAWL_API_KEY = os.getenv("FIRECRAWL_API_KEY", "").strip()
CRON_SECRET = os.getenv("CRON_SECRET", "").strip()
DEFAULT_SCHEDULE_CLASS = "1IA06"
DEFAULT_SCHEDULE_SOURCE_URL = os.getenv(
    "SCHEDULE_SOURCE_URL",
    "https://baak.gunadarma.ac.id/jadwal/cariJadKul?_token=w6XtPXCkm9Q18xF541TITNm3dvpVMeK2yO2tscJF&teks=1ia06",
).strip()
SCHEDULE_WEEKLY_TTL = timedelta(days=7)
SCHEDULE_CRON_TOLERANCE = timedelta(hours=1)
STORAGE_BUCKET = "task-images"
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}

Base = declarative_base()


def _is_supabase_jwt(key: str) -> bool:
    return bool(key and key.count(".") == 2)


def _is_supabase_service_key(key: str) -> bool:
    if not key:
        return False
    if key.startswith("sb_secret_"):
        return True
    if _is_supabase_jwt(key):
        try:
            payload_b64 = key.split(".")[1]
            padding = "=" * (-len(payload_b64) % 4)
            payload = json.loads(base64.urlsafe_b64decode(payload_b64 + padding).decode("utf-8"))
            return payload.get("role") == "service_role"
        except Exception:
            return False
    return False


def _use_pj_rpc() -> bool:
    return bool(BACKEND_RPC_SECRET) and not _is_supabase_service_key(SUPABASE_KEY)


def _supabase_auth_headers(extra: Optional[dict[str, str]] = None) -> dict[str, str]:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise HTTPException(status_code=500, detail="Konfigurasi Supabase belum lengkap")
    headers: dict[str, str] = {"apikey": SUPABASE_KEY}
    if _is_supabase_jwt(SUPABASE_KEY):
        headers["Authorization"] = f"Bearer {SUPABASE_KEY}"
    if extra:
        headers.update(extra)
    return headers


def _hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    ).hex()
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${digest}"


def _verify_password(password: str, stored_hash: str) -> bool:
    if not stored_hash or not isinstance(stored_hash, str):
        return False
    try:
        scheme, iter_str, salt, expected_digest = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
        actual_digest = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            salt.encode("utf-8"),
            iterations,
        ).hex()
        return hmac.compare_digest(actual_digest, expected_digest)
    except Exception:
        return False


def _normalize_pj_username(raw: str) -> str:
    clean = (raw or "").strip()
    if not PJ_USERNAME_RE.match(clean):
        raise HTTPException(
            status_code=400,
            detail="Username PJ harus 3-50 karakter (huruf, angka, titik, garis bawah, atau strip)",
        )
    normalized = clean.lower()
    if normalized == ADMIN_USERNAME.strip().lower():
        raise HTTPException(status_code=400, detail="Username ini sudah dipakai oleh Admin")
    if SUPERADMIN_USERNAME and normalized == SUPERADMIN_USERNAME.lower():
        raise HTTPException(status_code=400, detail="Username ini sudah dipakai oleh Superadmin")
    return normalized


class CourseORM(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False, unique=True)
    code = Column(String(50), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=True)


class CourseGdriveLinkORM(Base):
    __tablename__ = "course_gdrive_links"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(150), nullable=False)
    url = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=True)


class TaskORM(Base):
    __tablename__ = "tasks"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    week = Column(Integer, nullable=False, index=True)
    deadline = Column(DateTime(timezone=True), nullable=False, index=True)
    image_urls = Column(JSON, default=list)
    submit_via_gdrive = Column(Boolean, nullable=False, default=False)
    gdrive_link_id = Column(
        Integer,
        ForeignKey("course_gdrive_links.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    created_at = Column(DateTime(timezone=True), nullable=True)


class PjAccountORM(Base):
    __tablename__ = "pj_accounts"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    username = Column(String(80), nullable=False)
    full_name = Column(String(150), nullable=True)
    password_hash = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=True)


class ScheduleMetadataORM(Base):
    __tablename__ = "schedule_metadata"

    class_code = Column(String(32), primary_key=True)
    semester = Column(String(150), nullable=False)
    effective_date = Column(String(80), nullable=True)
    note = Column(Text, nullable=True)
    source_url = Column(Text, nullable=False)
    last_scraped_at = Column(DateTime(timezone=True), nullable=False)
    next_scrape_at = Column(DateTime(timezone=True), nullable=False)
    scrape_source = Column(String(80), nullable=False, default="firecrawl")
    scrape_status = Column(String(32), nullable=False, default="ok")
    last_error = Column(Text, nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=True)


class ClassScheduleORM(Base):
    __tablename__ = "class_schedules"

    id = Column(Integer, primary_key=True, index=True)
    class_code = Column(String(32), nullable=False, default=DEFAULT_SCHEDULE_CLASS, index=True)
    day_name = Column(String(32), nullable=False)
    day_order = Column(Integer, nullable=False)
    course_name = Column(String(200), nullable=False)
    time_slot = Column(String(32), nullable=False)
    start_period = Column(Integer, nullable=False)
    room = Column(String(50), nullable=False)
    lecturer = Column(String(200), nullable=False)
    sort_order = Column(Integer, nullable=False, default=0)
    is_active = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime(timezone=True), nullable=True)


# Resilient database state: attempts SQLAlchemy first if reachable, otherwise falls back to Supabase REST API.
_sa_engine = None
_sa_session_local = None
_sa_checked = False
_sa_available = False


def _ensure_sqlalchemy() -> bool:
    global _sa_engine, _sa_session_local, _sa_checked, _sa_available
    if _sa_checked:
        return _sa_available
    _sa_checked = True
    if not DATABASE_URL or "[project-ref]" in DATABASE_URL:
        _sa_available = False
        return False
    try:
        _sa_engine = create_engine(
            DATABASE_URL,
            pool_pre_ping=True,
            connect_args={"connect_timeout": 3},
        )
        with _sa_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        _sa_session_local = sessionmaker(autocommit=False, autoflush=False, bind=_sa_engine)
        _sa_available = True
    except Exception:
        _sa_available = False
        _sa_engine = None
        _sa_session_local = None
    return _sa_available


def _supabase_headers(prefer: Optional[str] = None) -> dict[str, str]:
    extra: dict[str, str] = {"Content-Type": "application/json"}
    if prefer:
        extra["Prefer"] = prefer
    return _supabase_auth_headers(extra)


def _rest_request(
    method: str,
    path: str,
    params: Optional[dict[str, Any]] = None,
    json_body: Optional[Any] = None,
    prefer: Optional[str] = None,
) -> Any:
    url = f"{SUPABASE_URL}/rest/v1/{path.lstrip('/')}"
    with httpx.Client(timeout=15.0) as client:
        resp = client.request(
            method=method,
            url=url,
            headers=_supabase_headers(prefer),
            params=params,
            json=json_body,
        )
    if resp.status_code >= 400:
        detail = resp.text
        try:
            err_json = resp.json()
            detail = err_json.get("message") or err_json.get("detail") or detail
        except Exception:
            pass
        raise HTTPException(status_code=resp.status_code, detail=detail)
    if not resp.text:
        return None
    return resp.json()


def now_wib() -> datetime:
    return datetime.now(WIB_TZ)


def parse_wib_datetime(value: Any) -> datetime:
    if isinstance(value, datetime):
        dt = value
    elif isinstance(value, str):
        normalized = value.strip()
        if normalized.endswith("Z"):
            normalized = normalized[:-1] + "+00:00"
        dt = datetime.fromisoformat(normalized)
    else:
        raise ValueError("Format deadline tidak valid")

    if dt.tzinfo is None:
        return dt.replace(tzinfo=WIB_TZ)
    return dt.astimezone(WIB_TZ)


def _next_sunday_18_wib(reference_dt: datetime) -> datetime:
    ref = parse_wib_datetime(reference_dt)
    days_ahead = (6 - ref.weekday()) % 7
    candidate = ref.replace(hour=18, minute=0, second=0, microsecond=0) + timedelta(days=days_ahead)
    if candidate <= ref:
        candidate += timedelta(days=7)
    return candidate


def _normalize_image_urls(raw: Any) -> list[str]:
    if isinstance(raw, list):
        return [str(u) for u in raw if isinstance(u, str) and u.strip()]
    return []


def _normalize_gdrive_link(title: str, url: str) -> tuple[str, str]:
    clean_title = (title or "").strip()
    if not clean_title:
        raise HTTPException(status_code=400, detail="Judul link Google Drive wajib diisi")
    if len(clean_title) > 150:
        raise HTTPException(status_code=400, detail="Judul link Google Drive maksimal 150 karakter")

    clean_url = (url or "").strip()
    if not clean_url:
        raise HTTPException(status_code=400, detail="Link Google Drive wajib diisi")
    if len(clean_url) > 2048:
        raise HTTPException(status_code=400, detail="Link Google Drive maksimal 2048 karakter")

    parsed = urlparse(clean_url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise HTTPException(
            status_code=400,
            detail="Format link Google Drive tidak valid (gunakan URL http:// atau https://)",
        )
    return clean_title, clean_url


def _serialize_gdrive_link_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": int(row["id"]),
        "course_id": int(row["course_id"]),
        "title": row["title"],
        "url": row["url"],
        "created_at": row.get("created_at"),
    }


def _extract_storage_object_path(public_url: str) -> Optional[str]:
    marker = f"/storage/v1/object/public/{STORAGE_BUCKET}/"
    if marker in public_url:
        return public_url.split(marker, 1)[1].split("?", 1)[0]
    return None


def _delete_storage_urls(urls: list[str]) -> None:
    if not urls or not SUPABASE_URL or not SUPABASE_KEY:
        return
    paths = [p for p in (_extract_storage_object_path(u) for u in urls) if p]
    if not paths:
        return
    headers = _supabase_auth_headers()
    try:
        with httpx.Client(timeout=15.0) as client:
            # Batch delete endpoint supported by Supabase Storage API
            client.request(
                "DELETE",
                f"{SUPABASE_URL}/storage/v1/object/{STORAGE_BUCKET}",
                headers={**headers, "Content-Type": "application/json"},
                json={"prefixes": paths},
            )
            # Also issue per-object delete as fallback
            for obj_path in paths:
                client.delete(
                    f"{SUPABASE_URL}/storage/v1/object/{STORAGE_BUCKET}/{obj_path}",
                    headers=headers,
                )
    except Exception:
        pass


class DatabaseAdapter:
    """Unified repository for courses and tasks over SQLAlchemy or Supabase REST."""

    @staticmethod
    def list_gdrive_links(course_id: Optional[int] = None) -> list[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                query = db.query(CourseGdriveLinkORM)
                if course_id is not None:
                    query = query.filter(CourseGdriveLinkORM.course_id == course_id)
                rows = query.order_by(CourseGdriveLinkORM.id.asc()).all()
                return [
                    {
                        "id": r.id,
                        "course_id": r.course_id,
                        "title": r.title,
                        "url": r.url,
                        "created_at": r.created_at.isoformat() if r.created_at else None,
                    }
                    for r in rows
                ]
            finally:
                db.close()

        params: dict[str, Any] = {"select": "id,course_id,title,url,created_at", "order": "id.asc"}
        if course_id is not None:
            params["course_id"] = f"eq.{course_id}"
        rows = _rest_request("GET", "course_gdrive_links", params=params) or []
        return [_serialize_gdrive_link_row(r) for r in rows]

    @staticmethod
    def get_gdrive_link(link_id: int) -> Optional[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                r = db.query(CourseGdriveLinkORM).filter(CourseGdriveLinkORM.id == link_id).first()
                if not r:
                    return None
                return {
                    "id": r.id,
                    "course_id": r.course_id,
                    "title": r.title,
                    "url": r.url,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                }
            finally:
                db.close()

        rows = (
            _rest_request(
                "GET",
                "course_gdrive_links",
                params={"id": f"eq.{link_id}", "select": "id,course_id,title,url,created_at"},
            )
            or []
        )
        return _serialize_gdrive_link_row(rows[0]) if rows else None

    @staticmethod
    def create_gdrive_link(course_id: int, title: str, url: str) -> dict[str, Any]:
        clean_title, clean_url = _normalize_gdrive_link(title, url)
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                row = CourseGdriveLinkORM(
                    course_id=course_id,
                    title=clean_title,
                    url=clean_url,
                    created_at=now_wib(),
                )
                db.add(row)
                db.commit()
                db.refresh(row)
                return {
                    "id": row.id,
                    "course_id": row.course_id,
                    "title": row.title,
                    "url": row.url,
                    "created_at": row.created_at.isoformat() if row.created_at else None,
                }
            finally:
                db.close()

        rows = _rest_request(
            "POST",
            "course_gdrive_links",
            json_body={"course_id": course_id, "title": clean_title, "url": clean_url},
            prefer="return=representation",
        )
        return _serialize_gdrive_link_row(rows[0])

    @staticmethod
    def update_gdrive_link(link_id: int, title: str, url: str) -> dict[str, Any]:
        clean_title, clean_url = _normalize_gdrive_link(title, url)
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                row = db.query(CourseGdriveLinkORM).filter(CourseGdriveLinkORM.id == link_id).first()
                if not row:
                    raise HTTPException(status_code=404, detail="Link Google Drive tidak ditemukan")
                row.title = clean_title
                row.url = clean_url
                db.commit()
                db.refresh(row)
                return {
                    "id": row.id,
                    "course_id": row.course_id,
                    "title": row.title,
                    "url": row.url,
                    "created_at": row.created_at.isoformat() if row.created_at else None,
                }
            finally:
                db.close()

        existing = DatabaseAdapter.get_gdrive_link(link_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Link Google Drive tidak ditemukan")
        rows = _rest_request(
            "PATCH",
            "course_gdrive_links",
            params={"id": f"eq.{link_id}"},
            json_body={"title": clean_title, "url": clean_url},
            prefer="return=representation",
        )
        return _serialize_gdrive_link_row(rows[0])

    @staticmethod
    def delete_gdrive_link(link_id: int) -> None:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                row = db.query(CourseGdriveLinkORM).filter(CourseGdriveLinkORM.id == link_id).first()
                if not row:
                    raise HTTPException(status_code=404, detail="Link Google Drive tidak ditemukan")
                db.delete(row)
                db.commit()
                return
            finally:
                db.close()

        existing = DatabaseAdapter.get_gdrive_link(link_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Link Google Drive tidak ditemukan")
        _rest_request("DELETE", "course_gdrive_links", params={"id": f"eq.{link_id}"}, prefer="return=representation")

    @staticmethod
    def list_courses() -> list[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                rows = db.query(CourseORM).order_by(CourseORM.name.asc()).all()
                link_rows = db.query(CourseGdriveLinkORM).order_by(CourseGdriveLinkORM.id.asc()).all()
                links_by_course: dict[int, list[dict[str, Any]]] = {}
                for lr in link_rows:
                    links_by_course.setdefault(lr.course_id, []).append(
                        {
                            "id": lr.id,
                            "course_id": lr.course_id,
                            "title": lr.title,
                            "url": lr.url,
                            "created_at": lr.created_at.isoformat() if lr.created_at else None,
                        }
                    )
                return [
                    {
                        "id": r.id,
                        "name": r.name,
                        "code": r.code,
                        "gdrive_links": links_by_course.get(r.id, []),
                        "created_at": r.created_at.isoformat() if r.created_at else None,
                    }
                    for r in rows
                ]
            finally:
                db.close()
        courses = _rest_request("GET", "courses", params={"select": "*", "order": "name.asc"}) or []
        links = DatabaseAdapter.list_gdrive_links()
        links_by_course: dict[int, list[dict[str, Any]]] = {}
        for link in links:
            links_by_course.setdefault(int(link["course_id"]), []).append(link)
        return [
            {
                **c,
                "gdrive_links": links_by_course.get(int(c["id"]), []),
            }
            for c in courses
        ]

    @staticmethod
    def get_course(course_id: int) -> Optional[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                r = db.query(CourseORM).filter(CourseORM.id == course_id).first()
                if not r:
                    return None
                link_rows = (
                    db.query(CourseGdriveLinkORM)
                    .filter(CourseGdriveLinkORM.course_id == course_id)
                    .order_by(CourseGdriveLinkORM.id.asc())
                    .all()
                )
                return {
                    "id": r.id,
                    "name": r.name,
                    "code": r.code,
                    "gdrive_links": [
                        {
                            "id": lr.id,
                            "course_id": lr.course_id,
                            "title": lr.title,
                            "url": lr.url,
                            "created_at": lr.created_at.isoformat() if lr.created_at else None,
                        }
                        for lr in link_rows
                    ],
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                }
            finally:
                db.close()
        rows = _rest_request("GET", "courses", params={"id": f"eq.{course_id}", "select": "*"}) or []
        if not rows:
            return None
        links = DatabaseAdapter.list_gdrive_links(course_id=course_id)
        return {**rows[0], "gdrive_links": links}

    @staticmethod
    def create_course(
        name: str,
        code: Optional[str],
        gdrive_links: Optional[list[dict[str, Any]]] = None,
    ) -> dict[str, Any]:
        clean_name = name.strip()
        clean_code = code.strip() if code and code.strip() else None
        normalized_links: list[tuple[str, str]] = []
        for item in gdrive_links or []:
            normalized_links.append(_normalize_gdrive_link(item.get("title", ""), item.get("url", "")))

        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                existing = db.query(CourseORM).filter(CourseORM.name.ilike(clean_name)).first()
                if existing:
                    raise HTTPException(status_code=400, detail="Mata kuliah dengan nama ini sudah ada")
                course = CourseORM(name=clean_name, code=clean_code, created_at=now_wib())
                db.add(course)
                db.flush()
                created_links: list[dict[str, Any]] = []
                for link_title, link_url in normalized_links:
                    link_row = CourseGdriveLinkORM(
                        course_id=course.id,
                        title=link_title,
                        url=link_url,
                        created_at=now_wib(),
                    )
                    db.add(link_row)
                    db.flush()
                    created_links.append(
                        {
                            "id": link_row.id,
                            "course_id": link_row.course_id,
                            "title": link_row.title,
                            "url": link_row.url,
                            "created_at": link_row.created_at.isoformat() if link_row.created_at else None,
                        }
                    )
                db.commit()
                db.refresh(course)
                return {
                    "id": course.id,
                    "name": course.name,
                    "code": course.code,
                    "gdrive_links": created_links,
                    "created_at": course.created_at.isoformat() if course.created_at else None,
                }
            finally:
                db.close()

        existing = _rest_request("GET", "courses", params={"name": f"ilike.{clean_name}", "select": "id"}) or []
        if existing:
            raise HTTPException(status_code=400, detail="Mata kuliah dengan nama ini sudah ada")
        rows = _rest_request(
            "POST",
            "courses",
            json_body={"name": clean_name, "code": clean_code},
            prefer="return=representation",
        )
        created_course = rows[0]
        created_links_rest: list[dict[str, Any]] = []
        for link_title, link_url in normalized_links:
            created_links_rest.append(
                DatabaseAdapter.create_gdrive_link(int(created_course["id"]), link_title, link_url)
            )
        return {**created_course, "gdrive_links": created_links_rest}

    @staticmethod
    def update_course(course_id: int, name: str, code: Optional[str]) -> dict[str, Any]:
        clean_name = name.strip()
        clean_code = code.strip() if code and code.strip() else None
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                course = db.query(CourseORM).filter(CourseORM.id == course_id).first()
                if not course:
                    raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
                dup = (
                    db.query(CourseORM)
                    .filter(CourseORM.name.ilike(clean_name), CourseORM.id != course_id)
                    .first()
                )
                if dup:
                    raise HTTPException(status_code=400, detail="Nama mata kuliah sudah digunakan")
                course.name = clean_name
                course.code = clean_code
                db.commit()
                db.refresh(course)
                link_rows = (
                    db.query(CourseGdriveLinkORM)
                    .filter(CourseGdriveLinkORM.course_id == course_id)
                    .order_by(CourseGdriveLinkORM.id.asc())
                    .all()
                )
                return {
                    "id": course.id,
                    "name": course.name,
                    "code": course.code,
                    "gdrive_links": [
                        {
                            "id": lr.id,
                            "course_id": lr.course_id,
                            "title": lr.title,
                            "url": lr.url,
                            "created_at": lr.created_at.isoformat() if lr.created_at else None,
                        }
                        for lr in link_rows
                    ],
                    "created_at": course.created_at.isoformat() if course.created_at else None,
                }
            finally:
                db.close()

        existing = DatabaseAdapter.get_course(course_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
        dup = (
            _rest_request(
                "GET",
                "courses",
                params={"name": f"ilike.{clean_name}", "id": f"neq.{course_id}", "select": "id"},
            )
            or []
        )
        if dup:
            raise HTTPException(status_code=400, detail="Nama mata kuliah sudah digunakan")
        rows = _rest_request(
            "PATCH",
            "courses",
            params={"id": f"eq.{course_id}"},
            json_body={"name": clean_name, "code": clean_code},
            prefer="return=representation",
        )
        return {**rows[0], "gdrive_links": existing.get("gdrive_links", [])}

    @staticmethod
    def delete_course(course_id: int) -> None:
        course = DatabaseAdapter.get_course(course_id)
        if not course:
            raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")

        tasks = DatabaseAdapter.list_raw_tasks(course_id=course_id)
        all_images: list[str] = []
        for task in tasks:
            all_images.extend(_normalize_image_urls(task.get("image_urls")))
        _delete_storage_urls(all_images)

        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                db.query(PjAccountORM).filter(PjAccountORM.course_id == course_id).delete()
                db.query(TaskORM).filter(TaskORM.course_id == course_id).delete()
                db.query(CourseGdriveLinkORM).filter(CourseGdriveLinkORM.course_id == course_id).delete()
                db.query(CourseORM).filter(CourseORM.id == course_id).delete()
                db.commit()
                return
            finally:
                db.close()

        if _use_pj_rpc():
            _rest_request(
                "POST",
                "rpc/pj_rpc_delete_by_course",
                json_body={"p_secret": BACKEND_RPC_SECRET, "p_course_id": course_id},
            )
        else:
            _rest_request("DELETE", "pj_accounts", params={"course_id": f"eq.{course_id}"}, prefer="return=representation")
        _rest_request("DELETE", "tasks", params={"course_id": f"eq.{course_id}"}, prefer="return=representation")
        _rest_request("DELETE", "course_gdrive_links", params={"course_id": f"eq.{course_id}"}, prefer="return=representation")
        _rest_request("DELETE", "courses", params={"id": f"eq.{course_id}"}, prefer="return=representation")

    @staticmethod
    def _serialize_pj_public(row: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": row["id"],
            "course_id": row["course_id"],
            "username": row["username"],
            "full_name": row.get("full_name"),
            "created_at": row.get("created_at"),
        }

    @staticmethod
    def list_pj_accounts() -> list[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                rows = (
                    db.query(PjAccountORM)
                    .order_by(PjAccountORM.created_at.desc(), PjAccountORM.id.desc())
                    .all()
                )
                return [
                    {
                        "id": r.id,
                        "course_id": r.course_id,
                        "username": r.username,
                        "full_name": r.full_name,
                        "created_at": r.created_at.isoformat() if r.created_at else None,
                    }
                    for r in rows
                ]
            finally:
                db.close()
        if _use_pj_rpc():
            return _rest_request("POST", "rpc/pj_rpc_list", json_body={"p_secret": BACKEND_RPC_SECRET}) or []
        return (
            _rest_request(
                "GET",
                "pj_accounts",
                params={
                    "is_active": "eq.true",
                    "select": "id,course_id,username,full_name,created_at",
                    "order": "created_at.desc,id.desc",
                },
            )
            or []
        )

    @staticmethod
    def get_pj_account(pj_id: int) -> Optional[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                r = db.query(PjAccountORM).filter(PjAccountORM.id == pj_id).first()
                if not r:
                    return None
                return {
                    "id": r.id,
                    "course_id": r.course_id,
                    "username": r.username,
                    "full_name": r.full_name,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                }
            finally:
                db.close()
        if _use_pj_rpc():
            rows = (
                _rest_request(
                    "POST",
                    "rpc/pj_rpc_get",
                    json_body={"p_secret": BACKEND_RPC_SECRET, "p_id": pj_id},
                )
                or []
            )
            return rows[0] if rows else None
        rows = (
            _rest_request(
                "GET",
                "pj_accounts",
                params={
                    "id": f"eq.{pj_id}",
                    "is_active": "eq.true",
                    "select": "id,course_id,username,full_name,created_at",
                },
            )
            or []
        )
        return rows[0] if rows else None

    @staticmethod
    def get_pj_account_by_username(username: str) -> Optional[dict[str, Any]]:
        clean = (username or "").strip().lower()
        if not clean:
            return None
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                r = db.query(PjAccountORM).filter(func.lower(PjAccountORM.username) == clean).first()
                if not r:
                    return None
                return {
                    "id": r.id,
                    "course_id": r.course_id,
                    "username": r.username,
                    "full_name": r.full_name,
                    "password_hash": r.password_hash,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                }
            finally:
                db.close()
        if _use_pj_rpc():
            rows = (
                _rest_request(
                    "POST",
                    "rpc/pj_rpc_get_by_username",
                    json_body={"p_secret": BACKEND_RPC_SECRET, "p_username": clean},
                )
                or []
            )
            return rows[0] if rows else None
        rows = (
            _rest_request(
                "GET",
                "pj_accounts",
                params={"username": f"eq.{clean}", "is_active": "eq.true", "select": "*"},
            )
            or []
        )
        return rows[0] if rows else None

    @staticmethod
    def create_pj_account(
        course_id: int,
        username: str,
        password_hash: str,
        full_name: Optional[str],
    ) -> dict[str, Any]:
        clean_full_name = full_name.strip() if full_name and full_name.strip() else None
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                existing = db.query(PjAccountORM).filter(func.lower(PjAccountORM.username) == username).first()
                if existing:
                    raise HTTPException(status_code=400, detail="Username sudah digunakan")
                pj = PjAccountORM(
                    course_id=course_id,
                    username=username,
                    full_name=clean_full_name,
                    password_hash=password_hash,
                    created_at=now_wib(),
                )
                db.add(pj)
                db.commit()
                db.refresh(pj)
                return {
                    "id": pj.id,
                    "course_id": pj.course_id,
                    "username": pj.username,
                    "full_name": pj.full_name,
                    "created_at": pj.created_at.isoformat() if pj.created_at else None,
                }
            finally:
                db.close()

        if _use_pj_rpc():
            try:
                rows = _rest_request(
                    "POST",
                    "rpc/pj_rpc_create",
                    json_body={
                        "p_secret": BACKEND_RPC_SECRET,
                        "p_course_id": course_id,
                        "p_username": username,
                        "p_password_hash": password_hash,
                        "p_full_name": clean_full_name,
                    },
                )
            except HTTPException as exc:
                msg = str(exc.detail or "").lower()
                if "duplicate" in msg or "23505" in msg or "unique" in msg:
                    raise HTTPException(status_code=400, detail="Username sudah digunakan")
                raise
            return DatabaseAdapter._serialize_pj_public(rows[0])

        existing = (
            _rest_request(
                "GET",
                "pj_accounts",
                params={"username": f"eq.{username}", "is_active": "eq.true", "select": "id"},
            )
            or []
        )
        if existing:
            raise HTTPException(status_code=400, detail="Username sudah digunakan")
        rows = _rest_request(
            "POST",
            "pj_accounts",
            json_body={
                "course_id": course_id,
                "username": username,
                "full_name": clean_full_name,
                "password_hash": password_hash,
                "is_active": True,
            },
            prefer="return=representation",
        )
        return DatabaseAdapter._serialize_pj_public(rows[0])

    @staticmethod
    def update_pj_account(
        pj_id: int,
        course_id: int,
        username: str,
        full_name: Optional[str],
        password_hash: Optional[str] = None,
    ) -> dict[str, Any]:
        clean_full_name = full_name.strip() if full_name and full_name.strip() else None
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                pj = db.query(PjAccountORM).filter(PjAccountORM.id == pj_id).first()
                if not pj:
                    raise HTTPException(status_code=404, detail="Akun PJ tidak ditemukan")
                dup = (
                    db.query(PjAccountORM)
                    .filter(func.lower(PjAccountORM.username) == username, PjAccountORM.id != pj_id)
                    .first()
                )
                if dup:
                    raise HTTPException(status_code=400, detail="Username sudah digunakan")
                pj.course_id = course_id
                pj.username = username
                pj.full_name = clean_full_name
                if password_hash:
                    pj.password_hash = password_hash
                db.commit()
                db.refresh(pj)
                return {
                    "id": pj.id,
                    "course_id": pj.course_id,
                    "username": pj.username,
                    "full_name": pj.full_name,
                    "created_at": pj.created_at.isoformat() if pj.created_at else None,
                }
            finally:
                db.close()

        if _use_pj_rpc():
            try:
                rows = (
                    _rest_request(
                        "POST",
                        "rpc/pj_rpc_update",
                        json_body={
                            "p_secret": BACKEND_RPC_SECRET,
                            "p_id": pj_id,
                            "p_course_id": course_id,
                            "p_username": username,
                            "p_full_name": clean_full_name,
                            "p_password_hash": password_hash,
                        },
                    )
                    or []
                )
            except HTTPException as exc:
                msg = str(exc.detail or "").lower()
                if "duplicate" in msg or "23505" in msg or "unique" in msg:
                    raise HTTPException(status_code=400, detail="Username sudah digunakan")
                raise
            if not rows:
                raise HTTPException(status_code=404, detail="Akun PJ tidak ditemukan")
            return DatabaseAdapter._serialize_pj_public(rows[0])

        existing = DatabaseAdapter.get_pj_account(pj_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Akun PJ tidak ditemukan")
        dup = (
            _rest_request(
                "GET",
                "pj_accounts",
                params={"username": f"eq.{username}", "id": f"neq.{pj_id}", "is_active": "eq.true", "select": "id"},
            )
            or []
        )
        if dup:
            raise HTTPException(status_code=400, detail="Username sudah digunakan")
        patch_body: dict[str, Any] = {
            "course_id": course_id,
            "username": username,
            "full_name": clean_full_name,
        }
        if password_hash:
            patch_body["password_hash"] = password_hash
        rows = _rest_request(
            "PATCH",
            "pj_accounts",
            params={"id": f"eq.{pj_id}"},
            json_body=patch_body,
            prefer="return=representation",
        )
        return DatabaseAdapter._serialize_pj_public(rows[0])

    @staticmethod
    def delete_pj_account(pj_id: int) -> None:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                pj = db.query(PjAccountORM).filter(PjAccountORM.id == pj_id).first()
                if not pj:
                    raise HTTPException(status_code=404, detail="Akun PJ tidak ditemukan")
                db.delete(pj)
                db.commit()
                return
            finally:
                db.close()
        if _use_pj_rpc():
            deleted = _rest_request(
                "POST",
                "rpc/pj_rpc_delete",
                json_body={"p_secret": BACKEND_RPC_SECRET, "p_id": pj_id},
            )
            if not deleted:
                raise HTTPException(status_code=404, detail="Akun PJ tidak ditemukan")
            return
        existing = DatabaseAdapter.get_pj_account(pj_id)
        if not existing:
            raise HTTPException(status_code=404, detail="Akun PJ tidak ditemukan")
        _rest_request("DELETE", "pj_accounts", params={"id": f"eq.{pj_id}"}, prefer="return=representation")

    @staticmethod
    def list_raw_tasks(course_id: Optional[int] = None, week: Optional[int] = None) -> list[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                query = db.query(TaskORM)
                if course_id is not None:
                    query = query.filter(TaskORM.course_id == course_id)
                if week is not None:
                    query = query.filter(TaskORM.week == week)
                rows = query.order_by(TaskORM.deadline.asc()).all()
                return [
                    {
                        "id": r.id,
                        "course_id": r.course_id,
                        "title": r.title,
                        "description": r.description,
                        "week": r.week,
                        "deadline": r.deadline.isoformat() if r.deadline else None,
                        "image_urls": _normalize_image_urls(r.image_urls),
                        "submit_via_gdrive": bool(r.submit_via_gdrive),
                        "gdrive_link_id": r.gdrive_link_id,
                        "created_at": r.created_at.isoformat() if r.created_at else None,
                    }
                    for r in rows
                ]
            finally:
                db.close()

        params: dict[str, Any] = {"select": "*", "order": "deadline.asc"}
        if course_id is not None:
            params["course_id"] = f"eq.{course_id}"
        if week is not None:
            params["week"] = f"eq.{week}"
        return _rest_request("GET", "tasks", params=params) or []

    @staticmethod
    def get_task(task_id: int) -> Optional[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                r = db.query(TaskORM).filter(TaskORM.id == task_id).first()
                if not r:
                    return None
                return {
                    "id": r.id,
                    "course_id": r.course_id,
                    "title": r.title,
                    "description": r.description,
                    "week": r.week,
                    "deadline": r.deadline.isoformat() if r.deadline else None,
                    "image_urls": _normalize_image_urls(r.image_urls),
                    "submit_via_gdrive": bool(r.submit_via_gdrive),
                    "gdrive_link_id": r.gdrive_link_id,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                }
            finally:
                db.close()
        rows = _rest_request("GET", "tasks", params={"id": f"eq.{task_id}", "select": "*"}) or []
        return rows[0] if rows else None

    @staticmethod
    def create_task(payload: dict[str, Any]) -> dict[str, Any]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                task = TaskORM(
                    course_id=payload["course_id"],
                    title=payload["title"],
                    description=payload.get("description"),
                    week=payload["week"],
                    deadline=parse_wib_datetime(payload["deadline"]),
                    image_urls=payload.get("image_urls", []),
                    submit_via_gdrive=bool(payload.get("submit_via_gdrive", False)),
                    gdrive_link_id=payload.get("gdrive_link_id"),
                    created_at=now_wib(),
                )
                db.add(task)
                db.commit()
                db.refresh(task)
                return {
                    "id": task.id,
                    "course_id": task.course_id,
                    "title": task.title,
                    "description": task.description,
                    "week": task.week,
                    "deadline": task.deadline.isoformat(),
                    "image_urls": _normalize_image_urls(task.image_urls),
                    "submit_via_gdrive": bool(task.submit_via_gdrive),
                    "gdrive_link_id": task.gdrive_link_id,
                    "created_at": task.created_at.isoformat() if task.created_at else None,
                }
            finally:
                db.close()

        rows = _rest_request("POST", "tasks", json_body=payload, prefer="return=representation")
        return rows[0]

    @staticmethod
    def update_task(task_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                task = db.query(TaskORM).filter(TaskORM.id == task_id).first()
                if not task:
                    raise HTTPException(status_code=404, detail="Tugas tidak ditemukan")
                task.course_id = payload["course_id"]
                task.title = payload["title"]
                task.description = payload.get("description")
                task.week = payload["week"]
                task.deadline = parse_wib_datetime(payload["deadline"])
                task.image_urls = payload.get("image_urls", [])
                task.submit_via_gdrive = bool(payload.get("submit_via_gdrive", False))
                task.gdrive_link_id = payload.get("gdrive_link_id")
                db.commit()
                db.refresh(task)
                return {
                    "id": task.id,
                    "course_id": task.course_id,
                    "title": task.title,
                    "description": task.description,
                    "week": task.week,
                    "deadline": task.deadline.isoformat(),
                    "image_urls": _normalize_image_urls(task.image_urls),
                    "submit_via_gdrive": bool(task.submit_via_gdrive),
                    "gdrive_link_id": task.gdrive_link_id,
                    "created_at": task.created_at.isoformat() if task.created_at else None,
                }
            finally:
                db.close()

        rows = _rest_request(
            "PATCH",
            "tasks",
            params={"id": f"eq.{task_id}"},
            json_body=payload,
            prefer="return=representation",
        )
        return rows[0]

    @staticmethod
    def delete_task(task_id: int) -> None:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                db.query(TaskORM).filter(TaskORM.id == task_id).delete()
                db.commit()
                return
            finally:
                db.close()
        _rest_request("DELETE", "tasks", params={"id": f"eq.{task_id}"}, prefer="return=representation")

    @staticmethod
    def get_schedule(class_code: str = DEFAULT_SCHEDULE_CLASS) -> dict[str, Any]:
        clean_code = (class_code or DEFAULT_SCHEDULE_CLASS).strip().upper()
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                meta = db.query(ScheduleMetadataORM).filter(ScheduleMetadataORM.class_code == clean_code).first()
                rows = (
                    db.query(ClassScheduleORM)
                    .filter(ClassScheduleORM.class_code == clean_code, ClassScheduleORM.is_active.is_(True))
                    .order_by(ClassScheduleORM.day_order.asc(), ClassScheduleORM.start_period.asc(), ClassScheduleORM.sort_order.asc())
                    .all()
                )
                meta_dict = (
                    {
                        "class_code": meta.class_code,
                        "semester": meta.semester,
                        "effective_date": meta.effective_date,
                        "note": meta.note,
                        "source_url": meta.source_url,
                        "last_scraped_at": meta.last_scraped_at.isoformat() if meta.last_scraped_at else None,
                        "next_scrape_at": meta.next_scrape_at.isoformat() if meta.next_scrape_at else None,
                        "scrape_source": meta.scrape_source,
                        "scrape_status": meta.scrape_status,
                        "last_error": meta.last_error,
                    }
                    if meta
                    else None
                )
                items = [
                    {
                        "id": r.id,
                        "class_code": r.class_code,
                        "day_name": r.day_name,
                        "day_order": r.day_order,
                        "course_name": r.course_name,
                        "time_slot": r.time_slot,
                        "start_period": r.start_period,
                        "room": r.room,
                        "lecturer": r.lecturer,
                        "sort_order": r.sort_order,
                    }
                    for r in rows
                ]
                return {"meta": meta_dict, "items": items}
            finally:
                db.close()

        meta_rows = (
            _rest_request(
                "GET",
                "schedule_metadata",
                params={"class_code": f"eq.{clean_code}", "select": "*"},
            )
            or []
        )
        item_rows = (
            _rest_request(
                "GET",
                "class_schedules",
                params={
                    "class_code": f"eq.{clean_code}",
                    "is_active": "eq.true",
                    "select": "id,class_code,day_name,day_order,course_name,time_slot,start_period,room,lecturer,sort_order",
                    "order": "day_order.asc,start_period.asc,sort_order.asc",
                },
            )
            or []
        )
        return {
            "meta": meta_rows[0] if meta_rows else None,
            "items": item_rows,
        }

    @staticmethod
    def replace_schedule(
        class_code: str,
        semester: str,
        effective_date: Optional[str],
        note: Optional[str],
        source_url: str,
        scrape_source: str,
        scraped_at: datetime,
        next_scrape_at: datetime,
        items: list[dict[str, Any]],
    ) -> int:
        clean_code = (class_code or DEFAULT_SCHEDULE_CLASS).strip().upper()
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                meta = db.query(ScheduleMetadataORM).filter(ScheduleMetadataORM.class_code == clean_code).first()
                if meta:
                    meta.semester = semester
                    meta.effective_date = effective_date
                    meta.note = note
                    meta.source_url = source_url
                    meta.last_scraped_at = scraped_at
                    meta.next_scrape_at = next_scrape_at
                    meta.scrape_source = scrape_source
                    meta.scrape_status = "ok"
                    meta.last_error = None
                    meta.updated_at = now_wib()
                else:
                    db.add(
                        ScheduleMetadataORM(
                            class_code=clean_code,
                            semester=semester,
                            effective_date=effective_date,
                            note=note,
                            source_url=source_url,
                            last_scraped_at=scraped_at,
                            next_scrape_at=next_scrape_at,
                            scrape_source=scrape_source,
                            scrape_status="ok",
                            last_error=None,
                            updated_at=now_wib(),
                        )
                    )
                db.query(ClassScheduleORM).filter(
                    ClassScheduleORM.class_code == clean_code,
                    ClassScheduleORM.is_active.is_(True),
                ).update({"is_active": False, "updated_at": now_wib()})
                for idx, item in enumerate(items):
                    db.add(
                        ClassScheduleORM(
                            class_code=clean_code,
                            day_name=item["day_name"],
                            day_order=item["day_order"],
                            course_name=item["course_name"],
                            time_slot=item["time_slot"],
                            start_period=item["start_period"],
                            room=item["room"],
                            lecturer=item["lecturer"],
                            sort_order=item.get("sort_order", idx),
                            is_active=True,
                            updated_at=now_wib(),
                        )
                    )
                db.commit()
                return len(items)
            finally:
                db.close()

        if BACKEND_RPC_SECRET:
            count = _rest_request(
                "POST",
                "rpc/schedule_rpc_replace",
                json_body={
                    "p_secret": BACKEND_RPC_SECRET,
                    "p_class_code": clean_code,
                    "p_semester": semester,
                    "p_effective_date": effective_date,
                    "p_note": note,
                    "p_source_url": source_url,
                    "p_scrape_source": scrape_source,
                    "p_scraped_at": scraped_at.isoformat(),
                    "p_next_scrape_at": next_scrape_at.isoformat(),
                    "p_items": items,
                },
            )
            return int(count or len(items))

        _rest_request(
            "POST",
            "schedule_metadata",
            json_body={
                "class_code": clean_code,
                "semester": semester,
                "effective_date": effective_date,
                "note": note,
                "source_url": source_url,
                "last_scraped_at": scraped_at.isoformat(),
                "next_scrape_at": next_scrape_at.isoformat(),
                "scrape_source": scrape_source,
                "scrape_status": "ok",
                "last_error": None,
            },
            prefer="resolution=merge-duplicates,return=representation",
        )
        _rest_request(
            "PATCH",
            "class_schedules",
            params={"class_code": f"eq.{clean_code}", "is_active": "eq.true"},
            json_body={"is_active": False},
        )
        if items:
            _rest_request(
                "POST",
                "class_schedules",
                json_body=[
                    {
                        "class_code": clean_code,
                        "day_name": item["day_name"],
                        "day_order": item["day_order"],
                        "course_name": item["course_name"],
                        "time_slot": item["time_slot"],
                        "start_period": item["start_period"],
                        "room": item["room"],
                        "lecturer": item["lecturer"],
                        "sort_order": item.get("sort_order", idx),
                        "is_active": True,
                    }
                    for idx, item in enumerate(items)
                ],
                prefer="return=representation",
            )
        return len(items)

    @staticmethod
    def record_schedule_error(class_code: str, error_message: str) -> None:
        clean_code = (class_code or DEFAULT_SCHEDULE_CLASS).strip().upper()
        truncated = (error_message or "Gagal menyinkronkan jadwal")[:500]
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                meta = db.query(ScheduleMetadataORM).filter(ScheduleMetadataORM.class_code == clean_code).first()
                if meta:
                    meta.scrape_status = "error"
                    meta.last_error = truncated
                    meta.updated_at = now_wib()
                    db.commit()
                return
            finally:
                db.close()
        if BACKEND_RPC_SECRET:
            _rest_request(
                "POST",
                "rpc/schedule_rpc_record_error",
                json_body={
                    "p_secret": BACKEND_RPC_SECRET,
                    "p_class_code": clean_code,
                    "p_error": truncated,
                },
            )
            return
        _rest_request(
            "PATCH",
            "schedule_metadata",
            params={"class_code": f"eq.{clean_code}"},
            json_body={"scrape_status": "error", "last_error": truncated},
        )


def enrich_task(task: dict[str, Any], courses_by_id: dict[int, dict[str, Any]], current_wib: datetime) -> dict[str, Any]:
    deadline_wib = parse_wib_datetime(task["deadline"])
    remaining_seconds = int((deadline_wib - current_wib).total_seconds())
    is_active = deadline_wib >= current_wib
    course = courses_by_id.get(task["course_id"], {})
    submit_via_gdrive = bool(task.get("submit_via_gdrive"))
    raw_gdrive_link_id = task.get("gdrive_link_id") if submit_via_gdrive else None
    gdrive_link_id = int(raw_gdrive_link_id) if raw_gdrive_link_id is not None else None
    matched_link = None
    if submit_via_gdrive and gdrive_link_id is not None:
        for link in course.get("gdrive_links") or []:
            if int(link["id"]) == gdrive_link_id:
                matched_link = {
                    "id": int(link["id"]),
                    "course_id": int(link["course_id"]),
                    "title": link["title"],
                    "url": link["url"],
                }
                break
    return {
        "id": task["id"],
        "course_id": task["course_id"],
        "course_name": course.get("name", "Mata Kuliah"),
        "course_code": course.get("code"),
        "title": task["title"],
        "description": task.get("description"),
        "week": task["week"],
        "deadline": deadline_wib.isoformat(),
        "image_urls": _normalize_image_urls(task.get("image_urls")),
        "submit_via_gdrive": submit_via_gdrive,
        "gdrive_link_id": gdrive_link_id,
        "gdrive_link": matched_link,
        "created_at": task.get("created_at"),
        "status": "active" if is_active else "expired",
        "remaining_seconds": remaining_seconds,
        "is_urgent": is_active and remaining_seconds < 86400,
        "is_critical": is_active and remaining_seconds < 10800,
    }


def enrich_gdrive_link(link: dict[str, Any], courses_by_id: dict[int, dict[str, Any]]) -> dict[str, Any]:
    cid = int(link["course_id"])
    course = courses_by_id.get(cid, {})
    return {
        "id": int(link["id"]),
        "course_id": cid,
        "course_name": course.get("name", "Mata Kuliah"),
        "course_code": course.get("code"),
        "title": link["title"],
        "url": link["url"],
        "created_at": link.get("created_at"),
    }


def _resolve_task_gdrive_fields(
    course: dict[str, Any],
    submit_via_gdrive: bool,
    gdrive_link_id: Optional[int],
) -> tuple[bool, Optional[int]]:
    if not submit_via_gdrive:
        return False, None

    links = course.get("gdrive_links") or []
    if not links:
        raise HTTPException(
            status_code=400,
            detail="Mata kuliah ini belum memiliki link Google Drive. Tambahkan link terlebih dahulu pada pengelolaan mata kuliah.",
        )

    if gdrive_link_id is None:
        if len(links) == 1:
            return True, int(links[0]["id"])
        raise HTTPException(
            status_code=400,
            detail="Mata kuliah ini memiliki beberapa link Google Drive. Pilih link pengumpulan yang sesuai.",
        )

    target_id = int(gdrive_link_id)
    if not any(int(item["id"]) == target_id for item in links):
        raise HTTPException(
            status_code=400,
            detail="Link Google Drive tidak ditemukan pada mata kuliah yang dipilih.",
        )
    return True, target_id


def enrich_pj_account(pj: dict[str, Any], courses_by_id: dict[int, dict[str, Any]]) -> dict[str, Any]:
    course = courses_by_id.get(pj["course_id"], {})
    return {
        "id": pj["id"],
        "course_id": pj["course_id"],
        "course_name": course.get("name", "Mata Kuliah"),
        "username": pj["username"],
        "full_name": pj.get("full_name"),
        "created_at": pj.get("created_at"),
    }


def get_current_user(authorization: Optional[str] = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token autentikasi diperlukan",
        )
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Sesi login telah berakhir")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token tidak valid")

    role = str(payload.get("role", "admin"))
    if role == "superadmin":
        return {
            "username": str(payload.get("sub", SUPERADMIN_USERNAME or "superadmin")),
            "role": "superadmin",
            "pj_id": None,
            "course_id": None,
            "course_name": None,
            "full_name": "Superadmin",
        }

    if role == "admin":
        return {
            "username": str(payload.get("sub", ADMIN_USERNAME)),
            "role": "admin",
            "pj_id": None,
            "course_id": None,
            "course_name": None,
            "full_name": "Admin",
        }

    if role == "pj":
        pj_id_raw = payload.get("pj_id")
        try:
            pj_id = int(pj_id_raw)
        except Exception:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token PJ tidak valid")

        pj = DatabaseAdapter.get_pj_account(pj_id)
        if not pj:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Akun PJ tidak lagi aktif atau telah dihapus",
            )
        course = DatabaseAdapter.get_course(int(pj["course_id"]))
        if not course:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Mata kuliah untuk akun PJ tidak ditemukan",
            )
        return {
            "username": pj["username"],
            "role": "pj",
            "pj_id": pj["id"],
            "course_id": int(pj["course_id"]),
            "course_name": course["name"],
            "full_name": pj.get("full_name"),
        }

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Peran autentikasi tidak valid")


def require_admin(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if user.get("role") not in ("admin", "superadmin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak: fitur ini khusus Admin",
        )
    return user


def require_task_manager(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if user.get("role") not in ("admin", "superadmin", "pj"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak untuk peran ini",
        )
    return user


class LoginRequest(BaseModel):
    username: str
    password: str


class GdriveLinkPayload(BaseModel):
    title: str = Field(..., min_length=1, max_length=150)
    url: str = Field(..., min_length=1, max_length=2048)


class CoursePayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    code: Optional[str] = Field(default=None, max_length=50)
    gdrive_links: Optional[list[GdriveLinkPayload]] = None


class TaskPayload(BaseModel):
    course_id: int
    title: str = Field(..., min_length=1, max_length=255)
    week: int = Field(..., ge=1, le=16)
    deadline: str
    description: Optional[str] = None
    image_urls: list[str] = Field(default_factory=list)
    submit_via_gdrive: bool = False
    gdrive_link_id: Optional[int] = None


class PjCreatePayload(BaseModel):
    course_id: int
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6, max_length=128)
    full_name: Optional[str] = Field(default=None, max_length=150)


class PjUpdatePayload(BaseModel):
    course_id: int
    username: str = Field(..., min_length=3, max_length=50)
    full_name: Optional[str] = Field(default=None, max_length=150)
    password: Optional[str] = Field(default=None, max_length=128)


app = FastAPI(title="KelolaKuliah API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_no_cache_headers(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    return response

router = APIRouter()


@router.get("/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "timezone": "Asia/Jakarta",
        "server_time_wib": now_wib().isoformat(),
    }


@router.post("/auth/login")
def login(body: LoginRequest) -> dict[str, Any]:
    clean_username = body.username.strip()
    now_utc = datetime.now(timezone.utc)

    if (
        SUPERADMIN_USERNAME
        and SUPERADMIN_PASSWORD
        and hmac.compare_digest(clean_username, SUPERADMIN_USERNAME)
        and hmac.compare_digest(body.password, SUPERADMIN_PASSWORD)
    ):
        token = jwt.encode(
            {
                "sub": clean_username,
                "role": "superadmin",
                "iat": now_utc,
                "exp": now_utc + timedelta(hours=JWT_EXPIRE_HOURS),
            },
            JWT_SECRET_KEY,
            algorithm=JWT_ALGORITHM,
        )
        return {
            "access_token": token,
            "token_type": "bearer",
            "username": clean_username,
            "role": "superadmin",
            "pj_id": None,
            "course_id": None,
            "course_name": None,
            "full_name": "Superadmin",
            "expires_in_hours": JWT_EXPIRE_HOURS,
        }

    if hmac.compare_digest(clean_username, ADMIN_USERNAME) and hmac.compare_digest(body.password, ADMIN_PASSWORD):
        token = jwt.encode(
            {
                "sub": clean_username,
                "role": "admin",
                "iat": now_utc,
                "exp": now_utc + timedelta(hours=JWT_EXPIRE_HOURS),
            },
            JWT_SECRET_KEY,
            algorithm=JWT_ALGORITHM,
        )
        return {
            "access_token": token,
            "token_type": "bearer",
            "username": clean_username,
            "role": "admin",
            "pj_id": None,
            "course_id": None,
            "course_name": None,
            "full_name": "Admin",
            "expires_in_hours": JWT_EXPIRE_HOURS,
        }

    pj = DatabaseAdapter.get_pj_account_by_username(clean_username.lower())
    if pj and _verify_password(body.password, pj.get("password_hash", "")):
        course = DatabaseAdapter.get_course(int(pj["course_id"]))
        if not course:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Mata kuliah untuk akun PJ tidak ditemukan",
            )
        token = jwt.encode(
            {
                "sub": pj["username"],
                "role": "pj",
                "pj_id": pj["id"],
                "course_id": int(pj["course_id"]),
                "iat": now_utc,
                "exp": now_utc + timedelta(hours=JWT_EXPIRE_HOURS),
            },
            JWT_SECRET_KEY,
            algorithm=JWT_ALGORITHM,
        )
        return {
            "access_token": token,
            "token_type": "bearer",
            "username": pj["username"],
            "role": "pj",
            "pj_id": pj["id"],
            "course_id": int(pj["course_id"]),
            "course_name": course["name"],
            "full_name": pj.get("full_name"),
            "expires_in_hours": JWT_EXPIRE_HOURS,
        }

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Username atau password salah")


@router.get("/auth/verify")
def verify_auth(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return {"authenticated": True, **user}


@router.get("/courses")
def list_courses() -> list[dict[str, Any]]:
    return DatabaseAdapter.list_courses()


@router.post("/courses", status_code=status.HTTP_201_CREATED)
def create_course(body: CoursePayload, _: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    links_payload = [item.model_dump() for item in body.gdrive_links] if body.gdrive_links else None
    return DatabaseAdapter.create_course(body.name, body.code, gdrive_links=links_payload)


@router.put("/courses/{course_id}")
def update_course(course_id: int, body: CoursePayload, _: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    return DatabaseAdapter.update_course(course_id, body.name, body.code)


@router.delete("/courses/{course_id}")
def delete_course(course_id: int, _: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    DatabaseAdapter.delete_course(course_id)
    return {"deleted": True, "id": course_id}


def _assert_can_manage_course_gdrive(user: dict[str, Any], course_id: int) -> None:
    if user.get("role") == "pj" and int(course_id) != int(user.get("course_id") or -1):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Akun PJ hanya dapat mengelola link Google Drive untuk mata kuliah {user.get('course_name')}",
        )


@router.get("/gdrive-links")
def list_gdrive_links(course_id: Optional[int] = Query(default=None)) -> list[dict[str, Any]]:
    courses = DatabaseAdapter.list_courses()
    courses_by_id = {int(c["id"]): c for c in courses}
    links = DatabaseAdapter.list_gdrive_links(course_id=course_id)
    enriched = [enrich_gdrive_link(link, courses_by_id) for link in links]
    enriched.sort(key=lambda item: (item["course_name"].lower(), int(item["id"])))
    return enriched


@router.get("/courses/{course_id}/gdrive-links")
def list_course_gdrive_links(course_id: int) -> list[dict[str, Any]]:
    course = DatabaseAdapter.get_course(course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
    courses_by_id = {int(course["id"]): course}
    return [enrich_gdrive_link(link, courses_by_id) for link in course.get("gdrive_links") or []]


@router.post("/courses/{course_id}/gdrive-links", status_code=status.HTTP_201_CREATED)
def create_course_gdrive_link(
    course_id: int,
    body: GdriveLinkPayload,
    user: dict[str, Any] = Depends(require_task_manager),
) -> dict[str, Any]:
    _assert_can_manage_course_gdrive(user, course_id)
    course = DatabaseAdapter.get_course(course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
    created = DatabaseAdapter.create_gdrive_link(course_id, body.title, body.url)
    return enrich_gdrive_link(created, {int(course["id"]): course})


@router.put("/courses/{course_id}/gdrive-links/{link_id}")
def update_course_gdrive_link(
    course_id: int,
    link_id: int,
    body: GdriveLinkPayload,
    user: dict[str, Any] = Depends(require_task_manager),
) -> dict[str, Any]:
    _assert_can_manage_course_gdrive(user, course_id)
    course = DatabaseAdapter.get_course(course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
    existing = DatabaseAdapter.get_gdrive_link(link_id)
    if not existing or int(existing["course_id"]) != course_id:
        raise HTTPException(status_code=404, detail="Link Google Drive tidak ditemukan")
    updated = DatabaseAdapter.update_gdrive_link(link_id, body.title, body.url)
    return enrich_gdrive_link(updated, {int(course["id"]): course})


@router.delete("/courses/{course_id}/gdrive-links/{link_id}")
def delete_course_gdrive_link(
    course_id: int,
    link_id: int,
    user: dict[str, Any] = Depends(require_task_manager),
) -> dict[str, Any]:
    _assert_can_manage_course_gdrive(user, course_id)
    course = DatabaseAdapter.get_course(course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
    existing = DatabaseAdapter.get_gdrive_link(link_id)
    if not existing or int(existing["course_id"]) != course_id:
        raise HTTPException(status_code=404, detail="Link Google Drive tidak ditemukan")
    DatabaseAdapter.delete_gdrive_link(link_id)
    return {"deleted": True, "id": link_id, "course_id": course_id}


@router.get("/pj-accounts")
def list_pj_accounts(_: dict[str, Any] = Depends(require_admin)) -> list[dict[str, Any]]:
    courses = DatabaseAdapter.list_courses()
    courses_by_id = {c["id"]: c for c in courses}
    rows = DatabaseAdapter.list_pj_accounts()
    return [enrich_pj_account(row, courses_by_id) for row in rows]


@router.post("/pj-accounts", status_code=status.HTTP_201_CREATED)
def create_pj_account(body: PjCreatePayload, _: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    course = DatabaseAdapter.get_course(body.course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
    normalized_username = _normalize_pj_username(body.username)
    password_hash = _hash_password(body.password)
    created = DatabaseAdapter.create_pj_account(
        course_id=body.course_id,
        username=normalized_username,
        password_hash=password_hash,
        full_name=body.full_name,
    )
    return enrich_pj_account(created, {course["id"]: course})


@router.put("/pj-accounts/{pj_id}")
def update_pj_account(pj_id: int, body: PjUpdatePayload, _: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    course = DatabaseAdapter.get_course(body.course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
    normalized_username = _normalize_pj_username(body.username)
    password_hash: Optional[str] = None
    if body.password is not None and body.password != "":
        if len(body.password) < 6:
            raise HTTPException(status_code=400, detail="Password baru minimal 6 karakter")
        password_hash = _hash_password(body.password)
    updated = DatabaseAdapter.update_pj_account(
        pj_id=pj_id,
        course_id=body.course_id,
        username=normalized_username,
        full_name=body.full_name,
        password_hash=password_hash,
    )
    return enrich_pj_account(updated, {course["id"]: course})


@router.delete("/pj-accounts/{pj_id}")
def delete_pj_account(pj_id: int, _: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    DatabaseAdapter.delete_pj_account(pj_id)
    return {"deleted": True, "id": pj_id}


@router.get("/tasks")
def list_tasks(
    course_id: Optional[int] = Query(default=None),
    week: Optional[int] = Query(default=None, ge=1, le=16),
) -> list[dict[str, Any]]:
    courses = DatabaseAdapter.list_courses()
    courses_by_id = {c["id"]: c for c in courses}
    raw_tasks = DatabaseAdapter.list_raw_tasks(course_id=course_id, week=week)
    current_wib = now_wib()

    enriched = [enrich_task(t, courses_by_id, current_wib) for t in raw_tasks]
    active_tasks = sorted([t for t in enriched if t["status"] == "active"], key=lambda x: x["deadline"])
    expired_tasks = sorted([t for t in enriched if t["status"] == "expired"], key=lambda x: x["deadline"], reverse=True)
    return active_tasks + expired_tasks


@router.post("/tasks", status_code=status.HTTP_201_CREATED)
def create_task(body: TaskPayload, user: dict[str, Any] = Depends(require_task_manager)) -> dict[str, Any]:
    if user.get("role") == "pj" and body.course_id != user.get("course_id"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Akun PJ hanya dapat menambahkan tugas untuk mata kuliah {user.get('course_name')}",
        )
    course = DatabaseAdapter.get_course(body.course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
    try:
        deadline_wib = parse_wib_datetime(body.deadline)
    except ValueError:
        raise HTTPException(status_code=400, detail="Format tanggal deadline tidak valid")

    submit_via_gdrive, gdrive_link_id = _resolve_task_gdrive_fields(
        course, body.submit_via_gdrive, body.gdrive_link_id
    )

    created = DatabaseAdapter.create_task(
        {
            "course_id": body.course_id,
            "title": body.title.strip(),
            "description": body.description.strip() if body.description and body.description.strip() else None,
            "week": body.week,
            "deadline": deadline_wib.isoformat(),
            "image_urls": _normalize_image_urls(body.image_urls),
            "submit_via_gdrive": submit_via_gdrive,
            "gdrive_link_id": gdrive_link_id,
        }
    )
    return enrich_task(created, {course["id"]: course}, now_wib())


@router.put("/tasks/{task_id}")
def update_task(task_id: int, body: TaskPayload, user: dict[str, Any] = Depends(require_task_manager)) -> dict[str, Any]:
    existing = DatabaseAdapter.get_task(task_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Tugas tidak ditemukan")
    if user.get("role") == "pj" and (
        existing["course_id"] != user.get("course_id") or body.course_id != user.get("course_id")
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Akun PJ hanya dapat mengubah tugas untuk mata kuliah {user.get('course_name')}",
        )
    course = DatabaseAdapter.get_course(body.course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Mata kuliah tidak ditemukan")
    try:
        deadline_wib = parse_wib_datetime(body.deadline)
    except ValueError:
        raise HTTPException(status_code=400, detail="Format tanggal deadline tidak valid")

    submit_via_gdrive, gdrive_link_id = _resolve_task_gdrive_fields(
        course, body.submit_via_gdrive, body.gdrive_link_id
    )

    old_urls = set(_normalize_image_urls(existing.get("image_urls")))
    new_urls = _normalize_image_urls(body.image_urls)
    removed_urls = list(old_urls - set(new_urls))
    _delete_storage_urls(removed_urls)

    updated = DatabaseAdapter.update_task(
        task_id,
        {
            "course_id": body.course_id,
            "title": body.title.strip(),
            "description": body.description.strip() if body.description and body.description.strip() else None,
            "week": body.week,
            "deadline": deadline_wib.isoformat(),
            "image_urls": new_urls,
            "submit_via_gdrive": submit_via_gdrive,
            "gdrive_link_id": gdrive_link_id,
        },
    )
    return enrich_task(updated, {course["id"]: course}, now_wib())


@router.delete("/tasks/{task_id}")
def delete_task(task_id: int, user: dict[str, Any] = Depends(require_task_manager)) -> dict[str, Any]:
    existing = DatabaseAdapter.get_task(task_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Tugas tidak ditemukan")
    if user.get("role") == "pj" and existing["course_id"] != user.get("course_id"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Akun PJ hanya dapat menghapus tugas untuk mata kuliah {user.get('course_name')}",
        )
    _delete_storage_urls(_normalize_image_urls(existing.get("image_urls")))
    DatabaseAdapter.delete_task(task_id)
    return {"deleted": True, "id": task_id}


async def _upload_single_file(upload: UploadFile) -> str:
    content_type = (upload.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=400, detail="Format file harus JPG, PNG, atau WEBP")

    data = await upload.read()
    if not data:
        raise HTTPException(status_code=400, detail="File kosong tidak dapat diunggah")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Ukuran file melebihi batas maksimal 5 MB")

    ext = ALLOWED_IMAGE_TYPES[content_type]
    safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "-", os.path.splitext(upload.filename or "image")[0])[:40] or "image"
    object_path = f"tasks/{datetime.now(WIB_TZ).strftime('%Y%m%d')}/{uuid.uuid4().hex[:10]}-{safe_stem}.{ext}"

    upload_url = f"{SUPABASE_URL}/storage/v1/object/{STORAGE_BUCKET}/{object_path}"
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(
            upload_url,
            headers=_supabase_auth_headers(
                {
                    "Content-Type": content_type,
                    "x-upsert": "true",
                }
            ),
            content=data,
        )

    if resp.status_code >= 400:
        raise HTTPException(status_code=500, detail=f"Gagal mengunggah gambar ke Storage: {resp.text}")

    return f"{SUPABASE_URL}/storage/v1/object/public/{STORAGE_BUCKET}/{object_path}"


@router.post("/upload")
async def upload_images(
    file: Optional[UploadFile] = File(default=None),
    files: Optional[list[UploadFile]] = File(default=None),
    _: dict[str, Any] = Depends(require_task_manager),
) -> dict[str, Any]:
    incoming: list[UploadFile] = []
    if file is not None:
        incoming.append(file)
    if files:
        incoming.extend(files)
    if not incoming:
        raise HTTPException(status_code=400, detail="Tidak ada file gambar yang dikirim")

    uploaded_urls: list[str] = []
    for item in incoming:
        uploaded_urls.append(await _upload_single_file(item))

    return {"url": uploaded_urls[0], "urls": uploaded_urls}


DAY_ORDER_MAP = {
    "senin": (1, "Senin"),
    "selasa": (2, "Selasa"),
    "rabu": (3, "Rabu"),
    "kamis": (4, "Kamis"),
    "jumat": (5, "Jum'at"),
    "jum'at": (5, "Jum'at"),
    "sabtu": (6, "Sabtu"),
    "minggu": (7, "Minggu"),
}


def _normalize_day(raw_day: str) -> tuple[int, str]:
    cleaned = re.sub(r"\s+", " ", (raw_day or "").strip())
    key = cleaned.lower().replace("’", "'")
    if key in DAY_ORDER_MAP:
        return DAY_ORDER_MAP[key]
    return (99, cleaned or "-")


def _parse_time_slot_info(time_slot: str) -> dict[str, Any]:
    nums = [int(n) for n in re.findall(r"\d+", time_slot or "") if 1 <= int(n) <= 14]
    if not nums:
        return {"start_period": 99, "end_period": 99, "start_time": None, "end_time": None, "time_range": None}
    start_p = min(nums)
    end_p = max(nums)
    start_total_min = 7 * 60 + 30 + (start_p - 1) * 60
    end_total_min = 7 * 60 + 30 + end_p * 60
    start_time = f"{start_total_min // 60:02d}:{start_total_min % 60:02d}"
    end_time = f"{end_total_min // 60:02d}:{end_total_min % 60:02d}"
    return {
        "start_period": start_p,
        "end_period": end_p,
        "start_time": start_time,
        "end_time": end_time,
        "time_range": f"{start_time} - {end_time} WIB",
    }


def _enrich_schedule_item(row: dict[str, Any]) -> dict[str, Any]:
    slot_info = _parse_time_slot_info(row.get("time_slot", ""))
    return {
        "id": row.get("id"),
        "class_code": row.get("class_code", DEFAULT_SCHEDULE_CLASS),
        "day_name": row.get("day_name", ""),
        "day_order": row.get("day_order", 99),
        "course_name": row.get("course_name", ""),
        "time_slot": row.get("time_slot", ""),
        "start_period": row.get("start_period", slot_info["start_period"]),
        "start_time": slot_info["start_time"],
        "end_time": slot_info["end_time"],
        "time_range": slot_info["time_range"],
        "room": row.get("room", ""),
        "lecturer": row.get("lecturer", ""),
        "sort_order": row.get("sort_order", 0),
    }


class _BaakTableParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._in_tr = False
        self._in_cell = False
        self._cell_buf: list[str] = []
        self._row: list[str] = []
        self.rows: list[list[str]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        if t == "tr":
            self._in_tr = True
            self._row = []
        elif t in ("td", "th") and self._in_tr:
            self._in_cell = True
            self._cell_buf = []

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in ("td", "th") and self._in_cell:
            self._in_cell = False
            text_val = re.sub(r"\s+", " ", html_lib.unescape("".join(self._cell_buf))).strip()
            self._row.append(text_val)
        elif t == "tr" and self._in_tr:
            self._in_tr = False
            if self._row:
                self.rows.append(self._row)

    def handle_data(self, data: str) -> None:
        if self._in_cell:
            self._cell_buf.append(data)


def _dedupe_and_normalize_schedule_rows(raw_rows: list[dict[str, Any]], target_class: str) -> list[dict[str, Any]]:
    seen: set[tuple[str, str, str, str, str, str]] = set()
    normalized: list[dict[str, Any]] = []
    for raw in raw_rows:
        cls = (raw.get("class_code") or target_class).strip().upper()
        if target_class and cls != target_class.upper():
            continue
        day_order, day_name = _normalize_day(raw.get("day_name", ""))
        course_name = re.sub(r"\s+", " ", str(raw.get("course_name", ""))).strip()
        course_name = course_name.replace(r"\*", "*")
        time_slot = re.sub(r"\s+", "", str(raw.get("time_slot", ""))).strip()
        room = re.sub(r"\s+", " ", str(raw.get("room", ""))).strip()
        lecturer = re.sub(r"\s+", " ", str(raw.get("lecturer", ""))).strip()
        if not course_name or not time_slot:
            continue
        dedupe_key = (cls, day_name, course_name, time_slot, room, lecturer)
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        slot_info = _parse_time_slot_info(time_slot)
        normalized.append(
            {
                "class_code": cls,
                "day_name": day_name,
                "day_order": day_order,
                "course_name": course_name,
                "time_slot": time_slot,
                "start_period": slot_info["start_period"],
                "room": room,
                "lecturer": lecturer,
                "sort_order": len(normalized),
            }
        )
    normalized.sort(key=lambda x: (x["day_order"], x["start_period"], x["sort_order"]))
    for idx, item in enumerate(normalized):
        item["sort_order"] = idx
    return normalized


def parse_baak_schedule(
    html_content: Optional[str] = None,
    markdown_content: Optional[str] = None,
    target_class: str = DEFAULT_SCHEDULE_CLASS,
) -> dict[str, Any]:
    raw_rows: list[dict[str, Any]] = []
    semester = "Jadwal Perkuliahan"
    effective_date: Optional[str] = None
    note: Optional[str] = None

    text_source = markdown_content or ""
    if html_content:
        parser = _BaakTableParser()
        parser.feed(html_content)
        for row in parser.rows:
            if len(row) == 6 and row[0].upper() != "KELAS":
                raw_rows.append(
                    {
                        "class_code": row[0],
                        "day_name": row[1],
                        "course_name": row[2],
                        "time_slot": row[3],
                        "room": row[4],
                        "lecturer": row[5],
                    }
                )
        sem_match = re.search(r"<h[35][^>]*>\s*(Jadwal Perkuliahan[^<]+)", html_content, re.IGNORECASE)
        if sem_match:
            semester = re.sub(r"\s+", " ", html_lib.unescape(sem_match.group(1))).strip()
        eff_match = re.search(r"Berlaku Mulai\s*:\s*([^<\n]+)", html_content, re.IGNORECASE)
        if eff_match:
            effective_date = re.sub(r"\s+", " ", html_lib.unescape(eff_match.group(1))).strip()
        note_match = re.search(r"<p[^>]*>\s*(Tatap Muka[^<]+)</p>", html_content, re.IGNORECASE)
        if note_match:
            note = re.sub(r"\s+", " ", html_lib.unescape(note_match.group(1))).strip()

    if not raw_rows and text_source:
        for line in text_source.splitlines():
            stripped = line.strip()
            if not stripped.startswith("|") or stripped.startswith("| ---"):
                continue
            cells = [c.strip() for c in stripped.strip("|").split("|")]
            if len(cells) == 6 and cells[0].upper() != "KELAS":
                raw_rows.append(
                    {
                        "class_code": cells[0],
                        "day_name": cells[1],
                        "course_name": cells[2],
                        "time_slot": cells[3],
                        "room": cells[4],
                        "lecturer": cells[5],
                    }
                )

    if text_source:
        if semester == "Jadwal Perkuliahan":
            sem_md = re.search(r"#{2,6}\s*(Jadwal Perkuliahan[^\n]+)", text_source)
            if sem_md:
                semester = sem_md.group(1).strip()
        if not effective_date:
            eff_md = re.search(r"Berlaku Mulai\s*:\s*([^\n]+)", text_source, re.IGNORECASE)
            if eff_md:
                effective_date = eff_md.group(1).strip()
        if not note:
            note_md = re.search(r"(Tatap Muka[^\n]+)", text_source)
            if note_md:
                note = note_md.group(1).strip()

    items = _dedupe_and_normalize_schedule_rows(raw_rows, target_class)
    return {
        "semester": semester,
        "effective_date": effective_date,
        "note": note,
        "items": items,
    }


def _schedule_webhook_token() -> str:
    secret_material = BACKEND_RPC_SECRET or JWT_SECRET_KEY
    return hmac.new(
        secret_material.encode("utf-8"),
        b"kelola-kuliah-firecrawl-schedule-webhook-v1",
        hashlib.sha256,
    ).hexdigest()[:32]


def _is_request_superadmin(authorization: Optional[str]) -> bool:
    if not authorization or not authorization.startswith("Bearer "):
        return False
    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(token, JWT_SECRET_KEY, algorithms=[JWT_ALGORITHM])
        return str(payload.get("role", "")) == "superadmin"
    except Exception:
        return False


def _verify_sync_authorization(
    authorization: Optional[str],
    x_sync_secret: Optional[str],
    webhook_token: Optional[str] = None,
) -> str:
    if webhook_token and hmac.compare_digest(webhook_token.strip(), _schedule_webhook_token()):
        return "webhook"

    if x_sync_secret:
        clean_secret = x_sync_secret.strip()
        if BACKEND_RPC_SECRET and hmac.compare_digest(clean_secret, BACKEND_RPC_SECRET):
            return "rpc_secret"
        if CRON_SECRET and hmac.compare_digest(clean_secret, CRON_SECRET):
            return "cron_secret"
        if hmac.compare_digest(clean_secret, _schedule_webhook_token()):
            return "webhook"

    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if CRON_SECRET and hmac.compare_digest(token, CRON_SECRET):
            return "vercel_cron"
        if BACKEND_RPC_SECRET and hmac.compare_digest(token, BACKEND_RPC_SECRET):
            return "rpc_secret"
        user = get_current_user(authorization)
        if user.get("role") == "superadmin":
            return "superadmin"
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Akses sinkronisasi jadwal khusus Superadmin")

    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Autentikasi sinkronisasi jadwal diperlukan")


def _extract_content_from_webhook(payload: Any) -> tuple[Optional[str], Optional[str]]:
    if not isinstance(payload, dict):
        return None, None

    found_html: Optional[str] = None
    found_md: Optional[str] = None
    stack: list[Any] = [payload]
    visited = 0

    while stack and visited < 100:
        visited += 1
        current = stack.pop()
        if isinstance(current, dict):
            for key, value in current.items():
                lk = str(key).lower()
                if isinstance(value, str):
                    if lk in ("html", "rawhtml", "raw_html") and "<table" in value.lower() and not found_html:
                        found_html = value
                    elif lk in ("markdown", "content", "text", "body") and "|" in value and not found_md:
                        found_md = value
                elif isinstance(value, (dict, list)):
                    stack.append(value)
        elif isinstance(current, list):
            for item in current:
                if isinstance(item, (dict, list)):
                    stack.append(item)

    return found_html, found_md


def _scrape_baak_via_firecrawl_api(source_url: str) -> tuple[Optional[str], Optional[str], str]:
    if FIRECRAWL_API_KEY:
        with httpx.Client(timeout=45.0) as client:
            resp = client.post(
                "https://api.firecrawl.dev/v1/scrape",
                headers={
                    "Authorization": f"Bearer {FIRECRAWL_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "url": source_url,
                    "formats": ["markdown", "html"],
                    "maxAge": 0,
                },
            )
        if resp.status_code >= 400:
            raise HTTPException(
                status_code=502,
                detail=f"Firecrawl API gagal mengambil jadwal ({resp.status_code}): {resp.text[:200]}",
            )
        body = resp.json()
        data = body.get("data") if isinstance(body, dict) else {}
        return data.get("html"), data.get("markdown"), "firecrawl_api"

    with httpx.Client(timeout=20.0, follow_redirects=True) as client:
        resp = client.get(
            source_url,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
            },
        )
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail=(
                f"BAAK mengembalikan HTTP {resp.status_code}. "
                "Gunakan Firecrawl Monitor mingguan atau konfigurasi FIRECRAWL_API_KEY untuk scrape otomatis."
            ),
        )
    return resp.text, None, "direct_http"


class ScheduleSyncPayload(BaseModel):
    class_code: str = Field(default=DEFAULT_SCHEDULE_CLASS, max_length=32)
    source_url: Optional[str] = None
    semester: Optional[str] = None
    effective_date: Optional[str] = None
    note: Optional[str] = None
    html: Optional[str] = None
    markdown: Optional[str] = None
    items: Optional[list[dict[str, Any]]] = None
    scrape_source: Optional[str] = None
    force: bool = False


def _format_schedule_response(class_code: str, include_sync_meta: bool = False) -> dict[str, Any]:
    raw = DatabaseAdapter.get_schedule(class_code)
    meta = raw.get("meta")
    items = [_enrich_schedule_item(row) for row in raw.get("items", [])]

    response: dict[str, Any] = {
        "class_code": (meta or {}).get("class_code", class_code.upper()),
        "semester": (meta or {}).get("semester", "Jadwal Perkuliahan"),
        "effective_date": (meta or {}).get("effective_date"),
        "note": (meta or {}).get("note"),
        "source_url": (meta or {}).get("source_url", DEFAULT_SCHEDULE_SOURCE_URL),
        "total_sessions": len(items),
        "items": items,
        "sync_meta_visible": include_sync_meta,
    }

    if not include_sync_meta:
        return response

    current_wib = now_wib()
    last_scraped_dt: Optional[datetime] = None
    next_scrape_dt: Optional[datetime] = None
    is_stale = True
    days_until_next = 0

    if meta and meta.get("last_scraped_at"):
        try:
            last_scraped_dt = parse_wib_datetime(meta["last_scraped_at"])
        except Exception:
            last_scraped_dt = None
    if meta and meta.get("next_scrape_at"):
        try:
            next_scrape_dt = parse_wib_datetime(meta["next_scrape_at"])
        except Exception:
            next_scrape_dt = None
    elif last_scraped_dt:
        next_scrape_dt = _next_sunday_18_wib(last_scraped_dt)

    if next_scrape_dt:
        remaining = next_scrape_dt - current_wib
        is_stale = remaining.total_seconds() <= 0
        days_until_next = max(0, int((remaining.total_seconds() + 86399) // 86400))

    response.update(
        {
            "last_scraped_at": last_scraped_dt.isoformat() if last_scraped_dt else None,
            "next_scrape_at": next_scrape_dt.isoformat() if next_scrape_dt else None,
            "scrape_source": (meta or {}).get("scrape_source", "firecrawl_mcp"),
            "scrape_status": (meta or {}).get("scrape_status", "empty" if not items else "ok"),
            "last_error": (meta or {}).get("last_error"),
            "refresh_cadence_days": 7,
            "schedule_label": "Setiap Minggu, 18:00 WIB",
            "is_stale": is_stale,
            "days_until_next_scrape": days_until_next,
        }
    )
    return response


def _execute_schedule_sync(
    payload: ScheduleSyncPayload,
    default_source: str,
) -> dict[str, Any]:
    class_code = (payload.class_code or DEFAULT_SCHEDULE_CLASS).strip().upper()
    source_url = (payload.source_url or DEFAULT_SCHEDULE_SOURCE_URL).strip()
    current_wib = now_wib()

    existing = DatabaseAdapter.get_schedule(class_code)
    meta = existing.get("meta")
    if not payload.force and meta and meta.get("last_scraped_at") and existing.get("items"):
        try:
            last_dt = parse_wib_datetime(meta["last_scraped_at"])
            next_dt = (
                parse_wib_datetime(meta["next_scrape_at"])
                if meta.get("next_scrape_at")
                else _next_sunday_18_wib(last_dt)
            )
            if current_wib < (next_dt - SCHEDULE_CRON_TOLERANCE):
                return {
                    "synced": False,
                    "skipped": True,
                    "reason": "Jadwal dijadwalkan scrape mingguan setiap Minggu pukul 18:00 WIB.",
                    "last_scraped_at": last_dt.isoformat(),
                    "next_scrape_at": next_dt.isoformat(),
                    "schedule": _format_schedule_response(class_code, include_sync_meta=True),
                }
        except Exception:
            pass

    parsed_semester = payload.semester
    parsed_effective = payload.effective_date
    parsed_note = payload.note
    scrape_source = payload.scrape_source or default_source
    items: list[dict[str, Any]] = []

    try:
        if payload.items:
            items = _dedupe_and_normalize_schedule_rows(payload.items, class_code)
        elif payload.html or payload.markdown:
            parsed = parse_baak_schedule(payload.html, payload.markdown, class_code)
            items = parsed["items"]
            parsed_semester = parsed_semester or parsed["semester"]
            parsed_effective = parsed_effective or parsed["effective_date"]
            parsed_note = parsed_note or parsed["note"]
        else:
            scraped_html, scraped_md, detected_source = _scrape_baak_via_firecrawl_api(source_url)
            scrape_source = payload.scrape_source or detected_source
            parsed = parse_baak_schedule(scraped_html, scraped_md, class_code)
            items = parsed["items"]
            parsed_semester = parsed_semester or parsed["semester"]
            parsed_effective = parsed_effective or parsed["effective_date"]
            parsed_note = parsed_note or parsed["note"]
    except HTTPException as exc:
        DatabaseAdapter.record_schedule_error(class_code, str(exc.detail))
        raise
    except Exception as exc:
        DatabaseAdapter.record_schedule_error(class_code, str(exc))
        raise HTTPException(status_code=502, detail=f"Gagal memproses jadwal BAAK: {exc}")

    if not items:
        err_msg = f"Tidak ditemukan baris jadwal untuk kelas {class_code} pada halaman BAAK."
        DatabaseAdapter.record_schedule_error(class_code, err_msg)
        raise HTTPException(status_code=422, detail=err_msg)

    next_scrape = _next_sunday_18_wib(current_wib)
    saved_count = DatabaseAdapter.replace_schedule(
        class_code=class_code,
        semester=parsed_semester or (meta or {}).get("semester") or "Jadwal Perkuliahan",
        effective_date=parsed_effective or (meta or {}).get("effective_date"),
        note=parsed_note or (meta or {}).get("note"),
        source_url=source_url,
        scrape_source=scrape_source,
        scraped_at=current_wib,
        next_scrape_at=next_scrape,
        items=items,
    )
    return {
        "synced": True,
        "skipped": False,
        "saved_count": saved_count,
        "last_scraped_at": current_wib.isoformat(),
        "next_scrape_at": next_scrape.isoformat(),
        "schedule": _format_schedule_response(class_code, include_sync_meta=True),
    }


@router.get("/schedule")
def get_schedule(
    class_code: str = Query(default=DEFAULT_SCHEDULE_CLASS, max_length=32),
    authorization: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    return _format_schedule_response(class_code, include_sync_meta=_is_request_superadmin(authorization))


@router.post("/schedule/sync")
def sync_schedule(
    body: Optional[ScheduleSyncPayload] = None,
    authorization: Optional[str] = Header(default=None),
    x_sync_secret: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    auth_mode = _verify_sync_authorization(authorization, x_sync_secret)
    payload = body or ScheduleSyncPayload()
    return _execute_schedule_sync(payload, default_source=f"sync_{auth_mode}")


@router.get("/schedule/cron")
def cron_sync_schedule(
    force: bool = Query(default=False),
    authorization: Optional[str] = Header(default=None),
    x_sync_secret: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    _verify_sync_authorization(authorization, x_sync_secret)
    payload = ScheduleSyncPayload(force=force, scrape_source="vercel_cron_weekly")
    return _execute_schedule_sync(payload, default_source="vercel_cron_weekly")


@router.post("/schedule/webhook")
async def firecrawl_schedule_webhook(
    request: Request,
    token: Optional[str] = Query(default=None),
    x_webhook_token: Optional[str] = Header(default=None),
    x_sync_secret: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    _verify_sync_authorization(None, x_sync_secret, webhook_token=token or x_webhook_token)
    try:
        raw_body = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Payload webhook harus berupa JSON valid")

    html_content, md_content = _extract_content_from_webhook(raw_body)
    if not html_content and not md_content:
        return {
            "received": True,
            "synced": False,
            "reason": "Webhook diterima tanpa konten tabel jadwal (event notifikasi/status).",
        }

    payload = ScheduleSyncPayload(
        class_code=DEFAULT_SCHEDULE_CLASS,
        html=html_content,
        markdown=md_content,
        scrape_source="firecrawl_monitor_weekly",
        force=False,
    )
    return _execute_schedule_sync(payload, default_source="firecrawl_monitor_weekly")


app.include_router(router, prefix="/api")
app.include_router(router, prefix="")
