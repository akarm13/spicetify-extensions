# How this actually works, and how reliable it is

Research notes behind the key badge, the filter and the set builder. Written down because half of
what is repeated about harmonic mixing online is marketing, and the product decisions here depend on
knowing which half.

---

## 1. What the wheel is

The Camelot wheel is the circle of fifths redrawn with numbers instead of key names. It was made by
Mark Davis of Camelot Sound, who took over publishing key lists after _Harmonic Keys Magazine_ folded

- the technique itself was popularised in the late 1980s and later productised as Mixed In Key, whose
  analyser writes Camelot codes into file metadata. ([LANDR](https://blog.landr.com/camelot-wheel/))

The mapping is mechanical:

- **The number** is position on the circle of fifths, so adjacent numbers are a fifth apart - seven
  semitones, the interval that shares six of seven scale notes.
- **The letter** is mode: A minor, B major. Same number, different letter = the relative key pair,
  which uses _exactly_ the same seven notes.
- **The tritone** is the code six steps away: the furthest point, the interval that shares the least.

That is the whole system. The "energy boost" of +2 and the "energy drop" of -1 are conventions about
how those transitions tend to feel, not properties of the keys.

## 2. Why compatibility is real

Two tracks mix cleanly when their pitch content does not fight. The mechanism is sensory dissonance:
simultaneous tones a semitone or a tritone apart beat and rasp, while notes a fifth or an octave
apart overlap almost completely in their harmonics.

That is why the neighbourhood works - it is not a rule somebody invented, it falls out of the
harmonic series. Research on harmonic mixing models compatibility as _roughness plus pitch
commonality_ between the two tracks rather than as a lookup on the wheel
([HARMONIC MIXING BASED ON ROUGHNESS AND PITCH COMMONALITY](https://www.ntnu.edu/documents/1001201110/1266017954/DAFx-15_submission_36.pdf),
DAFx-15). Useful framing: the wheel is a coarse approximation of a continuous quantity.

## 3. How reliable the data is

This is the part worth internalising.

**Key detection is wrong on a meaningful fraction of tracks.** A community comparison of DJ tools
(2021, cited by LANDR) measured:

| Tool         | Accuracy |
| ------------ | -------- |
| Mixed In Key | 84.9%    |
| Traktor Pro  | 74.3%    |
| beaTunes     | 72.7%    |
| DJUCED       | 72.0%    |
| Mixxx        | 70.7%    |
| rekordbox    | 67.3%    |
| Serato       | 63.0%    |
| djay Pro     | 56.0%    |

_Community-measured, not peer reviewed - but the ordering matches anecdote and the numbers are the
right shape: even the best tool misses roughly one track in six._

Spotify is not obviously better, and it does not publish accuracy. Which means the "2B vs 3B"
disagreement we hit on the same track is normal, not a bug in either reading. A fifth is the classic
failure mode: a track whose tonal centre is ambiguous between a key and its dominant.

**Where the cheap source comes from.** Spotify's public `audio-features` endpoint was a wrapper around
The Echo Nest (acquired 2014) plus features derived from AcousticBrainz, which shut down in 2022.
Spotify retired the public endpoint on **27 November 2024** and has not replaced it
([FreqBlog write-up](https://dev.to/birrings/spotifys-audiofeatures-api-died-in-2024-heres-what-i-built-to-replace-it-3dn3)).
Diaton reads the client's own internal endpoints, which is why it still works - but it is the same
underlying analysis, frozen in time.

**Two sources, one of them can be silent.** `audio-features` reports `key: -1` for unanalysed tracks,
and `AUDIO_ATTRIBUTES_V2` (the trait the client's mixing view reads) may still carry the pair. That is
why Diaton asks both before giving up.

## 4. When the wheel is wrong

From the same LANDR piece, and worth repeating because it changes what the UI should claim:

- Plenty of music has no stable key at all - dissonant, atonal, heavily percussive.
- A track can change key. One Camelot code is then a lie with a percentage attached.
- Drum-only intros and outros are mixable regardless of key.
- Relative major and minor share all seven notes, so the A/B distinction matters far more in a long
  blend than in a quick cut.

The practical consequence: **a key label is a hint with an error bar, not a fact.** Any interface that
shows it as a fact is misrepresenting the data.

## 5. Tempo

BPM is the one number here that is not an estimate from a model - it is measured - but it has its own
ambiguity: half-time and double-time are indistinguishable from a beat-tracking standpoint, so 128 and
64 are the same tempo described differently. This is why so much house and techno "is 128" and why a
track can be listed at 64 by one tool and 128 by another.

Pitch is the second half: DJs move tempo with a pitch fader, and small changes are hard to hear.
Roughly, a few percent is unremarkable; beyond about 6% the pitch shift starts to be audible as a
change of key, at which point the harmonic analysis you did is void because you transposed the track.
([Digital DJ Tips](https://www.digitaldjtips.com/questions-far-deviate-original-bpm-mix/))

## 6. Energy, valence, and the rest

Spotify's `energy` is essentially a loudness/activity composite, `valence` is a positivity model, both
Echo Nest-era. They are not calibrated to perception and they do not mean the same thing across
genres: a quiet ambient track and a quiet dub techno track can share an energy value and have nothing
in common in a set.

Treat them as tie-breakers. That is how the set builder weights them - key 60%, tempo 25%, energy 15%

- because a clashing key cannot be rescued by a good tempo, but two compatible tracks with the same
  energy are interchangeable.

## 7. What this means for listening, not just DJing

Harmonic mixing is usually framed as a DJ technique. The reason it matters to a listener is
different:

**Continuity.** A playlist sequenced so that consecutive tracks are compatible sounds composed
rather than shuffled. The ear stops being interrupted, which is most of what people mean by "this
playlist has a vibe".

**Less friction at the seams.** Even without a blend, moving from a track in A minor to one in A minor
avoids the small "reset" you feel when two tonal centres argue. It is subtle per transition and
obvious across twenty.

**Discovery by proximity.** The wheel is a similarity space you can walk: "more like this, one step
over" is a query ordinary taste-based recommendation cannot express. That is why the filter is more
interesting than it looks - it is a discovery tool wearing a mixing costume.

**Honest uncertainty.** The most useful thing an interface can do with a 70-85% accurate label is say
so. A wrong key shown confidently is worse than no key, because the listener cannot calibrate.

## 8. What that implies for Diaton

Status: items 1-4 below are implemented, item 5 is the standing rule that keeps them honest.

In rough order of confidence:

1. **Show the error bar, not just the value.** A short "estimated" affordance on the popover, and
   wording that says the key is Spotify's estimate. Cheap, honest, and it sets expectations for the
   cases where the answer is wrong.
2. **Prefer silence to a guess.** Already the behaviour: `XX`, not a plausible-looking wrong code.
3. **Tempo relatives.** Show or offer the half/double reading, since half the catalogue is only
   unambiguous once you decide which one the track is.
4. **Sequence, don't just filter.** The set builder is the beginning; the interesting version is
   "order this playlist so consecutive tracks mix", which is the continuity argument made executable.
5. **Trust the ears over the wheel.** Any scoring we show should be a suggestion. The wheel describes
   compatibility of _pitch content_, not whether two records belong next to each other.
