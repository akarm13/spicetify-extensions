"""diaton-helper: lossless downloads for Diaton, running on your own machine.

    diaton-helper setup        sign in to Tidal, start at login, start now
    diaton-helper run          run in the foreground (what autostart runs)
    diaton-helper status       what is installed and whether the helper is answering
    diaton-helper login        sign in to Tidal
    diaton-helper restart      restart the running helper, after installing a new version
    diaton-helper autostart on|off

Spotify's renderer cannot start programs, so Diaton talks to this helper over 127.0.0.1. The helper
runs tiddl, checks and tags the file, and writes it straight into your music folder.
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import bridge  # noqa: E402
import matcher  # noqa: E402
import tidal_auth  # noqa: E402

DEFAULT_PORT = 8787
LABEL = "dev.diaton.helper"
SERVICE = "diaton-helper"
GUIDE_URL = "https://github.com/akarm13/spicetify-extensions/blob/main/crate/docs/HELPER.md"


def data_dir() -> Path:
    """Where the job database lives: the platform's per-user app data folder."""
    if sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
        return base / "Diaton Helper"
    if sys.platform.startswith("win"):
        base = Path(os.environ.get("LOCALAPPDATA") or Path.home() / "AppData" / "Local")
        return base / "Diaton Helper"
    base = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return base / "diaton-helper"


def default_music_dir() -> Path:
    return Path(os.environ.get("DIATON_DIR") or Path.home() / "Music" / "Diaton").expanduser()


def helper_command(music_dir: Path, port: int) -> list[str]:
    """The command autostart runs: this interpreter, so it works inside a pipx or uv venv."""
    return [sys.executable, "-m", "diaton_helper", "run", "--dir", str(music_dir), "--port", str(port)]


# Autostart files, kept as pure functions so they can be tested on any platform.

# Login agents start with a bare PATH (/usr/bin:/bin on macOS), which hides Homebrew's ffmpeg and
# makes AIFF look unavailable. The agent gets the PATH of the shell that ran setup, plus the usual
# install locations.
EXTRA_PATHS = ("/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin")


def service_path(current: str | None = None) -> str:
    parts = [p for p in (current if current is not None else os.environ.get("PATH", "")).split(os.pathsep) if p]
    for extra in EXTRA_PATHS:
        if extra not in parts:
            parts.append(extra)
    return os.pathsep.join(dict.fromkeys(parts))


def launchd_plist(command: list[str], log_path: Path, path_env: str | None = None) -> str:
    args = "\n".join(f"    <string>{_xml(arg)}</string>" for arg in command)
    path_env = service_path() if path_env is None else path_env
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>{LABEL}</string>
  <key>ProgramArguments</key>
  <array>
{args}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>{_xml(path_env)}</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  <string>{_xml(str(log_path))}</string>
  <key>StandardErrorPath</key>
  <string>{_xml(str(log_path))}</string>
</dict>
</plist>
"""


def systemd_unit(command: list[str], path_env: str | None = None) -> str:
    exec_start = " ".join(_systemd_quote(arg) for arg in command)
    path_env = service_path() if path_env is None else path_env
    return f"""[Unit]
Description=Diaton helper (lossless downloads for the Diaton Spicetify extension)
After=network-online.target

