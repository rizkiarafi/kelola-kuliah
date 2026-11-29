import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from zoneinfo import ZoneInfo

import httpx
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, Header, HTTPException, Query, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String, Text, create_engine, func, text
from sqlalchemy.orm import Session, declarative_base, sessionmaker

load_dotenv()

try:
    WIB_TZ = ZoneInfo("Asia/Jakarta")
except Exception:
    WIB_TZ = timezone(timedelta(hours=7))

ADMIN_USERNAME = os.getenv("ADMIN_USERNAME", "admin")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Heogia123!")
JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "kelola_kuliah_default_secret_key_change_in_prod_32ch")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = 24
PBKDF2_ITERATIONS = 260000
PJ_USERNAME_RE = re.compile(r"^[a-zA-Z0-9._-]{3,50}$")

DATABASE_URL = os.getenv("DATABASE_URL", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
BACKEND_RPC_SECRET = os.getenv("BACKEND_RPC_SECRET", "").strip()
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
    return normalized


class CourseORM(Base):
    __tablename__ = "courses"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False, unique=True)
    code = Column(String(50), nullable=True)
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
    created_at = Column(DateTime(timezone=True), nullable=True)


class PjAccountORM(Base):
    __tablename__ = "pj_accounts"

    id = Column(Integer, primary_key=True, index=True)
    course_id = Column(Integer, ForeignKey("courses.id", ondelete="CASCADE"), nullable=False, index=True)
    username = Column(String(80), nullable=False)
    full_name = Column(String(150), nullable=True)
    password_hash = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=True)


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


def _normalize_image_urls(raw: Any) -> list[str]:
    if isinstance(raw, list):
        return [str(u) for u in raw if isinstance(u, str) and u.strip()]
    return []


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
    def list_courses() -> list[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                rows = db.query(CourseORM).order_by(CourseORM.name.asc()).all()
                return [
                    {
                        "id": r.id,
                        "name": r.name,
                        "code": r.code,
                        "created_at": r.created_at.isoformat() if r.created_at else None,
                    }
                    for r in rows
                ]
            finally:
                db.close()
        return _rest_request("GET", "courses", params={"select": "*", "order": "name.asc"}) or []

    @staticmethod
    def get_course(course_id: int) -> Optional[dict[str, Any]]:
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                r = db.query(CourseORM).filter(CourseORM.id == course_id).first()
                if not r:
                    return None
                return {
                    "id": r.id,
                    "name": r.name,
                    "code": r.code,
                    "created_at": r.created_at.isoformat() if r.created_at else None,
                }
            finally:
                db.close()
        rows = _rest_request("GET", "courses", params={"id": f"eq.{course_id}", "select": "*"}) or []
        return rows[0] if rows else None

    @staticmethod
    def create_course(name: str, code: Optional[str]) -> dict[str, Any]:
        clean_name = name.strip()
        clean_code = code.strip() if code and code.strip() else None
        if _ensure_sqlalchemy() and _sa_session_local:
            db: Session = _sa_session_local()
            try:
                existing = db.query(CourseORM).filter(CourseORM.name.ilike(clean_name)).first()
                if existing:
                    raise HTTPException(status_code=400, detail="Mata kuliah dengan nama ini sudah ada")
                course = CourseORM(name=clean_name, code=clean_code, created_at=now_wib())
                db.add(course)
                db.commit()
                db.refresh(course)
                return {
                    "id": course.id,
                    "name": course.name,
                    "code": course.code,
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
        return rows[0]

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
                return {
                    "id": course.id,
                    "name": course.name,
                    "code": course.code,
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
        return rows[0]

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


def enrich_task(task: dict[str, Any], courses_by_id: dict[int, dict[str, Any]], current_wib: datetime) -> dict[str, Any]:
    deadline_wib = parse_wib_datetime(task["deadline"])
    remaining_seconds = int((deadline_wib - current_wib).total_seconds())
    is_active = deadline_wib >= current_wib
    course = courses_by_id.get(task["course_id"], {})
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
        "created_at": task.get("created_at"),
        "status": "active" if is_active else "expired",
        "remaining_seconds": remaining_seconds,
        "is_urgent": is_active and remaining_seconds < 86400,
        "is_critical": is_active and remaining_seconds < 10800,
    }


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
    if user.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak: fitur ini khusus Admin",
        )
    return user


def require_task_manager(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if user.get("role") not in ("admin", "pj"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses ditolak untuk peran ini",
        )
    return user


class LoginRequest(BaseModel):
    username: str
    password: str


class CoursePayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    code: Optional[str] = Field(default=None, max_length=50)


class TaskPayload(BaseModel):
    course_id: int
    title: str = Field(..., min_length=1, max_length=255)
    week: int = Field(..., ge=1, le=16)
    deadline: str
    description: Optional[str] = None
    image_urls: list[str] = Field(default_factory=list)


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
    return DatabaseAdapter.create_course(body.name, body.code)


@router.put("/courses/{course_id}")
def update_course(course_id: int, body: CoursePayload, _: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    return DatabaseAdapter.update_course(course_id, body.name, body.code)


@router.delete("/courses/{course_id}")
def delete_course(course_id: int, _: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    DatabaseAdapter.delete_course(course_id)
    return {"deleted": True, "id": course_id}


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

    created = DatabaseAdapter.create_task(
        {
            "course_id": body.course_id,
            "title": body.title.strip(),
            "description": body.description.strip() if body.description and body.description.strip() else None,
            "week": body.week,
            "deadline": deadline_wib.isoformat(),
            "image_urls": _normalize_image_urls(body.image_urls),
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


app.include_router(router, prefix="/api")
app.include_router(router, prefix="")
