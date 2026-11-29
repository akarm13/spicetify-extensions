/**
 * Zero-dependency, bounds-checked protobuf wire-format encoder and decoder.
 *
 * Every read clamps against `Math.min(limit, buf.length)` and `walkFields` enforces strict
 * monotonic forward progress on `pos`, so truncated or arbitrary non-protobuf payloads can never
 * spin in an infinite loop.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export const WIRE_VARINT = 0;
export const WIRE_FIXED64 = 1;
export const WIRE_LENGTH_DELIMITED = 2;
export const WIRE_FIXED32 = 5;

/** Read an unsigned varint (up to 53-bit precision), clamped to `limit`. */
export function readVarint(buf, pos, limit: any = buf.length) {
  const end = Math.min(limit, buf.length);
  if (pos < 0 || pos >= end) return [0, end];

  let low = 0;
  let high = 0;
  let shift = 0;
  let count = 0;

  while (pos < end && count < 10) {
    const b = buf[pos++];
    if (shift < 28) {
      low |= (b & 0x7f) << shift;
    } else if (shift === 28) {
      low |= (b & 0x0f) << 28;
      high |= (b & 0x70) >>> 4;
    } else {
      high |= (b & 0x7f) << (shift - 32);
    }
    shift += 7;
    count += 1;
    if ((b & 0x80) === 0) {
      const unsigned = (high >>> 0) * 0x100000000 + (low >>> 0);
      return [unsigned, pos];
    }
  }

  // Truncated or oversized varint: advance to end so callers cannot spin.
  return [0, end];
}

/** Read a signed 32-bit int32 varint (handles 10-byte two's complement negatives such as -1). */
export function readVarint32(buf, pos, limit: any = buf.length) {
  const end = Math.min(limit, buf.length);
  if (pos < 0 || pos >= end) return [0, end];

  let low = 0;
  let shift = 0;
  let count = 0;

  while (pos < end && count < 10) {
    const b = buf[pos++];
    if (shift < 32) low |= (b & 0x7f) << shift;
    shift += 7;
    count += 1;
    if ((b & 0x80) === 0) return [low | 0, pos];
  }

  return [0, end];
}

export function decodeZigZag(n) {
  return (n >>> 1) ^ -(n & 1);
}

/** Read a 64-bit little-endian IEEE-754 double (wire type 1). */
export function readDouble(buf, pos, limit: any = buf.length) {
  const end = Math.min(limit, buf.length);
  if (pos < 0 || pos + 8 > end) return [NaN, end];
  const view = new DataView(buf.buffer, buf.byteOffset + pos, 8);
  return [view.getFloat64(0, true), pos + 8];
}

/** Read a 32-bit little-endian IEEE-754 float (wire type 5). */
export function readFloat(buf, pos, limit: any = buf.length) {
  const end = Math.min(limit, buf.length);
  if (pos < 0 || pos + 4 > end) return [NaN, end];
  const view = new DataView(buf.buffer, buf.byteOffset + pos, 4);
  return [view.getFloat32(0, true), pos + 4];
}

/** Read a length-delimited byte slice, clamping its end to `limit`. */
export function readLengthDelimited(buf, pos, limit: any = buf.length) {
  const end = Math.min(limit, buf.length);
  const [len, start] = readVarint(buf, pos, end);
  if (start >= end || !Number.isFinite(len) || len <= 0) {
    return [start, start, start];
  }
  const subEnd = Math.min(start + len, end);
  return [start, subEnd, subEnd];
}

/** Read a UTF-8 string field (wire type 2), clamped to `limit`. */
export function readString(buf, pos, limit: any = buf.length) {
  const [start, subEnd, nextPos] = readLengthDelimited(buf, pos, limit);
  if (subEnd <= start) return ['', nextPos];
  return [textDecoder.decode(buf.subarray(start, subEnd)), nextPos];
}

