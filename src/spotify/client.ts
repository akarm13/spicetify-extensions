/**
 * The extended-metadata transport.
 *
 * One POST endpoint, several `extension_kind`s behind it: kind 10 carries popularity, release date,
 * ISRC and duration; kind 222 carries BPM and key. Both callers share this so the encoder, product
 * state, auth headers, timeout, and HTTP error handling live in one place.
 */

import { encodeExtendedMetadataRequest } from './protobuf.ts';
import { recordSourceError, recordSourceOk } from '../data/health.ts';

const EXTENDED_METADATA_URL =
  'https://spclient.wg.spotify.com/extended-metadata/v0/extended-metadata';
const DEFAULT_TIMEOUT_MS = 15_000;
// After a 429 with no usable retry-after, and the least a short one is honoured for.
const RATE_LIMIT_MIN_MS = 60_000;

// Shared by every extension kind: they are one endpoint, so one 429 speaks for all of them.
let extendedMetadataBlockedUntil = 0;

export function isExtendedMetadataBlocked(now: any = Date.now()) {
  return now < extendedMetadataBlockedUntil;
}

export function resetExtendedMetadataBackoff() {
  extendedMetadataBlockedUntil = 0;
}

let country = 'US';
let catalogue = 'premium';

export async function initProductState() {
  try {
    const values = await Spicetify.Platform.ProductStateAPI.getValues();
    country = values.country ?? 'US';
    catalogue = values.catalogue ?? 'premium';
  } catch {
    // Keep the defaults: the header still needs a value and US/premium is what the client sends.
  }
}

export function parseRetryAfter(headerValue) {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const dateMs = Date.parse(headerValue);
  if (Number.isFinite(dateMs)) return Math.max(0, dateMs - Date.now());
  return null;
}

/** Combine an optional caller AbortSignal with a timeout signal. */
export function buildRequestSignal(signal, timeoutMs: any = DEFAULT_TIMEOUT_MS) {
  const timeoutSignal =
    typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? AbortSignal.timeout(timeoutMs)
      : null;

  if (!signal && timeoutSignal) return { signal: timeoutSignal, cleanup: () => {} };

  if (signal && timeoutSignal && typeof AbortSignal.any === 'function') {
    return { signal: AbortSignal.any([signal, timeoutSignal]), cleanup: () => {} };
  }

  // Manual fallback when AbortSignal.timeout / AbortSignal.any are unavailable.
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException('Timeout', 'TimeoutError')),
    timeoutMs,
  );
  const onAbort = () => controller.abort(signal.reason);

  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      controller.abort(signal.reason);
    } else {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    },
  };
}

export function getSpotifyAuthHeaders(extra: any = {}) {
  const token = Spicetify?.Platform?.AuthorizationAPI?.getState?.()?.token?.accessToken;
  if (!token) {
    // No HTTP status on purpose: nothing was sent, so this must not read as Spotify refusing the
    // request. The token is simply not there yet (startup) or between renewals.
    const error: any = new Error('Diaton: missing Spotify access token');
    error.code = 'NO_TOKEN';
    throw error;
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
  if (Spicetify?.Platform?.version) {
    headers['Spotify-App-Version'] = Spicetify.Platform.version;
  }
  if (Spicetify?.Platform?.PlatformData?.app_platform) {
    headers['App-Platform'] = Spicetify.Platform.PlatformData.app_platform;
  }
  return headers;
}

export async function getExtendedMetadata(
  entityUris,
  extensionKind,
  { signal, timeoutMs = DEFAULT_TIMEOUT_MS }: any = {},
) {
  // Rate-limited: fail without sending, so scrolling does not keep POSTing into the limit. It is a
  // thrown error like any other failed request, which callers never record as "Spotify has no data".
  if (isExtendedMetadataBlocked()) {
    const error: any = new Error(
      `extended-metadata (kind ${extensionKind}) skipped: rate-limited, retrying later`,
    );
    error.status = 429;
    error.code = 'RATE_LIMITED';
    error.retryAfterMs = extendedMetadataBlockedUntil - Date.now();
    throw error;
  }

  const taskId = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(taskId);
  }

  const payload = encodeExtendedMetadataRequest({
    country,
    catalogue,
    taskId,
    entityUris,
    extensionKind,
  });

  const { signal: reqSignal, cleanup } = buildRequestSignal(signal, timeoutMs);
  try {
    const response = await fetch(EXTENDED_METADATA_URL, {
      method: 'POST',
      body: payload,
      headers: getSpotifyAuthHeaders({ 'Content-Type': 'application/protobuf' }),
      signal: reqSignal,
    });

    if (!response.ok) {
      const error: any = new Error(
        `extended-metadata (kind ${extensionKind}) failed with HTTP ${response.status}`,
      );
      error.status = response.status;
      error.retryAfterMs = parseRetryAfter(response.headers?.get?.('retry-after'));
      if (response.status === 429) {
        const cooldown = Math.max(error.retryAfterMs || 0, RATE_LIMIT_MIN_MS);
        extendedMetadataBlockedUntil = Math.max(
          extendedMetadataBlockedUntil,
          Date.now() + cooldown,
        );
      }
      throw error;
    }

    recordSourceOk('extendedMetadata');
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    throw recordSourceError('extendedMetadata', error, extendedMetadataBlockedUntil);
  } finally {
    cleanup();
  }
}
