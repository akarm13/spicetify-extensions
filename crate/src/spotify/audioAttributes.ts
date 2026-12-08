/**
 * BPM and key from `AUDIO_ATTRIBUTES_V2` (extended-metadata kind 222).
 *
 * The audio-features endpoint returns `key: -1` for tracks Spotify has not analysed, and on newer
 * clients it is frequently blocked or rate-limited. The same pair exists here - it is what the
 * client's own mixing view reads - decoded directly from wire format so both top-level field 3 and
 * nested field-2 batch wrappers work.
 */

import { EXTENSION_KIND } from './protobuf.ts';
import { getExtendedMetadata } from './client.ts';
import { decodeBatchedEntries } from './decoders.ts';
import {
  WIRE_FIXED32,
  WIRE_FIXED64,
  WIRE_LENGTH_DELIMITED,
  WIRE_VARINT,
  readDouble,
  readFloat,
  readLengthDelimited,
  readString,
  readVarint32,
  walkFields,
} from './wire.ts';
import { keyFromCamelot, pitchClassFromName } from '../music/theory.ts';

const AUDIO_ATTRIBUTES_V2 = EXTENSION_KIND.AUDIO_ATTRIBUTES_V2;
const CHUNK_SIZE = 100;

function decodeCamelotKey(buf, start, end) {
  let value = '';
  let color = '';
  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 1 && wire === WIRE_LENGTH_DELIMITED) {
      const [val, next] = readString(buf, pos, limit);
      value = val;
      return next;
    }
    if (fieldNo === 2 && wire === WIRE_LENGTH_DELIMITED) {
      const [val, next] = readString(buf, pos, limit);
      color = val;
      return next;
    }
  });
  return { value, color };
}

function decodeAudioKey(buf, start, end) {
  let key = '';
  let mode = null;
  let camelot = null;
  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 1 && wire === WIRE_LENGTH_DELIMITED) {
      const [val, next] = readString(buf, pos, limit);
      key = val;
      return next;
    }
    if (fieldNo === 2 && wire === WIRE_VARINT) {
      const [val, next] = readVarint32(buf, pos, limit);
      mode = val;
      return next;
    }
    if (fieldNo === 3 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      camelot = decodeCamelotKey(buf, subStart, subEnd);
      return next;
    }
  });
  return { key, mode, camelot };
}

function decodeAudioAttributesPayload(buf, start, end) {
  let bpm = null;
  let key = null;
  walkFields(buf, start, end, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 1 && wire === WIRE_FIXED64) {
      const [val, next] = readDouble(buf, pos, limit);
      if (Number.isFinite(val) && val > 0) bpm = val;
      return next;
    }
    if (fieldNo === 1 && wire === WIRE_FIXED32) {
      const [val, next] = readFloat(buf, pos, limit);
      if (Number.isFinite(val) && val > 0) bpm = val;
      return next;
    }
    if (fieldNo === 2 && wire === WIRE_LENGTH_DELIMITED) {
      const [subStart, subEnd, next] = readLengthDelimited(buf, pos, limit);
      key = decodeAudioKey(buf, subStart, subEnd);
      return next;
    }
  });
  return { bpm, key };
}

/**
 * `{ key, mode }` out of one trait entry.
 *
 * Spotify's `AUDIO_ATTRIBUTES_V2` protobuf defines `AudioKey.Mode` as:
 *   0 = MODE_UNKNOWN, 1 = MODE_MINOR, 2 = MODE_MAJOR
 * (unlike the older `audio-features` REST API where 0 = minor, 1 = major).
 *
 * Prefer the ready-made Camelot string Spotify's own Mix UI displays whenever present, and map
 * the protobuf mode enum (`1 -> 0` minor, `2 -> 1` major) when falling back to key name + mode.
 */
export function keyModeFromAttributes(attributes) {
  if (!attributes) return null;

  const camelot = keyFromCamelot(attributes.key?.camelot?.value);
  if (camelot) return camelot;

  const named = pitchClassFromName(attributes.key?.key);
  const rawMode = attributes.key?.mode;
  const mode = rawMode === 1 ? 0 : rawMode === 2 ? 1 : null;

  if (named !== null && mode !== null) return { key: named, mode };
  return null;
}

/** Entries that carry a usable tempo or key, keyed by track id. */
export function decodeAudioAttributes(buf) {
  const entries = decodeBatchedEntries(buf);
  const out = [];

  for (const entry of entries) {
    const attributes = decodeAudioAttributesPayload(buf, entry.start, entry.end);
    const tempo = Number.isFinite(attributes.bpm) && attributes.bpm > 0 ? attributes.bpm : null;
    const key = keyModeFromAttributes(attributes);
    if (tempo === null && !key) continue;

    out.push({
      id: entry.id,
      tempo,
      key: key?.key ?? null,
      mode: key?.mode ?? null,
      source: 'attributes',
    });
  }

  return out;
}

/**
 * Fetch the trait for a batch of track ids. Never throws: a fallback that breaks the batch is worse.
 * `failedIds` holds the ids whose request failed, as opposed to ids Spotify has no trait for.
 */
export async function getAudioAttributesDetailed(ids, { signal }: any = {}) {
  const entries = [];
  const failedIds = new Set<string>();
  if (!ids?.length) return { entries, failedIds };

  for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
    const chunk = ids.slice(i, i + CHUNK_SIZE);
    if (signal?.aborted) {
      for (const id of chunk) failedIds.add(id);
      continue;
    }
    try {
      const buf = await getExtendedMetadata(
        chunk.map((id) => `spotify:track:${id}`),
        AUDIO_ATTRIBUTES_V2,
        { signal },
      );
      entries.push(...decodeAudioAttributes(buf));
    } catch (error) {
      for (const id of chunk) failedIds.add(id);
      // A skipped request during a rate limit is expected, and would log once per scroll batch.
      if (error?.name !== 'AbortError' && error?.code !== 'RATE_LIMITED') {
        console.warn('Diaton: audio attributes fallback failed', error);
      }
    }
  }

  return { entries, failedIds };
}

export async function getAudioAttributes(ids, { signal }: any = {}) {
  return (await getAudioAttributesDetailed(ids, { signal })).entries;
}

/** Lazy on-demand single-track check against `AUDIO_ATTRIBUTES_V2` (for popover source comparison). */
export async function fetchAudioAttributesSingle(id, { signal }: any = {}) {
  if (!id) return null;
  const results = await getAudioAttributes([id], { signal });
  return results.find((entry) => entry.id === id) ?? null;
}
