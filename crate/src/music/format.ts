/**
 * Pure display formatting helpers for keys, BPM, and track audio attributes.
 *
 * Zero DOM or Spicetify dependencies so tracklist cells, Now Playing, popovers, and tests all
 * share one guarded implementation and never render `0 bpm`, `NaN bpm`, `E undefined`, or `dB NaN`.
 */

import {
  UNKNOWN,
  camelotFromKey,
  classifyKeyReadings,
  classifyTempoReadings,
  isValidKey,
  keyName,
  tempoReadings,
} from './theory.ts';

const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

function writtenKeyName(key, mode, useSharp) {
  if (!isValidKey(key, mode)) return UNKNOWN;
  if (!useSharp) return keyName(key, mode);
  return SHARP_NAMES[key] + (mode === 0 ? 'm' : '');
}

/**
 * Unified key label for tracklist cells, Now Playing, and exports.
 *
 * Returns `''` when both `showKey` and `showCamelot` are false, and `fallback` (default `'XX'`)
 * when key/mode are missing or invalid.
 */
export function formatKeyLabel(
  key,
  mode,
  { showKey = true, showCamelot = true, useSharp = false, fallback = UNKNOWN }: any = {},
) {
  if (!showKey && !showCamelot) return '';

  const camelot = camelotFromKey(key, mode);
  if (!camelot) return fallback;

  const written = writtenKeyName(key, mode, useSharp);
  if (showKey && showCamelot) return `${written} (${camelot})`;
  if (showCamelot) return camelot;
  return written;
}

/**
 * Formatted BPM string with strict finite-positive guards.
 *
 * Returns `''` for `null`, `undefined`, `NaN`, `0`, negatives, or values rounding to `0` so the UI
 * never renders `0 bpm` or `NaN bpm`.
 */
export function formatBpm(tempo, { showHalfDouble = false }: any = {}) {
  if (typeof tempo !== 'number' || !Number.isFinite(tempo) || tempo <= 0) return '';
  const reading = tempoReadings(tempo);
  if (!reading.bpm) return '';

  if (showHalfDouble && reading.alternate) {
    return `${reading.bpm} (${reading.alternate.bpm}) BPM`;
  }
  return `${reading.bpm} BPM`;
}

/**
 * A tempo as the popover and the CSV export write it: one decimal when the stored value has one
 * ("127.6"), a whole number otherwise ("128", never "128.0"). `''` for anything `formatBpm` would
 * also refuse, so the two can never disagree about whether a track has a tempo.
 */
export function formatTempoValue(tempo) {
  if (typeof tempo !== 'number' || !Number.isFinite(tempo) || tempo <= 0) return '';
  const { bpm } = tempoReadings(tempo, { precise: true });
  return bpm ? String(bpm) : '';
}

/**
 * What the popover says about how far to trust a key, from the two readings a record holds.
 *
 * `text` is the line about the key and is always there: the popover never shows a key without
 * saying what stands behind it. `tempoText` is a second line, present only when the other analysis
 * reads the tempo differently. The other key is written the way the track rows write keys, so it
 * follows the same Key and Camelot settings; with both off it is still named, by its code.
 */
export function describeKeyConfidence(info, { showKey = true, showCamelot = true }: any = {}) {
  const keyClass = classifyKeyReadings(info?.key, info?.mode, info?.altKey, info?.altMode);
  const tempoClass = classifyTempoReadings(info?.tempo, info?.altTempo);

  const other =
    keyClass === 'single'
      ? ''
      : formatKeyLabel(info.altKey, info.altMode, {
          showKey,
          showCamelot: showCamelot || !showKey,
        });

  let text;
  if (keyClass === 'same') {
    text = "Spotify's two analyses agree on this key · still an estimate";
  } else if (keyClass === 'relative') {
    const relation = info.altMode === 0 ? 'minor' : 'major';
    text = `Spotify's other analysis says ${other}: the relative ${relation}, same notes`;
  } else if (keyClass === 'fifth') {
    text = `Spotify's other analysis says ${other}, a fifth away: a common mix-up, trust your ears`;
  } else if (keyClass === 'other') {
    text = `Spotify's other analysis says ${other}: treat this key as uncertain`;
  } else {
    const which =
      info?.keySource === 'attributes'
        ? "Spotify's mixing data"
        : info?.keySource === 'features'
          ? "Spotify's older analysis"
          : "one of Spotify's analyses";
    text = `Only ${which} has a key for this track · still an estimate`;
  }

  let tempoText = '';
  if (tempoClass === 'double' || tempoClass === 'half' || tempoClass === 'other') {
    const reading = tempoClass === 'other' ? '' : `, ${tempoClass}-time`;
    tempoText = `The other analysis reads the tempo as ${formatTempoValue(info.altTempo)} BPM${reading}`;
  }

  return { keyClass, tempoClass, text, tempoText };
}

function isFiniteNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Formats the 11 optional audio-feature / metadata stats in a fixed column order.
 *
 * Every numeric field is guarded with `Number.isFinite` so partial `AUDIO_ATTRIBUTES_V2` fallback
 * entries (which carry key/tempo only) cleanly omit missing stats instead of rendering `undefined`
 * or `NaN`.
 */
export function formatMetaStats(info, config: any = {}) {
  if (!info || typeof info !== 'object') return [];
  const stats = [];

  if (config.energy && isFiniteNum(info.energy)) stats.push(`E ${Math.round(info.energy)}`);
  if (config.danceability && isFiniteNum(info.danceability)) {
    stats.push(`D ${Math.round(info.danceability)}`);
  }
  if (config.acousticness && isFiniteNum(info.acousticness)) {
    stats.push(`A ${Math.round(info.acousticness)}`);
  }
  if (config.instrumentalness && isFiniteNum(info.instrumentalness)) {
    stats.push(`I ${Math.round(info.instrumentalness)}`);
  }
  if (config.liveness && isFiniteNum(info.liveness)) stats.push(`L ${Math.round(info.liveness)}`);
  if (config.loudness && isFiniteNum(info.loudness)) {
    stats.push(`dB ${Math.round(info.loudness * 10) / 10}`);
  }
  if (config.speechiness && isFiniteNum(info.speechiness)) {
    stats.push(`S ${Math.round(info.speechiness)}`);
  }
  if (config.valence && isFiniteNum(info.valence)) stats.push(`V ${Math.round(info.valence)}`);
  if (config.timeSignature && isFiniteNum(info.time_signature) && info.time_signature > 0) {
    stats.push(`${Math.round(info.time_signature)}/4`);
  }
  if (config.popularity && isFiniteNum(info.popularity)) {
    stats.push(`♥ ${Math.round(info.popularity)}`);
  }
  if (config.year && info.release_date != null) {
    const raw =
      typeof info.release_date === 'number'
        ? isFiniteNum(info.release_date) && info.release_date > 0
          ? String(Math.round(info.release_date))
          : ''
        : String(info.release_date).trim();
    if (raw && raw !== 'NaN' && raw !== 'undefined' && !raw.startsWith('-')) {
      stats.push(raw);
    }
  }

  return stats;
}