/** Skip one field value safely, clamping against `limit`. */
export function skipField(buf, pos, wireType, limit: any = buf.length) {
  const end = Math.min(limit, buf.length);
  if (pos >= end) return end;
  if (wireType === WIRE_VARINT) return readVarint(buf, pos, end)[1];
  if (wireType === WIRE_FIXED64) return Math.min(pos + 8, end);
  if (wireType === WIRE_LENGTH_DELIMITED) return readLengthDelimited(buf, pos, end)[2];
  if (wireType === WIRE_FIXED32) return Math.min(pos + 4, end);
  return end;
}

/**
 * Walk every field in `buf[start..end]`, guaranteeing clamped bounds and strict forward progress.
 *
 * `onField(fieldNo, wireType, valuePos, limit)` may return the next byte offset after consuming the
 * field, or return `undefined`/`null` to skip it automatically.
 */
export function walkFields(buf, start, end, onField) {
  const limit = Math.min(end, buf.length);
  let pos = Math.max(0, start);

  while (pos < limit) {
    const prevPos = pos;
    const [tag, afterTag] = readVarint(buf, pos, limit);
    if (afterTag <= prevPos || tag === 0) break;

    const fieldNo = tag >>> 3;
    const wireType = tag & 7;
    if (fieldNo === 0) break;

    let nextPos = onField(fieldNo, wireType, afterTag, limit);
    if (nextPos == null) {
      nextPos = skipField(buf, afterTag, wireType, limit);
    }

    if (!Number.isFinite(nextPos) || nextPos <= prevPos) break;
    pos = Math.min(nextPos, limit);
  }
}

// --- Encoding primitives ---

export function writeVarint(value, out) {
  let n = Math.floor(value);
  if (!Number.isFinite(n) || n < 0) {
    // 64-bit two's complement for negative int32 values.
    let big = BigInt.asUintN(64, BigInt(Math.trunc(value || 0)));
    while (big >= 0x80n) {
      out.push(Number((big & 0x7fn) | 0x80n));
      big >>= 7n;
    }
    out.push(Number(big));
    return;
  }

  while (n >= 0x80) {
    out.push((n & 0x7f) | 0x80);
    n = Math.floor(n / 128);
  }
  out.push(n & 0x7f);
}

export function encodeZigZag(n) {
  return ((n << 1) ^ (n >> 31)) >>> 0;
}

export function writeTag(fieldNo, wireType, out) {
  writeVarint((fieldNo << 3) | wireType, out);
}

export function writeUint32Field(fieldNo, value, out) {
  writeTag(fieldNo, WIRE_VARINT, out);
  writeVarint(value >>> 0, out);
}

export function writeInt32Field(fieldNo, value, out) {
  writeTag(fieldNo, WIRE_VARINT, out);
  writeVarint(value | 0, out);
}

export function writeSint32Field(fieldNo, value, out) {
  writeTag(fieldNo, WIRE_VARINT, out);
  writeVarint(encodeZigZag(value | 0), out);
}

export function writeDoubleField(fieldNo, value, out) {
  writeTag(fieldNo, WIRE_FIXED64, out);
  const scratch = new ArrayBuffer(8);
  new DataView(scratch).setFloat64(0, value, true);
  const bytes = new Uint8Array(scratch);
  for (let i = 0; i < 8; i += 1) out.push(bytes[i]);
}

export function writeBytesField(fieldNo, bytes, out) {
  writeTag(fieldNo, WIRE_LENGTH_DELIMITED, out);
  writeVarint(bytes.length, out);
  for (let i = 0; i < bytes.length; i += 1) out.push(bytes[i]);
}

export function writeStringField(fieldNo, value, out) {
  if (value == null) return;
  const bytes = textEncoder.encode(String(value));
  writeBytesField(fieldNo, bytes, out);
}

export function writeMessageField(fieldNo, encodeInner, out) {
  const inner = [];
  encodeInner(inner);
  writeBytesField(fieldNo, inner, out);
}

export function toUint8Array(out) {
  return Uint8Array.from(out);
}
