# Download helper

Right-click a track → **Download track**, and a copy lands in a folder on your computer in the
format you choose (FLAC, AIFF, WAV, MP3 320, or AAC/M4A 320), with key and BPM written into its
tags so Rekordbox and Serato pick them up.

Spotify cannot start programs, so Diaton cannot download anything by itself. A small helper runs on
your computer instead: Diaton asks it for a track over `127.0.0.1`, and the helper finds the track on
Tidal, downloads it with [tiddl](https://github.com/oskvr37/tiddl), checks the file, tags it and
saves it. Everything else in Diaton works without the helper.

You need a Tidal subscription.

## Set it up

**Diaton settings → Downloads** shows the same steps as a checklist and ticks them off as you go.

1. **Install uv**, the Python tool installer, from the
   [official instructions](https://docs.astral.sh/uv/getting-started/installation/). It also
   fetches the Python version the helper needs, so you do not have to install Python yourself.

2. **Install the helper:**

   ```sh
   uv tool install --python 3.13 "git+https://github.com/akarm13/diaton@v1.2.1#subdirectory=crate/bridge"
   ```

   This puts `diaton-helper` on your PATH, with tiddl and mutagen bundled inside it. The `@v1.2.1`
   is the Diaton release the helper comes from: the two are released together, and the checklist in
   settings always shows the command for the version of Diaton you have.

3. **Sign in and start it:**

   ```sh
   diaton-helper setup
   ```

   Your browser opens on Tidal's sign-in page; approve it. The helper then sets itself to start when
   you log in to your computer, and starts now.

Back in Spotify, the checklist shows **Ready to download**. Files go to `~/Music/Diaton`.

If you skip step 3, the checklist still has a **Sign in to Tidal** button. It opens the same Tidal
page, and the checklist updates by itself once you approve it.

### Formats and ffmpeg

**FLAC (Hi-Res / Max)**, **FLAC (16-bit CD)**, and **AAC / M4A (320 kbps)** download straight from
Tidal and need nothing else. **AIFF (16-bit CDJ)**, **WAV (16-bit PCM)**, and **MP3 (320 kbps)** are
converted from the lossless source with ffmpeg, so install it from
[ffmpeg.org](https://ffmpeg.org/download.html) (`brew install ffmpeg` on macOS,
`winget install ffmpeg` on Windows, your package manager on Linux). The checklist asks for ffmpeg
only when one of those formats is selected.

## Everyday commands

```sh
diaton-helper status                 # what is installed, and whether it is running
diaton-helper setup --dir ~/DJ/New   # save somewhere else
diaton-helper autostart off          # stop starting at login
diaton-helper run                    # run in this terminal instead
diaton-helper restart                # restart the running helper, after an update
```

To remove: `diaton-helper autostart off`, then `uv tool uninstall diaton-helper`.

## Updating

Diaton updates itself through the Spicetify Marketplace; the helper only changes when you reinstall
it. When a new version of Diaton needs a newer helper, **Settings → Downloads** shows a **Helper up
to date** step with the two commands below, and the first download of a session says so too.
Downloads keep working with the old helper in the meantime; what you miss are the download fixes in
that release.

1. **Install the helper that matches your Diaton**, using the command from settings. It is the
   install command with `--reinstall`:

   ```sh
   uv tool install --reinstall --python 3.13 "git+https://github.com/akarm13/diaton@v1.2.1#subdirectory=crate/bridge"
   ```

   `uv tool upgrade diaton-helper` does not do this: the helper is installed from a release tag, and
   an upgrade stays on that tag.

2. **Restart it.** Installing replaces the files, not the helper that is already running from the
   old ones:

   ```sh
   diaton-helper restart
   ```

   On macOS and Linux this restarts the helper that starts at login and waits until the new version
   answers. On Windows, or if you start the helper yourself with `diaton-helper run`, there is
   nothing for it to restart: stop the running helper and start it again (on Windows, signing out
   and back in does that). If `diaton-helper restart` is not recognised, step 1 has not installed
   the new helper yet: run it again.

Then choose **Check again** in settings. Your Tidal sign-in, your folder and your download history
are kept. `diaton-helper status` tells you if the helper that is running is older than the one
installed.

## What happens on a download

1. Diaton sends the Spotify track URL with what it knows: ISRC, length, key, BPM, energy.
2. The helper looks the track up on Tidal by ISRC first, then by artist, title and length. If
   several versions fit (a radio edit and an extended mix, say), Diaton asks you to pick.
3. tiddl downloads the best quality Tidal has into the folder as `Artist - Title [Tidal ID].flac`.
   Asking for the same track again finds that file instead of downloading it twice, and leaves any
   tags you have edited as they are.
4. The helper reads the file back to check its length and quality, warns if the length differs from
   Spotify's by more than five seconds, and writes `BPM`, `INITIALKEY` (the Camelot code) and a
   comment with the key and energy.
5. Diaton shows what was saved. **Settings → Downloads** lists recent files with a **Show** button
   that opens the folder.

## When something is wrong

| Checklist says                    | Do this                                                                                                              |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Download helper running: not done | Run `diaton-helper status`. If the command is not found, repeat step 2. If it is not running, `diaton-helper setup`. |
| Signed in to Tidal: not done      | Click **Sign in to Tidal**, or run `diaton-helper login`.                                                            |
| Helper up to date: not done       | Downloads still work. To get this release's fixes, follow [Updating](#updating).                                     |
| tiddl installed: not done         | Reinstall: `uv tool install --reinstall ...` with the command from step 2.                                           |
| ffmpeg for AIFF: not done         | Install ffmpeg, or switch the format to FLAC.                                                                        |

On macOS the helper's log is in `~/Library/Application Support/Diaton Helper/helper.log`. On Linux,
`journalctl --user -u diaton-helper`. The log has a line for each download, each change and each
error, not for the status checks Diaton makes every two seconds. The macOS file is written by
launchd and is not rotated; it is safe to delete.

Only one helper can run on a port. Starting a second one (`diaton-helper run` while autostart is
on, say) prints `port 8787 is already in use` and exits, and the running one is not disturbed.

## Security

The helper listens on `127.0.0.1` only and has no password, so it guards itself another way. It
answers only requests whose `Host` is a loopback address, which stops a website from reaching it
through DNS rebinding. Anything that changes something (starting a download, deleting a job,
signing in) must also come from Spotify's own origin, `https://xpui.app.spotify.com`, which a
browser will not let another site fake. Your Tidal session stays in tiddl's own file
(`~/.tiddl/auth.json`) and never reaches Diaton.

## Running downloads on another machine

To run the downloads on a NAS or server instead, see [BRIDGE.md](BRIDGE.md): the same program as a
remote bridge, with a token, and files sent back to Spotify or fetched with signed links.
