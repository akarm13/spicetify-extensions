#!/usr/bin/env python3
"""Unit and integration tests for Diaton's self-hosted Python bridge and matcher."""

from __future__ import annotations

import concurrent.futures
import errno
import hashlib
import hmac
import http.client
import io
import json
import os
import struct
import subprocess
import sys
import tempfile
import threading
import time
import types
import unittest
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlparse

BRIDGE_DIR = Path(__file__).resolve().parent
if str(BRIDGE_DIR) not in sys.path:
    sys.path.insert(0, str(BRIDGE_DIR))

import bridge  # noqa: E402
import diaton_helper  # noqa: E402
import matcher  # noqa: E402
import tidal_auth  # noqa: E402

SAMPLE_SPOTIFY_URL = "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"
SAMPLE_SPOTIFY_URL_2 = "https://open.spotify.com/track/0VjIjW4GlUZAMYd2vXMi3b"
SAMPLE_TIDAL_URL = "https://tidal.com/track/556277704"
TEST_TOKEN = "test-secret-token-0123456789abcdef"


class _MemorySocket:
    """In-memory socket-like object for driving BaseHTTPRequestHandler over real HTTP/1.1 bytes."""

    def __init__(self, incoming: bytes) -> None:
        self._in = io.BytesIO(incoming)
        self._out = io.BytesIO()
        self.timeout: float | None = None

    def settimeout(self, timeout: float | None) -> None:
        self.timeout = timeout

    def setsockopt(self, *args, **kwargs) -> None:
        pass

    def makefile(self, mode: str = "rb", buffering: int = -1):
        if "r" in mode:
            return self._in
        return self._out

    def sendall(self, data: bytes) -> None:
        self._out.write(data)

    def recv(self, size: int) -> bytes:
        return self._in.read(size)

    def raw_response(self) -> bytes:
        return self._out.getvalue()


class _FakeHTTPServer:
    server_name = "127.0.0.1"
    server_port = 8787


class BridgeServerFixture:
    """Drives an isolated BridgeApp + HTTP/1.1 Handler directly over in-memory sockets."""

    def __init__(
        self,
        tmpdir: Path,
        *,
        token: str = TEST_TOKEN,
        processor=None,
        capabilities_fn=None,
        max_queue: int = 20,
        start_worker: bool = True,
        db_path: Path | None = None,
        download_root: Path | None = None,
        public_url: str = "https://bridge.example.test:8446",
        local: bool = False,
        login_fn=None,
        reveal_fn=None,
    ) -> None:
        self.download_root = download_root or (tmpdir / "downloads")
        self.db_path = db_path or (tmpdir / "jobs.db")
        self.config = bridge.BridgeConfig(
            token=token,
            port=0,
            allowed_origin="https://xpui.app.spotify.com,https://open.spotify.com",
            max_queue=max_queue,
            download_root=self.download_root,
            db_path=self.db_path,
            public_url=public_url,
            link_ttl=3600,
            music_py="",
            socket_timeout=5.0,
            local=local,
        )
        self.app = bridge.BridgeApp(
            self.config,
            processor=processor,
            capabilities_fn=capabilities_fn,
            start_worker=start_worker,
            login_fn=login_fn,
            reveal_fn=reveal_fn,
        )
        self.handler_cls = bridge.make_handler(self.app)
        self._fake_server = _FakeHTTPServer()

    def send_raw(self, raw_request: bytes) -> tuple[bytes, float | None]:
        sock = _MemorySocket(raw_request)
        self.handler_cls(sock, ("127.0.0.1", 54321), self._fake_server)
        return (sock.raw_response(), sock.timeout)

    def request(
        self,
        method: str,
        path: str,
        *,
        body: bytes | str | dict | list | None = None,
        headers: dict[str, str] | None = None,
        auth: bool = True,
    ) -> tuple[int, dict[str, str], bytes]:
        req_headers = {"Host": "127.0.0.1", "Connection": "close"}
        if headers:
            req_headers.update(headers)
        if auth and "Authorization" not in req_headers:
            req_headers["Authorization"] = f"Bearer {self.config.token}"

        raw_body = b""
        if isinstance(body, (dict, list)):
            raw_body = json.dumps(body).encode("utf-8")
            req_headers.setdefault("Content-Type", "application/json")
        elif isinstance(body, str):
            raw_body = body.encode("utf-8")
        elif isinstance(body, bytes):
            raw_body = body

        if body is not None or method in {"POST", "PUT"}:
            req_headers.setdefault("Content-Length", str(len(raw_body)))

        head = f"{method} {path} HTTP/1.1\r\n" + "".join(
            f"{k}: {v}\r\n" for k, v in req_headers.items()
        ) + "\r\n"
        raw_resp, _ = self.send_raw(head.encode("iso-8859-1") + raw_body)

        resp_sock = _MemorySocket(raw_resp)
        resp = http.client.HTTPResponse(resp_sock, method=method)
        resp.begin()
        data = resp.read()
        resp_headers = {k.lower(): v for k, v in resp.getheaders()}
        return (resp.status, resp_headers, data)

    def wait_for_status(self, job_id: str, wanted: set[str], timeout: float = 5.0) -> dict:
        deadline = time.time() + timeout
        last: dict = {}
        while time.time() < deadline:
            status, _, data = self.request("GET", f"/jobs/{job_id}")
            if status == 200:
                last = json.loads(data)
                if last.get("status") in wanted:
                    return last
            time.sleep(0.02)
        raise AssertionError(f"job {job_id} did not reach {wanted}; last={last}")

    def close(self) -> None:
        self.app.close()


