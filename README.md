# Diaton

**Key and BPM for people who mix.** Diaton is a Spicetify extension that puts every track's key and
tempo in your Spotify track lists, explains what each key mixes with, and helps you build a set out
of the playlist you are looking at.

![Diaton's key popover open on a playlist](img/popover.png)

It is built to disappear into the client: Spotify's own type scale, radii and colours, one design
token layer, and the theme's colours wherever Spicetify sets them. The reasoning is in
[docs/DESIGN.md](docs/DESIGN.md).

## What it does

### Key and tempo in every row

`Am (8A) · 124 BPM`: the written key leads and the Camelot code follows. Badge colours follow the
Mixed In Key wheel, so they match the DJ software you already use. Hover or focus a badge for the
scale popover:

- the key in full with the tempo to one decimal and its other reading (`127.6 BPM · 63.8 half-time`)
- the scale on a one-octave keyboard, its notes spelled properly (`F♯ major` gets an `E♯`, not an
  `F`), with a copy button
- the four keys it mixes with, each named by its move (−1, +1, relative, +2 energy); click one to
  show the tracks that mix with it
- **Show matches** and **Build a set**, and a line that says how far to trust the key. Spotify has
  two analyses of every track, and Diaton keeps both: the note says whether they agree, or what the
  other one says (the relative key, a fifth away, or something else entirely)

When the two analyses really disagree, the badge in the row carries a small `?`. Turn that off under
**Behaviour → Mark uncertain keys**.

### Filter by what mixes

Click a key badge and every track that clashes dims. The filter checks key and tempo together: a
track has to be harmonically compatible and within ±6% BPM, counting half and double time. Shift-click
a badge to filter on key alone. Esc clears it, and the column header shows the active filter and how
many tracks match.

![The compatible-key filter dimming tracks that clash with 8A](img/filter.png)

### Build a set

Right-click a track → **Build a set from this track** opens a side panel that ranks the rest of the
list by key fit, tempo and energy. **Add** queues a pick instead of interrupting what is playing,
**Preview** plays it, and tracks already in the set are never suggested twice. Steer it with
**Steady**, **Build** or **Cool down**, and ask for more with **Show more**.

**Suggest from** widens the search beyond the page: Liked Songs, or any of your playlists. Choosing
one loads nothing until you press **Load**, because it fetches key data for every track in it; a
source longer than 2,000 tracks is read up to that many, and the panel says so. Then:

- **Save as new playlist**: never touches the playlist you started from
- export as **M3U8**, **Rekordbox XML** or **CSV**, with key and BPM included. Tracks the download
  helper has saved are written as those files, so Rekordbox and players can load them; the rest are
  listed by name, key and BPM, and the export tells you how many it could link

![The set builder ranking what follows the current track](img/set-builder.png)

**Order this list as a set** sequences a whole playlist (or the tracks you selected) so each track
mixes into the next, shaped as **Smooth**, **Warm-up → Peak**, **Peak → Cooldown**, **Wave**,
**Staircase**, or **Tempo ramp**. A collapsed **Options** bar holds harmonic style (Classic,
Dynamic, or Tempo-first), set length (All, 30m, 60m, or 90m), artist spacing (Off, No repeats, or
Spread), and mood direction (Dark → Bright or Bright → Dark when at least half of the tracks have
mood data). The order is yours to change: drag a row, or press Alt+↑ / Alt+↓ on it, and the
transitions are re-scored as you go. **Start here** and **End here** pin the ends, and **Lock in
place** holds a track where it is. Once you have moved something Diaton leaves your order alone
until you press **Re-order**, which works around whatever is pinned or locked. The result can be
queued, saved as a new playlist, or exported. On editable playlists, an opt-in **Reorder this
playlist** button applies the planned order in place after an inline confirmation (disclosing any
unanalyzed items moving to the end), keeps track `added_at` metadata intact, supports cancelling
mid-run, and records a local undo snapshot so **Undo reorder** can restore the previous order (or
save it as a backup playlist if the playlist changed in the meantime). Tracks Spotify has no key or
BPM for cannot be placed; the panel says how many were left out and which.

### Now playing and what's next

The player bar shows the current key and tempo, then the next track in your queue: its key as a
small badge and an icon for how well it mixes, a green check for a good mix, a grey level for
workable, an amber triangle for a clash, with the reason (key, tempo or meter) beside it. Hover it
for the move and the pitch change.

![Diaton's card in the player bar, with the next track's fit](img/now-playing.png)

### Lossless downloads (optional)

Right-click a track → **Download lossless** and a lossless copy from Tidal lands in a folder on your
computer, with the key and BPM in its tags so Rekordbox and Serato pick them up, or as CDJ-safe AIFF.

Spotify cannot run programs, so a small helper does the downloading. Two commands install it, and
**Settings → Downloads** walks you through them as a checklist that ticks itself off, including a
**Sign in to Tidal** button. You need a Tidal subscription. Everything else in Diaton works without the
helper. Multi-track downloads from the right-click menu and the set planner share one appendable
queue with a floating `Downloading X of Y (Z left)` status pill (mirrored in the set planner footer
while open) and a **Cancel** button. The full guide is [docs/HELPER.md](docs/HELPER.md).

![The download setup checklist in Diaton's settings](img/setup.png)

## Install

### Spicetify Marketplace

Search for **Diaton** in the Marketplace and click **Install**.

### Manually

Download `diaton.js` from the [latest release](https://github.com/akarm13/diaton/releases/latest)
and copy it into your Spicetify extensions folder:

| Platform      | Path                              |
| ------------- | --------------------------------- |
| Linux / macOS | `~/.config/spicetify/Extensions/` |
| Windows       | `%appdata%\spicetify\Extensions\` |

Then enable it:

```sh
spicetify config extensions diaton.js
spicetify apply
```

To remove it, run `spicetify config extensions diaton.js-` and apply again.

**Upgrading from Crate:** Diaton was called Crate up to 3.1.0. Your settings and cached track data
carry over, but the file has a new name. Remove the old one with `spicetify config extensions crate.js-`
(`crate.mjs-` if you were on 3.0.x) before enabling `diaton.js`, or both will load.

## Settings

Profile menu → **Diaton settings**. Changes apply straight away, with no reload.

| Tab              | What is there                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Display & Fields | Live badge preview, column/Now Playing layout, badge style, key/BPM/pitch tolerance, popover, and metadata fields            |
| Downloads        | Local helper checklist (and updates), download format (FLAC / Hi-Res FLAC / AIFF / ALAC / WAV / MP3 / AAC), recent downloads |
| Status & Reset   | Key-data health status, **Copy diagnostics** for bug reports, clear cached track data, reset settings                        |

With the local helper, files are written straight into `~/Music/Diaton` (change it with
`diaton-helper setup --dir`), and recent downloads have a **Show** button that opens the folder.

**With a remote bridge** ([docs/BRIDGE.md](docs/BRIDGE.md)), files have to come back to this computer.
**Downloads folder** uses the File System Access API: pick a folder once and finished files are
written there by name. Spotify's embedded browser can drop a plain download without an error, so
Diaton never claims a file landed when it cannot know, and recent jobs have a **Copy link** button
whose signed link works in any browser for an hour.

## Where the data comes from

Key and tempo come from the `AUDIO_ATTRIBUTES_V2` trait, the data Spotify's own mixing view reads,
so Diaton's column agrees with Spotify's. The older `audio-features` endpoint fills in what that
lacks, along with energy and the other descriptors, and its key and tempo are kept as a second
opinion: whether the two agree is the only measure of confidence there is. Results are cached on your machine (memory plus
IndexedDB). A track Spotify has no data for is not asked about again for 24 hours; a request that
merely failed is not remembered that way and is tried again. Diaton backs off when Spotify
rate-limits it. Nothing is sent anywhere except Spotify
and, if you use downloads, the helper on your own computer or your own bridge.

## Development

```sh
npm ci
npm test              # unit tests (node:test, run directly from TypeScript)
npm run typecheck     # tsc against official Spicetify globals.d.ts
npm run build         # minified esbuild bundle -> dist/diaton.js
npm run install-local # bundle -> dist/diaton.js and copy into Spicetify Extensions
npm run watch         # rebuild into Spicetify's Extensions folder on save
npm run assets        # regenerate the screenshots in img/
npm run format        # prettier
```

Diaton bundles directly with `esbuild` (`scripts/build.mjs`) using `src/index.ts` as its entry point
and official Spicetify TypeScript declarations (`src/types/spicetify-globals.d.ts`). `npm run build`
writes the minified IIFE bundle to `dist/diaton.js` (not committed); `npm run install-local` also
copies it straight into your Spicetify `Extensions/` folder. CI runs the tests, the typecheck, the
build, the formatting check, and the Python `helper/` unit tests.

**Screenshots** are rendered from Diaton's real components, not mocked up. `showcase/` feeds invented
tracks through the shipping cell, popover, set builder and player code, and `npm run assets` has
headless Chrome capture each scene. Set `CHROME=/path/to/chrome` if Chrome is not in the usual place.

```
├── src/
│   ├── index.ts, main.ts   entry point and bootstrap: renderers, menus, listeners
│   ├── config.ts           settings schema, defaults, persistence
│   ├── styles/             real CSS stylesheets (tokens.css, base.css, diaton.css)
│   ├── spotify/            everything that talks to Spotify or the helper/bridge
│   │   ├── uri.ts          Spicetify.URI wrapper for track & playlist URIs
│   │   ├── metadata.ts     audio features + extended metadata, cache v3, rate-limit backoff
│   │   ├── audioAttributes.ts  AUDIO_ATTRIBUTES_V2 fallback for key and BPM
│   │   ├── client.ts       extended-metadata transport, timeouts, HTTP errors
│   │   ├── wire.ts, decoders.ts, protobuf.ts  zero-dependency protobuf codec
│   │   ├── contextTracks.ts  the whole list on the page, not just the rendered rows
│   │   ├── playlistReorder.ts  reversible LIS in-place playlist reordering
│   │   ├── queue.ts        batches lookups so a viewport costs one request
│   │   └── bridge.ts       the download helper/bridge HTTP client
│   ├── data/               memory + IndexedDB cache, negative cache, health telemetry
│   ├── music/              pure: no DOM, no config, no Spicetify
│   │   ├── theory.ts       Camelot wheel, key spelling, scales, tempo readings
│   │   ├── mixing.ts       what mixes with what, and how well
│   │   └── format.ts       guarded labels: never "0 BPM" or "undefined"
│   ├── tracklist/          the column, its header, the filter, grid fitting
│   ├── player/nowPlaying.ts  the player-bar card and Next Up
│   ├── setbuilder/         set builder, set planner, plannerSession, rowDrag, spotifyActions, exports
│   ├── download/           right-click download menu, progress queue, and folder picker (idb)
│   ├── ui/                 tokens, styles, icons, chip, popover (@floating-ui/dom), settings/
│   ├── types/              official Spicetify globals.d.ts + local module declarations
│   └── utils/dom.ts
├── helper/                 optional local Python download helper & remote bridge
├── scripts/                esbuild build script + Node CSS test loader
└── test/                   Node native unit & workflow tests
```

Rules that keep it that way:

- `music/` is pure. It is where a wrong answer is a wrong answer rather than a matter of taste, so it
  carries the most tests.
- `src/styles/tokens.css` & `src/ui/tokens.ts` are the only places a colour, size, radius or duration may be written.
- Nothing outside `spotify/` and `data/` talks to the network.

## License

MIT. See [LICENSE](https://github.com/akarm13/diaton/blob/main/LICENSE).
