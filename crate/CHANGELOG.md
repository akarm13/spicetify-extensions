# Changelog

## Unreleased

### Nothing goes missing without a word

- A network blip no longer blanks rows for a day. A request that failed used to be remembered as
  "Spotify has no data for this track" for 24 hours, across restarts. Only a real "no data" answer
  is remembered now, and a failed track is asked about again the next time it is on screen.
- An expired Spotify token pauses the older analysis source for a minute, not until you restart
  Spotify, and a token that is not there yet at startup no longer counts as a refusal.
- A track that resolved while one of Spotify's sources was unreachable, and so has key and tempo
  but no energy, is fetched again after ten minutes and no longer stays half-filled.
- **Order this list as a set** says how many tracks it left out because Spotify has no key or BPM
  for them, and lists them. They used to disappear from the saved playlist and the exports.
- Lists longer than 5,000 tracks keep every track in the set builder. The oldest ones were being
  dropped while the last ones loaded.

### Exports that open where you take them

- **Rekordbox XML** and **M3U8** point at the files the download helper saved, wherever it has
  them. Rekordbox XML no longer writes a Spotify link as a file location: a track with no file is
  listed with its name, key and BPM. Each export says how many tracks it could link.
- **CSV** opens correctly in Excel: `F♯m` and titles outside ASCII are no longer garbled, and a
  title that starts with `=`, `+`, `-` or `@` is written as text (with a leading apostrophe) and
  cannot run as a formula.
- Control characters in a title or artist no longer reach an export, where they made the XML
  invalid.

### Downloads

- Asking for a track you already have no longer rewrites its tags. Only empty fields are filled,
  so a comment, key or BPM you edited by hand stays.
- A different remix of the same track is no longer downloaded in place of the one you asked for,
  and neither is an acapella, demo, clean or mono version. Diaton asks you to pick. A lone search
  result is also turned down when its length is more than five seconds off.
- The helper's job list takes `?limit=` (up to 1,000), which the exports use to find your files.
  Update the helper to get more than the last 50 downloads linked.

## v1.0.1

### A calmer Next Up and a clearer key popover

- Next Up no longer looks like an error. It shows the next key as a small badge and an icon for the
  fit, a green check, a grey level or an amber triangle, with the reason in muted text, instead of
  red words.
- The key popover shows the scale on a one-octave keyboard, with each note marked in the key's
  colour and the tonic ringed, above the spelled notes and a copy button.
- "Mixes with" names each neighbour by its move (−1, +1, relative, +2 energy) and its key, and a
  click shows the tracks that mix with it.
- One primary action, **Show matches**, beside **Build a set**; the accuracy note is one line.

### The same key Spotify shows

- Key and tempo now come from Spotify's mixing data first, the analysis its own Mix view shows, so
  Diaton's column agrees with Spotify's Key column. The older audio-features data still fills gaps
  and supplies energy and the other descriptors. Cached tracks re-resolve once.

### Build a set

- Three labelled parts: your set, the energy direction, suggestions.
- Each suggestion shows the title over the fit icon, the move and the artist, with BPM and pitch in
  an aligned column. Adding is a quiet ⊕ button instead of a green pill on every row.
- Moves use the popover's words everywhere ("+2 energy", "−1"), and pitch uses a true minus sign.

### Fixes

- The two dividers in the player bar are the same height. As borders they took the height of their
  own group, so the one beside the BPM came out shorter than the one beside Next Up.
- The key badge in the player bar no longer flashes. It redraws only when what it shows changes,
  and fades in once per track, not on every queue update; track-list cells fade in once too.
- The download helper's login agent finds Homebrew's ffmpeg, so AIFF works when the helper starts at
  login. Run `diaton-helper autostart on` once to update an existing install.

## v1.0.0

Initial release of Diaton.

### Tracklist column and scale popover

- Shows written key, Camelot code, and BPM in every Spotify track row (`Am (8A) · 124 BPM`) using the Mixed In Key colour wheel.
- Supports separate-column or docked placement, adjustable column width (80–400 px), eight optional metadata fields, three badge styles (filled, tinted, dot), and automatic stand-down when Spotify's native BPM/Key columns are visible.
- Hovering or focusing any key badge opens the scale popover with diatonic seven-note spelling (`F♯ major` spells `E♯`), Copy notes, half-time/double-time tempo readings, relative key, compatible keys, +2 energy boost, and a note on Spotify's key estimate accuracy.

### Harmonic filtering, set builder, and sequencer

- Click a key badge to dim clashing tracks (harmonic compatibility plus ±6% BPM including half/double time); Shift-click filters by key alone; Esc clears.
- Right-click a track to open the Set Builder drawer ranked by key fit (60%), tempo (25%), and energy (15%) with **Steady**, **Build**, and **Cool down** steering, non-interrupting **Add**, **Preview**, **Undo**, **Save as new playlist**, and export to **M3U8**, **Rekordbox XML**, or **CSV**.
- Right-click a playlist or selection to sequence tracks in **Smooth**, **Warm-up → Peak**, or **Peak → Cooldown** curves without modifying the source playlist.

### Player bar and lossless downloads

- Player bar displays the active track's key and BPM alongside Next Up compatibility (`good mix`, `workable`, or specific clash reason).
- Optional local download helper (`diaton-helper`) and remote bridge support right-click lossless FLAC and CDJ-safe AIFF downloads matched via ISRC on Tidal, tagged with key and BPM for Rekordbox and Serato.

### Data, privacy, and live settings

- Reads Spotify's `audio-features` with `AUDIO_ATTRIBUTES_V2` fallback, caches locally in bounded LRU memory and IndexedDB with 24-hour negative-miss TTL, and backs off on rate limits.
- Five settings sections (Display, Fields, Behaviour, Downloads, Maintenance) apply immediately with no reload.
