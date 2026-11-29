/**
 * Resolves a Spotify track URI from a rendered tracklist row and formats row key labels.
 *
 * Spotify's desktop client does not expose a public Spicetify API mapping DOM rows to track URIs.
 * We inspect the row's React fiber (ancestor chain and bounded iterative props walk), then fall
 * back to DOM attributes and `/track/<id>` links when Spotify changes its internal component tree.
 */

import { CONFIG } from '../config.ts';
import { formatKeyLabel } from '../music/format.ts';
import { UNKNOWN } from '../music/theory.ts';

const TRACK_URI_PREFIX = 'spotify:track:';
const TRACK_HREF_RE = /\/track\/([A-Za-z0-9]{22})/;
const MAX_ANCESTOR_HOPS = 6;
const MAX_WALK_DEPTH = 15;

function readTrackUri(value: unknown): string | null {
  return typeof value === 'string' && value.includes(TRACK_URI_PREFIX) ? value : null;
}

function findFiberNode(element: Record<string, any>): Record<string, any> | null {
  for (const key of Object.keys(element)) {
    if (key.startsWith('__reactFiber') && element[key] && typeof element[key] === 'object') {
      return element[key];
    }
  }
  for (const candidate of Object.values(element)) {
    if (
      candidate &&
      typeof candidate === 'object' &&
      ('pendingProps' in candidate || 'memoizedProps' in candidate)
    ) {
      return candidate as Record<string, any>;
    }
  }
  return null;
}

function searchPropsIteratively(root: Record<string, any>): string | null {
  const seen = new WeakSet<object>();
  const stack: Array<{ node: Record<string, any>; depth: number }> = [{ node: root, depth: 0 }];

  while (stack.length > 0) {
    const { node, depth } = stack.pop()!;
    if (depth > MAX_WALK_DEPTH || seen.has(node)) continue;
    seen.add(node);

    const direct =
      readTrackUri(node.uri) ?? readTrackUri(node.item?.uri) ?? readTrackUri(node.value?.item?.uri);
    if (direct) return direct;

    const nextDepth = depth + 1;
    if (node.props && typeof node.props === 'object' && node.props !== node) {
      stack.push({ node: node.props, depth: nextDepth });
    }

    const branch = node.children ?? node.props?.children;
    if (Array.isArray(branch)) {
      for (let idx = branch.length - 1; idx >= 0; idx -= 1) {
        const entry = branch[idx];
        if (entry && typeof entry === 'object') {
          stack.push({
            node: entry.props && typeof entry.props === 'object' ? entry.props : entry,
            depth: nextDepth,
          });
        }
      }
    } else if (branch && typeof branch === 'object') {
      stack.push({ node: branch, depth: nextDepth });
    }
  }

  return null;
}

export function getTracklistTrackUri(row: any): string | null {
  if (!row || typeof row !== 'object') return null;

  const fiber = findFiberNode(row);
  if (!fiber) return null;

  // Check nearby parent fibers first (modern Spotify passes track URI on an ancestor wrapper).
  let ancestor = fiber.return;
  for (let hop = 0; ancestor && hop < MAX_ANCESTOR_HOPS; hop += 1, ancestor = ancestor.return) {
    const p = ancestor.memoizedProps;
    const found =
      readTrackUri(p?.uri) ?? readTrackUri(p?.item?.uri) ?? readTrackUri(p?.children?.props?.uri);
    if (found) return found;
  }

  const rootProps = fiber.pendingProps ?? fiber.memoizedProps;
  return rootProps && typeof rootProps === 'object' ? searchPropsIteratively(rootProps) : null;
}

export function getRowTrackUri(row: any): string | null {
  if (!row) return null;

  const fiberUri = getTracklistTrackUri(row);
  if (fiberUri) return fiberUri;

  const dataUri = row.getAttribute?.('data-uri') || row.getAttribute?.('data-context-item-uri');
  if (typeof dataUri === 'string' && dataUri.startsWith(TRACK_URI_PREFIX)) return dataUri;

  const anchors = row.querySelectorAll?.('a[href*="/track/"]') ?? [];
  for (const anchor of anchors) {
    const match = anchor.getAttribute?.('href')?.match(TRACK_HREF_RE);
    if (match) return `${TRACK_URI_PREFIX}${match[1]}`;
  }

  return null;
}

/**
 * Formats the row's key label using active notation settings, keeping a non-breaking space
 * between the written key and its bracketed Camelot code (`E\u00a0(12B)`).
 */
export function getKeyInNotation(key: number, mode: number): string {
  const formatted = formatKeyLabel(key, mode, {
    showKey: CONFIG.key,
    showCamelot: CONFIG.camelot,
    fallback: UNKNOWN,
  });
  return formatted ? formatted.replace(' (', '\u00a0(') : UNKNOWN;
}
