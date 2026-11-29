/**
 * Pure setlist exporters: M3U8, RFC-4180 CSV, and Rekordbox DJ_PLAYLISTS XML.
 *
 * Zero DOM or Spicetify dependencies so exports are deterministic and unit-tested directly.
 */

import { camelotFromKey, keyFromCamelot, keyName, normalizeCamelot } from '../music/theory.ts';
import { VERSION } from '../version.ts';

function cleanSingleLine(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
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
 */
export function exportM3U8(tracks, { title }: any = {}) {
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
    lines.push(f.uri);
  }

  return lines.join('\n');
}

function escapeCsv(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * RFC-4180 escaped CSV: Position, Title, Artist, Key, Camelot, BPM, Energy, URI.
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
      f.bpm !== null ? Math.round(f.bpm) : '',
      f.energy !== null ? f.energy : '',
      f.uri,
    ];
    rows.push(cols.map(escapeCsv).join(','));
  });

  return rows.join('\n');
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
 */
export function exportRekordboxXML(tracks, { playlistName = 'Diaton Set' }: any = {}) {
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
    if (f.uri) attrs.push(`Location="${escapeXml(f.uri)}"`);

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
