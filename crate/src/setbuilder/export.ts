/**
 * Pure setlist exporters: M3U8, RFC-4180 CSV, and Rekordbox DJ_PLAYLISTS XML.
 *
 * Zero DOM or Spicetify dependencies so exports are deterministic and unit-tested directly.
 */

import { camelotFromKey, keyFromCamelot, keyName, normalizeCamelot } from '../music/theory.ts';
import { VERSION } from '../version.ts';

// Control characters are illegal in XML 1.0 and break a line-based format, and a title can carry
// one (a stray tab, a NUL from bad tagging), so every field loses them before it is written.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]+/g;

function cleanSingleLine(value) {
  return String(value ?? '')
    .replace(CONTROL_CHARS, ' ')
    .trim();
}

/** The downloaded file for a track, when the caller knows one. Keyed by track id or URI. */
function localPathFor(track, locations) {
  if (!locations || typeof locations.get !== 'function') return '';
  const uri = String(track?.uri || '');
  const id = track?.id || uri.split(':')[2] || '';
  return cleanSingleLine(locations.get(id) || locations.get(uri) || '');
}

/**
 * A path as Rekordbox writes `Location`: `file://localhost/` and the path, percent-encoded one
 * segment at a time. `C:\\Music\\a b.flac` becomes `file://localhost/C:/Music/a%20b.flac`.
 */
