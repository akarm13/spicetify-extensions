"""Tidal sign-in through tiddl: whether there is a session, and starting a new one.

tiddl keeps its session in `$TIDDL_PATH/auth.json` (default `~/.tiddl/auth.json`). Signing in is
Tidal's device flow: `tiddl auth login --no-browser` prints a link.tidal.com URL, then waits until
the user approves it in a browser. The helper runs that process in the background and hands the URL
to the extension, so nobody needs a terminal to sign in.
"""

from __future__ import annotations

import json
import os
import queue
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
                # Nothing usable came out in time. The child must not outlive this request: it
                # would hold the pipe, and a later sign-in would start a second one beside it.
                proc.kill()
                proc.wait()
                if self._is_signed_in():
                    return {"status": "signed_in"}
                return {"status": "error", "error": "tiddl did not print a sign-in link"}

            self._proc, self._url = proc, url
            return {"status": "pending", "url": url}

    @staticmethod
    def _read_url(proc: subprocess.Popen[str]) -> str | None:
        """The sign-in link from tiddl's output, or None once it exits or the deadline passes.

        A read on the pipe blocks for as long as tiddl prints nothing, so a deadline checked
        between reads never fires. A helper thread does the reading and this one waits on a queue,
        which can time out. After the link is found the same thread keeps draining the output, so
        tiddl never blocks on a full pipe while it polls Tidal.
        """
        lines: queue.Queue[str | None] = queue.Queue()
        done = threading.Event()
        threading.Thread(target=LoginRunner._pump, args=(proc, lines, done), daemon=True).start()

        deadline = time.monotonic() + LOGIN_URL_TIMEOUT_S
        try:
            while True:
                line = lines.get(timeout=max(0.0, deadline - time.monotonic()))
                if line is None:
                    return None
                url = parse_login_url(line)
                if url:
                    return url
        except queue.Empty:
            return None
        finally:
            done.set()

    @staticmethod
    def _pump(
        proc: subprocess.Popen[str], lines: queue.Queue[str | None], done: threading.Event
    ) -> None:
        if proc.stdout is not None:
            for line in proc.stdout:
                if not done.is_set():
                    lines.put(line)
        lines.put(None)
        proc.wait()