class TestSecurityAndInputValidation(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmpdir.name)
        self.downloads = self.root / "downloads"
        self.downloads.mkdir(parents=True, exist_ok=True)
        self.sample_flac = self.downloads / "Artist - Track [123].flac"
        self.sample_flac.write_bytes(b"fLaC0123456789abcdef")

        def ok_processor(url, *, metadata=None, output_format="flac", download_root=None, **_):
            target = self.sample_flac
            if output_format == "aiff":
                target = self.downloads / "Artist - Track [123].aiff"
                target.write_bytes(b"FORM0123456789abcdef")
            return {
                "status": "downloaded",
                "format": output_format,
                "file": str(target),
                "audio": {"codec": output_format.upper(), "bit_depth": 16, "sample_rate_hz": 44100},
                "track": {"title": "Track", "artist": "Artist"},
            }

        self.fixture = BridgeServerFixture(
            self.root,
            processor=ok_processor,
            download_root=self.downloads,
            capabilities_fn=lambda: {
                "tiddl_available": True,
                "ffmpeg_available": True,
                "ffprobe_available": True,
                "mutagen_available": True,
            },
        )

    def tearDown(self) -> None:
        self.fixture.close()
        self.tmpdir.cleanup()

    def test_constant_time_bearer_auth_and_empty_token_guard(self) -> None:
        status, _, _ = self.fixture.request("GET", "/health", auth=False)
        self.assertEqual(status, 401)

        with mock.patch.object(bridge.hmac, "compare_digest", wraps=hmac.compare_digest) as spy:
            status, _, _ = self.fixture.request("GET", "/health")
            self.assertEqual(status, 200)
            self.assertGreaterEqual(spy.call_count, 1)

        # Even if token is empty on an instance, file_auth must deny.
        empty_fixture = BridgeServerFixture(self.root / "empty", token="", start_worker=False)
        try:
            st, _, _ = empty_fixture.request("GET", "/health", headers={"Authorization": "Bearer "})
            self.assertEqual(st, 401)
            fake_id = "a" * 32
            st2, _, _ = empty_fixture.request(
                "GET", f"/files/{fake_id}?e=9999999999&t=abc", auth=False
            )
            self.assertEqual(st2, 401)
        finally:
            empty_fixture.close()

    def test_hmac_domain_separation_and_log_redaction(self) -> None:
        status, _, data = self.fixture.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
        self.assertEqual(status, 202)
        job_id = json.loads(data)["id"]
        done = self.fixture.wait_for_status(job_id, {"downloaded"})

        signed = done["download_url"]
        self.assertIsNotNone(signed)
        parsed = urlparse(signed)
        qs = parse_qs(parsed.query)
        expires = int(qs["e"][0])
        sig = qs["t"][0]

        # Raw TOKEN HMAC (old scheme without domain separation) must be rejected.
        raw_token_sig = hmac.new(
            TEST_TOKEN.encode("utf-8"), f"{job_id}:{expires}".encode("utf-8"), hashlib.sha256
        ).hexdigest()
        self.assertNotEqual(sig, raw_token_sig)
        st_bad, _, _ = self.fixture.request(
            "GET", f"/files/{job_id}?e={expires}&t={raw_token_sig}", auth=False
        )
        self.assertEqual(st_bad, 401)

        # Valid domain-separated signature works on both /files/<id> and /jobs/<id>/file
        # and does not leak e or t values into stderr logs.
        buf = io.StringIO()
        with mock.patch.object(sys, "stderr", buf):
            st_ok, _, body = self.fixture.request(
                "GET", f"/files/{job_id}?e={expires}&t={sig}", auth=False
            )
            self.assertEqual(st_ok, 200)
            self.assertEqual(body, self.sample_flac.read_bytes())

            st_alias, _, body2 = self.fixture.request(
                "GET", f"/jobs/{job_id}/file?e={expires}&t={sig}", auth=False
            )
            self.assertEqual(st_alias, 200)
            self.assertEqual(body2, self.sample_flac.read_bytes())

        logs = buf.getvalue()
        self.assertIn("[REDACTED]", logs)
        self.assertNotIn(sig, logs)
        self.assertNotIn(str(expires), logs)

    def test_unicode_digit_expires_returns_400_not_500(self) -> None:
        status, _, data = self.fixture.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
        job_id = json.loads(data)["id"]
        self.fixture.wait_for_status(job_id, {"downloaded"})

        # '²' passes str.isdigit() in Python 3 but fails int() if not ASCII-checked!
        for path in (
            f"/files/{job_id}?e=%C2%B2&t=deadbeef",
            f"/jobs/{job_id}/file?e=%C2%B2&t=deadbeef",
            f"/files/{job_id}?e=notanint&t=deadbeef",
        ):
            st, _, raw = self.fixture.request("GET", path, auth=False)
            self.assertEqual(st, 400, f"expected 400 for {path}, got {st}: {raw!r}")

        # Expired ASCII timestamp returns 401.
        old_exp = 1000
        old_sig = bridge.sign(job_id, old_exp, token=TEST_TOKEN)
        st_exp, _, _ = self.fixture.request(
            "GET", f"/files/{job_id}?e={old_exp}&t={old_sig}", auth=False
        )
        self.assertEqual(st_exp, 401)

    def test_malformed_content_length_oversized_and_non_dict_json(self) -> None:
        def send_raw(payload: bytes) -> tuple[int, float | None]:
            raw_resp, sock_timeout = self.fixture.send_raw(payload)
            first_line = raw_resp.decode("iso-8859-1", errors="replace").splitlines()[0]
            return (int(first_line.split()[1]), sock_timeout)

        auth_hdr = f"Authorization: Bearer {TEST_TOKEN}\r\n"
        bad_len_req = (
            f"POST /jobs HTTP/1.1\r\nHost: localhost\r\n{auth_hdr}"
            "Content-Length: abc\r\nConnection: close\r\n\r\n{}"
        ).encode()
        code, sock_timeout = send_raw(bad_len_req)
        self.assertEqual(code, 400)
        self.assertEqual(sock_timeout, 5.0)

        oversized_req = (
            f"POST /jobs HTTP/1.1\r\nHost: localhost\r\n{auth_hdr}"
            f"Content-Length: {bridge.MAX_BODY_BYTES + 100}\r\nConnection: close\r\n\r\n"
        ).encode()
        code_413, _ = send_raw(oversized_req)
        self.assertEqual(code_413, 413)

        # Non-dict JSON bodies must return 400, never 500.
        for bad_json in ("[]", "null", '"hello"', "123", "{bad json"):
            st, _, _ = self.fixture.request(
                "POST",
                "/jobs",
                body=bad_json,
                headers={"Content-Type": "application/json"},
            )
            self.assertEqual(st, 400, f"expected 400 for body {bad_json!r}")

        # Bad format and non-dict metadata -> 400.
        st_fmt, _, _ = self.fixture.request(
            "POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL, "format": "ogg"}
        )
        self.assertEqual(st_fmt, 400)
        st_meta, _, _ = self.fixture.request(
            "POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL, "metadata": ["not-an-object"]}
        )
        self.assertEqual(st_meta, 400)

    def test_non_ascii_token_or_signature_is_a_clean_401(self) -> None:
        # hmac.compare_digest raises TypeError for a non-ASCII str, which used to end the
        # request in a traceback and a dropped connection instead of an answer.
        status, _, _ = self.fixture.request(
            "GET", "/health", headers={"Authorization": "Bearer caf\u00e9"}
        )
        self.assertEqual(status, 401)

        status, _, data = self.fixture.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
        job_id = json.loads(data)["id"]
        self.fixture.wait_for_status(job_id, {"downloaded"})
        st, _, _ = self.fixture.request(
            "GET", f"/files/{job_id}?e=9999999999&t=%C3%A9", auth=False
        )
        self.assertEqual(st, 401)

    def test_a_reply_sent_before_the_body_was_read_ends_the_connection(self) -> None:
        # Keep-alive: the unread body would be parsed as the next request on the connection.
        smuggled = (
            f"GET /health HTTP/1.1\r\nHost: localhost\r\n"
            f"Authorization: Bearer {TEST_TOKEN}\r\n\r\n"
        )
        auth_hdr = f"Authorization: Bearer {TEST_TOKEN}\r\n"
        early_exits = {
            "401": f"POST /jobs HTTP/1.1\r\nHost: localhost\r\nContent-Length: {len(smuggled)}\r\n\r\n",
            "404": (
                f"POST /nope HTTP/1.1\r\nHost: localhost\r\n{auth_hdr}"
                f"Content-Length: {len(smuggled)}\r\n\r\n"
            ),
            "400": (
                f"POST /jobs HTTP/1.1\r\nHost: localhost\r\n{auth_hdr}"
                "Content-Length: abc\r\n\r\n"
            ),
            "404 ": (
                f"DELETE /jobs/{'0' * 32} HTTP/1.1\r\nHost: localhost\r\n{auth_hdr}"
                f"Content-Length: {len(smuggled)}\r\n\r\n"
            ),
        }
        for expected, head in early_exits.items():
            raw, _ = self.fixture.send_raw((head + smuggled).encode())
            text = raw.decode("iso-8859-1")
            self.assertEqual(text.count("HTTP/1.1 "), 1, f"body was parsed as a request: {head!r}")
            self.assertTrue(text.startswith(f"HTTP/1.1 {expected.strip()}"), text[:40])
            self.assertIn("Connection: close\r\n", text)

        # A request whose body was read, or that has none, keeps its connection.
        body = json.dumps({"url": SAMPLE_SPOTIFY_URL})
        ok = (
            f"POST /jobs HTTP/1.1\r\nHost: localhost\r\n{auth_hdr}"
            f"Content-Length: {len(body)}\r\n\r\n{body}"
            f"GET /health HTTP/1.1\r\nHost: localhost\r\n{auth_hdr}Connection: close\r\n\r\n"
        )
        raw, _ = self.fixture.send_raw(ok.encode())
        text = raw.decode("iso-8859-1")
        self.assertEqual(text.count("HTTP/1.1 "), 2)
        self.assertTrue(text.startswith("HTTP/1.1 202"))

    def test_polling_does_not_fill_the_log(self) -> None:
        status, _, data = self.fixture.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
        job_id = json.loads(data)["id"]
        self.fixture.wait_for_status(job_id, {"downloaded"})

        buf = io.StringIO()
        with mock.patch.object(sys, "stderr", buf):
            for path in ("/health", "/jobs", "/jobs?limit=500", "/", f"/jobs/{job_id}"):
                self.assertEqual(self.fixture.request("GET", path)[0], 200)
            self.assertEqual(self.fixture.request("HEAD", "/health")[0], 200)
        self.assertEqual(buf.getvalue(), "")

        # Errors on the same routes, file downloads and anything that changes state still are.
        buf = io.StringIO()
        with mock.patch.object(sys, "stderr", buf):
            self.fixture.request("GET", "/health", auth=False)
            self.fixture.request("GET", f"/jobs/{'0' * 32}")
            self.fixture.request("GET", f"/files/{job_id}")
            self.fixture.request("POST", "/jobs", body={"url": SAMPLE_TIDAL_URL})
            self.fixture.request("DELETE", f"/jobs/{job_id}")
        logs = buf.getvalue()
        for expected in (
            '"GET /health HTTP/1.1" 401',
            f'"GET /jobs/{"0" * 32} HTTP/1.1" 404',
            f'"GET /files/{job_id} HTTP/1.1" 200',
            '"POST /jobs HTTP/1.1" 202',
            "queued ",
            f"deleted job {job_id}",
        ):
            self.assertIn(expected, logs)

    def test_url_regex_uses_end_of_string_anchor(self) -> None:
        self.assertTrue(bridge.is_allowed_url(SAMPLE_SPOTIFY_URL))
        self.assertTrue(bridge.is_allowed_url(SAMPLE_TIDAL_URL))
        self.assertFalse(bridge.is_allowed_url(SAMPLE_SPOTIFY_URL + "\n"))
        self.assertFalse(bridge.is_allowed_url(SAMPLE_TIDAL_URL + "\n"))
        self.assertFalse(bridge.is_allowed_url("http://169.254.169.254/latest/meta-data"))

    def test_head_range_dynamic_mime_and_path_traversal_protection(self) -> None:
        # AIFF job verifies dynamic MIME type and HEAD on /jobs/<id>/file.
        st, _, raw = self.fixture.request(
            "POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL, "format": "aiff"}
        )
        self.assertEqual(st, 202)
        job_id = json.loads(raw)["id"]
        self.fixture.wait_for_status(job_id, {"downloaded"})

        st_head, hdrs, body = self.fixture.request("HEAD", f"/jobs/{job_id}/file")
        self.assertEqual(st_head, 200)
        self.assertEqual(body, b"")
        self.assertEqual(hdrs["content-type"], "audio/aiff")
        self.assertEqual(int(hdrs["content-length"]), 20)
        self.assertIn('filename="', hdrs["content-disposition"])
        self.assertIn("filename*=UTF-8''", hdrs["content-disposition"])

        st_range, rhdrs, rbody = self.fixture.request(
            "GET", f"/jobs/{job_id}/file", headers={"Range": "bytes=0-3"}
        )
        self.assertEqual(st_range, 206)
        self.assertEqual(rbody, b"FORM")
        self.assertEqual(rhdrs["content-range"], "bytes 0-3/20")

        # Out-of-root file path must be refused (404) and never unlinked on DELETE.
        secret_file = self.root / "outside-secret.flac"
        secret_file.write_bytes(b"SECRET")
        self.fixture.app.store.update(job_id, file=str(secret_file))
        st_esc, _, _ = self.fixture.request("GET", f"/jobs/{job_id}/file")
        self.assertEqual(st_esc, 404)

        st_del, _, del_raw = self.fixture.request("DELETE", f"/jobs/{job_id}?delete_file=1")
        self.assertEqual(st_del, 200)
        self.assertFalse(json.loads(del_raw)["file_deleted"])
        self.assertTrue(secret_file.exists())

        # Verify handler socket timeout is configured.
        handler_cls = bridge.make_handler(self.fixture.app)
        self.assertEqual(handler_cls.timeout, 5.0)


