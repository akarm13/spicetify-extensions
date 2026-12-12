#!/usr/bin/env python3
"""Self-contained Tidal track matcher, downloader, verifier, DJ tagger, and transcoder.

Decouples Diaton's bridge from any external personal script while keeping backwards
compatibility when TIDDL_MUSIC_PY / MUSIC_PY is explicitly configured and exists.
"""

from __future__ import annotations

import importlib.util
import json
import math
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

# Importable whether this runs as a script, a module or an installed helper.
_THIS_DIR = str(Path(__file__).resolve().parent)
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import tidal_auth  # noqa: E402

AUDIO_EXTENSIONS = {".flac", ".aiff", ".aif", ".wav", ".m4a", ".mp3"}
AIFF_EXTENSIONS = {".aiff", ".aif"}
SUPPORTED_FORMATS = ("flac", "flac16", "aiff", "wav", "mp3", "m4a")
TRANSCODE_FORMATS = {"aiff", "wav", "mp3"}
LOSSY_FORMATS = {"mp3", "m4a"}
FORMAT_EXTENSIONS = {
    "flac": ".flac",
    "flac16": ".flac",
    "aiff": ".aiff",
    "wav": ".wav",
    "mp3": ".mp3",
    "m4a": ".m4a",
}
FORMAT_TIDDL_QUALITY = {
    "flac": "max",
    "flac16": "high",
    "aiff": "max",
    "wav": "max",
    "mp3": "max",
    "m4a": "normal",
}
DURATION_DRIFT_THRESHOLD_S = 5.0

TIDAL_TRACK_ID_RE = re.compile(
    r"^https://(?:www\.|listen\.)?tidal\.com/(?:browse/)?track/(\d+)\Z"
)
SPOTIFY_TRACK_ID_RE = re.compile(
    r"^https://open\.spotify\.com/(?:intl-[a-z-]+/)?track/([A-Za-z0-9]{22})\Z"
)

VERSION_KEYWORDS = (
    "remix",
    "extended",
    "club mix",
    "radio edit",
    "edit",
    "live",
    "acoustic",
    "instrumental",
    "remaster",
    "vip",
    "dub",
    "sped up",
    "slowed",
    "rework",
    "bootleg",
    "mix",
)

QUALITY_RANK = {
    "HI_RES_LOSSLESS": 4,
    "HI_RES": 4,
    "LOSSLESS": 3,
    "HIGH": 2,
    "LOW": 1,
}


def find_tiddl() -> str | None:
    explicit = os.environ.get("TIDDL_BIN", "").strip()
    if explicit:
        return explicit if os.path.exists(explicit) else None
    # Installed as the helper's dependency, tiddl sits next to this interpreter rather than on PATH.
    scripts = Path(sys.executable).parent
    for name in ("tiddl", "tiddl.exe"):
        candidate = scripts / name
        if candidate.is_file():
            return str(candidate)
    return shutil.which("tiddl")


def find_ffmpeg() -> str | None:
    explicit = os.environ.get("FFMPEG_BIN", "").strip()
    if explicit:
        return explicit if os.path.exists(explicit) else None
    return shutil.which("ffmpeg")


def find_ffprobe() -> str | None:
    explicit = os.environ.get("FFPROBE_BIN", "").strip()
    if explicit:
        return explicit if os.path.exists(explicit) else None
    return shutil.which("ffprobe")


def mutagen_available() -> bool:
    try:
        return importlib.util.find_spec("mutagen") is not None
    except (ImportError, ValueError):
        return False


def capabilities() -> dict[str, bool]:
    return {
        "tiddl_available": find_tiddl() is not None,
        "tidal_signed_in": tidal_auth.signed_in(),
        "ffmpeg_available": find_ffmpeg() is not None,
        "ffprobe_available": find_ffprobe() is not None,
        "mutagen_available": mutagen_available(),
    }


def _kill_process_group(proc: subprocess.Popen[str]) -> None:
    """Terminate the whole child process group on POSIX so grandchildren do not survive."""
    if os.name == "posix":
        try:
            pgid = os.getpgid(proc.pid)
        except ProcessLookupError:
            return
        try:
            os.killpg(pgid, signal.SIGTERM)
        except ProcessLookupError:
            return
        try:
            proc.wait(timeout=2)
            return
        except subprocess.TimeoutExpired:
            pass
        try:
            os.killpg(pgid, signal.SIGKILL)
        except ProcessLookupError:
            pass
    else:
        proc.kill()
    try:
        proc.wait(timeout=2)
    except subprocess.TimeoutExpired:
        pass


def run_subprocess(
    cmd: list[str],
    *,
    timeout: int = 300,
    cwd: str | Path | None = None,
    env: dict[str, str] | None = None,
) -> subprocess.CompletedProcess[str]:
    """Run a subprocess in its own session and kill its entire process group on timeout."""
    kwargs: dict[str, Any] = {
        "stdout": subprocess.PIPE,
        "stderr": subprocess.PIPE,
        "text": True,
        "cwd": str(cwd) if cwd is not None else None,
        "env": env,
    }
    if os.name == "posix":
        kwargs["start_new_session"] = True

    proc = subprocess.Popen(cmd, **kwargs)
    try:
        stdout, stderr = proc.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        _kill_process_group(proc)
        try:
            stdout, stderr = proc.communicate(timeout=2)
        except subprocess.TimeoutExpired:
            stdout, stderr = "", ""
        raise subprocess.TimeoutExpired(cmd, timeout, output=stdout, stderr=stderr)
    return subprocess.CompletedProcess(cmd, proc.returncode, stdout, stderr)


