#!/usr/bin/env python3
"""HTTP bridge between the Diaton Spicetify extension and the Tidal lossless downloader.

The Spicetify renderer cannot run a CLI or hold the Tidal session, so the extension posts track
URLs (with optional Spotify metadata & format preferences) here, a worker thread processes them
one at a time, job state persists in SQLite, and the extension polls or downloads the result.

    TIDDL_TOKEN=<secret> TIDDL_PORT=8787 python3 bridge.py

Two ways to run it:

- Local helper (`diaton-helper run`, see diaton_helper.py): bound to 127.0.0.1 with no token. It
  answers only requests whose Host is loopback and whose Origin, when there is one, is Spotify's,
  and it writes finished files straight into a folder on this machine.
- Remote bridge (this script, with TIDDL_TOKEN set): for a NAS or server. Every request needs the
  bearer token, and files are served back to the extension or through signed links.

Endpoints (remote mode: all require `Authorization: Bearer <TIDDL_TOKEN>` except signed links):
    GET    /health           -> {"ok": true, "status": "ok", ...}
    GET    /                 -> index of recent downloads
    GET    /jobs             -> alias for GET /
    POST   /jobs             -> {"id": "...", "status": "queued", ...}
    GET    /jobs/<id>        -> {"status": "queued|running|downloaded|exists|error|needs_selection", ...}
    DELETE /jobs/<id>        -> deletes job record (optional `?delete_file=1`)
    POST   /jobs/<id>/retry  -> re-queues a failed or needs_selection job
    GET    /files/<id>       -> streams the finished audio file (`?e=&t=` signed link also accepted)
    HEAD   /files/<id>       -> file headers/length without body
    GET    /jobs/<id>/file   -> alias for GET /files/<id>
    HEAD   /jobs/<id>/file   -> alias for HEAD /files/<id>
    POST   /auth/login       -> starts Tidal's device sign-in: {"status": "pending", "url": ...}
    POST   /jobs/<id>/reveal -> local mode: shows the finished file in Finder or Explorer
"""

from __future__ import annotations

import dataclasses
import errno
import hashlib
import hmac
import json
import os
import queue as queue_mod
import re
import socket
import sqlite3
import sys
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, quote, urlparse

# Support importing matcher whether bridge.py is executed as a script or imported as a module.
_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import matcher  # noqa: E402
import tidal_auth  # noqa: E402

HELPER_VERSION = "1.2.1"
LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1", "[::1]"}

MUSIC_PY = os.environ.get("TIDDL_MUSIC_PY", os.environ.get("MUSIC_PY", "")).strip()
TOKEN = os.environ.get("TIDDL_TOKEN", "").strip()
HOST = os.environ.get("TIDDL_HOST", "127.0.0.1").strip() or "127.0.0.1"
PORT = int(os.environ.get("TIDDL_PORT", "8787"))
ALLOWED_ORIGIN = os.environ.get("TIDDL_ALLOWED_ORIGIN", "https://xpui.app.spotify.com")
DOWNLOAD_TIMEOUT = int(os.environ.get("TIDDL_TIMEOUT", "300"))
MAX_QUEUE = int(os.environ.get("TIDDL_MAX_QUEUE", "20"))
JOB_TTL_SECONDS = int(os.environ.get("CRATE_BRIDGE_JOB_TTL_SECONDS", str(6 * 60 * 60)))

DOWNLOAD_ROOT = Path(
    os.environ.get("TIDDL_DOWNLOAD_ROOT", os.path.expanduser("~/Music/tiddl"))
).resolve()
DB_PATH = Path(
    os.environ.get("CRATE_BRIDGE_DB", str(DOWNLOAD_ROOT / ".crate-bridge.db"))
).resolve()
PUBLIC_URL = os.environ.get("TIDDL_PUBLIC_URL", "").rstrip("/")
LINK_TTL = int(os.environ.get("TIDDL_LINK_TTL", "3600"))
MAX_DISK_GB = float(os.environ.get("CRATE_BRIDGE_MAX_GB", "0") or "0")
FILE_TTL_HOURS = float(os.environ.get("CRATE_BRIDGE_TTL_HOURS", "0") or "0")
SOCKET_TIMEOUT = float(os.environ.get("CRATE_BRIDGE_SOCKET_TIMEOUT", "30") or "30")

MAX_BODY_BYTES = 16 * 1024
CHUNK = 64 * 1024
SIGNING_DOMAIN = b"crate-bridge-file-v1"

SPOTIFY_TRACK = re.compile(
    r"^https://open\.spotify\.com/(?:intl-[a-z-]+/)?track/[A-Za-z0-9]{22}\Z"
)
TIDAL_TRACK = re.compile(
    r"^https://(?:www\.|listen\.)?tidal\.com/(?:browse/)?track/\d+\Z"
)
REDACT_QUERY_RE = re.compile(r"([?&](?:e|t|token|sig)=)[^&\s\"']+", re.IGNORECASE)
# What the extension polls every couple of seconds: health, the job list and one job's status.
POLLED_ROUTE_RE = re.compile(r"/(?:health|jobs(?:/[0-9a-f]{32})?)?\Z")