class TestConcurrencyPersistenceAndManagement(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmpdir.name)
        self.downloads = self.root / "downloads"
        self.downloads.mkdir(parents=True, exist_ok=True)

    def tearDown(self) -> None:
        self.tmpdir.cleanup()

    def test_job_list_takes_a_limit_for_exports(self) -> None:
        fx = BridgeServerFixture(
            self.root,
            processor=lambda url, **_: {"status": "error", "error": "not needed"},
            download_root=self.downloads,
        )
        try:
            for i in range(4):
                st, _, _ = fx.request(
                    "POST", "/jobs", body={"url": f"https://tidal.com/track/{200000 + i}"}
                )
                self.assertEqual(st, 202)

            def count(path: str) -> int:
                st, _, data = fx.request("GET", path)
                self.assertEqual(st, 200)
                return len(json.loads(data)["jobs"])

            self.assertEqual(count("/jobs"), 4)
            self.assertEqual(count("/jobs?limit=2"), 2)
            self.assertEqual(count("/jobs?limit=1000"), 4)
            # Nonsense falls back to something sane rather than failing the request.
            self.assertEqual(count("/jobs?limit=abc"), 4)
            self.assertEqual(count("/jobs?limit=0"), 1)
        finally:
            fx.close()

    def test_concurrent_reads_and_writes_no_lock_races(self) -> None:
        def slow_processor(url, *, download_root=None, **_):
            time.sleep(0.02)
            out = Path(download_root) / f"{hashlib.md5(url.encode()).hexdigest()[:8]}.flac"
            out.write_bytes(b"fLaCdata")
            return {"status": "downloaded", "file": str(out), "track": {"title": "Concurrent"}}

        fx = BridgeServerFixture(self.root, processor=slow_processor, download_root=self.downloads)
        try:
            job_ids: list[str] = []
            for i in range(6):
                tid = f"https://tidal.com/track/{100000 + i}"
                st, _, data = fx.request("POST", "/jobs", body={"url": tid})
                self.assertEqual(st, 202)
                job_ids.append(json.loads(data)["id"])

            def reader(idx: int) -> list[int]:
                codes: list[int] = []
                for _ in range(15):
                    jid = job_ids[idx % len(job_ids)]
                    st1, _, _ = fx.request("GET", f"/jobs/{jid}")
                    st2, _, _ = fx.request("GET", "/jobs")
                    codes.extend([st1, st2])
                return codes

            with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
                results = list(pool.map(reader, range(10)))

            for codes in results:
                self.assertTrue(all(c == 200 for c in codes), f"unexpected codes: {codes}")

            for jid in job_ids:
                fx.wait_for_status(jid, {"downloaded"})
        finally:
            fx.close()

    def test_sqlite_persistence_across_restarts_and_recovery(self) -> None:
        db_path = self.root / "persist.db"
        flac_path = self.downloads / "persisted.flac"
        flac_path.write_bytes(b"fLaC-persisted-bytes")

        def proc(url, **_):
            return {"status": "downloaded", "file": str(flac_path), "track": {"title": "Saved"}}

        # Start instance 1, complete one job, and leave one job artificially 'running'.
        fx1 = BridgeServerFixture(
            self.root, processor=proc, db_path=db_path, download_root=self.downloads
        )
        try:
            st, _, raw = fx1.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
            self.assertEqual(st, 202)
            done_id = json.loads(raw)["id"]
            done_job = fx1.wait_for_status(done_id, {"downloaded"})
            signed_url = done_job["download_url"]

            # Insert a simulated interrupted running job directly into SQLite before shutdown.
            interrupted, _, _ = fx1.app.store.create_or_reuse(SAMPLE_TIDAL_URL)
            fx1.app.store.update(interrupted["id"], status="running")
            interrupted_id = interrupted["id"]
        finally:
            fx1.close()

        # Start instance 2 on the same SQLite DB.
        fx2 = BridgeServerFixture(
            self.root, processor=proc, db_path=db_path, download_root=self.downloads
        )
        try:
            # Previously completed job and its signed link survive restart.
            st, _, raw = fx2.request("GET", f"/jobs/{done_id}")
            self.assertEqual(st, 200)
            self.assertEqual(json.loads(raw)["status"], "downloaded")

            parsed = urlparse(signed_url)
            st_file, _, content = fx2.request(
                "GET", f"{parsed.path}?{parsed.query}", auth=False
            )
            self.assertEqual(st_file, 200)
            self.assertEqual(content, b"fLaC-persisted-bytes")

            # Interrupted running job is automatically re-queued and completes on restart.
            recovered = fx2.wait_for_status(interrupted_id, {"downloaded"})
            self.assertEqual(recovered["status"], "downloaded")
        finally:
            fx2.close()

    def test_a_second_instance_leaves_the_first_ones_jobs_alone(self) -> None:
        db_path = self.root / "live.db"
        live = bridge.JobStore(db_path)
        job, _, _ = live.create_or_reuse(SAMPLE_SPOTIFY_URL)
        live.update(job["id"], status="running")
        before = live.get(job["id"])

        real_config = bridge.BridgeConfig

        def config() -> bridge.BridgeConfig:
            return real_config(
                token=TEST_TOKEN, port=8787, db_path=db_path, download_root=self.root / "dl"
            )

        in_use = OSError(errno.EADDRINUSE, "Address already in use")
        with (
            mock.patch.object(bridge, "ThreadingHTTPServer", side_effect=in_use),
            mock.patch.object(bridge, "BridgeApp", wraps=bridge.BridgeApp) as app_cls,
        ):
            with self.assertRaises(OSError):
                bridge.create_server(config(), start_worker=False)
            app_cls.assert_not_called()

            # The remote bridge and the local helper both say so in one line and exit non-zero.
            with (
                mock.patch.object(bridge, "TOKEN", TEST_TOKEN),
                mock.patch.object(bridge, "BridgeConfig", side_effect=config),
                mock.patch.object(bridge.matcher, "capabilities", return_value={"tiddl_available": True}),
                self.assertRaises(SystemExit) as stopped,
            ):
                bridge.main()
            self.assertIn("already in use", str(stopped.exception.code))
            self.assertNotIn("\n", str(stopped.exception.code))

            err = io.StringIO()
            args = types.SimpleNamespace(dir=str(self.root / "music"), port=8787)
            with (
                mock.patch.object(diaton_helper, "data_dir", return_value=self.root),
                mock.patch.object(bridge, "BridgeConfig", side_effect=lambda **_: config()),
                mock.patch.object(sys, "stderr", err),
            ):
                self.assertEqual(diaton_helper.cmd_run(args), 1)
            self.assertIn("already in use", err.getvalue())
            self.assertEqual(err.getvalue().count("\n"), 1)
            app_cls.assert_not_called()

        # The running job was not flipped back to queued for a second worker to pick up.
        self.assertEqual(live.get(job["id"]), before)
        self.assertFalse((self.root / "dl").exists())
        live.close()

        # With the port free, the app is built after the bind and serves through the handler.
        class FakeServer:
            def __init__(self, address, handler_cls) -> None:
                self.address = address
                self.RequestHandlerClass = handler_cls

            def server_close(self) -> None:
                pass

        with mock.patch.object(bridge, "ThreadingHTTPServer", FakeServer):
            server, app = bridge.create_server(config(), start_worker=False)
        try:
            self.assertEqual(server.address, ("127.0.0.1", 8787))
            self.assertIsNot(server.RequestHandlerClass, bridge.BaseHTTPRequestHandler)
            self.assertEqual(app.store.get(job["id"])["status"], "queued")
        finally:
            app.close()

    def test_delete_and_retry_endpoints_and_dedup_before_max_queue(self) -> None:
        attempts = {"count": 0}
        out_file = self.downloads / "retry-track.flac"

        def flaky_proc(url, **_):
            attempts["count"] += 1
            if attempts["count"] == 1:
                return {"status": "error", "error": "temporary tidal 503"}
            out_file.write_bytes(b"fLaC-retried")
            return {"status": "downloaded", "file": str(out_file)}

        fx = BridgeServerFixture(self.root, processor=flaky_proc, download_root=self.downloads)
        try:
            st, _, raw = fx.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
            self.assertEqual(st, 202)
            job_id = json.loads(raw)["id"]
            failed = fx.wait_for_status(job_id, {"error"})
            self.assertIn("503", failed["error"])

            # Retry failed job -> 202 -> downloaded.
            st_retry, _, retry_raw = fx.request("POST", f"/jobs/{job_id}/retry")
            self.assertEqual(st_retry, 202)
            self.assertEqual(json.loads(retry_raw)["status"], "queued")
            done = fx.wait_for_status(job_id, {"downloaded"})
            self.assertEqual(done["status"], "downloaded")

            # Retrying an already-downloaded job returns 409.
            st_conflict, _, _ = fx.request("POST", f"/jobs/{job_id}/retry")
            self.assertEqual(st_conflict, 409)

            # DELETE with ?delete_file=1 removes job and file.
            st_del, _, del_raw = fx.request("DELETE", f"/jobs/{job_id}?delete_file=1")
            self.assertEqual(st_del, 200)
            self.assertTrue(json.loads(del_raw)["file_deleted"])
            self.assertFalse(out_file.exists())
            st_gone, _, _ = fx.request("GET", f"/jobs/{job_id}")
            self.assertEqual(st_gone, 404)
        finally:
            fx.close()

        # Dedup check must happen before max_queue rejection.
        fx_cap = BridgeServerFixture(
            self.root / "cap", max_queue=1, start_worker=False
        )
        try:
            st1, _, raw1 = fx_cap.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
            self.assertEqual(st1, 202)
            first_id = json.loads(raw1)["id"]

            # Re-posting same URL reuses job even though queue is at max_queue=1.
            st2, _, raw2 = fx_cap.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
            self.assertEqual(st2, 202)
            self.assertEqual(json.loads(raw2)["id"], first_id)

            # Posting a different URL returns 429.
            st3, _, _ = fx_cap.request("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL_2})
            self.assertEqual(st3, 429)
        finally:
            fx_cap.close()

    def test_disk_quota_and_ttl_pruning(self) -> None:
        db_file = self.downloads / ".crate-bridge.db"
        db_file.write_bytes(b"sqlite")

        old_file = self.downloads / "old.flac"
        mid_file = self.downloads / "mid.flac"
        new_file = self.downloads / "new.flac"
        protected_file = self.downloads / "protected.flac"

        for f, size in ((old_file, 2048), (mid_file, 2048), (new_file, 2048), (protected_file, 2048)):
            f.write_bytes(b"x" * size)

        now_ts = 1_700_000_000.0
        os.utime(old_file, (now_ts - 7200, now_ts - 7200))
        os.utime(protected_file, (now_ts - 7200, now_ts - 7200))
        os.utime(mid_file, (now_ts - 1800, now_ts - 1800))
        os.utime(new_file, (now_ts - 60, now_ts - 60))

        # TTL = 1h deletes old_file but preserves protected_file and db_file.
        # Quota = 3000 bytes (in GB) then also evicts mid_file, keeping new_file.
        removed = bridge.prune_download_root(
            self.downloads,
            max_gb=3000 / (1024**3),
            ttl_hours=1.0,
            protected_paths={protected_file},
            current_time=now_ts,
        )
        self.assertIn(old_file.resolve(), removed)
        self.assertIn(mid_file.resolve(), removed)
        self.assertFalse(old_file.exists())
        self.assertFalse(mid_file.exists())
        self.assertTrue(new_file.exists())
        self.assertTrue(protected_file.exists())
        self.assertTrue(db_file.exists())

    def test_health_endpoint_shape(self) -> None:
        fx = BridgeServerFixture(
            self.root / "health",
            start_worker=False,
            capabilities_fn=lambda: {
                "tiddl_available": True,
                "ffmpeg_available": False,
                "ffprobe_available": True,
                "mutagen_available": True,
            },
        )
        try:
            st, _, raw = fx.request("GET", "/health")
            self.assertEqual(st, 200)
            payload = json.loads(raw)
            self.assertTrue(payload["ok"])
            self.assertEqual(payload["status"], "ok")
            self.assertFalse(payload["music_py_exists"])
            self.assertTrue(payload["tiddl_available"])
            self.assertFalse(payload["ffmpeg_available"])
            self.assertTrue(payload["mutagen_available"])
            self.assertEqual(payload["formats"], list(matcher.SUPPORTED_FORMATS))
        finally:
            fx.close()


class TestMatcherTaggingAndSubprocess(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmpdir.name)

    def tearDown(self) -> None:
        self.tmpdir.cleanup()

    def test_isrc_first_matching_and_duration_drift_warning(self) -> None:
        class FakeTidalClient:
            def __init__(self) -> None:
                self.isrc_calls: list[str] = []
                self.search_calls: list[str] = []

            def search_by_isrc(self, isrc: str):
                self.isrc_calls.append(isrc)
                return [
                    {
                        "id": 111,
                        "title": "Deep Cut",
                        "version": "Extended Mix",
                        "artists": [{"name": "DJ One"}],
                        "album": {"title": "Club EP", "releaseDate": "2024-05-01"},
                        "duration": 360,
                        "isrc": "USRC12345678",
                        "audioQuality": "LOSSLESS",
                        "mediaMetadata": {"tags": ["LOSSLESS"]},
                    },
                    {
                        "id": 222,
                        "title": "Deep Cut",
                        "version": "Extended Mix",
                        "artists": [{"name": "DJ One"}],
                        "album": {"title": "Club EP", "releaseDate": "2024-05-01"},
                        "duration": 360,
                        "isrc": "USRC12345678",
                        "audioQuality": "HI_RES_LOSSLESS",
                        "mediaMetadata": {"tags": ["HIRES_LOSSLESS"]},
                    },
                ]

            def search_tracks(self, query: str, limit: int = 15):
                self.search_calls.append(query)
                return []

        fake_client = FakeTidalClient()
        downloaded = self.root / "Deep Cut [222].flac"
        downloaded.write_bytes(b"fLaC-hi-res")

        # Spotify duration_ms = 200s vs actual Tidal 360s -> triggers duration drift warning!
        with (
            mock.patch.object(matcher, "download_with_tiddl", return_value=(downloaded, False)) as dl_mock,
            mock.patch.object(
                matcher,
                "probe_audio",
                return_value={"codec": "FLAC", "bit_depth": 24, "sample_rate_hz": 96000, "duration_s": 360.0},
            ),
            mock.patch.object(matcher, "tag_audio_file", return_value={"tagged": True}),
        ):
            res = matcher.process_download(
                SAMPLE_SPOTIFY_URL,
                metadata={
                    "title": "Deep Cut",
                    "artist": "DJ One",
                    "isrc": "USRC12345678",
                    "duration_ms": 200_000,
                    "bpm": 126,
                    "camelot": "8A",
                },
                download_root=self.root,
                tidal_client=fake_client,
            )

        self.assertEqual(fake_client.isrc_calls, ["USRC12345678"])
        self.assertEqual(fake_client.search_calls, [])
        dl_mock.assert_called_once()
        self.assertEqual(dl_mock.call_args.args[0], 222)  # HI_RES_LOSSLESS chosen
        self.assertEqual(res["status"], "downloaded")
        self.assertEqual(res["match_method"], "isrc")
        self.assertEqual(res["duration_drift_s"], 160.0)
        self.assertTrue(any("Duration differs" in w for w in res.get("warnings", [])))

    def test_ambiguous_search_returns_enriched_candidates(self) -> None:
        raw_items = [
            {
                "id": 301,
                "title": "Night Drive",
                "version": "Radio Edit",
                "artists": [{"name": "Synth Act"}],
                "album": {"title": "Night Drive Single", "releaseDate": "2023-08-12"},
                "duration": 195,
                "audioQuality": "LOSSLESS",
                "mediaMetadata": {"tags": ["LOSSLESS"]},
            },
            {
                "id": 302,
                "title": "Night Drive",
                "version": "Extended Mix",
                "artists": [{"name": "Synth Act"}],
                "album": {"title": "Night Drive EP", "releaseDate": "2023-08-12"},
                "duration": 390,
                "audioQuality": "HI_RES_LOSSLESS",
                "mediaMetadata": {"tags": ["HIRES_LOSSLESS"]},
            },
        ]
        chosen, candidates, _ = matcher.select_best_candidate(
            raw_items, {"title": "Night Drive", "artist": "Synth Act"}
        )
        self.assertIsNone(chosen)
        self.assertEqual(len(candidates), 2)
        for cand in candidates:
            for field in (
                "id",
                "title",
                "artist",
                "album",
                "year",
                "duration_s",
                "duration_seconds",
                "codec",
                "bit_depth",
                "sample_rate",
                "url",
            ):
                self.assertIn(field, cand)
            self.assertTrue(cand["url"].startswith("https://tidal.com/track/"))

    def test_a_different_remix_or_variant_is_never_picked_silently(self) -> None:
        wanted = {"title": "Glue - Bicep Remix", "artist": "Bicep", "duration_ms": 300_000}

        def item(version: str | None, duration: int = 300) -> dict:
            return {
                "id": 900,
                "title": "Glue",
                "version": version,
                "artists": [{"name": "Bicep"}],
                "duration": duration,
                "audioQuality": "LOSSLESS",
            }

        # The remix asked for, however the service words it.
        chosen, _, method = matcher.select_best_candidate([item("Bicep Remix")], wanted)
        self.assertEqual((chosen or {}).get("id"), 900)
        self.assertEqual(method, "search")

        # Someone else's remix of the same track is a question for the user.
        chosen, candidates, method = matcher.select_best_candidate([item("Hammer Remix")], wanted)
        self.assertIsNone(chosen)
        self.assertEqual(method, "ambiguous")
        self.assertEqual(len(candidates), 1)

        # Variants no keyword list knows about.
        plain = {"title": "Glue", "artist": "Bicep", "duration_ms": 300_000}
        for version in ("Acapella", "Demo", "Clean", "Mono"):
            chosen, _, _ = matcher.select_best_candidate([item(version)], plain)
            self.assertIsNone(chosen, version)

        # Wording that means the same recording still matches.
        for version in (None, "Original Mix", "Album Version"):
            chosen, _, _ = matcher.select_best_candidate([item(version)], plain)
            self.assertIsNotNone(chosen, version)
        self.assertEqual(
            matcher.extract_version_descriptors("Song - Remastered 2011"),
            matcher.extract_version_descriptors("Song", "2011 Remaster"),
        )
        self.assertEqual(matcher.extract_version_descriptors("Song (feat. Someone)"), set())

        # A lone result of the wrong length is not taken on title and artist alone.
        chosen, _, method = matcher.select_best_candidate([item(None, duration=420)], plain)
        self.assertIsNone(chosen)
        self.assertEqual(method, "ambiguous")

    def test_tagging_an_existing_file_fills_gaps_and_keeps_what_is_there(self) -> None:
        flac_file = self.root / "mine.flac"
        aiff_file = self.root / "mine.aiff"
        flac_file.write_bytes(b"fLaC")
        aiff_file.write_bytes(b"FORM")
        saved: dict = {}

        class FakeFLAC(dict):
            def __init__(self, path: str) -> None:
                super().__init__({"COMMENT": ["peak time, play after 1am"], "BPM": ["125"]})

            def save(self) -> None:
                saved["flac"] = dict(self)

        class FakeID3Tags:
            def __init__(self) -> None:
                self.frames: list = [("COMM", "my own note")]

            def delall(self, key: str) -> None:
                self.frames = [f for f in self.frames if f[0] != key]

            def getall(self, key: str) -> list:
                return [f for f in self.frames if f[0] == key]

            def add(self, frame) -> None:
                self.frames.append((frame["frame"], frame))

        class FakeAIFF:
            def __init__(self, path: str) -> None:
                self.tags = FakeID3Tags()

            def save(self, v2_version: int = 4) -> None:
                saved["aiff"] = list(self.tags.frames)

        fake_flac_mod = types.ModuleType("mutagen.flac")
        fake_flac_mod.FLAC = FakeFLAC
        fake_aiff_mod = types.ModuleType("mutagen.aiff")
        fake_aiff_mod.AIFF = FakeAIFF
        fake_id3_mod = types.ModuleType("mutagen.id3")
        for name in ("TBPM", "TKEY", "COMM", "TSRC"):
            setattr(fake_id3_mod, name, lambda _n=name, **kw: {"frame": _n, **kw})

        meta = {"bpm": 124.4, "camelot": "8A", "key": "Am"}
        with mock.patch.dict(
            sys.modules,
            {
                "mutagen": types.ModuleType("mutagen"),
                "mutagen.flac": fake_flac_mod,
                "mutagen.aiff": fake_aiff_mod,
                "mutagen.id3": fake_id3_mod,
            },
        ):
            matcher.tag_audio_file(flac_file, meta, overwrite=False)
            self.assertEqual(saved["flac"]["COMMENT"], ["peak time, play after 1am"])
            self.assertEqual(saved["flac"]["BPM"], ["125"])
            self.assertEqual(saved["flac"]["INITIALKEY"], ["8A"])  # the gap is filled

            matcher.tag_audio_file(aiff_file, meta, overwrite=False)
            self.assertIn(("COMM", "my own note"), saved["aiff"])
            self.assertEqual(len([f for f in saved["aiff"] if f[0] == "COMM"]), 1)
            self.assertIn("TKEY", [name for name, _ in saved["aiff"]])

            # A file the bridge has just downloaded is still tagged in full.
            matcher.tag_audio_file(flac_file, meta)
            self.assertEqual(saved["flac"]["BPM"], ["124"])

        # The "already downloaded" path is the one that must not overwrite.
        with mock.patch.object(matcher, "tag_audio_file", return_value={"tagged": True}) as tag:
            with mock.patch.object(matcher, "probe_audio", return_value={}):
                matcher._postprocess_result(
                    {"status": "exists", "file": str(flac_file)},
                    metadata=meta,
                    output_format="flac",
                    download_root=self.root,
                    timeout=60,
                )
                self.assertFalse(tag.call_args.kwargs["overwrite"])
                matcher._postprocess_result(
                    {"status": "downloaded", "file": str(flac_file)},
                    metadata=meta,
                    output_format="flac",
                    download_root=self.root,
                    timeout=60,
                )
                self.assertTrue(tag.call_args.kwargs["overwrite"])

    def test_dj_tagging_flac_aiff_and_missing_mutagen(self) -> None:
        flac_file = self.root / "track.flac"
        aiff_file = self.root / "track.aiff"
        flac_file.write_bytes(b"fLaC")
        aiff_file.write_bytes(b"FORM")

        saved_flac: dict = {}
        saved_aiff_frames: list = []
        saved_aiff_version: list[int] = []

        class FakeFLAC(dict):
            def __init__(self, path: str) -> None:
                super().__init__()
                self.pictures = ["existing-cover-art"]
                self.path = path

            def save(self) -> None:
                saved_flac["tags"] = dict(self)
                saved_flac["pictures"] = list(self.pictures)

        class FakeID3Tags:
            def __init__(self) -> None:
                self.frames: list = [("APIC", "existing-apic")]

            def delall(self, key: str) -> None:
                self.frames = [f for f in self.frames if f[0] != key]

            def getall(self, key: str) -> list:
                return [f for f in self.frames if f[0] == key]

            def add(self, frame) -> None:
                self.frames.append((frame["frame"], frame))

        class FakeAIFF:
            def __init__(self, path: str) -> None:
                self.path = path
                self.tags = FakeID3Tags()

            def save(self, v2_version: int = 4) -> None:
                saved_aiff_version.append(v2_version)
                saved_aiff_frames.clear()
                saved_aiff_frames.extend(self.tags.frames)

        fake_mutagen = types.ModuleType("mutagen")
        fake_flac_mod = types.ModuleType("mutagen.flac")
        fake_flac_mod.FLAC = FakeFLAC
        fake_aiff_mod = types.ModuleType("mutagen.aiff")
        fake_aiff_mod.AIFF = FakeAIFF
        fake_id3_mod = types.ModuleType("mutagen.id3")
        fake_id3_mod.TBPM = lambda **kw: {"frame": "TBPM", **kw}
        fake_id3_mod.TKEY = lambda **kw: {"frame": "TKEY", **kw}
        fake_id3_mod.COMM = lambda **kw: {"frame": "COMM", **kw}
        fake_id3_mod.TSRC = lambda **kw: {"frame": "TSRC", **kw}

        dj_meta = {
            "bpm": 124.4,
            "key": "Am",
            "camelot": "8A",
            "energy": 0.78,
            "isrc": "USRC17607839",
        }
        with mock.patch.dict(
            sys.modules,
            {
                "mutagen": fake_mutagen,
                "mutagen.flac": fake_flac_mod,
                "mutagen.aiff": fake_aiff_mod,
                "mutagen.id3": fake_id3_mod,
            },
        ):
            r1 = matcher.tag_audio_file(flac_file, dj_meta)
            self.assertTrue(r1["tagged"])
            self.assertEqual(saved_flac["tags"]["BPM"], ["124"])
            self.assertEqual(saved_flac["tags"]["INITIALKEY"], ["8A"])
            self.assertEqual(saved_flac["tags"]["COMMENT"], ["8A · Am · Energy 78%"])
            self.assertEqual(saved_flac["tags"]["ISRC"], ["USRC17607839"])
            self.assertEqual(saved_flac["pictures"], ["existing-cover-art"])

            r2 = matcher.tag_audio_file(aiff_file, dj_meta)
            self.assertTrue(r2["tagged"])
            frame_names = [name for name, _ in saved_aiff_frames]
            self.assertIn("APIC", frame_names)  # cover art preserved
            self.assertIn("TBPM", frame_names)
            self.assertIn("TKEY", frame_names)
            self.assertIn("COMM", frame_names)
            self.assertIn("TSRC", frame_names)
            # ID3v2.3 with UTF-16 text, which is what ffmpeg wrote and what CDJs read.
            self.assertEqual(saved_aiff_version, [3])
            written = [frame for name, frame in saved_aiff_frames if name != "APIC"]
            self.assertEqual({frame["encoding"] for frame in written}, {1})

        # Missing mutagen is non-fatal and returns a warning.
        with mock.patch.dict(sys.modules, {"mutagen.flac": None}):
            r3 = matcher.tag_audio_file(flac_file, dj_meta)
            self.assertFalse(r3["tagged"])
            self.assertIn("mutagen", r3.get("warning", ""))

    def test_aiff_transcode_invokes_cdj_safe_ffmpeg_and_handles_missing_binary(self) -> None:
        src = self.root / "club.flac"
        src.write_bytes(b"fLaC-data")

        def fake_run(cmd, **_):
            # Last arg is temp .aiff path; write fake AIFF header.
            Path(cmd[-1]).write_bytes(b"FORM-aiff-output")
            return subprocess.CompletedProcess(cmd, 0, "", "")

        with (
            mock.patch.object(matcher, "find_ffmpeg", return_value="/usr/bin/ffmpeg"),
            mock.patch.object(matcher, "run_subprocess", side_effect=fake_run) as run_mock,
        ):
            out = matcher.transcode_to_aiff(src, download_root=self.root)
            self.assertEqual(out.suffix, ".aiff")
            self.assertEqual(out.read_bytes(), b"FORM-aiff-output")
            argv = run_mock.call_args.args[0]
            self.assertIn("pcm_s16be", argv)
            self.assertIn("44100", argv)

        with mock.patch.object(matcher, "find_ffmpeg", return_value=None):
            with self.assertRaises(RuntimeError):
                matcher.transcode_to_aiff(src, download_root=self.root)

    def test_existing_file_lookup_matches_the_exact_id_and_the_right_format(self) -> None:
        def touch(name: str, mtime: float) -> Path:
            path = self.root / name
            path.write_bytes(b"x")
            os.utime(path, (mtime, mtime))
            return path.resolve()

        other = touch("Artist - Other [1234567].flac", 300)
        files = matcher._snapshot_audio_files(self.root)
        # 123456 is not "[1234567]", however new that file is.
        self.assertIsNone(matcher._existing_file_for_id(files, 123456))
        self.assertEqual(matcher._existing_file_for_id(files, 1234567), other)

        aiff = touch("Artist - Track [123456].aiff", 200)
        files = matcher._snapshot_audio_files(self.root)
        # Only an AIFF of this track: fine for AIFF, never handed back as the FLAC.
        self.assertEqual(matcher._existing_file_for_id(files, 123456, "aiff"), aiff)
        self.assertIsNone(matcher._existing_file_for_id(files, 123456, "flac"))
        self.assertEqual(
            matcher._find_downloaded_file(self.root, files, "", 123456, "flac"), (None, False)
        )

        flac = touch("Artist - Track [123456].flac", 100)
        files = matcher._snapshot_audio_files(self.root)
        # Both there: each request gets its own, though the AIFF is the newer file.
        self.assertEqual(matcher._existing_file_for_id(files, 123456, "flac"), flac)
        self.assertEqual(matcher._existing_file_for_id(files, 123456, "aiff"), aiff)
        self.assertEqual(
            matcher._find_downloaded_file(self.root, files, "", 123456, "flac"), (flac, True)
        )

        # An AIFF request with an AIFF on disk does not run tiddl at all.
        with mock.patch.object(matcher, "run_subprocess") as run_mock:
            self.assertEqual(
                matcher.download_with_tiddl(123456, download_root=self.root, output_format="aiff"),
                (aiff, True),
            )
            run_mock.assert_not_called()

        # With only the FLAC, an AIFF request gets the FLAC to transcode.
        aiff.unlink()
        files = matcher._snapshot_audio_files(self.root)
        self.assertEqual(matcher._existing_file_for_id(files, 123456, "aiff"), flac)

    def test_aiff_request_removes_only_the_flac_it_downloaded(self) -> None:
        def fake_run(cmd, **_):
            Path(cmd[-1]).write_bytes(b"FORM-aiff-output")
            return subprocess.CompletedProcess(cmd, 0, "", "")

        def postprocess(status: str, source: Path, root: Path | None = None) -> dict:
            with (
                mock.patch.object(matcher, "find_ffmpeg", return_value="/usr/bin/ffmpeg"),
                mock.patch.object(matcher, "run_subprocess", side_effect=fake_run),
                mock.patch.object(matcher, "tag_audio_file", return_value={"tagged": True}),
                mock.patch.object(matcher, "probe_audio", return_value={}),
            ):
                return matcher._postprocess_result(
                    {"status": status, "file": str(source)},
                    metadata={},
                    output_format="aiff",
                    download_root=root or self.root,
                    timeout=60,
                )

        fetched = self.root / "Artist - New [1].flac"
        fetched.write_bytes(b"fLaC")
        result = postprocess("downloaded", fetched)
        self.assertEqual(result["file"], str(fetched.with_suffix(".aiff").resolve()))
        self.assertTrue(Path(result["file"]).is_file())
        self.assertFalse(fetched.exists(), "the FLAC fetched only for the AIFF is left behind")

        # A FLAC that was already there is the user's, from an earlier FLAC request.
        kept = self.root / "Artist - Mine [2].flac"
        kept.write_bytes(b"fLaC")
        result = postprocess("exists", kept)
        self.assertTrue(Path(result["file"]).is_file())
        self.assertTrue(kept.exists())

        # A failed transcode loses nothing.
        failing = self.root / "Artist - Fails [3].flac"
        failing.write_bytes(b"fLaC")
        with (
            mock.patch.object(matcher, "find_ffmpeg", return_value="/usr/bin/ffmpeg"),
            mock.patch.object(
                matcher,
                "run_subprocess",
                return_value=subprocess.CompletedProcess([], 1, "", "boom"),
            ),
        ):
            result = matcher._postprocess_result(
                {"status": "downloaded", "file": str(failing)},
                metadata={},
                output_format="aiff",
                download_root=self.root,
                timeout=60,
            )
        self.assertEqual(result["status"], "error")
        self.assertTrue(failing.exists())

        # Nothing outside the download root is ever touched.
        inside = self.root / "inside"
        inside.mkdir()
        outside = self.root / "Artist - Elsewhere [4].flac"
        outside.write_bytes(b"fLaC")
        result = postprocess("downloaded", outside, root=inside)
        self.assertEqual(result["status"], "error")
        self.assertTrue(outside.exists())

        # An AIFF that was already there needs no ffmpeg, and is not removed as its own source.
        ready = self.root / "Artist - Ready [5].aiff"
        ready.write_bytes(b"FORM")
        with (
            mock.patch.object(matcher, "find_ffmpeg", return_value=None),
            mock.patch.object(matcher, "tag_audio_file", return_value={"tagged": False}),
            mock.patch.object(matcher, "probe_audio", return_value={}),
        ):
            result = matcher._postprocess_result(
                {"status": "downloaded", "file": str(ready)},
                metadata={},
                output_format="aiff",
                download_root=self.root,
                timeout=60,
            )
        self.assertEqual(result["format"], "aiff")
        self.assertTrue(ready.exists())

    @unittest.skipUnless(matcher.mutagen_available(), "mutagen is not installed")
    def test_aiff_tags_are_written_as_id3v23_by_the_real_mutagen(self) -> None:
        from mutagen.aiff import AIFF

        # The smallest valid AIFF: a COMM chunk (stereo, 16-bit, 44.1 kHz) and four silent frames.
        rate_44100 = bytes.fromhex("400eac44000000000000")
        comm = b"COMM" + struct.pack(">IhIh", 18, 2, 4, 16) + rate_44100
        ssnd = b"SSND" + struct.pack(">III", 8 + 16, 0, 0) + bytes(16)
        path = self.root / "real.aiff"
        path.write_bytes(b"FORM" + struct.pack(">I", 4 + len(comm) + len(ssnd)) + b"AIFF" + comm + ssnd)

        outcome = matcher.tag_audio_file(
            path, {"bpm": 124, "camelot": "8A", "key": "Am", "comment": "Zürich edit", "isrc": "USRC17607839"}
        )
        self.assertEqual(outcome, {"tagged": True, "format": "aiff"})

        tags = AIFF(str(path)).tags
        self.assertEqual(tags.version, (2, 3, 0))
        self.assertEqual(tags["TBPM"].text, ["124"])
        self.assertEqual(tags["TKEY"].text, ["8A"])
        self.assertEqual(tags.getall("COMM")[0].text, ["8A · Am · Zürich edit"])
        for frame in tags.values():
            self.assertEqual(int(frame.encoding), 1, frame.FrameID)

    def test_subprocess_timeout_kills_process_group(self) -> None:
        pid_file = self.root / "grandchild.pid"
        script = (
            f"sleep 30 & echo $! > {pid_file}; wait"
        )
        with self.assertRaises(subprocess.TimeoutExpired):
            matcher.run_subprocess(["/bin/sh", "-c", script], timeout=1)

        # Wait briefly and confirm the grandchild sleep process was killed too.
        time.sleep(0.1)
        if pid_file.exists():
            grandchild_pid = int(pid_file.read_text().strip())
            with self.assertRaises(ProcessLookupError):
                os.kill(grandchild_pid, 0)

    def test_portability_and_scrubbed_personal_hostnames(self) -> None:
        bridge_src = (BRIDGE_DIR / "bridge.py").read_text(encoding="utf-8")
        self.assertTrue(bridge_src.startswith("#!/usr/bin/env python3\n"))

        files_to_check = [
            BRIDGE_DIR / "bridge.py",
            BRIDGE_DIR / "matcher.py",
            BRIDGE_DIR / "diaton-bridge.env.example",
            BRIDGE_DIR / "diaton-bridge.service",
            BRIDGE_DIR.parent / "docs" / "BRIDGE.md",
        ]
        for path in files_to_check:
            text = path.read_text(encoding="utf-8")
            self.assertNotRegex(text, r"tail[0-9a-f]{6}\.ts\.net", f"leaked tailnet host in {path}")


SPOTIFY_ORIGIN = "https://xpui.app.spotify.com"


class TestLocalHelper(unittest.TestCase):
    """The local helper: no token, so the Host and Origin checks are the whole defence."""

    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmpdir.name)
        self.music = self.root / "music"
        self.music.mkdir()
        self.track = self.music / "Artist - Track [123].flac"
        self.track.write_bytes(b"fLaC0123456789abcdef")
        self.logins: list[str] = []
        self.revealed: list[Path] = []

        def processor(url, **_):
            return {"status": "downloaded", "format": "flac", "file": str(self.track)}

        def login():
            self.logins.append("start")
            return {"status": "pending", "url": "https://link.tidal.com/ABCDE"}

        def reveal(path):
            self.revealed.append(path)
            return True

        self.fixture = BridgeServerFixture(
            self.root,
            token="",
            local=True,
            public_url="",
            download_root=self.music,
            processor=processor,
            login_fn=login,
            reveal_fn=reveal,
            capabilities_fn=lambda: {
                "tiddl_available": True,
                "tidal_signed_in": False,
                "ffmpeg_available": False,
                "ffprobe_available": False,
                "mutagen_available": True,
            },
        )

    def tearDown(self) -> None:
        self.fixture.close()
        self.tmpdir.cleanup()

    def spotify(self, method, path, **kwargs):
        headers = {"Origin": SPOTIFY_ORIGIN, **kwargs.pop("headers", {})}
        return self.fixture.request(method, path, headers=headers, auth=False, **kwargs)

    def test_spotify_on_loopback_needs_no_token(self) -> None:
        status, _, data = self.spotify("GET", "/health")
        self.assertEqual(status, 200)
        health = json.loads(data)
        self.assertEqual(health["mode"], "local")
        self.assertFalse(health["tidal_signed_in"])
        self.assertEqual(health["download_root"], str(self.music.resolve()))

    def test_other_sites_and_rebound_hosts_are_refused(self) -> None:
        body = {"url": SAMPLE_SPOTIFY_URL}
        evil = self.fixture.request(
            "POST", "/jobs", body=body, headers={"Origin": "https://evil.example"}, auth=False
        )
        self.assertEqual(evil[0], 401)
        no_origin = self.fixture.request("POST", "/jobs", body=body, auth=False)
        self.assertEqual(no_origin[0], 401, "a POST always carries Origin from a browser")
        rebound = self.spotify("GET", "/health", headers={"Host": "evil.example:8787"})
        self.assertEqual(rebound[0], 401)
        delete = self.fixture.request("DELETE", f"/jobs/{'0' * 32}", auth=False)
        self.assertEqual(delete[0], 401)

    def test_get_without_origin_is_allowed_on_loopback(self) -> None:
        status, _, _ = self.fixture.request("GET", "/health", auth=False)
        self.assertEqual(status, 200)

    def test_private_network_preflight_is_answered(self) -> None:
        status, headers, _ = self.spotify(
            "OPTIONS",
            "/jobs",
            headers={
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Private-Network": "true",
            },
        )
        self.assertEqual(status, 204)
        self.assertEqual(headers.get("access-control-allow-private-network"), "true")
        self.assertEqual(headers.get("access-control-allow-origin"), SPOTIFY_ORIGIN)

    def test_finished_jobs_say_the_file_is_already_saved(self) -> None:
        status, _, data = self.spotify("POST", "/jobs", body={"url": SAMPLE_SPOTIFY_URL})
        self.assertEqual(status, 202)
        job_id = json.loads(data)["id"]
        deadline = time.time() + 5
        while time.time() < deadline:
            job = json.loads(self.spotify("GET", f"/jobs/{job_id}")[2])
            if job["status"] == "downloaded":
                break
            time.sleep(0.02)
        self.assertTrue(job["saved_locally"])
        self.assertIsNone(job["download_url"])

        status, _, data = self.spotify("POST", f"/jobs/{job_id}/reveal")
        self.assertEqual(status, 200)
        self.assertTrue(json.loads(data)["revealed"])
        self.assertEqual(self.revealed, [self.track.resolve()])

    def test_sign_in_hands_back_the_tidal_link(self) -> None:
        status, _, data = self.spotify("POST", "/auth/login")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(data)["url"], "https://link.tidal.com/ABCDE")
        self.assertEqual(self.logins, ["start"])

    def test_local_mode_refuses_to_listen_beyond_loopback(self) -> None:
        config = bridge.BridgeConfig(token="", local=True, port=0, download_root=self.music,
                                     db_path=self.root / "other.db")
        with self.assertRaises(ValueError):
            bridge.create_server(config, host="0.0.0.0", start_worker=False)

    def test_remote_mode_still_needs_the_token_and_cannot_reveal(self) -> None:
        remote = BridgeServerFixture(self.root / "remote", processor=lambda url, **_: {})
        try:
            self.assertEqual(remote.request("GET", "/health", auth=False,
                                            headers={"Origin": SPOTIFY_ORIGIN})[0], 401)
            status, _, _ = remote.request("POST", f"/jobs/{'a' * 32}/reveal")
            self.assertEqual(status, 404)
        finally:
            remote.close()