def normalize_text(value: str | None) -> str:
    if not value:
        return ""
    cleaned = re.sub(r"[^\w\s]", " ", str(value).lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def extract_version_tags(title: str | None, version: str | None = None) -> set[str]:
    combined = f"{title or ''} {version or ''}".lower()
    tags: set[str] = set()
    for kw in VERSION_KEYWORDS:
        if re.search(rf"\b{re.escape(kw)}\b", combined):
            tags.add(kw)
    # "club mix" and "extended" imply "mix"; remove generic "mix" when more specific tag exists.
    if "mix" in tags and any(t in tags for t in ("club mix", "extended", "remix")):
        tags.discard("mix")
    if "edit" in tags and "radio edit" in tags:
        tags.discard("edit")
    return tags


# Descriptors that name the same recording as the bare title, and guest credits, which say who is
# on the track and nothing about which version it is.
_NEUTRAL_VERSIONS = {"", "original", "album"}
# Filler that services word differently for the same thing: "Extended Mix" / "Extended Version".
_VERSION_FILLER = re.compile(r"\b(mix|version|digital)\b")
_GUEST_CREDIT = re.compile(r"^(feat|ft|featuring|with)\b")


def extract_version_descriptors(title: str | None, version: str | None = None) -> set[str]:
    """The words that say which version a title is: "(Bicep Remix)", "- Acapella", a version field.

    ``extract_version_tags`` only knows a fixed keyword list, so to it "(A Remix)" and "(B Remix)"
    are the same thing and "(Acapella)" or "(Taylor's Version)" are nothing at all. Comparing the
    descriptor text itself tells them apart. Years are dropped, so "2011 Remaster" and "Remastered
    2011" still agree with a plain "Remaster".
    """
    raw = str(title or "")
    parts = re.findall(r"[\(\[]([^\)\]]*)[\)\]]", raw)
    outside = re.sub(r"\s*[\(\[][^\)\]]*[\)\]]", "", raw)
    suffix = re.search(r"\s+-\s+(.*)$", outside)
    if suffix:
        parts.append(suffix.group(1))
    if version:
        parts.append(str(version))

    descriptors: set[str] = set()
    for part in parts:
        text = normalize_text(part)
        text = re.sub(r"\b(19|20)\d{2}\b", " ", text)
        text = re.sub(r"\bremastered\b", "remaster", text)
        text = _VERSION_FILLER.sub(" ", text)
        text = re.sub(r"\s+", " ", text).strip()
        if text in _NEUTRAL_VERSIONS or _GUEST_CREDIT.match(text):
            continue
        descriptors.add(text)
    return descriptors


def strip_version_parentheticals(title: str | None) -> str:
    if not title:
        return ""
    stripped = re.sub(r"\s*[\(\[][^\)\]]*[\)\]]", "", title)
    stripped = re.sub(r"\s+-\s+.*$", "", stripped)
    return normalize_text(stripped)


def _infer_tidal_audio_meta(item: dict[str, Any]) -> tuple[str | None, int | None, int | None]:
    """Infer codec, bit_depth, sample_rate from Tidal track metadata."""
    media_tags = set((item.get("mediaMetadata") or {}).get("tags") or [])
    quality = str(item.get("audioQuality") or "").upper()
    if "HIRES_LOSSLESS" in media_tags or quality in {"HI_RES_LOSSLESS", "HI_RES"}:
        return ("FLAC", 24, 96000)
    if "LOSSLESS" in media_tags or quality == "LOSSLESS":
        return ("FLAC", 16, 44100)
    if "DOLBY_ATMOS" in media_tags:
        return ("ATMOS", None, 48000)
    if quality in {"HIGH", "LOW"}:
        return ("AAC", None, 44100)
    return (None, None, None)


def _extract_year(value: Any) -> int | None:
    if value is None:
        return None
    if isinstance(value, int) and 1900 <= value <= 2100:
        return value
    match = re.match(r"^(\d{4})", str(value).strip())
    return int(match.group(1)) if match else None


def format_candidate(item: dict[str, Any]) -> dict[str, Any]:
    """Normalize a Tidal API track dict into the enriched candidate contract."""
    tidal_id = item.get("id")
    artists_list = item.get("artists") or []
    if isinstance(artists_list, list) and artists_list:
        artist_names = [
            str(a.get("name") if isinstance(a, dict) else a).strip()
            for a in artists_list
            if a
        ]
        artist = ", ".join(n for n in artist_names if n)
    else:
        raw_artist = item.get("artist")
        if isinstance(raw_artist, dict):
            artist = str(raw_artist.get("name") or "").strip()
        else:
            artist = str(raw_artist or "").strip()

    album_obj = item.get("album")
    if isinstance(album_obj, dict):
        album = str(album_obj.get("title") or "").strip() or None
        year = _extract_year(album_obj.get("releaseDate")) or _extract_year(
            item.get("streamStartDate")
        )
    else:
        album = str(album_obj).strip() if album_obj else None
        year = _extract_year(item.get("year") or item.get("streamStartDate"))

    raw_duration = item.get("duration")
    duration_s: int | None = None
    if raw_duration is not None:
        try:
            duration_s = int(round(float(raw_duration)))
        except (TypeError, ValueError):
            duration_s = None

    codec, bit_depth, sample_rate = _infer_tidal_audio_meta(item)
    if item.get("codec"):
        codec = str(item["codec"])
    if item.get("bit_depth") is not None:
        bit_depth = item["bit_depth"]
    if item.get("sample_rate") is not None:
        sample_rate = item["sample_rate"]

    return {
        "id": tidal_id,
        "title": str(item.get("title") or "").strip(),
        "version": item.get("version") or None,
        "artist": artist,
        "album": album,
        "year": year,
        "duration_s": duration_s,
        "duration_seconds": duration_s,
        "codec": codec,
        "bit_depth": bit_depth,
        "sample_rate": sample_rate,
        "explicit": bool(item.get("explicit", False)),
        "isrc": item.get("isrc") or None,
        "url": f"https://tidal.com/track/{tidal_id}" if tidal_id is not None else None,
    }


def _quality_rank_for_candidate(item: dict[str, Any]) -> int:
    media_tags = set((item.get("mediaMetadata") or {}).get("tags") or [])
    if "HIRES_LOSSLESS" in media_tags:
        return 4
    if "LOSSLESS" in media_tags:
        return 3
    q = str(item.get("audioQuality") or "").upper()
    if q in QUALITY_RANK:
        return QUALITY_RANK[q]
    if item.get("bit_depth") == 24:
        return 4
    if str(item.get("codec") or "").upper() == "FLAC":
        return 3
    return 1


def compute_duration_drift(
    expected_duration_ms: Any, actual_duration_s: Any
) -> tuple[float | None, str | None]:
    """Return (drift_seconds, warning_message) if duration differs by more than threshold."""
    if expected_duration_ms is None or actual_duration_s is None:
        return (None, None)
    try:
        expected_s = float(expected_duration_ms) / 1000.0
        actual_s = float(actual_duration_s)
    except (TypeError, ValueError):
        return (None, None)
    if not (math.isfinite(expected_s) and math.isfinite(actual_s)) or expected_s <= 0 or actual_s <= 0:
        return (None, None)
    drift = round(actual_s - expected_s, 1)
    if abs(drift) > DURATION_DRIFT_THRESHOLD_S:
        warning = (
            f"Duration differs by {drift:+.1f}s "
            f"(Spotify {int(round(expected_s))}s vs Tidal {int(round(actual_s))}s) "
            "— verify Radio Edit vs Extended Mix"
        )
        return (drift, warning)
    return (drift, None)


def score_candidate(candidate: dict[str, Any], metadata: dict[str, Any]) -> float:
    """Score how closely a Tidal candidate matches Spotify metadata."""
    target_isrc = str(metadata.get("isrc") or "").strip().upper()
    cand_isrc = str(candidate.get("isrc") or "").strip().upper()
    if target_isrc and cand_isrc and target_isrc == cand_isrc:
        return 1000.0 + _quality_rank_for_candidate(candidate)

    score = 0.0
    target_title = str(metadata.get("title") or "")
    target_artist = str(metadata.get("artist") or "")
    if not target_artist and isinstance(metadata.get("artists"), list):
        target_artist = ", ".join(str(a) for a in metadata["artists"] if a)

    cand_title_full = (
        f"{candidate.get('title', '')} {candidate.get('version') or ''}".strip()
    )
    norm_target_title = normalize_text(target_title)
    norm_cand_full = normalize_text(cand_title_full)
    base_target = strip_version_parentheticals(target_title)
    base_cand = strip_version_parentheticals(candidate.get("title"))

    if norm_target_title and norm_target_title == norm_cand_full:
        score += 50.0
    elif base_target and base_target == base_cand:
        score += 35.0
    elif base_target and base_cand and (base_target in base_cand or base_cand in base_target):
        score += 18.0
    else:
        t_tokens = set(base_target.split())
        c_tokens = set(base_cand.split())
        if t_tokens and c_tokens:
            overlap = len(t_tokens & c_tokens) / max(len(t_tokens), len(c_tokens))
            score += 25.0 * overlap

    # Version tag alignment prevents silently substituting Remix/Radio Edit/Live.
    target_tags = extract_version_tags(target_title)
    cand_tags = extract_version_tags(candidate.get("title"), candidate.get("version"))
    target_versions = extract_version_descriptors(target_title)
    cand_versions = extract_version_descriptors(candidate.get("title"), candidate.get("version"))
    if target_tags == cand_tags and target_versions != cand_versions:
        # Same kind of version, different one: another remixer, or a variant no keyword covers.
        # One side merely saying more ("Live" / "Live at Wembley") is the milder case.
        target_words = {word for text in target_versions for word in text.split()}
        cand_words = {word for text in cand_versions for word in text.split()}
        nested = bool(target_words and cand_words) and (
            target_words <= cand_words or cand_words <= target_words
        )
        score -= 18.0 if nested else 30.0
    elif target_tags == cand_tags:
        score += 20.0
    elif target_tags.issubset(cand_tags) or cand_tags.issubset(target_tags):
        score -= 18.0
    else:
        score -= 30.0

    # Artist overlap.
    norm_target_artist = normalize_text(target_artist)
    norm_cand_artist = normalize_text(candidate.get("artist"))
    if norm_target_artist and norm_cand_artist:
        if norm_target_artist == norm_cand_artist:
            score += 30.0
        elif norm_target_artist in norm_cand_artist or norm_cand_artist in norm_target_artist:
            score += 22.0
        else:
            t_art = set(norm_target_artist.split())
            c_art = set(norm_cand_artist.split())
            if t_art and c_art:
                score += 25.0 * (len(t_art & c_art) / max(len(t_art), len(c_art)))

    # Duration proximity.
    duration_ms = metadata.get("duration_ms")
    cand_dur = candidate.get("duration_s")
    if duration_ms is not None and cand_dur is not None:
        try:
            diff = abs(float(cand_dur) - float(duration_ms) / 1000.0)
            if diff <= 2.0:
                score += 20.0
            elif diff <= 5.0:
                score += 12.0
            elif diff <= 15.0:
                score -= 10.0
            else:
                score -= 25.0
        except (TypeError, ValueError):
            pass

    score += _quality_rank_for_candidate(candidate) * 1.5
    return score


def _duration_disagrees(candidate: dict[str, Any], metadata: dict[str, Any]) -> bool:
    """True when both lengths are known and differ by more than the drift threshold."""
    try:
        wanted = float(metadata.get("duration_ms")) / 1000.0
        found = float(candidate.get("duration_s"))
    except (TypeError, ValueError):
        return False
    return abs(found - wanted) > DURATION_DRIFT_THRESHOLD_S


def select_best_candidate(
    raw_items: list[dict[str, Any]], metadata: dict[str, Any]
) -> tuple[dict[str, Any] | None, list[dict[str, Any]], str]:
    """Pick a deterministic Tidal match or return enriched candidates for user selection.

    Returns (chosen_candidate_or_None, formatted_candidates, match_method).
    """
    candidates = [format_candidate(item) for item in raw_items if item.get("id") is not None]
    if not candidates:
        return (None, [], "none")

    # 1. Exact ISRC match first.
    target_isrc = str(metadata.get("isrc") or "").strip().upper()
    if target_isrc:
        isrc_matches = [
            c for c in candidates if str(c.get("isrc") or "").strip().upper() == target_isrc
        ]
        if isrc_matches:
            isrc_matches.sort(
                key=lambda c: (
                    _quality_rank_for_candidate(c),
                    c.get("bit_depth") or 0,
                    c.get("sample_rate") or 0,
                ),
                reverse=True,
            )
            # If all ISRC matches represent the same recording (similar duration & version),
            # pick the highest lossless quality tier automatically.
            top = isrc_matches[0]
            distinct = [
                c
                for c in isrc_matches
                if (c.get("version") or "").lower() != (top.get("version") or "").lower()
                or (
                    c.get("duration_s") is not None
                    and top.get("duration_s") is not None
                    and abs(c["duration_s"] - top["duration_s"]) > DURATION_DRIFT_THRESHOLD_S
                )
            ]
            if not distinct:
                return (top, isrc_matches, "isrc")
            return (None, isrc_matches[:10], "isrc_ambiguous")

    # 2. Score artist + title + duration fallback.
    scored = [(score_candidate(c, metadata), c) for c in candidates]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    ordered = [c for _, c in scored[:10]]

    if len(scored) == 1:
        top_score, top_cand = scored[0]
        # With nothing to compare it against, a lone result is taken only if its length agrees
        # too: a different length is the one sign left that it is another version.
        if top_score >= 60.0 and not _duration_disagrees(top_cand, metadata):
            return (top_cand, ordered, "search")
        return (None, ordered, "ambiguous")

    top_score, top_cand = scored[0]
    second_score, second_cand = scored[1]

    # Clear winner with high score and margin, or identical recording at higher quality.
    same_recording = (
        normalize_text(top_cand.get("title")) == normalize_text(second_cand.get("title"))
        and (top_cand.get("version") or "").lower() == (second_cand.get("version") or "").lower()
        and normalize_text(top_cand.get("artist")) == normalize_text(second_cand.get("artist"))
        and top_cand.get("duration_s") is not None
        and second_cand.get("duration_s") is not None
        and abs(top_cand["duration_s"] - second_cand["duration_s"]) <= 2
    )
    if top_score >= 85.0 and (top_score - second_score >= 15.0 or same_recording):
        return (top_cand, ordered, "search")

    return (None, ordered, "ambiguous")


class TidalClient:
    """Minimal stdlib HTTP client for Tidal catalog lookup using tiddl's local auth.json."""

    API_BASE = "https://api.tidal.com/v1"

    def __init__(
        self,
        auth_path: str | Path | None = None,
        *,
        timeout: int = 15,
    ) -> None:
        self.auth_path = Path(
            auth_path
            or os.environ.get("TIDDL_AUTH_FILE")
            or tidal_auth.auth_file()
        )
        self.timeout = timeout

    def load_auth(self, *, allow_refresh: bool = True) -> tuple[str, str]:
        if not self.auth_path.is_file():
            raise RuntimeError(
                f"Tidal auth file not found at {self.auth_path}; run `tiddl auth login` first"
            )
        try:
            data = json.loads(self.auth_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise RuntimeError(f"Could not read Tidal auth file: {exc}") from exc

        token = (
            data.get("token")
            or data.get("access_token")
            or data.get("accessToken")
            or (data.get("auth") or {}).get("token")
            or (data.get("auth") or {}).get("access_token")
        )
        country = (
            data.get("country_code")
            or data.get("countryCode")
            or (data.get("auth") or {}).get("country_code")
            or "US"
        )
        if not token:
            raise RuntimeError("Tidal auth file is missing an access token")
        expires_at = data.get("expires_at")
        expired = isinstance(expires_at, (int, float)) and expires_at < time.time() + 60
        if expired and allow_refresh and self._refresh():
            return self.load_auth(allow_refresh=False)
        return (str(token), str(country))

    def _refresh(self) -> bool:
        """Tidal tokens last about a day; tiddl knows how to renew its own."""
        tiddl = find_tiddl()
        if not tiddl:
            return False
        try:
            completed = run_subprocess([tiddl, "auth", "refresh"], timeout=30)
        except (subprocess.TimeoutExpired, OSError):
            return False
        return completed.returncode == 0

    def _get_json(self, path: str, params: dict[str, Any]) -> dict[str, Any]:
        token, country = self.load_auth()
        merged = dict(params)
        merged.setdefault("countryCode", country)
        url = f"{self.API_BASE}{path}?{urllib.parse.urlencode(merged)}"
        req = urllib.request.Request(
            url,
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raise RuntimeError(f"Tidal API returned HTTP {exc.code}") from exc
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            raise RuntimeError(f"Tidal API request failed: {exc}") from exc

    def search_by_isrc(self, isrc: str) -> list[dict[str, Any]]:
        cleaned = str(isrc).strip().upper()
        if not cleaned:
            return []
        try:
            payload = self._get_json("/tracks", {"isrc": cleaned, "limit": 20})
            items = payload.get("items")
            if isinstance(items, list) and items:
                return items
        except RuntimeError:
            pass
        # Fallback to search endpoint filtered by ISRC.
        payload = self._get_json("/search/tracks", {"query": cleaned, "limit": 15})
        items = payload.get("items")
        return items if isinstance(items, list) else []

    def search_tracks(self, query: str, limit: int = 15) -> list[dict[str, Any]]:
        cleaned = str(query).strip()
        if not cleaned:
            return []
        payload = self._get_json("/search/tracks", {"query": cleaned, "limit": limit})
        items = payload.get("items")
        return items if isinstance(items, list) else []

    def get_track(self, tidal_id: str | int) -> dict[str, Any]:
        return self._get_json(f"/tracks/{tidal_id}", {})


def fetch_spotify_oembed(url: str, timeout: int = 10) -> dict[str, Any]:
    """Lightweight fallback to recover track title when a caller omits Spotify metadata."""
    oembed_url = f"https://open.spotify.com/oembed?{urllib.parse.urlencode({'url': url})}"
    req = urllib.request.Request(oembed_url, headers={"Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, dict) and data.get("title"):
                return {"title": str(data["title"])}
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, OSError):
        pass
    return {}


def probe_audio(file_path: str | Path, *, timeout: int = 30) -> dict[str, Any]:
    """Inspect audio file metadata using ffprobe."""
    path = Path(file_path)
    info: dict[str, Any] = {
        "size_bytes": path.stat().st_size if path.is_file() else None,
        "codec": path.suffix.lstrip(".").upper() or None,
    }
    if not path.is_file():
        return info
    ffprobe = find_ffprobe()
    if not ffprobe:
        return _probe_with_mutagen(path, info)

    try:
        completed = run_subprocess(
            [
                ffprobe,
                "-v",
                "quiet",
                "-print_format",
                "json",
                "-show_format",
                "-show_streams",
                str(path),
            ],
            timeout=timeout,
        )
    except (subprocess.TimeoutExpired, OSError):
        return info

    if completed.returncode != 0 or not completed.stdout.strip():
        return info

    try:
        data = json.loads(completed.stdout)
    except json.JSONDecodeError:
        return info

    streams = data.get("streams") or []
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    fmt = data.get("format") or {}

    if audio_stream:
        codec_name = audio_stream.get("codec_name")
        if codec_name:
            info["codec"] = str(codec_name).upper()
        sample_rate = audio_stream.get("sample_rate")
        if sample_rate is not None:
            try:
                sr_int = int(sample_rate)
                info["sample_rate_hz"] = sr_int
                info["sample_rate"] = sr_int
            except (TypeError, ValueError):
                pass
        bits = audio_stream.get("bits_per_raw_sample") or audio_stream.get("bits_per_sample")
        if bits is not None:
            try:
                bits_int = int(bits)
                if bits_int > 0:
                    info["bit_depth"] = bits_int
                    info["bits_per_sample"] = bits_int
            except (TypeError, ValueError):
                pass
        channels = audio_stream.get("channels")
        if channels is not None:
            try:
                info["channels"] = int(channels)
            except (TypeError, ValueError):
                pass

    duration = (audio_stream or {}).get("duration") or fmt.get("duration")
    if duration is not None:
        try:
            info["duration_s"] = round(float(duration), 2)
        except (TypeError, ValueError):
            pass

    bit_rate = (audio_stream or {}).get("bit_rate") or fmt.get("bit_rate")
    if bit_rate is not None:
        try:
            info["bitrate"] = int(bit_rate)
        except (TypeError, ValueError):
            pass

    return info


def _probe_with_mutagen(path: Path, info: dict[str, Any]) -> dict[str, Any]:
    """The same fields as the ffprobe path, read by mutagen, so FLAC downloads need no ffmpeg."""
    try:
        import mutagen  # type: ignore[import-not-found]

        audio = mutagen.File(str(path))
    except Exception:
        return info
    stream = getattr(audio, "info", None)
    if stream is None:
        return info

    sample_rate = getattr(stream, "sample_rate", None)
    if isinstance(sample_rate, int) and sample_rate > 0:
        info["sample_rate_hz"] = sample_rate
        info["sample_rate"] = sample_rate
    bits = getattr(stream, "bits_per_sample", None)
    if isinstance(bits, int) and bits > 0:
        info["bit_depth"] = bits
        info["bits_per_sample"] = bits
    channels = getattr(stream, "channels", None)
    if isinstance(channels, int) and channels > 0:
        info["channels"] = channels
    length = getattr(stream, "length", None)
    if isinstance(length, (int, float)) and length > 0:
        info["duration_s"] = round(float(length), 2)
    bitrate = getattr(stream, "bitrate", None)
    if isinstance(bitrate, int) and bitrate > 0:
        info["bitrate"] = bitrate
    return info


def transcode_audio(
    source_path: str | Path,
    target_format: str,
    *,
    download_root: Path,
    timeout: int = 180,
) -> Path:
    """Transcode a lossless audio file to AIFF (16/44.1), WAV (16/44.1), or MP3 (320 kbps)."""
    fmt = target_format.strip().lower()
    if fmt not in TRANSCODE_FORMATS:
        raise ValueError(f"unsupported transcode format: {target_format!r}")

    src = Path(source_path).resolve()
    root = Path(download_root).resolve()
    src.relative_to(root)  # raises ValueError if outside root

    target_ext = FORMAT_EXTENSIONS[fmt]
    already_ext = AIFF_EXTENSIONS if fmt == "aiff" else {target_ext}
    if src.suffix.lower() in already_ext:
        return src

    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError(
            f"ffmpeg is required for {fmt.upper()} transcoding but was not found on PATH"
        )

    dest = src.with_suffix(target_ext)
    fd, tmp_name = tempfile.mkstemp(prefix=".crate-", suffix=target_ext, dir=str(dest.parent))
    os.close(fd)
    tmp_path = Path(tmp_name)

    if fmt == "aiff":
        codec_args = [
            "-map",
            "0:a:0",
            "-map",
            "0:v?",
            "-c:a",
            "pcm_s16be",
            "-ar",
            "44100",
            "-c:v",
            "copy",
            "-write_id3v2",
            "1",
            "-id3v2_version",
            "3",
        ]
    elif fmt == "wav":
        codec_args = [
            "-map",
            "0:a:0",
            "-c:a",
            "pcm_s16le",
            "-ar",
            "44100",
        ]
    else:  # mp3
        codec_args = [
            "-map",
            "0:a:0",
            "-map",
            "0:v?",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "320k",
            "-c:v",
            "copy",
            "-id3v2_version",
            "3",
        ]

    cmd = [ffmpeg, "-y", "-i", str(src), *codec_args, str(tmp_path)]
    try:
        completed = run_subprocess(cmd, timeout=timeout)
        if completed.returncode != 0 or not tmp_path.is_file() or tmp_path.stat().st_size == 0:
            err_line = (completed.stderr or "").strip().splitlines()
            detail = err_line[-1] if err_line else f"ffmpeg exited {completed.returncode}"
            raise RuntimeError(f"{fmt.upper()} transcode failed: {detail}")
        os.replace(tmp_path, dest)
        return dest
    except Exception:
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def transcode_to_aiff(
    source_path: str | Path,
    *,
    download_root: Path,
    timeout: int = 180,
) -> Path:
    """Transcode an audio file to CDJ-safe 16-bit/44.1kHz AIFF, preserving cover art."""
    return transcode_audio(source_path, "aiff", download_root=download_root, timeout=timeout)


def build_dj_comment(metadata: dict[str, Any]) -> str:
    """Build a compact DJ comment line (Camelot, key, energy, custom note)."""
    parts: list[str] = []
    camelot = str(metadata.get("camelot") or "").strip()
    key = str(metadata.get("key") or "").strip()
    if camelot:
        parts.append(camelot)
    if key and key.lower() != camelot.lower():
        parts.append(key)

    energy = metadata.get("energy")
    if energy is not None:
        try:
            val = float(energy)
            if math.isfinite(val):
                pct = int(round(val * 100)) if 0.0 <= val <= 1.0 else int(round(val))
                parts.append(f"Energy {pct}%")
        except (TypeError, ValueError):
            pass

    custom = str(metadata.get("comment") or "").strip()
    if custom:
        parts.append(custom)
    return " · ".join(parts)


# UTF-16 with a byte-order mark: the Unicode text encoding ID3v2.3 has. UTF-8 (3) is v2.4 only.
ID3V23_ENCODING = 1


def tag_audio_file(
    file_path: str | Path, metadata: dict[str, Any] | None, *, overwrite: bool = True
) -> dict[str, Any]:
    """Write DJ metadata tags (BPM, INITIALKEY, COMMENT, ISRC) via mutagen, preserving cover art.

    With ``overwrite=False`` only empty fields are filled. That is for a file that was already on
    disk: its comment, key or BPM may have been edited by hand since, and a repeat request must
    not undo that.

    Non-fatal when mutagen is unavailable or metadata has no DJ fields.
    """
    if not metadata or not isinstance(metadata, dict):
        return {"tagged": False, "reason": "no metadata"}

    bpm_str: str | None = None
    raw_bpm = metadata.get("bpm")
    if raw_bpm is not None:
        try:
            bpm_val = float(raw_bpm)
            if math.isfinite(bpm_val) and bpm_val > 0:
                bpm_str = str(int(round(bpm_val)))
        except (TypeError, ValueError):
            pass

    initial_key = str(metadata.get("camelot") or metadata.get("key") or "").strip() or None
    comment = build_dj_comment(metadata) or None
    isrc = str(metadata.get("isrc") or "").strip().upper() or None

    if not any((bpm_str, initial_key, comment, isrc)):
        return {"tagged": False, "reason": "no taggable fields"}

    try:
        from mutagen.aiff import AIFF
        from mutagen.flac import FLAC
        from mutagen.id3 import COMM, TBPM, TKEY, TSRC
    except ImportError:
        return {"tagged": False, "warning": "mutagen is not installed; skipped DJ metadata tagging"}

    path = Path(file_path)
    suffix = path.suffix.lower()

    try:
        if suffix == ".flac":
            audio = FLAC(str(path))
            # FLAC.save() preserves embedded Picture blocks automatically.
            if bpm_str and (overwrite or not audio.get("BPM")):
                audio["BPM"] = [bpm_str]
            if initial_key and (overwrite or not audio.get("INITIALKEY")):
                audio["INITIALKEY"] = [initial_key]
            if comment and (overwrite or not audio.get("COMMENT")):
                audio["COMMENT"] = [comment]
            if isrc and not audio.get("ISRC"):
                audio["ISRC"] = [isrc]
            audio.save()
            return {"tagged": True, "format": "flac"}

        if suffix in AIFF_EXTENSIONS:
            audio = AIFF(str(path))
            _write_id3_tags(audio, bpm_str, initial_key, comment, isrc, overwrite=overwrite)
            return {"tagged": True, "format": "aiff"}

        if suffix == ".wav":
            from mutagen.wave import WAVE

            audio = WAVE(str(path))
            _write_id3_tags(audio, bpm_str, initial_key, comment, isrc, overwrite=overwrite)
            return {"tagged": True, "format": "wav"}

        if suffix == ".mp3":
            from mutagen.mp3 import MP3

            audio = MP3(str(path))
            _write_id3_tags(audio, bpm_str, initial_key, comment, isrc, overwrite=overwrite)
            return {"tagged": True, "format": "mp3"}

        if suffix == ".m4a":
            from mutagen.mp4 import MP4, MP4FreeForm

            audio = MP4(str(path))
            if audio.tags is None:
                audio.add_tags()
            if bpm_str and (overwrite or not audio.tags.get("tmpo")):
                audio.tags["tmpo"] = [int(bpm_str)]
            if initial_key and (overwrite or not audio.tags.get("----:com.apple.iTunes:initialkey")):
                audio.tags["----:com.apple.iTunes:initialkey"] = [
                    MP4FreeForm(initial_key.encode("utf-8"))
                ]
            if comment and (overwrite or not audio.tags.get("\xa9cmt")):
                audio.tags["\xa9cmt"] = [comment]
            if isrc and not audio.tags.get("----:com.apple.iTunes:ISRC"):
                audio.tags["----:com.apple.iTunes:ISRC"] = [MP4FreeForm(isrc.encode("utf-8"))]
            audio.save()
            return {"tagged": True, "format": "m4a"}
    except Exception as exc:
        return {"tagged": False, "warning": f"DJ metadata tagging failed: {exc}"}

    return {"tagged": False, "reason": f"unsupported tag format {suffix}"}


def _write_id3_tags(
    audio: Any,
    bpm_str: str | None,
    initial_key: str | None,
    comment: str | None,
    isrc: str | None,
    *,
    overwrite: bool,
) -> None:
    """Write ID3v2.3 DJ frames (TBPM, TKEY, COMM, TSRC) onto an AIFF, WAV, or MP3 mutagen object."""
    from mutagen.id3 import COMM, TBPM, TKEY, TSRC

    if audio.tags is None:
        audio.add_tags()
    # Existing APIC cover art frames remain untouched when setting individual frames.
    if bpm_str and (overwrite or not audio.tags.getall("TBPM")):
        audio.tags.delall("TBPM")
        audio.tags.add(TBPM(encoding=ID3V23_ENCODING, text=[bpm_str]))
    if initial_key and (overwrite or not audio.tags.getall("TKEY")):
        audio.tags.delall("TKEY")
        audio.tags.add(TKEY(encoding=ID3V23_ENCODING, text=[initial_key]))
    if comment and (overwrite or not audio.tags.getall("COMM")):
        audio.tags.delall("COMM")
        audio.tags.add(COMM(encoding=ID3V23_ENCODING, lang="eng", desc="", text=[comment]))
    if isrc and not audio.tags.getall("TSRC"):
        audio.tags.add(TSRC(encoding=ID3V23_ENCODING, text=[isrc]))
    # mutagen saves ID3v2.4 unless told otherwise; v2.3 is what Rekordbox and CDJs read reliably.
    audio.save(v2_version=3)


def _snapshot_audio_files(download_root: Path) -> dict[Path, float]:
    snapshot: dict[Path, float] = {}
    if not download_root.exists():
        return snapshot
    for path in download_root.rglob("*"):
        if path.is_file() and path.suffix.lower() in AUDIO_EXTENSIONS and not path.name.startswith("."):
            try:
                snapshot[path.resolve()] = path.stat().st_mtime
            except OSError:
                continue
    return snapshot


def _existing_file_for_id(
    files: dict[Path, float], tidal_id: str | int, output_format: str = "flac"
) -> Path | None:
    """An earlier download of this Tidal ID that suits the format asked for, newest first.

    The ID is matched as the whole `[<id>]` token the output template writes: as a bare substring
    123456 would also match "[1234567]". For transcoded formats (AIFF/WAV/MP3), an existing file
    in that exact format wins and a lossless source is second best to transcode from. For M4A only
    an existing `.m4a` matches. For FLAC/FLAC16 only a lossless source (or tiddl's `.m4a` fallback
    when no `.flac` exists) matches.
    """
    token = f"[{tidal_id}]"
    named = [(mtime, path) for path, mtime in files.items() if token in path.name]
    if not named:
        return None

    transcoded_exts = AIFF_EXTENSIONS | {".wav", ".mp3"}
    sources = [item for item in named if item[1].suffix.lower() not in transcoded_exts]
    flac_sources = [item for item in sources if item[1].suffix.lower() == ".flac"]

    if output_format in TRANSCODE_FORMATS:
        target_exts = AIFF_EXTENSIONS if output_format == "aiff" else {FORMAT_EXTENSIONS[output_format]}
        exact = [item for item in named if item[1].suffix.lower() in target_exts]
        wanted = exact or flac_sources or sources
    elif output_format == "m4a":
        wanted = [item for item in named if item[1].suffix.lower() == ".m4a"]
    else:
        # tiddl writes .m4a for tracks Tidal has no lossless stream of; a .flac beside it wins.
        wanted = flac_sources or sources

    return max(wanted)[1] if wanted else None


def _find_downloaded_file(
    download_root: Path,
    before: dict[Path, float],
    stdout: str,
    tidal_id: str | int,
    output_format: str = "flac",
) -> tuple[Path | None, bool]:
    """Locate the file written or matched by tiddl inside download_root.

    Returns (path, already_existed).
    """
    root = download_root.resolve()
    after = _snapshot_audio_files(root)

    # Prefer newly created or updated files.
    changed = [
        (mtime, path)
        for path, mtime in after.items()
        if path not in before or mtime > before[path] + 1e-6
    ]
    if changed:
        changed.sort(reverse=True)
        return (changed[0][1], False)

    # Parse any explicit file path printed by tiddl stdout.
    for line in reversed(stdout.splitlines()):
        cleaned = line.strip().strip("\"'")
        if not cleaned:
            continue
        candidate = Path(cleaned)
        if not candidate.is_absolute():
            candidate = root / candidate
        try:
            resolved = candidate.resolve()
            resolved.relative_to(root)
            if resolved.is_file() and resolved.suffix.lower() in AUDIO_EXTENSIONS:
                return (resolved, True)
        except (OSError, ValueError):
            continue

    # Check if an existing file already carries the Tidal ID in its filename.
    existing = _existing_file_for_id(after, tidal_id, output_format)
    return (existing, existing is not None)


# One flat file per track, named so an earlier download of the same Tidal ID is recognised.
TIDDL_OUTPUT_TEMPLATE = "{item.artist} - {item.title} [{item.id}]"


def tiddl_download_command(
    tiddl_bin: str, tidal_url: str, root: Path, *, track_quality: str = "max"
) -> list[str]:
    """The tiddl 3 command line for one track into `root`."""
    return [
        tiddl_bin,
        "download",
        "--track-quality",
        track_quality,
        "--path",
        str(root),
        "--scan-path",
        str(root),
        "--output",
        TIDDL_OUTPUT_TEMPLATE,
        "url",
        tidal_url,
    ]


def download_with_tiddl(
    tidal_id: str | int,
    *,
    download_root: Path,
    timeout: int = 300,
    output_format: str = "flac",
) -> tuple[Path, bool]:
    """Download a Tidal track via tiddl into download_root."""
    root = Path(download_root).resolve()
    root.mkdir(parents=True, exist_ok=True)
    before = _snapshot_audio_files(root)

    # An existing file already in the requested format (AIFF/WAV/MP3/M4A) is reused directly so
    # tiddl does not re-download a temporary FLAC or overwrite tags edited since.
    if output_format in TRANSCODE_FORMATS or output_format == "m4a":
        existing = _existing_file_for_id(before, tidal_id, output_format)
        target_exts = (
            AIFF_EXTENSIONS if output_format == "aiff" else {FORMAT_EXTENSIONS[output_format]}
        )
        if existing is not None and existing.suffix.lower() in target_exts:
            return (existing, True)

    tiddl_bin = find_tiddl()
    if not tiddl_bin:
        raise RuntimeError("tiddl binary was not found on PATH; install tiddl or set TIDDL_MUSIC_PY")

    tidal_url = f"https://tidal.com/track/{tidal_id}"
    track_quality = FORMAT_TIDDL_QUALITY.get(output_format, "max")
    cmd = tiddl_download_command(tiddl_bin, tidal_url, root, track_quality=track_quality)
    completed = run_subprocess(cmd, timeout=timeout, cwd=root)
    if completed.returncode != 0:
        detail = (completed.stderr or completed.stdout or "").strip().splitlines()
        msg = detail[-1] if detail else f"tiddl exited {completed.returncode}"
        raise RuntimeError(f"tiddl failed: {msg}")

    found, existed = _find_downloaded_file(
        root, before, completed.stdout or "", tidal_id, output_format
    )
    if found is None:
        raise RuntimeError(f"tiddl completed but no audio file was found in {root}")
    return (found, existed)


def run_music_py(music_py: str, url: str, *, timeout: int = 300) -> dict[str, Any]:
    """Run an explicitly configured external music.py script with process-group timeout handling."""
    try:
        completed = run_subprocess([music_py, "download", url], timeout=timeout)
    except subprocess.TimeoutExpired:
        return {"status": "error", "error": f"download timed out after {timeout}s"}
    except OSError as error:
        return {"status": "error", "error": f"could not run music.py: {error}"}

    try:
        payload = json.loads(completed.stdout)
    except json.JSONDecodeError:
        detail = (completed.stderr or completed.stdout or "").strip().splitlines()
        return {
            "status": "error",
            "error": detail[-1] if detail else f"music.py exited {completed.returncode}",
        }

    status = payload.get("status")
    if status in {"downloaded", "exists", "needs_selection", "error"}:
        return payload
    if status == "matched":
        return {"status": "error", "error": "music.py matched but did not download"}
    return {"status": "error", "error": f"unexpected status {status!r}"}


def _postprocess_result(
    result: dict[str, Any],
    *,
    metadata: dict[str, Any] | None,
    output_format: str,
    download_root: Path,
    timeout: int,
) -> dict[str, Any]:
    """Apply optional AIFF transcode, ffprobe verification, duration-drift check, and DJ tagging."""
    if result.get("status") not in {"downloaded", "exists"} or not result.get("file"):
        return result

    warnings: list[str] = list(result.get("warnings") or [])
    file_path = Path(result["file"]).resolve()
    root = Path(download_root).resolve()

    try:
        file_path.relative_to(root)
    except ValueError:
        return {"status": "error", "error": "downloaded file is outside download root"}

    if output_format in TRANSCODE_FORMATS:
        source_path = file_path
        try:
            file_path = transcode_audio(
                file_path, output_format, download_root=root, timeout=min(timeout, 180)
            )
            result["file"] = str(file_path)
            result["format"] = output_format
        except Exception as exc:
            return {"status": "error", "error": str(exc)}
        # The FLAC this job fetched only to make the transcoded file would sit beside it and import
        # as a duplicate. A FLAC that was already there ("exists") was asked for in its own right
        # earlier, and stays. source_path was checked above to be inside the download root.
        if result.get("status") == "downloaded" and file_path != source_path:
            try:
                source_path.unlink()
            except OSError as exc:
                warnings.append(
                    f"Could not remove the FLAC the {output_format.upper()} was made from: {exc}"
                )
    else:
        result["format"] = output_format

    # A file that was already there keeps whatever its owner has written into it since.
    tag_outcome = tag_audio_file(
        file_path, metadata, overwrite=result.get("status") != "exists"
    )
    if tag_outcome.get("warning"):
        warnings.append(str(tag_outcome["warning"]))
    result["tagged"] = bool(tag_outcome.get("tagged"))

    probed = probe_audio(file_path)
    existing_audio = dict(result.get("audio") or {})
    if output_format in LOSSY_FORMATS:
        # Lossy outputs have bitrate rather than lossless bit depth; drop any FLAC hint from Tidal.
        existing_audio.pop("bit_depth", None)
        existing_audio.pop("bits_per_sample", None)
        existing_audio["codec"] = "MP3" if output_format == "mp3" else "AAC"
    elif output_format in TRANSCODE_FORMATS:
        existing_audio["codec"] = output_format.upper()
    existing_audio.update({k: v for k, v in probed.items() if v is not None})
    result["audio"] = existing_audio

    expected_ms = (metadata or {}).get("duration_ms")
    actual_s = existing_audio.get("duration_s") or (result.get("track") or {}).get("duration_s")
    drift, drift_warning = compute_duration_drift(expected_ms, actual_s)
    if drift is not None:
        result["duration_drift_s"] = drift
    if drift_warning and drift_warning not in warnings:
        warnings.append(drift_warning)

    if warnings:
        result["warnings"] = warnings
    return result


def process_download(
    url: str,
    *,
    metadata: dict[str, Any] | None = None,
    output_format: str = "flac",
    download_root: Path,
    music_py: str = "",
    timeout: int = 300,
    tidal_client: TidalClient | None = None,
) -> dict[str, Any]:
    """Match, download, verify, optionally transcode, and DJ-tag a Spotify or Tidal track."""
    fmt = (output_format or "flac").strip().lower()
    if fmt not in SUPPORTED_FORMATS:
        return {"status": "error", "error": f"unsupported format {fmt!r}"}

    meta = dict(metadata) if isinstance(metadata, dict) else {}

    # 1. Compatibility mode when TIDDL_MUSIC_PY / MUSIC_PY is explicitly configured and exists.
    if music_py and os.path.exists(music_py):
        result = run_music_py(music_py, url, timeout=timeout)
        if result.get("status") == "needs_selection" and isinstance(result.get("candidates"), list):
            result["candidates"] = [format_candidate(c) for c in result["candidates"]]
        return _postprocess_result(
            result,
            metadata=meta,
            output_format=fmt,
            download_root=download_root,
            timeout=timeout,
        )

    # 2. Built-in self-contained matcher & tiddl downloader.
    client = tidal_client or TidalClient()
    tidal_match = TIDAL_TRACK_ID_RE.match(url)
    chosen: dict[str, Any] | None = None
    match_method = "direct"

    if tidal_match:
        tidal_id = tidal_match.group(1)
        try:
            chosen = format_candidate(client.get_track(tidal_id))
        except RuntimeError:
            chosen = {
                "id": int(tidal_id),
                "title": meta.get("title") or f"Track {tidal_id}",
                "artist": meta.get("artist") or "",
                "url": f"https://tidal.com/track/{tidal_id}",
            }
    elif SPOTIFY_TRACK_ID_RE.match(url):
        if not meta.get("isrc") and not meta.get("title"):
            meta.update(fetch_spotify_oembed(url))

        raw_items: list[dict[str, Any]] = []
        try:
            if meta.get("isrc"):
                raw_items = client.search_by_isrc(str(meta["isrc"]))
            if not raw_items:
                artist = str(meta.get("artist") or "")
                if not artist and isinstance(meta.get("artists"), list):
                    artist = " ".join(str(a) for a in meta["artists"] if a)
                title = str(meta.get("title") or "")
                query = f"{artist} {title}".strip()
                if not query:
                    return {
                        "status": "error",
                        "error": "No track metadata (isrc/title) provided to match Spotify track on Tidal",
                    }
                raw_items = client.search_tracks(query)
        except RuntimeError as exc:
            return {"status": "error", "error": str(exc)}

        chosen, candidates, match_method = select_best_candidate(raw_items, meta)
        if chosen is None:
            if not candidates:
                return {"status": "error", "error": "no matching Tidal track found"}
            return {
                "status": "needs_selection",
                "candidates": candidates,
                "track": {
                    "title": meta.get("title"),
                    "artist": meta.get("artist"),
                    "album": meta.get("album"),
                    "duration_s": round(float(meta["duration_ms"]) / 1000.0)
                    if meta.get("duration_ms")
                    else None,
                },
            }
    else:
        return {"status": "error", "error": "unsupported track URL"}

    try:
        downloaded_path, existed = download_with_tiddl(
            chosen["id"], download_root=download_root, timeout=timeout, output_format=fmt
        )
    except subprocess.TimeoutExpired:
        return {"status": "error", "error": f"download timed out after {timeout}s"}
    except RuntimeError as exc:
        return {"status": "error", "error": str(exc)}

    result: dict[str, Any] = {
        "status": "exists" if existed else "downloaded",
        "file": str(downloaded_path),
        "match_method": match_method,
        "track": {
            "id": chosen.get("id"),
            "title": chosen.get("title") or meta.get("title"),
            "version": chosen.get("version"),
            "artist": chosen.get("artist") or meta.get("artist"),
            "album": chosen.get("album") or meta.get("album"),
            "year": chosen.get("year") or meta.get("year"),
            "duration_s": chosen.get("duration_s"),
            "isrc": chosen.get("isrc") or meta.get("isrc"),
            "url": chosen.get("url"),
        },
        "audio": {
            "codec": chosen.get("codec"),
            "bit_depth": chosen.get("bit_depth"),
            "sample_rate": chosen.get("sample_rate"),
            "sample_rate_hz": chosen.get("sample_rate"),
        },
    }
    return _postprocess_result(
        result,
        metadata=meta,
        output_format=fmt,
        download_root=download_root,
        timeout=timeout,
    )
