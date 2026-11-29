# Changelog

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