MIME_TYPES = {
    ".flac": "audio/flac",
    ".aiff": "audio/aiff",
    ".aif": "audio/aiff",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
}


def now() -> float:
    return time.time()


def is_allowed_url(url: str) -> bool:
    return bool(SPOTIFY_TRACK.match(url) or TIDAL_TRACK.match(url))


def redact_log_text(text: str) -> str:
    """Scrub signed query parameters (?e=...&t=...) from access log messages."""
    return REDACT_QUERY_RE.sub(r"\1[REDACTED]", text)


def secrets_match(given: str, expected: str) -> bool:
    """Constant-time comparison of two secrets.

    Compared as bytes: `hmac.compare_digest` raises TypeError for a `str` with non-ASCII
    characters, and what the caller sends is not ours to trust.
    """
    return hmac.compare_digest(given.encode("utf-8"), expected.encode("utf-8"))


def signing_key(token: str) -> bytes:
    """Derive a domain-separated HMAC key so raw TOKEN is never used directly for link signing."""
    return hmac.new(token.encode("utf-8"), SIGNING_DOMAIN, hashlib.sha256).digest()


def sign(job_id: str, expires: int, token: str | None = None) -> str:
    secret = TOKEN if token is None else token
    message = f"{job_id}:{expires}".encode("utf-8")
    return hmac.new(signing_key(secret), message, hashlib.sha256).hexdigest()


def parse_allowed_origins(raw: str) -> list[str]:
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


def mime_type_for(path: Path) -> str:
    return MIME_TYPES.get(path.suffix.lower(), "application/octet-stream")


def ascii_fallback_filename(name: str) -> str:
    cleaned = re.sub(r'["\\\r\n]', "_", name)
    cleaned = cleaned.encode("ascii", errors="ignore").decode("ascii").strip()
    return cleaned or "download"


def prune_download_root(
    download_root: Path,
    *,
    max_gb: float = 0.0,
    ttl_hours: float = 0.0,
    protected_paths: set[Path] | None = None,
    current_time: float | None = None,
) -> list[Path]:
    """Prune expired and/or oldest audio files under download_root according to TTL and quota."""
    if max_gb <= 0 and ttl_hours <= 0:
        return []
    root = Path(download_root).resolve()
    if not root.exists():
        return []

    protected = {p.resolve() for p in (protected_paths or set())}
    ts = now() if current_time is None else current_time
    removed: list[Path] = []
    files: list[tuple[float, int, Path]] = []

    for path in root.rglob("*"):
        if not path.is_file() or path.name.startswith("."):
            continue
        if path.suffix.lower() not in matcher.AUDIO_EXTENSIONS:
            continue
        try:
            resolved = path.resolve()
            resolved.relative_to(root)
            stat = resolved.stat()
        except (OSError, ValueError):
            continue
        if resolved in protected:
            continue
        files.append((stat.st_mtime, stat.st_size, resolved))

    remaining: list[tuple[float, int, Path]] = []
    if ttl_hours > 0:
        cutoff = ts - (ttl_hours * 3600.0)
        for mtime, size, path in files:
            if mtime < cutoff:
                try:
                    path.unlink()
                    removed.append(path)
                except OSError:
                    remaining.append((mtime, size, path))
            else:
                remaining.append((mtime, size, path))
    else:
        remaining = files

    if max_gb > 0:
        limit_bytes = int(max_gb * (1024**3))
        remaining.sort(key=lambda item: item[0])  # oldest mtime first
        total_bytes = sum(size for _, size, _ in remaining)
        for _, size, path in remaining:
            if total_bytes <= limit_bytes:
                break
            try:
                path.unlink()
                removed.append(path)
                total_bytes -= size
            except OSError:
                continue

    # Clean up any empty subdirectories left behind (never removing root itself).
    if removed:
        for directory in sorted(
            (p for p in root.rglob("*") if p.is_dir()),
            key=lambda p: len(p.parts),
            reverse=True,
        ):
            try:
                if directory != root and not any(directory.iterdir()):
                    directory.rmdir()
            except OSError:
                pass

    return removed


