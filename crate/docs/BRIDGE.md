# Remote bridge

Most people want the [download helper](HELPER.md), which runs on the same computer as Spotify and
needs no configuration. This page is for running the downloads on **another machine**: a NAS, a
home server or a VPS behind Tailscale. It is the same program in remote mode: every request needs a
bearer token, and finished files are sent back to Spotify or fetched with signed links.

## Architecture

A Spicetify extension runs inside the Spotify renderer and cannot spawn local CLIs or hold a Tidal
session directly. Privileged download work therefore runs on your own host (local machine, NAS, or
VPS behind Tailscale):

```
Spotify (HTTPS renderer)                Self-hosted bridge
┌──────────────────────┐  POST /jobs   ┌────────────────────────────────────┐
│ Diaton extension      │ ────────────▶ │ bridge.py (127.0.0.1:8787, SQLite) │
│                      │ ◀──────────── │   └─ matcher.py                    │
│  polls /jobs/:id     │  JSON status  │        ├─ Tidal ISRC/search match  │
│  fetches /files/:id  │               │        ├─ tiddl (lossless FLAC)    │
└──────────────────────┘               │        ├─ ffmpeg (optional AIFF)   │
       ▲                               │        ├─ mutagen (BPM/Key tags)   │
       │  HTTPS, tailnet only          │        └─ ffprobe (verification)   │
       └── https://your-host.tailnet.ts.net:8446
```

The Tidal session (`auth.json`) never leaves the bridge host. The extension only stores the bridge
URL and a shared bearer token.

## Option A: Docker setup (recommended)

The bridge directory includes a hardened non-root `Dockerfile` with Python 3.13, `ffmpeg`/`ffprobe`,
`mutagen`, and `tiddl`:

```sh
cd crate/bridge
docker build -t crate-bridge .

# 1. Authenticate tiddl once (persisted under /data/tiddl)
mkdir -p ./data/downloads ./data/tiddl
docker run --rm -it --user "$(id -u):$(id -g)" -v "$PWD/data:/data" -e HOME=/data/tiddl \
  --entrypoint tiddl crate-bridge auth login

# 2. Generate a shared secret and start the bridge bound to localhost
TOKEN=$(openssl rand -hex 32)
echo "Diaton token: $TOKEN"

docker run -d --name crate-bridge --restart unless-stopped \
  --user "$(id -u):$(id -g)" \
  -p 127.0.0.1:8787:8787 \
  -v "$PWD/data:/data" \
  -e HOME=/data/tiddl \
  -e TIDDL_TOKEN="$TOKEN" \
  -e TIDDL_PUBLIC_URL="https://your-host.tailnet.ts.net:8446" \
  -e CRATE_BRIDGE_MAX_GB=20 \
  -e CRATE_BRIDGE_TTL_HOURS=168 \
  crate-bridge
```

`--user "$(id -u):$(id -g)"` is what makes the bind mount work on Linux. `./data` belongs to you,
while the image's own `crate` user is a system account with a different uid, so without it the
bridge cannot write to `/data` and stops at start with `sqlite3.OperationalError: unable to open
database file`. Running as your uid also leaves the downloaded files owned by you. The image needs
nothing else from its built-in user: the code and tiddl are readable by anyone, and everything it
writes goes under `/data`. If you would rather keep the built-in user, give it the folder instead:

```sh
sudo chown -R "$(docker run --rm --entrypoint id crate-bridge -u)" ./data
```

## Option B: systemd setup (Linux host)

Run the bridge under a dedicated unprivileged user (`crate-bridge`) with systemd sandboxing:

