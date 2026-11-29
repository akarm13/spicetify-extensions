# Changelog

## Unreleased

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