export function rekordboxLocation(path) {
  const normalised = String(path ?? '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  if (!normalised) return '';
  const encoded = normalised
    .split('/')
    .map((segment, index) =>
      // A Windows drive letter keeps its colon.
      index === 0 && /^[A-Za-z]:$/.test(segment) ? segment : encodeURIComponent(segment),
    )
    .join('/');
  return `file://localhost/${encoded}`;
}

/** How many of `tracks` have a downloaded file in `locations`. */
export function countLinked(tracks, locations) {
  return (tracks ?? []).filter((track) => localPathFor(track, locations)).length;
}

function resolveFields(track) {
  const camelot = normalizeCamelot(track?.camelot) ?? camelotFromKey(track?.key, track?.mode) ?? '';
  let writtenKey = '';
  if (typeof track?.name === 'string' && track.name && track.name !== 'XX') {
    writtenKey = track.name;
  } else if (camelot) {
    const parsed = keyFromCamelot(camelot);
    writtenKey = parsed ? keyName(parsed.key, parsed.mode) : '';
  }

  const bpm =
    typeof track?.tempo === 'number' && Number.isFinite(track.tempo) && track.tempo > 0
      ? track.tempo
      : null;
  const energy =
    typeof track?.energy === 'number' && Number.isFinite(track.energy)
      ? Math.round(track.energy)
      : null;
  const durationSec =
    typeof track?.duration_ms === 'number' &&
    Number.isFinite(track.duration_ms) &&
    track.duration_ms > 0
      ? Math.round(track.duration_ms / 1000)
      : typeof track?.duration === 'number' && Number.isFinite(track.duration) && track.duration > 0
        ? Math.round(track.duration)
        : -1;

  const title = cleanSingleLine(track?.title || track?.id || '');
  const artist = cleanSingleLine(track?.artist || '');
  const uri = cleanSingleLine(track?.uri || track?.location || track?.id || '');

  return { title, artist, writtenKey, camelot, bpm, energy, durationSec, uri };
}

/**
 * Extended M3U8 playlist with `#PLAYLIST`, Camelot/BPM comments, and `#EXTINF` artist - title.
 *
 * A track with a downloaded file in `locations` is written as that file's path, which is what a
 * player or DJ tool can open. The rest keep their Spotify URI: few programs resolve it, but it is
 * the only address the track has.
 */
export function exportM3U8(tracks, { title, locations }: any = {}) {
  const lines = ['#EXTM3U'];
  const cleanTitle = cleanSingleLine(title);
  if (cleanTitle) lines.push(`#PLAYLIST:${cleanTitle}`);

  for (const track of tracks ?? []) {
    const f = resolveFields(track);
    const metaParts = [];
    if (f.camelot) metaParts.push(f.camelot);
    if (f.bpm !== null) metaParts.push(`${Math.round(f.bpm)} BPM`);
    if (metaParts.length > 0) lines.push(`# ${metaParts.join(' · ')}`);

    const display = f.artist ? `${f.artist} - ${f.title}` : f.title;
    lines.push(`#EXTINF:${f.durationSec},${display}`);
    lines.push(localPathFor(track, locations) || f.uri);
  }

  return lines.join('\n');
}

// A spreadsheet runs a cell that starts with one of these as a formula, so a track called
// "=HYPERLINK(...)" would execute and "+44" would show as an error. A leading apostrophe makes
// Excel, Numbers and Sheets read the cell as text. Numbers this module writes itself are exempt.
const FORMULA_LEAD = /^[=+\-@]/;

function escapeCsv(value) {
  let str = String(value ?? '');
  if (typeof value !== 'number' && FORMULA_LEAD.test(str)) str = `'${str}`;
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * RFC-4180 escaped CSV: Position, Title, Artist, Key, Camelot, BPM, Energy, URI.
 *
 * Starts with a UTF-8 byte order mark. Without it Excel reads the file in the system code page and
 * `F♯m`, or any title outside ASCII, comes out as mojibake.
 */
export function exportCSV(tracks) {
  const rows = ['Position,Title,Artist,Key,Camelot,BPM,Energy,URI'];

  (tracks ?? []).forEach((track, index) => {
    const f = resolveFields(track);
    const cols = [
      index + 1,
      f.title,
      f.artist,
      f.writtenKey,
      f.camelot,
      // To the one decimal the tempo is stored with: 127.6 stays 127.6, 128 is written "128".
      f.bpm !== null ? Math.round(f.bpm * 10) / 10 : '',
      f.energy !== null ? f.energy : '',
      f.uri,
    ];
    rows.push(cols.map(escapeCsv).join(','));
  });

  return `\uFEFF${rows.join('\n')}`;
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function rekordboxTonality(writtenKey, camelot) {
  if (writtenKey) return writtenKey.replace(/♯/g, '#').replace(/♭/g, 'b');
  return camelot || '';
}

/**
 * Valid Pioneer Rekordbox `DJ_PLAYLISTS` XML with `COLLECTION` tracks (`Tonality`, `AverageBpm`,
 * `Name`, `Artist`) and an ordered `PLAYLISTS` node.
 *
 * `Location` is written only for a track with a downloaded file in `locations`, as a `file://` URL.
 * Rekordbox loads audio from disk, so a Spotify URI there is not an address it can use; a track
 * without a file is listed with its name, key and BPM and no `Location` at all.
 */
export function exportRekordboxXML(tracks, { playlistName = 'Diaton Set', locations }: any = {}) {
  const list = Array.isArray(tracks) ? tracks : [];
  const safePlaylistName = escapeXml(cleanSingleLine(playlistName) || 'Diaton Set');

  const trackLines = [];
  const playlistRefs = [];

  list.forEach((track, index) => {
    const id = index + 1;
    const f = resolveFields(track);
    const tonality = rekordboxTonality(f.writtenKey, f.camelot);
    const attrs = [
      `TrackID="${id}"`,
      `Name="${escapeXml(f.title)}"`,
      `Artist="${escapeXml(f.artist)}"`,
      `AverageBpm="${f.bpm !== null ? f.bpm.toFixed(2) : '0.00'}"`,
      `Tonality="${escapeXml(tonality)}"`,
    ];
    if (f.durationSec > 0) attrs.push(`TotalTime="${f.durationSec}"`);
    if (f.camelot) attrs.push(`Comments="${escapeXml(f.camelot)}"`);
    const location = rekordboxLocation(localPathFor(track, locations));
    if (location) attrs.push(`Location="${escapeXml(location)}"`);

    trackLines.push(`    <TRACK ${attrs.join(' ')}/>`);
    playlistRefs.push(`        <TRACK Key="${id}"/>`);
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<DJ_PLAYLISTS Version="1.0.0">',
    `  <PRODUCT Name="Diaton" Version="${VERSION}" Company="Diaton"/>`,
    `  <COLLECTION Entries="${list.length}">`,
    ...trackLines,
    '  </COLLECTION>',
    '  <PLAYLISTS>',
    '    <NODE Type="0" Name="ROOT" Count="1">',
    `      <NODE Name="${safePlaylistName}" Type="1" KeyType="0" Entries="${list.length}">`,
    ...playlistRefs,
    '      </NODE>',
    '    </NODE>',
    '  </PLAYLISTS>',
    '</DJ_PLAYLISTS>',
  ].join('\n');
}
