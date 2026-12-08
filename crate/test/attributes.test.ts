import test from 'node:test';
import assert from 'node:assert/strict';

import {
  decodeAudioAttributes,
  fetchAudioAttributesSingle,
  keyModeFromAttributes,
} from '../src/spotify/audioAttributes.ts';
import {
  toUint8Array,
  writeDoubleField,
  writeInt32Field,
  writeMessageField,
  writeStringField,
  writeUint32Field,
} from '../src/spotify/wire.ts';

function encodeAudioAttrEntry({ uri, bpm, keyName, mode, camelot }) {
  const out = [];
  writeStringField(2, uri, out);
  writeMessageField(
    3,
    (anyMsg) => {
      writeStringField(1, 'type.googleapis.com/spotify.audioattributes.v2.AudioAttributes', anyMsg);
      writeMessageField(
        2,
        (attrs) => {
          if (bpm != null) writeDoubleField(1, bpm, attrs);
          if (keyName != null || mode != null || camelot != null) {
            writeMessageField(
              2,
              (keyMsg) => {
                if (keyName != null) writeStringField(1, keyName, keyMsg);
                if (mode != null) writeInt32Field(2, mode, keyMsg);
                if (camelot != null) {
                  writeMessageField(
                    3,
                    (camMsg) => {
                      writeStringField(1, camelot, camMsg);
                    },
                    keyMsg,
                  );
                }
              },
              attrs,
            );
          }
        },
        anyMsg,
      );
    },
    out,
  );
  return out;
}

function encodeTopLevelAttrResponse(entries) {
  const out = [];
  writeUint32Field(2, 222, out);
  for (const entry of entries) {
    writeMessageField(3, (buf) => buf.push(...encodeAudioAttrEntry(entry)), out);
  }
  return toUint8Array(out);
}

function encodeNestedField2AttrResponse(entries) {
  const out = [];
  writeMessageField(
    2,
    (arr) => {
      writeUint32Field(2, 222, arr);
      for (const entry of entries) {
        writeMessageField(3, (buf) => buf.push(...encodeAudioAttrEntry(entry)), arr);
      }
    },
    out,
  );
  return toUint8Array(out);
}

test('trait key extraction prefers Camelot and maps AUDIO_ATTRIBUTES_V2 protobuf Mode enum', () => {
  // Spotify AUDIO_ATTRIBUTES_V2 protobuf Mode: 0 = MODE_UNKNOWN, 1 = MODE_MINOR, 2 = MODE_MAJOR.
  // Regression for Ice Veins: D minor (mode=1, camelot=7A) must decode to { key: 2, mode: 0 }, not 10B.
  assert.deepEqual(
    keyModeFromAttributes({ key: { key: 'D', mode: 1, camelot: { value: '7A' } } }),
    { key: 2, mode: 0 },
  );
  // Camelot string present with major mode=2.
  assert.deepEqual(
    keyModeFromAttributes({ key: { key: 'F#', mode: 2, camelot: { value: '2B' } } }),
    { key: 6, mode: 1 },
  );
  // Name + protobuf mode fallback when Camelot string is absent.
  assert.deepEqual(keyModeFromAttributes({ key: { key: 'D', mode: 1 } }), { key: 2, mode: 0 });
  assert.deepEqual(keyModeFromAttributes({ key: { key: 'D', mode: 2 } }), { key: 2, mode: 1 });
  assert.equal(keyModeFromAttributes({ key: { key: 'D', mode: 0 } }), null);
  // Only a Camelot string.
  assert.deepEqual(keyModeFromAttributes({ key: { camelot: { value: '12B' } } }), {
    key: 4,
    mode: 1,
  });
  // Nothing usable.
  assert.equal(keyModeFromAttributes({ key: { key: '?', mode: 7 } }), null);
  assert.equal(keyModeFromAttributes(null), null);
});

test('decodeAudioAttributes handles both top-level field-3 and nested field-2 batch layouts', () => {
  const entries = [
    { uri: 'spotify:track:abc123', bpm: 128.4, keyName: 'A', mode: 1, camelot: '8A' },
    { uri: 'spotify:track:def456', bpm: 140.0, keyName: '', mode: -1, camelot: '11B' },
  ];

  const expected = [
    { id: 'abc123', tempo: 128.4, key: 9, mode: 0, source: 'attributes' },
    { id: 'def456', tempo: 140.0, key: 9, mode: 1, source: 'attributes' },
  ];

  assert.deepEqual(decodeAudioAttributes(encodeTopLevelAttrResponse(entries)), expected);
  assert.deepEqual(decodeAudioAttributes(encodeNestedField2AttrResponse(entries)), expected);
});

test('fetchAudioAttributesSingle fetches one track on demand', async (t) => {
  const prevFetch = globalThis.fetch;
  const prevSpicetify = globalThis.Spicetify;
  t.after(() => {
    globalThis.fetch = prevFetch;
    globalThis.Spicetify = prevSpicetify;
  });

  globalThis.Spicetify = {
    Platform: {
      AuthorizationAPI: { getState: () => ({ token: { accessToken: 'tok-1' } }) },
      version: '1.2.50',
      PlatformData: { app_platform: 'WebPlayer' },
    },
  };

  const payload = encodeNestedField2AttrResponse([
    { uri: 'spotify:track:single1', bpm: 124.0, keyName: 'F#', mode: 1, camelot: '11A' },
  ]);

  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () =>
      payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength),
  });

  const result = await fetchAudioAttributesSingle('single1');
  assert.deepEqual(result, {
    id: 'single1',
    tempo: 124,
    key: 6,
    mode: 0,
    source: 'attributes',
  });
});
