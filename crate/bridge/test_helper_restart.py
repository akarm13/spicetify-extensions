#!/usr/bin/env python3
"""Tests for `diaton-helper restart` and the installed-versus-running check in `status`.

Nothing here starts a helper, opens a port or runs launchctl or systemctl: every one is a fake.
"""

from __future__ import annotations

import argparse
import contextlib
import io
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import bridge  # noqa: E402
import diaton_helper  # noqa: E402


class TestHelperRestart(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmpdir.cleanup)
        self.root = Path(self.tmpdir.name)
        self.paths = {
            "darwin": self.root / "dev.diaton.helper.plist",
            "linux": self.root / "diaton-helper.service",
            "win32": self.root / "diaton-helper.vbs",
        }
        self.ran: list[list[str]] = []
        self.returncode = 0

        def run(command, **_):
            self.ran.append(list(command))
            return subprocess.CompletedProcess(command, self.returncode)

        for patcher in (
            mock.patch.object(diaton_helper, "autostart_paths", return_value=self.paths),
            mock.patch.object(diaton_helper.subprocess, "run", side_effect=run),
            mock.patch.object(diaton_helper.time, "sleep"),
            mock.patch.object(diaton_helper.os, "getuid", return_value=501, create=True),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)

    def on(self, platform: str, installed: bool = True):
        if installed:
            self.paths[platform].write_text("autostart", encoding="utf-8")
        return mock.patch.object(diaton_helper, "_platform", return_value=platform)

    def restart(self, probe) -> tuple[int, str, str]:
        out, err = io.StringIO(), io.StringIO()
        args = argparse.Namespace(port=8787)
        with mock.patch.object(diaton_helper, "probe", side_effect=probe), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = diaton_helper.cmd_restart(args, attempts=3, pause=0)
        return code, out.getvalue(), err.getvalue()

    def test_macos_restarts_the_login_agent_in_place(self) -> None:
        with self.on("darwin"):
            self.assertTrue(diaton_helper.restart_autostart())
        self.assertEqual(self.ran, [["launchctl", "kickstart", "-k", "gui/501/dev.diaton.helper"]])

    def test_linux_restarts_the_user_service(self) -> None:
        with self.on("linux"):
            self.assertTrue(diaton_helper.restart_autostart())
        self.assertEqual(self.ran, [["systemctl", "--user", "restart", "diaton-helper.service"]])

    def test_nothing_is_run_when_autostart_is_not_set_up_or_cannot_restart(self) -> None:
        with self.on("darwin", installed=False):
            self.assertFalse(diaton_helper.restart_autostart())
        # Windows autostart is a script that runs once at sign-in: there is no service to restart.
        with self.on("win32"):
            self.assertFalse(diaton_helper.restart_autostart())
        self.assertEqual(self.ran, [])

        with self.on("linux"):
            self.returncode = 1
            self.assertFalse(diaton_helper.restart_autostart())

    def test_restart_waits_for_the_installed_version_to_answer(self) -> None:
        # The old helper answers once more while it shuts down, then nothing, then the new one.
        answers = iter([{"version": "0.9.0"}, None, {"version": bridge.HELPER_VERSION}])
        with self.on("darwin"):
            code, out, _ = self.restart(lambda _port: next(answers))
        self.assertEqual(code, 0)
        self.assertIn(f"diaton-helper {bridge.HELPER_VERSION} is answering", out)

    def test_restart_says_so_when_the_old_version_keeps_answering(self) -> None:
        with self.on("darwin"):
            code, _, err = self.restart(lambda _port: {"version": "0.9.0"})
        self.assertEqual(code, 1)
        self.assertIn("still version 0.9.0", err)

        with self.on("darwin"):
            code, _, err = self.restart(lambda _port: None)
        self.assertEqual(code, 1)
        self.assertIn("nothing is answering", err)

    def test_restart_explains_what_to_do_without_autostart(self) -> None:
        with self.on("win32"):
            code, _, err = self.restart(lambda _port: self.fail("nothing was restarted, so nothing to wait for"))
        self.assertEqual(code, 1)
        self.assertIn("diaton-helper run", err)
        self.assertIn("sign out and back in", err)

    def test_restart_is_a_command(self) -> None:
        args = diaton_helper.build_parser().parse_args(["restart"])
        self.assertIs(args.func, diaton_helper.cmd_restart)
        self.assertEqual(args.port, diaton_helper.DEFAULT_PORT)

    def test_status_notices_an_old_helper_still_running_after_an_install(self) -> None:
        args = argparse.Namespace(dir=str(self.root), port=8787)
        caps = {"tiddl_available": True, "mutagen_available": True, "tidal_signed_in": True, "ffmpeg_available": True}

        def status(health) -> tuple[int, str]:
            out = io.StringIO()
            with mock.patch.object(diaton_helper.matcher, "capabilities", return_value=caps), \
                    mock.patch.object(diaton_helper, "probe", return_value=health), \
                    contextlib.redirect_stdout(out):
                return diaton_helper.cmd_status(args), out.getvalue()

        code, text = status({"mode": "local", "version": "0.9.0"})
        self.assertEqual(code, 1)
        self.assertIn("running is version 0.9.0", text)
        self.assertIn("diaton-helper restart", text)

        code, text = status({"mode": "local", "version": bridge.HELPER_VERSION})
        self.assertEqual(code, 0)
        self.assertNotIn("restart", text)


if __name__ == "__main__":
    unittest.main()