class JobStore:
    """Thread-safe SQLite-backed job store so jobs and signed links survive restarts."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL")
            self._conn.execute("PRAGMA synchronous=NORMAL")
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    url TEXT NOT NULL,
                    format TEXT NOT NULL DEFAULT 'flac',
                    status TEXT NOT NULL,
                    created REAL NOT NULL,
                    updated REAL NOT NULL,
                    finished REAL,
                    file TEXT,
                    metadata_json TEXT,
                    audio_json TEXT,
                    track_json TEXT,
                    candidates_json TEXT,
                    warnings_json TEXT,
                    duration_drift_s REAL,
                    tagged INTEGER,
                    error TEXT
                )
                """
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_jobs_created ON jobs(created DESC)"
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status)"
            )
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    @staticmethod
    def _dumps(value: Any) -> str | None:
        return json.dumps(value, ensure_ascii=False) if value is not None else None

    @staticmethod
    def _loads(value: str | None) -> Any:
        if value is None:
            return None
        try:
            return json.loads(value)
        except json.JSONDecodeError:
            return None

    def _row_to_dict(self, row: sqlite3.Row) -> dict[str, Any]:
        job: dict[str, Any] = {
            "id": row["id"],
            "url": row["url"],
            "format": row["format"] or "flac",
            "status": row["status"],
            "created": row["created"],
            "updated": row["updated"],
        }
        if row["finished"] is not None:
            job["finished"] = row["finished"]
        if row["file"] is not None:
            job["file"] = row["file"]
        metadata = self._loads(row["metadata_json"])
        if metadata is not None:
            job["metadata"] = metadata
        audio = self._loads(row["audio_json"])
        if audio is not None:
            job["audio"] = audio
        track = self._loads(row["track_json"])
        if track is not None:
            job["track"] = track
        candidates = self._loads(row["candidates_json"])
        if candidates is not None:
            job["candidates"] = candidates
        warnings = self._loads(row["warnings_json"])
        if warnings is not None:
            job["warnings"] = warnings
        if row["duration_drift_s"] is not None:
            job["duration_drift_s"] = row["duration_drift_s"]
        if row["tagged"] is not None:
            job["tagged"] = bool(row["tagged"])
        if row["error"] is not None:
            job["error"] = row["error"]
        return job

    def get(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            return self._row_to_dict(row) if row is not None else None

    def list_recent(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM jobs ORDER BY created DESC LIMIT ?", (limit,)
            ).fetchall()
            return [self._row_to_dict(r) for r in rows]

    def queued_count(self) -> int:
        with self._lock:
            row = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM jobs WHERE status = 'queued'"
            ).fetchone()
            return int(row["cnt"]) if row else 0

    def list_with_queue_count(self, limit: int = 50) -> tuple[list[dict[str, Any]], int]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM jobs ORDER BY created DESC LIMIT ?", (limit,)
            ).fetchall()
            cnt_row = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM jobs WHERE status = 'queued'"
            ).fetchone()
            return ([self._row_to_dict(r) for r in rows], int(cnt_row["cnt"]) if cnt_row else 0)

    def create_or_reuse(
        self,
        url: str,
        *,
        output_format: str = "flac",
        metadata: dict[str, Any] | None = None,
        max_queue: int = MAX_QUEUE,
    ) -> tuple[dict[str, Any] | None, bool, bool]:
        """Atomically reuse an in-flight job or insert a new queued job.

        Returns (job_dict, reused, queue_full). Dedup runs BEFORE max_queue check.
        """
        with self._lock:
            existing = self._conn.execute(
                """
                SELECT * FROM jobs
                WHERE url = ? AND format = ? AND status IN ('queued', 'running')
                ORDER BY created DESC LIMIT 1
                """,
                (url, output_format),
            ).fetchone()
            if existing is not None:
                return (self._row_to_dict(existing), True, False)

            cnt_row = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM jobs WHERE status = 'queued'"
            ).fetchone()
            if int(cnt_row["cnt"]) >= max_queue:
                return (None, False, True)

            job_id = uuid.uuid4().hex
            ts = now()
            self._conn.execute(
                """
                INSERT INTO jobs (id, url, format, status, created, updated, metadata_json)
                VALUES (?, ?, ?, 'queued', ?, ?, ?)
                """,
                (job_id, url, output_format, ts, ts, self._dumps(metadata)),
            )
            self._conn.commit()
            row = self._conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            return (self._row_to_dict(row), False, False)

    def update(self, job_id: str, **fields: Any) -> dict[str, Any] | None:
        column_map = {
            "status": ("status", lambda v: v),
            "format": ("format", lambda v: v),
            "finished": ("finished", lambda v: v),
            "file": ("file", lambda v: v),
            "metadata": ("metadata_json", self._dumps),
            "audio": ("audio_json", self._dumps),
            "track": ("track_json", self._dumps),
            "candidates": ("candidates_json", self._dumps),
            "warnings": ("warnings_json", self._dumps),
            "duration_drift_s": ("duration_drift_s", lambda v: v),
            "tagged": ("tagged", lambda v: None if v is None else int(bool(v))),
            "error": ("error", lambda v: v),
        }
        with self._lock:
            exists = self._conn.execute("SELECT 1 FROM jobs WHERE id = ?", (job_id,)).fetchone()
            if exists is None:
                return None

            sets = ["updated = ?"]
            params: list[Any] = [now()]
            for key, value in fields.items():
                if key in column_map:
                    col, transform = column_map[key]
                    sets.append(f"{col} = ?")
                    params.append(transform(value))
            params.append(job_id)
            self._conn.execute(f"UPDATE jobs SET {', '.join(sets)} WHERE id = ?", params)
            self._conn.commit()
            row = self._conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            return self._row_to_dict(row) if row is not None else None

    def retry(
        self, job_id: str, *, max_queue: int = MAX_QUEUE
    ) -> tuple[dict[str, Any] | None, int, str | None]:
        """Re-queue a failed or needs_selection job."""
        with self._lock:
            row = self._conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            if row is None:
                return (None, 404, "unknown job")
            if row["status"] not in {"error", "needs_selection"}:
                return (None, 409, f"job with status {row['status']!r} cannot be retried")

            cnt_row = self._conn.execute(
                "SELECT COUNT(*) AS cnt FROM jobs WHERE status = 'queued'"
            ).fetchone()
            if int(cnt_row["cnt"]) >= max_queue:
                return (None, 429, "queue is full")

            ts = now()
            self._conn.execute(
                """
                UPDATE jobs
                SET status = 'queued',
                    updated = ?,
                    finished = NULL,
                    error = NULL,
                    candidates_json = NULL,
                    warnings_json = NULL,
                    duration_drift_s = NULL
                WHERE id = ?
                """,
                (ts, job_id),
            )
            self._conn.commit()
            updated = self._conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            return (self._row_to_dict(updated), 202, None)

    def delete(self, job_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
            if row is None:
                return None
            job = self._row_to_dict(row)
            self._conn.execute("DELETE FROM jobs WHERE id = ?", (job_id,))
            self._conn.commit()
            return job

    def recover_pending(self) -> list[str]:
        """Re-queue any jobs that were queued or interrupted mid-run before a restart."""
        with self._lock:
            ts = now()
            self._conn.execute(
                "UPDATE jobs SET status = 'queued', updated = ? WHERE status = 'running'",
                (ts,),
            )
            rows = self._conn.execute(
                "SELECT id FROM jobs WHERE status = 'queued' ORDER BY created ASC"
            ).fetchall()
            self._conn.commit()
            return [str(r["id"]) for r in rows]

    def active_files(self) -> set[Path]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT file FROM jobs WHERE status IN ('queued', 'running') AND file IS NOT NULL"
            ).fetchall()
            paths: set[Path] = set()
            for row in rows:
                try:
                    paths.add(Path(row["file"]).resolve())
                except OSError:
                    continue
            return paths

    def prune_finished_jobs(self, ttl_seconds: float, *, current_time: float | None = None) -> int:
        if ttl_seconds <= 0:
            return 0
        cutoff = (now() if current_time is None else current_time) - ttl_seconds
        with self._lock:
            cursor = self._conn.execute(
                """
                DELETE FROM jobs
                WHERE status NOT IN ('queued', 'running') AND updated < ?
                """,
                (cutoff,),
            )
            self._conn.commit()
            return cursor.rowcount


