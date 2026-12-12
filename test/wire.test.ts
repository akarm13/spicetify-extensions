import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WIRE_LENGTH_DELIMITED,
  WIRE_VARINT,
  decodeZigZag,
  encodeZigZag,
  readDouble,
  readLengthDelimited,
  readString,
  readVarint,
  readVarint32,
  toUint8Array,
  walkFields,
  writeBytesField,
  writeDoubleField,
  writeInt32Field,
  writeMessageField,
  writeSint32Field,
  writeStringField,
  writeUint32Field,
} from '../src/spotify/wire.ts';
import { EXTENSION_KIND, encodeExtendedMetadataRequest } from '../src/spotify/protobuf.ts';
import { decodeExtendedMetadataResponse } from '../src/spotify/decoders.ts';
import { decodeAudioAttributes } from '../src/spotify/audioAttributes.ts';

function encodeTrackMetaEntry({ uri, popularity, year, month = 1, day = 1, durationMs, isrc }) {
  const out = [];
  writeStringField(2, uri, out);
  writeMessageField(
    3,
    (anyMsg) => {
      writeStringField(1, 'type.googleapis.com/spotify.metadata.Track', anyMsg);
      writeMessageField(
        2,
        (track) => {
          if (year != null) {
            writeMessageField(
              3,
              (album) => {
                writeMessageField(
                  6,
                  (date) => {
                    writeSint32Field(1, year, date);
                    writeSint32Field(2, month, date);
                    writeSint32Field(3, day, date);
                  },
                  album,
                );
              },
              track,
            );
          }
          if (durationMs != null) writeSint32Field(7, durationMs, track);
          if (popularity != null) writeSint32Field(8, popularity, track);
          if (isrc != null) {
            writeMessageField(
              10,
              (ext) => {
                writeStringField(1, 'isrc', ext);
                writeStringField(2, isrc, ext);
              },
              track,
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

test('wire primitives round-trip varints, signed int32, zigzag, doubles, and strings', () => {
  const out = [];
  writeUint32Field(1, 222, out);
  writeInt32Field(2, -1, out);
  writeSint32Field(3, 2024, out);
  writeDoubleField(4, 128.75, out);
  writeStringField(5, 'spotify:track:xyz', out);
  writeBytesField(6, new Uint8Array([1, 2, 3, 4]), out);

  const buf = toUint8Array(out);
  const seen = {};

  walkFields(buf, 0, buf.length, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 1) {
      const [v, next] = readVarint(buf, pos, limit);
      seen.u32 = v;
      return next;
    }
    if (fieldNo === 2) {
      const [v, next] = readVarint32(buf, pos, limit);
      seen.i32 = v;
      return next;
    }
    if (fieldNo === 3) {
      const [v, next] = readVarint(buf, pos, limit);
      seen.s32 = decodeZigZag(v);
      return next;
    }
    if (fieldNo === 4) {
      const [v, next] = readDouble(buf, pos, limit);
      seen.dbl = v;
      return next;
    }
    if (fieldNo === 5) {
      const [v, next] = readString(buf, pos, limit);
      seen.str = v;
      return next;
    }
    if (fieldNo === 6) {
      const [s, e, next] = readLengthDelimited(buf, pos, limit);
      seen.bytes = Array.from(buf.subarray(s, e));
      return next;
    }
  });

  assert.equal(encodeZigZag(-1), 1);
  assert.deepEqual(seen, {
    u32: 222,
    i32: -1,
    s32: 2024,
    dbl: 128.75,
    str: 'spotify:track:xyz',
    bytes: [1, 2, 3, 4],
  });
});

test('encodeExtendedMetadataRequest encodes header and repeated entity requests', () => {
  const taskId = new Uint8Array([9, 8, 7, 6]);
  const buf = encodeExtendedMetadataRequest({
    country: 'GB',
    catalogue: 'premium',
    taskId,
    entityUris: ['spotify:track:t1', 'spotify:track:t2'],
    extensionKind: EXTENSION_KIND.AUDIO_ATTRIBUTES_V2,
  });

  const header = {};
  const requests = [];

  walkFields(buf, 0, buf.length, (fieldNo, wire, pos, limit) => {
    if (fieldNo === 1 && wire === WIRE_LENGTH_DELIMITED) {
      const [s, e, next] = readLengthDelimited(buf, pos, limit);
      walkFields(buf, s, e, (hf, hw, hp, hl) => {
        if (hf === 1) {
          const [v, n] = readString(buf, hp, hl);
          header.country = v;
          return n;
        }
        if (hf === 2) {
          const [v, n] = readString(buf, hp, hl);
          header.catalogue = v;
          return n;
        }
        if (hf === 3) {
          const [bs, be, n] = readLengthDelimited(buf, hp, hl);
          header.taskId = Array.from(buf.subarray(bs, be));
          return n;
        }
      });
      return next;
    }
    if (fieldNo === 2 && wire === WIRE_LENGTH_DELIMITED) {
      const [s, e, next] = readLengthDelimited(buf, pos, limit);
      const req = {};
      walkFields(buf, s, e, (rf, rw, rp, rl) => {
        if (rf === 1) {
          const [v, n] = readString(buf, rp, rl);
          req.uri = v;
          return n;
        }
        if (rf === 2) {
          const [qs, qe, n] = readLengthDelimited(buf, rp, rl);
          walkFields(buf, qs, qe, (qf, qw, qp, ql) => {
            if (qf === 1 && qw === WIRE_VARINT) {
              const [v, qn] = readVarint(buf, qp, ql);
              req.kind = v;
              return qn;
            }
          });
          return n;
        }
      });
      requests.push(req);
      return next;
    }
  });

  assert.deepEqual(header, { country: 'GB', catalogue: 'premium', taskId: [9, 8, 7, 6] });
  assert.deepEqual(requests, [
    { uri: 'spotify:track:t1', kind: 222 },
    { uri: 'spotify:track:t2', kind: 222 },
  ]);
});

test('decodeExtendedMetadataResponse extracts popularity, date, isrc, and duration_ms in both layouts', () => {
  const item = {
    uri: 'spotify:track:trackA',
    popularity: 74,
    year: 2023,
    month: 5,
    day: 9,
    durationMs: 214_500,
    isrc: 'USRC17607839',
  };

  // Layout 1: top-level field 3.
  const topOut = [];
  writeMessageField(3, (b) => b.push(...encodeTrackMetaEntry(item)), topOut);

  // Layout 2: nested inside field 2 (EntityExtensionDataArray).
  const nestedOut = [];
  writeMessageField(
    2,
    (arr) => {
      writeUint32Field(2, 10, arr);
      writeMessageField(3, (b) => b.push(...encodeTrackMetaEntry(item)), arr);
    },
    nestedOut,
  );

  const expected = [
    {
      id: 'trackA',
      popularity: 74,
      release_date: '2023-05-09',
      isrc: 'USRC17607839',
      duration_ms: 214_500,
    },
  ];

  assert.deepEqual(decodeExtendedMetadataResponse(toUint8Array(topOut)), expected);
  assert.deepEqual(decodeExtendedMetadataResponse(toUint8Array(nestedOut)), expected);
});

test('missing releaseDate decodes to empty string rather than "-01-01"', () => {
  const out = [];
  writeMessageField(
    3,
    (b) => b.push(...encodeTrackMetaEntry({ uri: 'spotify:track:noDate', popularity: 12 })),
    out,
  );
  const [entry] = decodeExtendedMetadataResponse(toUint8Array(out));
  assert.equal(entry.release_date, '');
  assert.equal(entry.isrc, null);
  assert.equal(entry.duration_ms, null);
});

test('malformed and truncated payloads never hang or throw (infinite-loop regression)', () => {
  const hostilePayloads = [
    // Exact repro of previous infinite loop: field 2 wire 2 with declared len=5, only 1 byte follows.
    new Uint8Array([0x12, 0x05, 0x08]),
    // Field 3 wire 2 with huge varint length past EOF.
    new Uint8Array([0x1a, 0xff, 0xff, 0x7f, 0x12, 0x20]),
    // All 0x80 continuation bytes (unterminated varint).
    new Uint8Array(32).fill(0x80),
    // All zeroes (illegal tag 0).
    new Uint8Array(16).fill(0x00),
    // Invalid wire types (3, 4, 6, 7).
    new Uint8Array([0x13, 0x14, 0x16, 0x17, 0xff]),
    // Typical HTTP error bodies (HTML / JSON / plain text).
    new TextEncoder().encode('<html><body>502 Bad Gateway</body></html>'),
    new TextEncoder().encode('{"error":{"status":429,"message":"Too Many Requests"}}'),
    new TextEncoder().encode('\x12\x7fBad Gateway'),
  ];

  for (const buf of hostilePayloads) {
    assert.ok(Array.isArray(decodeExtendedMetadataResponse(buf)));
    assert.ok(Array.isArray(decodeAudioAttributes(buf)));
  }
});