[Service]
Environment={_systemd_quote("PATH=" + path_env)}
ExecStart={exec_start}
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
"""


def windows_startup_script(command: list[str]) -> str:
    """A .vbs in the Startup folder: runs the helper with no console window."""
    quoted = " ".join(f'""{arg}""' for arg in command)
    return f'CreateObject("WScript.Shell").Run "{quoted}", 0, False\r\n'


def _xml(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _systemd_quote(arg: str) -> str:
    if arg and all(ch.isalnum() or ch in "/._-=:" for ch in arg):
        return arg
    return '"' + arg.replace("\\", "\\\\").replace('"', '\\"') + '"'


def autostart_paths() -> dict[str, Path]:
    home = Path.home()
    appdata = Path(os.environ.get("APPDATA") or home / "AppData" / "Roaming")
    return {
        "darwin": home / "Library" / "LaunchAgents" / f"{LABEL}.plist",
        "linux": home / ".config" / "systemd" / "user" / f"{SERVICE}.service",
        "win32": appdata / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / f"{SERVICE}.vbs",
    }


def _platform() -> str:
    if sys.platform == "darwin":
        return "darwin"
    if sys.platform.startswith("win"):
        return "win32"
    return "linux"


def autostart_on(music_dir: Path, port: int) -> Path:
    command = helper_command(music_dir, port)
    platform = _platform()
    path = autostart_paths()[platform]
    path.parent.mkdir(parents=True, exist_ok=True)

    if platform == "darwin":
        log_path = data_dir() / "helper.log"
        log_path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(launchd_plist(command, log_path), encoding="utf-8")
        domain = f"gui/{os.getuid()}"
        subprocess.run(["launchctl", "bootout", domain, str(path)], capture_output=True)
        subprocess.run(["launchctl", "bootstrap", domain, str(path)], check=True)
    elif platform == "linux":
        path.write_text(systemd_unit(command), encoding="utf-8")
        subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
        subprocess.run(["systemctl", "--user", "enable", "--now", f"{SERVICE}.service"], check=True)
    else:
        path.write_text(windows_startup_script(command), encoding="utf-8")
        subprocess.Popen(["wscript", str(path)])
    return path


def autostart_off() -> Path | None:
    platform = _platform()
    path = autostart_paths()[platform]
    if platform == "darwin":
        subprocess.run(["launchctl", "bootout", f"gui/{os.getuid()}", str(path)], capture_output=True)
    elif platform == "linux":
        subprocess.run(["systemctl", "--user", "disable", "--now", f"{SERVICE}.service"], capture_output=True)
    if path.exists():
        path.unlink()
        return path
    return None


def restart_autostart() -> bool:
    """Restart the helper that autostart runs. False when autostart is not running one here.

    Installing a new version replaces the files but not the process started from the old ones, so
    the old helper keeps answering until it is restarted. Windows has no service to ask: its
    autostart is a script that runs once at sign-in.
    """
    platform = _platform()
    if platform == "win32" or not autostart_paths()[platform].exists():
        return False
    if platform == "darwin":
        command = ["launchctl", "kickstart", "-k", f"gui/{os.getuid()}/{LABEL}"]
    else:
        command = ["systemctl", "--user", "restart", f"{SERVICE}.service"]
    return subprocess.run(command, capture_output=True).returncode == 0


def probe(port: int) -> dict | None:
    """Ask a running helper for its health, as Diaton would."""
    request = urllib.request.Request(f"http://127.0.0.1:{port}/health")
    try:
        with urllib.request.urlopen(request, timeout=2) as response:
            return json.loads(response.read().decode("utf-8"))
    except (OSError, ValueError):
        return None


def checklist(music_dir: Path) -> list[tuple[bool, str, str]]:
    """(ok, what, how to fix) for each thing downloads need."""
    caps = matcher.capabilities()
    return [
        (caps["tiddl_available"], "tiddl", "reinstall the helper; tiddl comes with it"),
        (caps["mutagen_available"], "mutagen (tags and file checks)", "reinstall the helper"),
        (caps["tidal_signed_in"], "Signed in to Tidal", "run `diaton-helper login`"),
        (
            caps["ffmpeg_available"],
            "ffmpeg (only for AIFF)",
            "install it from https://ffmpeg.org/download.html if you want AIFF",
        ),
        (True, f"Files go to {music_dir}", ""),
    ]


def print_checklist(music_dir: Path) -> bool:
    ready = True
    for ok, what, fix in checklist(music_dir):
        optional = "only for AIFF" in what
        mark = "✓" if ok else ("–" if optional else "✗")
        print(f"  {mark} {what}" + (f": {fix}" if not ok and fix else ""))
        if not ok and not optional:
            ready = False
    return ready


def cmd_run(args: argparse.Namespace) -> int:
    music_dir = Path(args.dir).expanduser().resolve()
    db_dir = data_dir()
    db_dir.mkdir(parents=True, exist_ok=True)
    config = bridge.BridgeConfig(
        token="",
        port=args.port,
        local=True,
        download_root=music_dir,
        db_path=db_dir / "jobs.db",
        public_url="",
        max_disk_gb=0,
        file_ttl_hours=0,
    )
    try:
        server, app = bridge.create_server(config, host="127.0.0.1")
    except OSError as error:
        if not bridge.port_in_use(error):
            raise
        print(
            f"diaton-helper: port {args.port} is already in use; another helper is probably running "
            "(`diaton-helper status` shows it).",
            file=sys.stderr,
        )
        return 1
    print(f"diaton-helper {bridge.HELPER_VERSION} on http://127.0.0.1:{args.port}, saving to {music_dir}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        app.close()
    return 0


def cmd_login(_args: argparse.Namespace) -> int:
    if tidal_auth.signed_in():
        print("Already signed in to Tidal.")
        return 0
    tiddl = matcher.find_tiddl()
    if not tiddl:
        print("tiddl is missing; reinstall the helper.", file=sys.stderr)
        return 1
    # Interactive: tiddl opens the browser and waits for you to approve the sign-in.
    return subprocess.call([tiddl, "auth", "login"])


def cmd_status(args: argparse.Namespace) -> int:
    music_dir = Path(args.dir).expanduser()
    print("Diaton helper")
    ready = print_checklist(music_dir)
    health = probe(args.port)
    if health:
        print(f"  ✓ Answering on 127.0.0.1:{args.port} ({health.get('mode')} mode)")
        running = health.get("version")
        if running != bridge.HELPER_VERSION:
            # Installed and running are different programs until the running one is restarted.
            print(
                f"  ✗ The helper that is running is version {running or 'unknown'}, but "
                f"{bridge.HELPER_VERSION} is installed: run `diaton-helper restart`"
            )
            ready = False
    else:
        print(f"  ✗ Not answering on 127.0.0.1:{args.port}: run `diaton-helper setup`")
        ready = False
    return 0 if ready else 1


def cmd_setup(args: argparse.Namespace) -> int:
    music_dir = Path(args.dir).expanduser().resolve()
    music_dir.mkdir(parents=True, exist_ok=True)

    if not tidal_auth.signed_in():
        print("First, sign in to Tidal. Your browser will open.")
        if cmd_login(args) != 0 or not tidal_auth.signed_in():
            print("Sign-in did not finish. Run `diaton-helper setup` again when you are ready.")
            return 1

    if args.no_autostart:
        print("Skipping autostart. Run `diaton-helper run` whenever you want downloads.")
    else:
        path = autostart_on(music_dir, args.port)
        print(f"Starts automatically when you log in ({path}).")

    print()
    print_checklist(music_dir)
    print()
    print("Done. In Spotify: Diaton settings → Downloads should show Ready.")
    print(f"Guide: {GUIDE_URL}")
    return 0


def cmd_restart(args: argparse.Namespace, attempts: int = 20, pause: float = 0.5) -> int:
    if not restart_autostart():
        print(
            "Autostart is not running the helper here, so there is nothing to restart for you.\n"
            "Stop the helper that is running (close its terminal; on Windows, sign out and back in),\n"
            "then start it with `diaton-helper run`, or `diaton-helper setup` to start it at login.",
            file=sys.stderr,
        )
        return 1

    # The old process has to stop and the new one bind the port; that is not instant.
    health = None
    for _ in range(attempts):
        health = probe(args.port)
        if health and health.get("version") == bridge.HELPER_VERSION:
            print(f"Restarted: diaton-helper {bridge.HELPER_VERSION} is answering on 127.0.0.1:{args.port}.")
            return 0
        time.sleep(pause)

    if health:
        print(
            f"The helper answering on 127.0.0.1:{args.port} is still version "
            f"{health.get('version') or 'unknown'}, not {bridge.HELPER_VERSION}. "
            "Another copy may be running: stop it, then run `diaton-helper restart` again.",
            file=sys.stderr,
        )
    else:
        print(
            f"Restarted, but nothing is answering on 127.0.0.1:{args.port} yet. "
            "`diaton-helper status` shows what is wrong.",
            file=sys.stderr,
        )
    return 1


def cmd_autostart(args: argparse.Namespace) -> int:
    if args.state == "on":
        path = autostart_on(Path(args.dir).expanduser().resolve(), args.port)
        print(f"Autostart on: {path}")
    else:
        removed = autostart_off()
        print(f"Autostart off{f': removed {removed}' if removed else ''}.")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="diaton-helper", description="Lossless downloads for Diaton.")
    parser.add_argument("--version", action="version", version=f"diaton-helper {bridge.HELPER_VERSION}")
    sub = parser.add_subparsers(dest="command")

    def common(p: argparse.ArgumentParser) -> argparse.ArgumentParser:
        p.add_argument("--dir", default=str(default_music_dir()), help="where finished files go")
        p.add_argument("--port", type=int, default=DEFAULT_PORT, help="loopback port Diaton calls")
        return p

    setup = common(sub.add_parser("setup", help="sign in, start at login, start now"))
    setup.add_argument("--no-autostart", action="store_true", help="do not start at login")
    setup.set_defaults(func=cmd_setup)
    common(sub.add_parser("run", help="run in the foreground")).set_defaults(func=cmd_run)
    common(sub.add_parser("status", help="what is installed and running")).set_defaults(func=cmd_status)
    sub.add_parser("login", help="sign in to Tidal").set_defaults(func=cmd_login)
    restart = sub.add_parser("restart", help="restart the running helper, after installing a new version")
    restart.add_argument("--port", type=int, default=DEFAULT_PORT, help="loopback port Diaton calls")
    restart.set_defaults(func=cmd_restart)
    auto = common(sub.add_parser("autostart", help="start at login, or stop doing so"))
    auto.add_argument("state", choices=["on", "off"])
    auto.set_defaults(func=cmd_autostart)
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if not getattr(args, "func", None):
        parser.print_help()
        return 0
    return int(args.func(args) or 0)


if __name__ == "__main__":
    sys.exit(main())
