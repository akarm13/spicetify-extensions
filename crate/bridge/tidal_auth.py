"""Tidal sign-in through tiddl: whether there is a session, and starting a new one.

tiddl keeps its session in `$TIDDL_PATH/auth.json` (default `~/.tiddl/auth.json`). Signing in is
Tidal's device flow: `tiddl auth login --no-browser` prints a link.tidal.com URL, then waits until
the user approves it in a browser. The helper runs that process in the background and hands the URL
to the extension, so nobody needs a terminal to sign in.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import threading
import time
from pathlib import Path
from typing import Callable

LOGIN_URL_RE = re.compile(r"https://link\.tidal\.com/[A-Za-z0-9]+")
LOGIN_URL_TIMEOUT_S = 20.0


def tiddl_home() -> Path:
    explicit = os.environ.get("TIDDL_PATH", "").strip()
    return Path(explicit).expanduser() if explicit else Path.home() / ".tiddl"


def auth_file() -> Path:
    explicit = os.environ.get("TIDDL_AUTH_FILE", "").strip()
    return Path(explicit).expanduser() if explicit else tiddl_home() / "auth.json"


def signed_in(path: Path | None = None) -> bool:
    """True when tiddl has a session it can use or refresh."""
    target = path or auth_file()
    try:
        data = json.loads(target.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return False
    if not isinstance(data, dict):
        return False
    return bool(data.get("token") and (data.get("refresh_token") or data.get("expires_at")))


def parse_login_url(text: str) -> str | None:
    match = LOGIN_URL_RE.search(text or "")
    return match.group(0) if match else None


class LoginRunner:
    """One `tiddl auth login` at a time; repeated starts return the URL already handed out."""

    def __init__(
        self,
        *,
        find_tiddl: Callable[[], str | None],
        is_signed_in: Callable[[], bool] = signed_in,
        popen: Callable[..., subprocess.Popen[str]] = subprocess.Popen,
    ) -> None:
        self._find_tiddl = find_tiddl
        self._is_signed_in = is_signed_in
        self._popen = popen
        self._lock = threading.Lock()
        self._proc: subprocess.Popen[str] | None = None
        self._url: str | None = None

    def start(self) -> dict[str, str]:
        if self._is_signed_in():
            return {"status": "signed_in"}

        with self._lock:
            if self._proc is not None and self._proc.poll() is None and self._url:
                return {"status": "pending", "url": self._url}

            tiddl = self._find_tiddl()
            if not tiddl:
                return {"status": "error", "error": "tiddl is not installed"}

            proc = self._popen(
                [tiddl, "auth", "login", "--no-browser"],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                stdin=subprocess.DEVNULL,
                text=True,
                bufsize=1,
            )
            url = self._read_url(proc)
            if not url:
                if self._is_signed_in():
                    return {"status": "signed_in"}
                proc.kill()
                return {"status": "error", "error": "tiddl did not print a sign-in link"}

            self._proc, self._url = proc, url
            # Keep draining output so tiddl never blocks on a full pipe while it polls Tidal.
            threading.Thread(target=self._drain, args=(proc,), daemon=True).start()
            return {"status": "pending", "url": url}

    @staticmethod
    def _read_url(proc: subprocess.Popen[str]) -> str | None:
        deadline = time.monotonic() + LOGIN_URL_TIMEOUT_S
        assert proc.stdout is not None
        while time.monotonic() < deadline:
            line = proc.stdout.readline()
            if not line:
                if proc.poll() is not None:
                    return None
                continue
            url = parse_login_url(line)
            if url:
                return url
        return None

    @staticmethod
    def _drain(proc: subprocess.Popen[str]) -> None:
        if proc.stdout is None:
            return
        for _ in proc.stdout:
            pass
        proc.wait()
