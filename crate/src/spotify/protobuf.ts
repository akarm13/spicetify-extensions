/**
 * Wire-format encoders for Spotify's `extended-metadata` requests.
 *
 * Replaces `protobufjs` with direct wire encoding for the 4-field BatchedEntityRequest message.
 */

import {
  toUint8Array,
  writeBytesField,
  writeMessageField,
  writeStringField,
  writeUint32Field,
} from './wire.ts';

export const EXTENSION_KIND = {
  TRACK_V4: 10,
  AUDIO_ATTRIBUTES_V2: 222,
};

/**
 * Encode `BatchedEntityRequest`:
 * - field 1: Header { 1: country, 2: catalogue, 3: task_id }
 * - field 2 (repeated): Request { 1: entity_uri, 2: Query { 1: extension_kind } }
 */
export function encodeExtendedMetadataRequest({
  country = 'US',
  catalogue = 'premium',
  taskId,
  entityUris = [],
  extensionKind,
}: any) {
  const out = [];

  writeMessageField(
    1,
    (header) => {
      if (country) writeStringField(1, country, header);
      if (catalogue) writeStringField(2, catalogue, header);
      if (taskId && taskId.length > 0) writeBytesField(3, taskId, header);
    },
    out,
  );

  for (const entityUri of entityUris) {
    writeMessageField(
      2,
      (req) => {
        writeStringField(1, entityUri, req);
        writeMessageField(
          2,
          (query) => {
            writeUint32Field(1, extensionKind, query);
          },
          req,
        );
      },
      out,
    );
  }

  return toUint8Array(out);
}