@dataclasses.dataclass
class BridgeConfig:
    token: str = TOKEN
    port: int = PORT
    allowed_origin: str = ALLOWED_ORIGIN
    download_timeout: int = DOWNLOAD_TIMEOUT
    max_queue: int = MAX_QUEUE
    job_ttl_seconds: int = JOB_TTL_SECONDS
    download_root: Path = DOWNLOAD_ROOT
    db_path: Path = DB_PATH
    public_url: str = PUBLIC_URL
    link_ttl: int = LINK_TTL
    music_py: str = MUSIC_PY
    max_disk_gb: float = MAX_DISK_GB
    file_ttl_hours: float = FILE_TTL_HOURS
    socket_timeout: float = SOCKET_TIMEOUT
    # Local helper: no token, loopback only, files stay where they were written.
    local: bool = False


class BridgeApp:
    """Self-contained bridge runtime holding config, SQLite JobStore, and queue.Queue worker."""

    def __init__(
        self,
        config: BridgeConfig,
        *,
        processor: Callable[..., dict[str, Any]] | None = None,
        capabilities_fn: Callable[[], dict[str, bool]] | None = None,
        start_worker: bool = True,
        login_fn: Callable[[], dict[str, str]] | None = None,
        reveal_fn: Callable[[Path], bool] | None = None,
    ) -> None:
        self.config = config
        self.login_fn = login_fn or tidal_auth.LoginRunner(find_tiddl=matcher.find_tiddl).start
        self.reveal_fn = reveal_fn or reveal_in_file_manager
        self.config.download_root = Path(self.config.download_root).resolve()
        self.config.download_root.mkdir(parents=True, exist_ok=True)
        self.config.db_path = Path(self.config.db_path).resolve()
        self.allowed_origins = parse_allowed_origins(self.config.allowed_origin)
        self.store = JobStore(self.config.db_path)
        self.work_queue: queue_mod.Queue[str | None] = queue_mod.Queue()
        self._processor = processor or matcher.process_download
        self._capabilities_fn = capabilities_fn or matcher.capabilities
        self._stop_event = threading.Event()
        self._worker_thread: threading.Thread | None = None

        for job_id in self.store.recover_pending():
            self.work_queue.put(job_id)

        if start_worker:
            self._worker_thread = threading.Thread(target=self._worker_loop, daemon=True)
            self._worker_thread.start()

    def close(self) -> None:
        self._stop_event.set()
        self.work_queue.put(None)
        if self._worker_thread is not None:
            self._worker_thread.join(timeout=3)
        self.store.close()

    def signed_file_url(self, job_id: str) -> str | None:
        if not self.config.public_url or not self.config.token:
            return None
        expires = int(now()) + self.config.link_ttl
        sig = sign(job_id, expires, token=self.config.token)
        return f"{self.config.public_url}/files/{job_id}?e={expires}&t={sig}"

    def public_job(self, job: dict[str, Any]) -> dict[str, Any]:
        payload = dict(job)
        payload["download_url"] = self.signed_file_url(job["id"]) if job.get("file") else None
        # In local mode the file is already in the user's folder; the extension only reports it.
        payload["saved_locally"] = bool(self.config.local and job.get("file"))
        return payload

    def file_for_path(self, raw_file: str | None) -> Path | None:
        if not raw_file:
            return None
        try:
            path = Path(raw_file).resolve()
            path.relative_to(self.config.download_root)
        except (OSError, ValueError):
            return None
        return path if path.is_file() else None

    def file_for(self, job_id: str) -> Path | None:
        job = self.store.get(job_id)
        if not job:
            return None
        return self.file_for_path(job.get("file"))

    def health_payload(self) -> dict[str, Any]:
        caps = self._capabilities_fn()
        music_py_exists = bool(self.config.music_py and os.path.exists(self.config.music_py))
        return {
            "ok": True,
            "status": "ok",
            "version": HELPER_VERSION,
            "mode": "local" if self.config.local else "remote",
            "tidal_signed_in": bool(caps.get("tidal_signed_in", music_py_exists)),
            "music_py": self.config.music_py or None,
            "music_py_exists": music_py_exists,
            "tiddl_available": bool(caps.get("tiddl_available", False)),
            "ffmpeg_available": bool(caps.get("ffmpeg_available", False)),
            "ffprobe_available": bool(caps.get("ffprobe_available", False)),
            "mutagen_available": bool(caps.get("mutagen_available", False)),
            "formats": list(matcher.SUPPORTED_FORMATS),
            "download_root": str(self.config.download_root),
            "public_url": self.config.public_url or None,
            "queued": self.store.queued_count(),
        }

    def enqueue(self, job_id: str) -> None:
        self.work_queue.put(job_id)

    def _worker_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                job_id = self.work_queue.get(timeout=0.5)
            except queue_mod.Empty:
                continue
            if job_id is None:
                self.work_queue.task_done()
                break
            try:
                self._process_one(job_id)
            finally:
                self.work_queue.task_done()

    def _process_one(self, job_id: str) -> None:
        job = self.store.get(job_id)
        if not job or job.get("status") != "queued":
            return

        self.store.update(job_id, status="running")
        try:
            result = self._processor(
                job["url"],
                metadata=job.get("metadata"),
                output_format=job.get("format", "flac"),
                download_root=self.config.download_root,
                music_py=self.config.music_py,
                timeout=self.config.download_timeout,
            )
        except Exception as exc:
            result = {"status": "error", "error": str(exc)}

        self.store.update(
            job_id,
            status=result.get("status", "error"),
            format=result.get("format", job.get("format", "flac")),
            file=result.get("file"),
            audio=result.get("audio"),
            track=result.get("track"),
            candidates=result.get("candidates"),
            warnings=result.get("warnings"),
            duration_drift_s=result.get("duration_drift_s"),
            tagged=result.get("tagged"),
            error=result.get("error"),
            finished=now(),
        )
        self.store.prune_finished_jobs(self.config.job_ttl_seconds)
        if self.config.max_disk_gb > 0 or self.config.file_ttl_hours > 0:
            prune_download_root(
                self.config.download_root,
                max_gb=self.config.max_disk_gb,
                ttl_hours=self.config.file_ttl_hours,
                protected_paths=self.store.active_files(),
            )


