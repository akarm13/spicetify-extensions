# Diaton design notes

Diaton is one extension with one visual language. Every value in the interface comes from
`src/ui/tokens.ts`; if something is styled in a feature file with a hardcoded colour, size or
duration, that is a bug, not a style choice.

The goal is that a Diaton cell, a Diaton popover and the Diaton settings dialog read as parts of the
same product as the row they sit in — and that every one of those decisions has a reason written
down here.

---

## Principles

1. **Borrow, don't invent.** Type sizes, radii, spacing and elevation follow the Spotify client. A
   value with no counterpart in the client's own UI does not belong in the token file.
2. **The theme owns colour.** Every colour reads `--spice-*` first and only falls back to a
   hardcoded value. Light themes and custom themes stay legible without a single Diaton-specific
   override.
3. **Colour is decoration, text is information.** A Camelot hue never carries text colour. It shows
   up as a dot and a low-alpha tint; the label stays on `--spice-text`. See
   [the chip decision](#the-key-chip) below.
4. **Motion is a hint, not an event.** One duration, one easing curve, opacity and transform only.
   Everything respects `prefers-reduced-motion`.
5. **Two surfaces, two jobs.** The column is for scanning a list; the popover is for reading one
   track. They are not the same information density and they are not designed as if they were.

---

## Tokens

| Group     | Token                                       | Value                                     | Notes                                                  |
| --------- | ------------------------------------------- | ----------------------------------------- | ------------------------------------------------------ |
| Type      | `--crate-font`                              | `--font-family` → Circular → system stack | Inherit the client, never ship a font                  |
|           | `--crate-fs-micro/small/body/label/title`   | 10 / 11 / 12 / 14 / 16 px                 | 16 px is the row title size in the client              |
|           | `--crate-fw-regular/medium/bold`            | 400 / 500 / 700                           | Spotify ships exactly these three weights              |
| Colour    | `--crate-text`, `--crate-muted`             | `--spice-text`, `--spice-subtext`         | Never a literal                                        |
|           | `--crate-surface`, `--crate-surface-sunken` | `--spice-card`, `--spice-main`            | Popover background                                     |
|           | `--crate-border`, `--crate-border-strong`   | text @ 12% / 24%                          | Hairlines are alpha on text, so they work on any theme |
|           | `--crate-hover`, `--crate-press`            | text @ 7% / 14%                           | State layers, not new colours                          |
|           | `--crate-accent`                            | `--spice-button`                          | Only for "on" states and primary actions               |
| Space     | `--crate-s1/s2/s3/s4/s6`                    | 4 / 8 / 12 / 16 / 24 px                   | 4 px grid, no 5 px or 10 px values anywhere            |
| Radius    | `--crate-r-sm/md/lg/pill`                   | 4 / 8 / 12 / 999 px                       | Badge / popover / dialog / button                      |
| Elevation | `--crate-shadow-1/2`                        | `0 2px 8px` / `0 8px 24px`, 35–50% black  | Popovers get the 8 px one, matching the client         |
| Motion    | `--crate-dur`, `--crate-ease`               | 160 ms, `cubic-bezier(.3,0,0,1)`          | Fast enough to feel native                             |
| Layering  | `--crate-z-popover`                         | `2147483000`                              | Above Spotify's own menus, below nothing               |

---

## The key chip

**Where the colours come from.** Not invented: they are sampled from the Mixed In Key reference
table, which is the palette DJ software already paints a key code on. The A ring walks
aqua → green → yellow → peach → pink → orchid → lavender → periwinkle → blue → cyan, and the B ring
is the same walk a step more saturated.

That choice is checkable rather than aesthetic. Against a screenshot of another extension showing
`2B` as `#3FEE83` and `10A` as `#BECEFF`, Diaton now paints `#3DEC83` and `#C6D1FB` — the two
systems agree, so a row no longer shows two different colours for the same key.

The fork's old palette was the same wheel _rotated_: it put `10A` at red where the convention puts
it at periwinkle. That is why the column looked wrong next to anything else displaying keys.

**Shape.** A solid block 18 px tall, 4 px radius, 6 px padding, 11 px bold code, no border, no dot.
Solid because this is the thing people scan a column for, and a 16% tint reads as disabled next to
Spotify's own badges.

**Label.** The fills are pastel, so the label resolves to near-black on all 24 codes — the
"complementary colour" falls out of the palette instead of being fought for hue by hue. The worst
pair in the set is 8B at **8.19:1**; every chip clears 4.5:1 and `test/design.test.ts` asserts it.

Because the fills are light, each one sits at 6.82:1 or better against the row background, so no
edge ring or border is needed to keep a chip from disappearing.

The code is always written out, so nothing depends on hue alone.

## Layout

**The cell is one line by default.** `[D♭ (3B)] 128 bpm`, both at 16 px in `--crate-muted` — the
same size and colour as the native BPM and date cells, so the column is part of the table rather
than an overlay on it. Only the key chip keeps a badge's smaller type.

The extra fields (popularity, year, energy and friends) are off by default and add a second line
underneath when enabled. Two lines for a field nobody compares across rows is how a column starts
looking like a panel. Reasons:

- Numbers align vertically down the column because everything numeric uses tabular figures. This is
  the difference between a column you can scan and one you have to read.
- The BPM is set at the same size and colour as a native cell (16 px, `--spice-subtext`, regular
  weight) so the column reads as part of the table rather than as an overlay. Only the chip is loud.
- The meta line is taken out of the flow (`position: absolute` below the key line) so the row
  centres the key line, not the two-line block. Centring the block pushed the key about 10 px above
  the neighbouring columns, which is what made the cell look unaligned.
- The chip leads with the musical name and brackets the wheel code: `D♭ (3B)`. A written key says
  something on its own, while a code only means something once you know the wheel.
- The separator is a middot, not a slash. A slash reads as a fraction or a date range; a middot
  reads as "and also".

**The column is 160 px by default and clamped 80–400.** "Bm (10A)" plus a three-digit BPM measures
about 133 px of content; 160 leaves room for the widest written key without clipping, and past
400 px the column stops being proportionate to what it holds.

**Placement.** Our header and our row cells are both inserted immediately before the last element
of their grid — the duration cell. Deriving the anchor from `[role="gridcell"]` for rows but
`[role="columnheader"]` for the header landed on different elements, so the header drifted one
column away from the cells it labels. One anchor rule for both, re-checked every render, keeps them
together through the mixing view appearing and disappearing.

**The header says "Diaton" and copies the native header node.** `makeHeaderLabel` clones the class
and attributes of Spotify's own column header rather than restyling to look similar, so it matches
through theme changes and client updates without maintenance.

---

## The popover

It answers "what do I do with this key", so it is laid out in the order that question is asked:

1. **Identity** — chip and `E major`, side by side, so the code and the name are never separated.
2. **The scale** — the seven notes on a sunken strip, middot separated. This is the thing you copy.
3. **Neighbours** — relative key, the four mixing-compatible codes, and the +2 energy move.
4. **Action** — one full-width secondary button. Copying is the only action; it does not pretend to
   be a primary action and it does not get the accent colour.

Dismissal is deliberate: hover-out has a 160 ms grace period so the pointer can travel to the copy
button, `Escape` closes immediately, and the chip is focusable so the whole thing works from the
keyboard.

It renders on `document.body` because track rows are virtualized and clipped — a popover nested in a
row is a popover that gets cut in half.

---

## The player bar

One surface around the whole left cluster: cover art, title, artist, and Diaton's key and tempo
inside it. The fill is a hair lighter than the bar's off-black, and there is no outline - the lifted
fill is enough to group them, while a border on top made the cluster look like a widget dropped into
the bar.

Inside, the elements are spaced on the 8/12 px rhythm and the only rule divides the key from the
tempo, which are the two values being compared. A rule between the text and our values was dividing
the wrong pair.

Everything before this tried to be cleverer: a rule alone, two matched blocks, the values aligned
into the title and artist rows. Each of those put a surface on one piece of the cluster and left the
rest bare, which is why it kept reading as misaligned - the pieces were being given different
treatments. One card, one alignment, no per-piece geometry.

The key chip stays small inside the card: a badge in a row of text, not a block of its own.

## Where key and tempo come from

Two sources, in order, because the first one lies by omission:

1. **`audio-features`** — the batch endpoint Diaton has always used. It returns `key: -1` for tracks
   Spotify has not analysed, which is indistinguishable from "no key" unless you check for exactly
   that value.
2. **`AUDIO_ATTRIBUTES_V2`** (extended-metadata kind 222) — the trait the client's own mixing view
   reads. It carries BPM and a key as a note name, a mode, and a ready-made Camelot string, and the
   three are not always all present, so each is tried in turn.

Anything still keyless after that has no analysis anywhere: the column shows `XX`, and the set
builder excludes it rather than guessing. What the fallback fills in is written back to the cache,
so it is paid once.

## Saying how sure we are

The popover ends by saying how far to trust the key. Spotify has two analyses of a track and neither
reports a confidence, so the one signal there is, is whether they agree: `Spotify's two analyses
agree on this key · still an estimate`, or what the other one says and how far off that is (the
relative key, a fifth away, or a different key altogether). That line is the most important sentence
in the interface. A label this unreliable presented as a fact teaches the user to calibrate their
trust against nothing; saying it quietly, at the point of detail, is more honest than silence, and
saying it about this track is more use than a general error rate.

In the row, only a real disagreement is marked, with a `?` after the key: one character, the badge's
own ink, never colour alone. Agreement and near-misses are not marked, because a mark on most rows
is a mark on none.

## Never claim a file landed

`<a download>` inside the client's embedded browser can resolve, throw nothing, and write no file.
An extension that then says "saved" is lying with a straight face - the same failure as a key label
shown as fact.

The one route that is actually reliable is a directory the user picked. The File System Access API
can write a file to a chosen path from inside the client, and the directory handle is
structured-cloneable, so it survives restarts in IndexedDB - the _permission_ does not, so it is
re-confirmed on a gesture and every failure falls back rather than losing the download.

Order of preference: **chosen folder** > **system browser** (signed link) > **embedded browser**
(blob). Each one is tried only if the previous cannot be.

So the wording states what happened, not what was hoped: _sent to the browser_, with the pointer to
Settings → Downloads, where every recent job has a **Copy link** button holding a self-signed,
one-hour URL that works in any browser. That link is the escape hatch for the case the embedded
browser refuses to save at all.

## The compatible-key filter

Clicking a key badge dims every row that does not mix with it. Two decisions:

- **Dim, do not hide.** The tracklist is virtualized; removing rows changes what the client thinks
  it is rendering, and the scroll position jumps. Opacity leaves the geometry identical, which also
  means you can still see what you are filtering _out_.
- **The state lives in the header.** The column header becomes `Diaton · 12B`, because it is the one
  piece of UI we already own and it is already in the user's eyeline. A toast would have been gone
  before you finished scanning the list.

Filter state is re-applied on every render, since rows that scroll into view are created after the
click.

## The set builder

Right-click a track → build a set from it. Candidates are the list you are looking at by default,
deliberately: the point is to build a set out of the playlist in front of you. **Suggest from** can
widen that to Liked Songs or another playlist, but only when asked, and only on **Load**: reading a
library costs a request for every hundred tracks, which is not something to spend on a guess.

Ranking is key fit (60%), tempo (25%), energy (15%). Key dominates because a clashing key cannot be
rescued by a good tempo match; the other two are tie-breakers. The tempo term measures percentage
pitch shift across 1×, 2×, and 0.5× tempos: it drops from 1.0 at 0% to 0.35 at the ±6% pitch window
(~1 semitone), tapers to zero at ±10% max pitch, and floors at zero beyond that — past ±10% you are
outside normal pitch-fader range, so the difference stops being a reason to prefer one track over
another.

Choosing a suggestion plays it and re-ranks from there, so building a set is one decision at a time
rather than a wall of filters.

## Standing down when Spotify does it natively

Spotify's mixing view adds its own BPM and Key columns, and those cannot be removed. The BPM is the
duplicate worth dropping: Diaton shows the same tempo in the same place. The key is not a duplicate -
Spotify shows `2B`, Diaton shows `D♭ (3B)`, and the chip is the only way into the scale popover.

So `hideWithMixing` (on by default) detects the native columns in the header and drops **the BPM
only**. The chip stays, the column narrows to 96 px, and the popover keeps working. If the key
fields are off as well there is nothing left to say, and the whole column is removed instead.

It is a detection, not a mode: the columns are re-checked on every render, so turning mixing on or
off takes effect on the next mutation without a reload.

## Settings

One dialog, grouped into Display / Fields / Behaviour / Downloads / Maintenance. It follows the
client's own settings pattern: label and hint on the left, control on the right, hairline separator,
48 px minimum row height.

Changes apply live — the dialog dispatches `crate-config-changed` and the renderers listen — because
asking someone to reload the window to see whether they like a setting is a design failure, not a
limitation.

The switch is a real `role="switch"` with `aria-checked`, 32×18 px, and moves its knob with the same
160 ms curve as everything else.

---

## Accessibility

- Every interactive surface has a `:focus-visible` ring: 2 px `--crate-text`, 2 px offset.
- The key chip is `tabindex="0"` with an `aria-label` of `F♯m (11A)`, and the popover is linked via
  `aria-describedby` while open.
- Switches expose state through ARIA, not just colour.
- `prefers-reduced-motion` removes the entrance animation, the popover transition and the switch
  knob movement.
- Information is never colour-only: the Camelot code is always written out.

---

## Deliberately rejected

| Idea                                            | Why not                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Keep the old "classic" grid layout as an option | Two UIs means neither is designed. One layout, done properly.                                                                  |
| Saturated colour blocks with black text         | Fails contrast on half the wheel; competes with the row title.                                                                 |
| A custom font                                   | The client's typography _is_ the design language. Shipping a font would be the loudest possible tell that this is third-party. |
| A new colour palette                            | Themes already define the palette. Inventing one breaks every theme.                                                           |
| Tooltip-only information                        | Not reachable from the keyboard and not copyable.                                                                              |
| A "loading" spinner per cell                    | The data arrives in batches for the whole viewport; per-row spinners would flash dozens of times. Rows fill in as data lands.  |

---

## Changing the design

1. Edit `src/ui/tokens.ts`. Feature CSS reads tokens only, so most changes land everywhere at once.
2. Run `npm test`. The contrast test fails if a new hue breaks the readability rule.
3. Run `npm run build` and `spicetify apply`.
4. Add a row to the decisions table above if the change is a choice rather than a value tweak.