```sh
# 1. Create service user and directories, and copy the bridge's three modules
sudo useradd --system --home-dir /var/lib/crate-bridge --create-home --shell /usr/sbin/nologin crate-bridge
sudo mkdir -p /opt/crate /var/lib/crate-bridge/downloads
sudo cp bridge/bridge.py bridge/matcher.py bridge/tidal_auth.py /opt/crate/
sudo chown -R crate-bridge:crate-bridge /var/lib/crate-bridge

# 2. Install runtime tools (tiddl, mutagen, ffmpeg) into a virtualenv the unit runs from
sudo apt-get install -y ffmpeg
python3.13 --version   # tiddl 3 needs Python 3.13 or newer; install it first if this fails
sudo python3.13 -m venv /opt/crate/venv
sudo /opt/crate/venv/bin/pip install "tiddl>=3.4,<4" "mutagen>=1.47"

# 3. Sign in to Tidal as crate-bridge (the session lands in /var/lib/crate-bridge/.tiddl)
sudo -H -u crate-bridge /opt/crate/venv/bin/tiddl auth login

# 4. Generate the shared secret and write /etc/crate-bridge.env
TOKEN=$(openssl rand -hex 32)
sed "s/replace-me/$TOKEN/" bridge/crate-bridge.env.example | sudo tee /etc/crate-bridge.env > /dev/null
sudo chmod 600 /etc/crate-bridge.env
echo "Diaton token: $TOKEN"   # paste into Diaton settings

# 5. Install and start the hardened systemd unit
sudo cp bridge/crate-bridge.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now crate-bridge
sudo systemctl status crate-bridge --no-pager

# 6. Smoke test locally: tiddl_available and tidal_signed_in should both be true
curl -s -H "Authorization: Bearer $TOKEN" http://127.0.0.1:8787/health
```