def make_handler(app: BridgeApp) -> type[BaseHTTPRequestHandler]:
    """Bind a BridgeApp instance to an HTTP request handler subclass."""

    class Handler(BaseHTTPRequestHandler):
        server_version = f"diaton-helper/{HELPER_VERSION}"
        protocol_version = "HTTP/1.1"
        timeout = app.config.socket_timeout

        def log_message(self, fmt: str, *args: Any) -> None:
            rendered = fmt % args if args else str(fmt)
            safe = redact_log_text(rendered)
            sys.stderr.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {safe}\n")

        def log_request(self, code: Any = "-", size: Any = "-") -> None:
            # The extension polls every two seconds, and a line per poll fills the log with
            # nothing. Errors, file downloads, POSTs and DELETEs are still logged.
            try:
                succeeded = int(code) < 400
            except (TypeError, ValueError):
                succeeded = False
            if (
                succeeded
                and self.command in {"GET", "HEAD"}
                and POLLED_ROUTE_RE.match(urlparse(self.path).path)
            ):
                return
            super().log_request(code, size)

        def _cors_origin(self) -> str:
            req_origin = (self.headers.get("Origin") or "").strip()
            if req_origin and req_origin in app.allowed_origins:
                return req_origin
            if app.allowed_origins:
                return app.allowed_origins[0]
            return ""

        def cors(self) -> None:
            origin = self._cors_origin()
            if origin:
                self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, HEAD, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "authorization, content-type, range")
            self.send_header(
                "Access-Control-Expose-Headers",
                "content-length, content-range, content-disposition",
            )
            self.send_header("Access-Control-Max-Age", "86400")
            # Chrome's Private Network Access: a public page (Spotify's) calling 127.0.0.1 must be
            # explicitly allowed by the local server in the preflight.
            if (self.headers.get("Access-Control-Request-Private-Network") or "").lower() == "true":
                self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Vary", "Origin")

        def has_unread_body(self) -> bool:
            if getattr(self, "_body_read", False):
                return False
            if self.headers.get("Transfer-Encoding"):
                return True
            return (self.headers.get("Content-Length") or "").strip() not in {"", "0"}

        def reply(self, code: int, payload: dict[str, Any], *, head_only: bool = False) -> None:
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            # A reply sent before the request body was read (401, 404, a bad Content-Length)
            # leaves that body in the socket, where keep-alive would parse it as the next
            # request. Such a connection ends here.
            drop_connection = self.has_unread_body()
            self._body_read = False
            if drop_connection:
                self.close_connection = True
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            if drop_connection:
                self.send_header("Connection", "close")
            self.cors()
            self.end_headers()
            if not head_only:
                self.wfile.write(body)

        def local_request_ok(self, *, needs_origin: bool) -> bool:
            """Loopback Host (defeats DNS rebinding) and Spotify's Origin (defeats other sites).

            Browsers attach Origin to every POST and DELETE, so those must carry Spotify's. A GET
            from a page without CORS may omit it, but its response is unreadable to that page.
            """
            host = (self.headers.get("Host") or "").strip().lower()
            hostname = host.rsplit(":", 1)[0] if not host.startswith("[") else host.split("]")[0] + "]"
            if hostname not in LOOPBACK_HOSTS:
                return False
            origin = (self.headers.get("Origin") or "").strip()
            if origin:
                return origin in app.allowed_origins
            return not needs_origin

        def authorised(self, *, needs_origin: bool = False) -> bool:
            if app.config.local and not app.config.token:
                return self.local_request_ok(needs_origin=needs_origin)
            if not app.config.token:
                return False
            header = self.headers.get("Authorization", "")
            if not header.startswith("Bearer "):
                return False
            return secrets_match(header[7:].strip(), app.config.token)

        def file_auth_status(self, job_id: str, query: dict[str, list[str]]) -> tuple[int, str | None]:
            """Check bearer auth or signed link; returns (200|400|401, error_message)."""
            if app.config.local and not app.config.token:
                return (200, None) if self.local_request_ok(needs_origin=False) else (401, "unauthorized")
            if not app.config.token:
                return (401, "unauthorized")
            if self.authorised():
                return (200, None)

            raw_expires = query.get("e", [None])[0]
            signature = query.get("t", [""])[0]
            if raw_expires is not None and not (raw_expires.isascii() and raw_expires.isdigit()):
                return (400, "invalid expires parameter")
            if not raw_expires or not signature:
                return (401, "unauthorized")

            expires_int = int(raw_expires)
            if expires_int < now():
                return (401, "unauthorized")
            expected = sign(job_id, expires_int, token=app.config.token)
            if not secrets_match(signature, expected):
                return (401, "unauthorized")
            return (200, None)

        def serve_file(
            self, job_id: str, query: dict[str, list[str]], *, head_only: bool = False
        ) -> None:
            auth_code, auth_err = self.file_auth_status(job_id, query)
            if auth_code != 200:
                self.reply(auth_code, {"error": auth_err or "unauthorized"}, head_only=head_only)
                return

            path = app.file_for(job_id)
            if path is None:
                self.reply(404, {"error": "no downloadable file for this job"}, head_only=head_only)
                return

            try:
                handle = path.open("rb")
            except OSError:
                self.reply(404, {"error": "no downloadable file for this job"}, head_only=head_only)
                return

            try:
                size = os.fstat(handle.fileno()).st_size
                start, end = 0, max(size - 1, 0)
                status = 200

                range_header = self.headers.get("Range", "")
                if range_header:
                    if size == 0:
                        self.send_response(416)
                        self.send_header("Content-Range", "bytes */0")
                        self.send_header("Content-Length", "0")
                        self.cors()
                        self.end_headers()
                        return
                    match = re.fullmatch(r"bytes=(\d*)-(\d*)", range_header.strip())
                    if not match or (not match.group(1) and not match.group(2)):
                        self.reply(416, {"error": "unsupported range"}, head_only=head_only)
                        return
                    first, last = match.group(1), match.group(2)
                    if first:
                        start = int(first)
                        end = int(last) if last else size - 1
                    else:
                        suffix_len = int(last)
                        if suffix_len <= 0:
                            self.send_response(416)
                            self.send_header("Content-Range", f"bytes */{size}")
                            self.send_header("Content-Length", "0")
                            self.cors()
                            self.end_headers()
                            return
                        start = max(0, size - suffix_len)
                    if start >= size or start > end:
                        self.send_response(416)
                        self.send_header("Content-Range", f"bytes */{size}")
                        self.send_header("Content-Length", "0")
                        self.cors()
                        self.end_headers()
                        return
                    end = min(end, size - 1)
                    status = 206

                length = 0 if size == 0 else (end - start + 1)
                self.send_response(status)
                self.send_header("Content-Type", mime_type_for(path))
                self.send_header("Content-Length", str(length))
                self.send_header("Accept-Ranges", "bytes")
                if status == 206:
                    self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
                fallback_name = ascii_fallback_filename(path.name)
                self.send_header(
                    "Content-Disposition",
                    f'attachment; filename="{fallback_name}"; filename*=UTF-8\'\'{quote(path.name)}',
                )
                self.cors()
                self.end_headers()

                if head_only or length == 0:
                    return

                handle.seek(start)
                remaining = length
                while remaining > 0:
                    chunk = handle.read(min(CHUNK, remaining))
                    if not chunk:
                        break
                    try:
                        self.wfile.write(chunk)
                    except (BrokenPipeError, ConnectionResetError, socket.timeout, OSError):
                        break
                    remaining -= len(chunk)
            finally:
                handle.close()

        def _match_file_route(self, path: str) -> str | None:
            match = re.fullmatch(r"/(?:files/([0-9a-f]{32})|jobs/([0-9a-f]{32})/file)", path)
            if not match:
                return None
            return match.group(1) or match.group(2)

        def do_OPTIONS(self) -> None:
            self.send_response(204)
            self.send_header("Content-Length", "0")
            self.cors()
            self.end_headers()

        def do_HEAD(self) -> None:
            parsed = urlparse(self.path)
            query = parse_qs(parsed.query)
            file_job_id = self._match_file_route(parsed.path)
            if file_job_id:
                self.serve_file(file_job_id, query, head_only=True)
                return

            if not self.authorised():
                self.reply(401, {"error": "unauthorized"}, head_only=True)
                return

            if parsed.path == "/health":
                self.reply(200, app.health_payload(), head_only=True)
                return

            self.reply(404, {"error": "not found"}, head_only=True)

        def do_GET(self) -> None:
            parsed = urlparse(self.path)
            query = parse_qs(parsed.query)

            file_job_id = self._match_file_route(parsed.path)
            if file_job_id:
                self.serve_file(file_job_id, query, head_only=False)
                return

            if not self.authorised():
                self.reply(401, {"error": "unauthorized"})
                return

            if parsed.path in {"/", "/jobs"}:
                # The list in settings shows the last 50; an export asks for more, to find the
                # files of every track in a set.
                try:
                    limit = int(parse_qs(parsed.query).get("limit", ["50"])[0])
                except ValueError:
                    limit = 50
                recent, queued = app.store.list_with_queue_count(limit=max(1, min(limit, 1000)))
                payload = [app.public_job(job) for job in recent]
                self.reply(200, {"jobs": payload, "queue": queued})
                return

            if parsed.path == "/health":
                self.reply(200, app.health_payload())
                return

            match = re.fullmatch(r"/jobs/([0-9a-f]{32})", parsed.path)
            if match:
                job = app.store.get(match.group(1))
                if not job:
                    self.reply(404, {"error": "unknown job"})
                    return
                self.reply(200, app.public_job(job))
                return

            self.reply(404, {"error": "not found"})

        def do_POST(self) -> None:
            parsed = urlparse(self.path)
            if not self.authorised(needs_origin=True):
                self.reply(401, {"error": "unauthorized"})
                return

            if parsed.path == "/auth/login":
                outcome = app.login_fn()
                code = 500 if outcome.get("status") == "error" else 200
                self.reply(code, outcome)
                return

            reveal_match = re.fullmatch(r"/jobs/([0-9a-f]{32})/reveal", parsed.path)
            if reveal_match:
                if not app.config.local:
                    self.reply(404, {"error": "only the local helper can open folders"})
                    return
                path = app.file_for(reveal_match.group(1))
                if path is None:
                    self.reply(404, {"error": "no file for this job"})
                    return
                self.reply(200, {"revealed": bool(app.reveal_fn(path))})
                return

            retry_match = re.fullmatch(r"/jobs/([0-9a-f]{32})/retry", parsed.path)
            if retry_match:
                job, code, err = app.store.retry(
                    retry_match.group(1), max_queue=app.config.max_queue
                )
                if code != 202 or job is None:
                    self.reply(code, {"error": err or "cannot retry job"})
                    return
                app.enqueue(job["id"])
                self.log_message("retried %s for %s", job["id"], job["url"])
                self.reply(202, app.public_job(job))
                return

            if parsed.path != "/jobs":
                self.reply(404, {"error": "not found"})
                return

            raw_length = self.headers.get("Content-Length")
            if raw_length is None:
                self.reply(400, {"error": "missing Content-Length"})
                return
            try:
                length = int(raw_length.strip())
            except ValueError:
                self.reply(400, {"error": "invalid Content-Length"})
                return
            if length <= 0:
                self.reply(400, {"error": "empty body"})
                return
            if length > MAX_BODY_BYTES:
                self.reply(413, {"error": "request body too large"})
                return

            try:
                raw_body = self.rfile.read(length)
                self._body_read = True
                body = json.loads(raw_body)
            except (json.JSONDecodeError, UnicodeDecodeError, OSError):
                self.reply(400, {"error": "invalid json"})
                return

            if not isinstance(body, dict):
                self.reply(400, {"error": "json body must be an object"})
                return

            url = str(body.get("url", "")).strip()
            if not is_allowed_url(url):
                self.reply(400, {"error": "only Spotify or Tidal track URLs are accepted"})
                return

            output_format = str(body.get("format") or "flac").strip().lower()
            if output_format not in matcher.SUPPORTED_FORMATS:
                self.reply(
                    400,
                    {"error": f"format must be one of: {', '.join(matcher.SUPPORTED_FORMATS)}"},
                )
                return

            metadata = body.get("metadata")
            if metadata is not None and not isinstance(metadata, dict):
                self.reply(400, {"error": "metadata must be a JSON object"})
                return

            job, reused, queue_full = app.store.create_or_reuse(
                url,
                output_format=output_format,
                metadata=metadata,
                max_queue=app.config.max_queue,
            )
            if queue_full or job is None:
                self.reply(429, {"error": "queue is full"})
                return

            if not reused:
                app.enqueue(job["id"])
                self.log_message("queued %s (%s) for %s", job["id"], output_format, url)
            self.reply(202, app.public_job(job))

        def do_DELETE(self) -> None:
            parsed = urlparse(self.path)
            query = parse_qs(parsed.query)
            if not self.authorised(needs_origin=True):
                self.reply(401, {"error": "unauthorized"})
                return

            match = re.fullmatch(r"/jobs/([0-9a-f]{32})", parsed.path)
            if not match:
                self.reply(404, {"error": "not found"})
                return

            deleted = app.store.delete(match.group(1))
            if deleted is None:
                self.reply(404, {"error": "unknown job"})
                return

            delete_file_flag = (query.get("delete_file", [""])[0] or "").strip().lower()
            file_deleted = False
            if delete_file_flag in {"1", "true", "yes"}:
                path = app.file_for_path(deleted.get("file"))
                if path is not None:
                    try:
                        path.unlink()
                        file_deleted = True
                    except OSError:
                        file_deleted = False

            self.log_message("deleted job %s (file_deleted=%s)", deleted["id"], file_deleted)
            self.reply(200, {"deleted": True, "id": deleted["id"], "file_deleted": file_deleted})

    return Handler