class TestTidalSignIn(unittest.TestCase):
    def test_signed_in_reads_tiddl_auth_file(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "auth.json"
            self.assertFalse(tidal_auth.signed_in(path))
            path.write_text(json.dumps({"token": None, "refresh_token": None}))
            self.assertFalse(tidal_auth.signed_in(path))
            path.write_text(json.dumps({"token": "t", "refresh_token": "r", "expires_at": 1}))
            self.assertTrue(tidal_auth.signed_in(path))

    def test_parses_the_device_link_from_tiddl_output(self) -> None:
        line = "Go to 'https://link.tidal.com/QWERT' and complete authentication!\n"
        self.assertEqual(tidal_auth.parse_login_url(line), "https://link.tidal.com/QWERT")
        self.assertIsNone(tidal_auth.parse_login_url("Authenticating..."))

    def test_login_runner_reuses_a_pending_login(self) -> None:
        started: list[list[str]] = []

        class FakeProc:
            def __init__(self, cmd, **_):
                started.append(cmd)
                self.stdout = io.StringIO("Go to 'https://link.tidal.com/ZXCVB' and complete!\n")

            def poll(self):
                return None

            def wait(self):
                return 0

            def kill(self):
                pass

        runner = tidal_auth.LoginRunner(
            find_tiddl=lambda: "/bin/tiddl", is_signed_in=lambda: False, popen=FakeProc
        )
        first = runner.start()
        second = runner.start()
        self.assertEqual(first, {"status": "pending", "url": "https://link.tidal.com/ZXCVB"})
        self.assertEqual(second, first)
        self.assertEqual(started, [["/bin/tiddl", "auth", "login", "--no-browser"]])

    def test_login_runner_gives_up_on_a_silent_tiddl_and_can_be_used_again(self) -> None:
        procs: list = []

        class SilentOutput:
            """A pipe on which nothing arrives until the process is killed."""

            def __init__(self) -> None:
                self.closed = threading.Event()

            def __iter__(self):
                return self

            def __next__(self) -> str:
                self.closed.wait(timeout=10)
                raise StopIteration

        class SilentProc:
            def __init__(self, cmd, **_):
                self.stdout = SilentOutput()
                self.killed = False
                self.waited = False
                procs.append(self)

            def poll(self):
                return -9 if self.killed else None

            def wait(self):
                self.waited = True
                return -9

            def kill(self):
                self.killed = True
                self.stdout.closed.set()

        runner = tidal_auth.LoginRunner(
            find_tiddl=lambda: "/bin/tiddl", is_signed_in=lambda: False, popen=SilentProc
        )
        outcomes: list[dict] = []

        def attempt() -> None:
            outcomes.append(runner.start())

        with mock.patch.object(tidal_auth, "LOGIN_URL_TIMEOUT_S", 0.05):
            # The second call is the one that used to hang for good, waiting on the lock.
            for _ in range(2):
                thread = threading.Thread(target=attempt, daemon=True)
                thread.start()
                thread.join(timeout=5)
                self.assertFalse(thread.is_alive(), "sign-in is stuck on a tiddl that prints nothing")

        self.assertEqual(
            outcomes, [{"status": "error", "error": "tiddl did not print a sign-in link"}] * 2
        )
        self.assertEqual(len(procs), 2)
        self.assertTrue(all(proc.killed and proc.waited for proc in procs))
        self.assertFalse(runner._lock.locked())

    def test_login_runner_skips_when_already_signed_in(self) -> None:
        runner = tidal_auth.LoginRunner(find_tiddl=lambda: None, is_signed_in=lambda: True)
        self.assertEqual(runner.start(), {"status": "signed_in"})


class TestTiddlAndProbing(unittest.TestCase):
    def test_uses_the_tiddl_3_command_line(self) -> None:
        cmd = matcher.tiddl_download_command("tiddl", "https://tidal.com/track/9", Path("/m"))
        self.assertEqual(cmd[:2], ["tiddl", "download"])
        self.assertEqual(cmd[-2:], ["url", "https://tidal.com/track/9"])
        self.assertIn("--path", cmd)
        self.assertIn("{item.id}", cmd[cmd.index("--output") + 1])

    def test_finds_tiddl_next_to_the_interpreter(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            fake_python = Path(tmp) / "python"
            (Path(tmp) / "tiddl").write_text("")
            with mock.patch.object(matcher.sys, "executable", str(fake_python)), \
                    mock.patch.dict(os.environ, {"TIDDL_BIN": ""}):
                self.assertEqual(matcher.find_tiddl(), str(Path(tmp) / "tiddl"))

    def test_probes_with_mutagen_when_ffprobe_is_missing(self) -> None:
        stream = types.SimpleNamespace(
            sample_rate=44100, bits_per_sample=16, channels=2, length=213.571, bitrate=942065
        )
        fake_mutagen = types.SimpleNamespace(File=lambda _: types.SimpleNamespace(info=stream))
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "a.flac"
            path.write_bytes(b"fLaC")
            with mock.patch.object(matcher, "find_ffprobe", return_value=None), \
                    mock.patch.dict(sys.modules, {"mutagen": fake_mutagen}):
                info = matcher.probe_audio(path)
        self.assertEqual(info["sample_rate_hz"], 44100)
        self.assertEqual(info["bit_depth"], 16)
        self.assertEqual(info["duration_s"], 213.57)


class TestHelperAutostart(unittest.TestCase):
    COMMAND = ["/Users/me/.local/share/uv/tools/diaton-helper/bin/python", "-m", "diaton_helper",
               "run", "--dir", "/Users/me/Music/My Diaton", "--port", "8787"]

    def test_launchd_plist_runs_the_helper_at_login(self) -> None:
        plist = diaton_helper.launchd_plist(self.COMMAND, Path("/tmp/helper.log"))
        self.assertIn("<string>dev.diaton.helper</string>", plist)
        self.assertIn("<string>/Users/me/Music/My Diaton</string>", plist)
        self.assertIn("<key>RunAtLoad</key>", plist)

    def test_login_agents_can_find_homebrew_tools(self) -> None:
        # A login agent's default PATH hides /opt/homebrew/bin, so ffmpeg (AIFF) looked missing.
        path = diaton_helper.service_path("/Users/me/.local/bin:/usr/bin")
        self.assertEqual(path.split(":")[0], "/Users/me/.local/bin")
        self.assertIn("/opt/homebrew/bin", path.split(":"))
        self.assertEqual(path.split(":").count("/usr/bin"), 1)
        plist = diaton_helper.launchd_plist(self.COMMAND, Path("/tmp/h.log"), path_env="/opt/homebrew/bin:/usr/bin")
        self.assertIn("<key>PATH</key>", plist)
        self.assertIn("<string>/opt/homebrew/bin:/usr/bin</string>", plist)
        unit = diaton_helper.systemd_unit(self.COMMAND, path_env="/usr/local/bin:/usr/bin")
        self.assertIn("Environment=PATH=/usr/local/bin:/usr/bin", unit)

    def test_systemd_unit_quotes_paths_with_spaces(self) -> None:
        unit = diaton_helper.systemd_unit(self.COMMAND)
        self.assertIn('"/Users/me/Music/My Diaton"', unit)
        self.assertIn("WantedBy=default.target", unit)

    def test_windows_script_hides_the_console(self) -> None:
        script = diaton_helper.windows_startup_script(self.COMMAND)
        self.assertTrue(script.startswith('CreateObject("WScript.Shell").Run'))
        self.assertIn(", 0, False", script)

    def test_autostart_uses_this_interpreter(self) -> None:
        cmd = diaton_helper.helper_command(Path("/m"), 8787)
        self.assertEqual(cmd[:3], [sys.executable, "-m", "diaton_helper"])


class TestMultiFormatDownloads(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.root = Path(self.tmpdir.name)

    def tearDown(self) -> None:
        self.tmpdir.cleanup()

    def test_tiddl_quality_matches_requested_format(self) -> None:
        self.assertEqual(matcher.FORMAT_TIDDL_QUALITY["flac"], "max")
        self.assertEqual(matcher.FORMAT_TIDDL_QUALITY["flac16"], "high")
        self.assertEqual(matcher.FORMAT_TIDDL_QUALITY["m4a"], "normal")
        cmd_cd = matcher.tiddl_download_command(
            "tiddl", SAMPLE_TIDAL_URL, self.root, track_quality="high"
        )
        self.assertIn("--track-quality", cmd_cd)
        self.assertEqual(cmd_cd[cmd_cd.index("--track-quality") + 1], "high")

    def test_existing_file_selection_respects_each_format(self) -> None:
        flac = self.root / "Artist - Track [99].flac"
        mp3 = self.root / "Artist - Track [99].mp3"
        m4a = self.root / "Artist - Track [99].m4a"
        wav = self.root / "Artist - Track [99].wav"
        for p in (flac, mp3, m4a, wav):
            p.write_bytes(b"data")
        files = {flac: 1.0, mp3: 2.0, m4a: 3.0, wav: 4.0}
        self.assertEqual(matcher._existing_file_for_id(files, 99, "flac"), flac)
        self.assertEqual(matcher._existing_file_for_id(files, 99, "flac16"), flac)
        self.assertEqual(matcher._existing_file_for_id(files, 99, "mp3"), mp3)
        self.assertEqual(matcher._existing_file_for_id(files, 99, "wav"), wav)
        self.assertEqual(matcher._existing_file_for_id(files, 99, "m4a"), m4a)
        # M4A must not return an existing FLAC when no .m4a exists yet.
        self.assertIsNone(matcher._existing_file_for_id({flac: 1.0}, 99, "m4a"))

    def test_transcode_audio_supports_wav_and_mp3(self) -> None:
        src = self.root / "Artist - Song [77].flac"
        src.write_bytes(b"fLaC")
        seen_cmds: list[list[str]] = []

        def fake_run(cmd, timeout=180, cwd=None, env=None):
            seen_cmds.append(cmd)
            Path(cmd[-1]).write_bytes(b"encoded-bytes")
            return subprocess.CompletedProcess(cmd, 0, "", "")

        with (
            mock.patch.object(matcher, "find_ffmpeg", return_value="/usr/bin/ffmpeg"),
            mock.patch.object(matcher, "run_subprocess", side_effect=fake_run),
        ):
            wav_out = matcher.transcode_audio(src, "wav", download_root=self.root)
            mp3_out = matcher.transcode_audio(src, "mp3", download_root=self.root)

        self.assertEqual(wav_out.suffix, ".wav")
        self.assertEqual(mp3_out.suffix, ".mp3")
        self.assertIn("pcm_s16le", seen_cmds[0])
        self.assertIn("libmp3lame", seen_cmds[1])
        self.assertIn("320k", seen_cmds[1])

    def test_tag_audio_file_supports_mp3_wav_and_m4a(self) -> None:
        meta = {"bpm": 128, "camelot": "8A", "key": "Am", "isrc": "US1234567890"}
        saved: dict[str, Any] = {}

        class FakeID3Tags:
            def __init__(self) -> None:
                self.frames: list[Any] = []

            def getall(self, name: str) -> list[Any]:
                return [f for f in self.frames if type(f).__name__ == name]

            def delall(self, name: str) -> None:
                self.frames = [f for f in self.frames if type(f).__name__ != name]

            def add(self, frame: Any) -> None:
                self.frames.append(frame)

        def make_id3_cls(slot: str):
            class _FakeID3Audio:
                def __init__(self, _path: str) -> None:
                    self.tags = FakeID3Tags()

                def add_tags(self) -> None:
                    self.tags = FakeID3Tags()

                def save(self, v2_version: int = 3) -> None:
                    saved[slot] = (v2_version, [type(f).__name__ for f in self.tags.frames])

            return _FakeID3Audio

        class FakeMP4:
            def __init__(self, _path: str) -> None:
                self.tags: dict[str, Any] = {}

            def add_tags(self) -> None:
                self.tags = {}

            def save(self) -> None:
                saved["m4a"] = dict(self.tags)

        fake_mp3_mod = types.ModuleType("mutagen.mp3")
        fake_mp3_mod.MP3 = make_id3_cls("mp3")  # type: ignore[attr-defined]
        fake_wave_mod = types.ModuleType("mutagen.wave")
        fake_wave_mod.WAVE = make_id3_cls("wav")  # type: ignore[attr-defined]
        fake_mp4_mod = types.ModuleType("mutagen.mp4")
        fake_mp4_mod.MP4 = FakeMP4  # type: ignore[attr-defined]
        fake_mp4_mod.MP4FreeForm = lambda b: b  # type: ignore[attr-defined]

        mp3_path = self.root / "t.mp3"
        wav_path = self.root / "t.wav"
        m4a_path = self.root / "t.m4a"
        for p in (mp3_path, wav_path, m4a_path):
            p.write_bytes(b"0")

        with mock.patch.dict(
            sys.modules,
            {"mutagen.mp3": fake_mp3_mod, "mutagen.wave": fake_wave_mod, "mutagen.mp4": fake_mp4_mod},
        ):
            r_mp3 = matcher.tag_audio_file(mp3_path, meta)
            r_wav = matcher.tag_audio_file(wav_path, meta)
            r_m4a = matcher.tag_audio_file(m4a_path, meta)

        self.assertTrue(r_mp3["tagged"])
        self.assertTrue(r_wav["tagged"])
        self.assertTrue(r_m4a["tagged"])
        self.assertEqual(saved["mp3"][0], 3)
        self.assertIn("TBPM", saved["mp3"][1])
        self.assertEqual(saved["wav"][0], 3)
        self.assertIn("TKEY", saved["wav"][1])
        self.assertEqual(saved["m4a"]["tmpo"], [128])
        self.assertEqual(saved["m4a"]["----:com.apple.iTunes:initialkey"], [b"8A"])


if __name__ == "__main__":
    unittest.main()