The unit starts the bridge with `/opt/crate/venv/bin/python`, not the system `python3`. That is
what lets it find tiddl: the bridge looks next to its own interpreter first, then on `PATH`, and a
service's `PATH` does not include `~/.local/bin`, where `pip install --user` would have put it. If
your distribution has no Python 3.13 package, create the virtualenv with whichever 3.13 you
install, as long as the `crate-bridge` user can read it (not one under another user's home).

> If you already maintain an external `music.py` downloader script, set `TIDDL_MUSIC_PY=/path/to/music.py`
> in `/etc/crate-bridge.env`. When unset, `bridge.py` uses the bundled `matcher.py`.

### Exposing over Tailscale

Spotify's renderer runs on an `https://` origin and blocks mixed-content `http://` requests. Do not
expose the bridge directly to the public internet — use `tailscale serve` for private HTTPS within
your tailnet:

```sh
tailscale serve --bg --https=8446 http://127.0.0.1:8787
tailscale serve status
```

Test from another tailnet device:

```sh
curl -s -H "Authorization: Bearer $TOKEN" https://your-host.tailnet.ts.net:8446/health
```

### CORS

`TIDDL_ALLOWED_ORIGIN` defaults to `https://xpui.app.spotify.com` and accepts a comma-separated list
of origins. If you hit a CORS error, run `location.origin` in Spotify DevTools, add it to
`TIDDL_ALLOWED_ORIGIN`, and restart the bridge.

## Extension setup

1. Open **Diaton settings** from Spotify's profile menu.
2. Under **Downloads**, open **Advanced: use a remote bridge** and enter the bridge URL
   (`https://your-host.tailnet.ts.net:8446`) and token. Clear the URL to go back to the local helper.
3. The checklist above it checks the bridge, tiddl and the Tidal session.
4. Optionally turn on **Also save to this device**, choose a **Downloads folder** (File System Access
   API), and pick your download format (**FLAC**, **FLAC 16-bit**, **AIFF**, **WAV**, **MP3 320**,
   or **AAC / M4A 320**).

## Updating

Diaton updates itself through the Spicetify Marketplace; the bridge only changes when you update it
on its host. The bridge reports its version in `/health`, and when it is older than the Diaton
talking to it, **Settings → Downloads** shows a **Bridge up to date** step and the first download of
a session says so. Downloads keep working in the meantime; what you miss are the download fixes in
that release.

Get the code for the release that matches your Diaton (its version is in the step, and releases are
tagged `v<version>`), then rebuild or copy, and restart:

```sh
cd diaton
git fetch --tags && git checkout v1.2.0   # the version Diaton asks for

# Docker (option A): rebuild, then start it again with the same `docker run` as before
cd crate/bridge && docker build -t crate-bridge .
docker rm -f crate-bridge
# ...the `docker run -d --name crate-bridge ...` command from option A

# systemd (option B): copy the three modules again, then restart
cd crate
sudo cp bridge/bridge.py bridge/matcher.py bridge/tidal_auth.py /opt/crate/
sudo systemctl restart crate-bridge

# Either way: "version" should now be the one you checked out
curl -s -H "Authorization: Bearer <your token>" http://127.0.0.1:8787/health
```

Your token, Tidal session, job history and downloaded files live under the data directory and are
kept. Then choose **Check again** in Diaton's settings.

## Endpoints

| Method | Path               | Auth               | Notes                                                                                  |
| ------ | ------------------ | ------------------ | -------------------------------------------------------------------------------------- |
| GET    | `/health`          | Bearer             | Returns `ok`, `status`, binary/library capabilities, supported formats.                |
| GET    | `/` or `/jobs`     | Bearer             | Recent jobs (newest first, 50 or `?limit=` up to 1000) + current queue depth.          |
| POST   | `/jobs`            | Bearer             | `{url, format?, metadata?}` → `202` queued/reused job.                                 |
| GET    | `/jobs/:id`        | Bearer             | Status (`queued`, `running`, `downloaded`, `exists`, `needs_selection`, `error`).      |
| DELETE | `/jobs/:id`        | Bearer             | Deletes job record; pass `?delete_file=1` to also remove the audio file.               |
| POST   | `/jobs/:id/retry`  | Bearer             | Re-queues a failed or `needs_selection` job → `202`.                                   |
| GET    | `/files/:id`       | Bearer or `?e=&t=` | Streams finished FLAC/AIFF with `Range` support and RFC 6266 headers.                  |
| HEAD   | `/files/:id`       | Bearer or `?e=&t=` | Same headers/size check without body.                                                  |
| GET    | `/jobs/:id/file`   | Bearer or `?e=&t=` | Alias for `GET /files/:id`.                                                            |
| HEAD   | `/jobs/:id/file`   | Bearer or `?e=&t=` | Alias for `HEAD /files/:id`.                                                           |
| POST   | `/auth/login`      | Bearer             | Starts Tidal's device sign-in → `{status: "pending", url}` or `{status: "signed_in"}`. |
| POST   | `/jobs/:id/reveal` | Local helper only  | Shows the finished file in Finder or Explorer.                                         |

In local mode (`diaton-helper run`) there is no token: requests must have a loopback `Host`, and
`POST`/`DELETE` must come from Spotify's origin. See [HELPER.md](HELPER.md#security).

### `POST /jobs` payload

```json
{
  "url": "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT",
  "format": "flac",
  "metadata": {
    "title": "Track Title (Extended Mix)",
    "artist": "Artist Name",
    "album": "Release Title",
    "isrc": "USRC17607839",
    "duration_ms": 384000,
    "bpm": 124,
    "key": "Am",
    "camelot": "8A",
    "energy": 0.82,
    "year": 2024
  }
}
```

- `format` accepts `"flac"` (default) or `"aiff"` (CDJ-safe 16-bit/44.1 kHz PCM with ID3v2.3 tags and preserved artwork). The FLAC a job downloads only to make an AIFF is removed afterwards; a FLAC that was already there is kept.
- Matching runs **ISRC first** when provided, falling back to normalized artist + title + duration scoring.
- If the matched file's duration differs from `metadata.duration_ms` by more than 5 seconds, `warnings` and `duration_drift_s` flag the potential Radio Edit / Extended Mix mismatch.
- When `mutagen` is installed, the bridge tags `BPM`/`TBPM`, `INITIALKEY`/`TKEY`, `COMMENT` (Camelot + key + energy), and `ISRC`/`TSRC` without stripping embedded cover art. A job that ends as `exists` fills only the tags that are empty, so edits made to the file since are kept.

## Security & persistence notes

- Bearer tokens are verified in constant time (`hmac.compare_digest`).
- The access log leaves out successful polls (`GET /health`, `/jobs`, `/jobs/:id`), which the extension sends every two seconds. Errors, file downloads, `POST`, `DELETE` and job lifecycle lines are logged.
- Only one bridge can hold a port. A second one started on the same port exits with a message, before it opens the job database.
- Signed file links (`?e=<unix_expiry>&t=<hmac>`) use a domain-separated key derived from `TIDDL_TOKEN` (`HMAC-SHA256(token, "crate-bridge-file-v1")`) and are scrubbed from HTTP access logs.
- Every file read and delete is resolved and verified to stay strictly beneath `TIDDL_DOWNLOAD_ROOT`.
- Job records persist in SQLite (`CRATE_BRIDGE_DB`, WAL mode), so restarts preserve signed links and automatically re-queue interrupted jobs.
- Set `CRATE_BRIDGE_MAX_GB` and/or `CRATE_BRIDGE_TTL_HOURS` to prune old audio files automatically and prevent disk exhaustion.

## Downloading from a shell

```sh
# Signed link from GET /jobs/<id> -> download_url
curl -OJ "$DOWNLOAD_URL"

# Or with the bearer token (supports resume via Range)
curl -C - -H "Authorization: Bearer $TOKEN" -o track.flac "$BASE/files/<id>"
```