def reveal_in_file_manager(path: Path) -> bool:
    """Select the file in Finder or Explorer; on Linux, open its folder."""
    import subprocess

    if sys.platform == "darwin":
        cmd = ["open", "-R", str(path)]
    elif sys.platform.startswith("win"):
        cmd = ["explorer", f"/select,{path}"]
    else:
        cmd = ["xdg-open", str(path.parent)]
    try:
        subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError:
        return False
    return True


def create_server(
    config: BridgeConfig,
    *,
    host: str = "127.0.0.1",
    processor: Callable[..., dict[str, Any]] | None = None,
    capabilities_fn: Callable[[], dict[str, bool]] | None = None,
    start_worker: bool = True,
    login_fn: Callable[[], dict[str, str]] | None = None,
    reveal_fn: Callable[[Path], bool] | None = None,
) -> tuple[ThreadingHTTPServer, BridgeApp]:
    """Create a configured ThreadingHTTPServer and BridgeApp pair."""
    if config.local and host not in LOOPBACK_HOSTS:
        raise ValueError("the local helper only listens on loopback; set a token for remote use")
    # Bind before anything else. Building the app re-queues interrupted jobs and starts a worker,
    # and if another instance already holds the port those are its jobs: taking them would start
    # a second tiddl on a file the first is still writing. A failed bind raises here, with the
    # database untouched. Nothing is accepted until serve_forever(), so the handler can follow.
    server = ThreadingHTTPServer((host, config.port), BaseHTTPRequestHandler)
    server.daemon_threads = True
    try:
        app = BridgeApp(
            config,
            processor=processor,
            capabilities_fn=capabilities_fn,
            start_worker=start_worker,
            login_fn=login_fn,
            reveal_fn=reveal_fn,
        )
    except BaseException:
        server.server_close()
        raise
    server.RequestHandlerClass = make_handler(app)
    return (server, app)


def port_in_use(error: OSError) -> bool:
    return error.errno == errno.EADDRINUSE


def main() -> None:
    if not TOKEN:
        sys.exit("TIDDL_TOKEN must be set; refusing to start an unauthenticated bridge")

    caps = matcher.capabilities()
    music_py_exists = bool(MUSIC_PY and os.path.exists(MUSIC_PY))
    if MUSIC_PY and not music_py_exists:
        sys.exit(f"TIDDL_MUSIC_PY is set to {MUSIC_PY} but the file does not exist")
    if not music_py_exists and not caps["tiddl_available"]:
        print(
            "warning: neither tiddl nor TIDDL_MUSIC_PY was found; /health will report unavailable",
            file=sys.stderr,
            flush=True,
        )

    config = BridgeConfig()
    try:
        server, app = create_server(config, host=HOST)
    except OSError as error:
        if not port_in_use(error):
            raise
        sys.exit(f"crate-bridge: {HOST}:{config.port} is already in use; is another bridge running?")
    print(f"crate-bridge listening on {HOST}:{config.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        app.close()


if __name__ == "__main__":
    main()
