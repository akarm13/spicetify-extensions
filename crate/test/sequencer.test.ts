import test from 'node:test';
import assert from 'node:assert/strict';

import {
  orderSet,
  scoreOrder,
  scoreSeams,
  sequenceTracks,
  toCandidate,
} from '../src/setbuilder/sequencer.ts';
import { exportCSV, exportM3U8, exportRekordboxXML } from '../src/setbuilder/export.ts';

const track = (code, tempo, name, energy = 50, extra = {}) => ({
  uri: `spotify:track:${name}`,
  id: name,
  title: name,
  artist: `Artist ${name}`,
  camelot: code,
  tempo,
  energy,
  ...extra,
});

// A cluster that mixes internally, plus one track from the far side of the wheel.
const CLUSTER = [
  track('8A', 124, 'a1'),
  track('8B', 125, 'a2'),
  track('9A', 126, 'a3'),
  track('7A', 123, 'a4'),
  track('2A', 124, 'outlier'),
];

test('toCandidate excludes keyless and non-positive tempo tracks', () => {
  assert.equal(
    toCandidate({ uri: 'spotify:track:x', id: 'x', key: -1, mode: 0, tempo: 124 }),
    null,
  );
  assert.equal(toCandidate({ uri: 'spotify:track:x', id: 'x', camelot: null, tempo: 124 }), null);
  assert.equal(toCandidate({ uri: 'spotify:track:x', id: 'x', key: 9, mode: 0, tempo: 0 }), null);
  assert.equal(
    toCandidate({ uri: 'spotify:track:x', id: 'x', key: 9, mode: 0, tempo: null }),
    null,
  );
  assert.equal(toCandidate({ uri: 'spotify:track:x', id: 'x', key: 9, mode: 0, tempo: NaN }), null);
  assert.equal(
    toCandidate({ uri: 'spotify:track:x', id: 'x', key: 9, mode: 0, tempo: -120 }),
    null,
  );

  // Two-argument form (track + trackDb info).
  const cand = toCandidate(
    { uri: 'spotify:track:abc', id: 'abc', title: 'Track', artist: 'DJ' },
    { key: 9, mode: 0, tempo: 124, energy: 72, time_signature: 4 },
  );
  assert.deepEqual(cand, {
    uri: 'spotify:track:abc',
    id: 'abc',
    title: 'Track',
    artist: 'DJ',
    key: 9,
    mode: 0,
    name: 'Am',
    camelot: '8A',
    tempo: 124,
    energy: 72,
    time_signature: 4,
  });
});

test('ordering keeps the compatible cluster together and buries the outlier', () => {
  const order = sequenceTracks(CLUSTER, { startUri: 'spotify:track:a1' });

  assert.equal(order.length, CLUSTER.length);
  assert.equal(order[0].uri, 'spotify:track:a1', 'honours the starting track');
  assert.equal(order.at(-1).uri, 'spotify:track:outlier', 'the one that does not mix goes last');

  for (let i = 1; i < order.length - 1; i += 1) {
    assert.ok(order[i].camelot !== '2A', `outlier at position ${i}`);
  }
});

test('regression: optimization never degrades scoreOrder on 3-edge swap counterexamples', () => {
  // Previously settle() omitted edge (i+1, i+2) and degraded both of these sequences.
  const case1 = [
    track('8A', 124, 'A'),
    track('10A', 124, 'B'),
    track('8A', 135, 'C'),
    track('8A', 145, 'D'),
  ];
  const out1 = orderSet(case1, { startUri: 'spotify:track:A' });
  assert.ok(
    scoreOrder(out1) >= scoreOrder(case1) - 1e-12,
    `expected ${scoreOrder(out1)} >= ${scoreOrder(case1)}`,
  );

  const case2 = [
    track('8A', 124, 'A'),
    track('10A', 124, 'B'),
    track('8B', 124, 'C'),
    track('7B', 124, 'D'),
  ];
  const out2 = orderSet(case2, { startUri: 'spotify:track:A' });
  assert.ok(
    scoreOrder(out2) >= scoreOrder(case2) - 1e-12,
    `expected ${scoreOrder(out2)} >= ${scoreOrder(case2)}`,
  );

  // Larger mixed set: sequenced score strictly improves over unsorted input.
  const scrambled = [
    track('8A', 124, 't1', 50),
    track('2B', 132, 't2', 80),
    track('9A', 125, 't3', 55),
    track('3B', 133, 't4', 82),
    track('7A', 123, 't5', 48),
    track('1B', 131, 't6', 78),
    track('8B', 124, 't7', 52),
    track('2A', 132, 't8', 79),
  ];
  const ordered = orderSet(scrambled);
  assert.ok(scoreOrder(ordered) > scoreOrder(scrambled));
});

test('regression: startIndex never picks null/undefined/NaN/0 tempo tracks as opener', () => {
  const pool = [
    { uri: 'spotify:track:missing', camelot: '8A', tempo: null, energy: 50 },
    { uri: 'spotify:track:nan', camelot: '8A', tempo: NaN, energy: 50 },
    { uri: 'spotify:track:zero', camelot: '8A', tempo: 0, energy: 50 },
    track('8A', 124, 'valid1'),
    track('8A', 126, 'valid2'),
    track('8A', 128, 'valid3'),
  ];
  const order = orderSet(pool);
  assert.ok(
    Number.isFinite(order[0].tempo) && order[0].tempo > 0,
    `expected valid tempo opener, got ${order[0].uri} (${order[0].tempo})`,
  );
});

test('half-time and double-time tracks pair seamlessly in orderSet', () => {
  const set = [track('8A', 128, 'house1'), track('2A', 110, 'far'), track('8A', 64, 'halftime')];
  const ordered = orderSet(set, { startUri: 'spotify:track:house1' });
  assert.equal(ordered[0].id, 'house1');
  assert.equal(ordered[1].id, 'halftime');
  assert.equal(ordered[2].id, 'far');
});

test('orderSet supports smooth, warmup-peak, and peak-cooldown arc presets', () => {
  const tracks = [
    track('8A', 116, 'low1', 20),
    track('8A', 118, 'low2', 30),
    track('9A', 122, 'mid1', 50),
    track('9A', 124, 'mid2', 60),
    track('10A', 128, 'high1', 80),
    track('10A', 130, 'high2', 95),
  ];

  const warmup = orderSet(tracks, { arc: 'warmup-peak' });
  const warmupFirstHalf = (warmup[0].energy + warmup[1].energy + warmup[2].energy) / 3;
  const warmupSecondHalf = (warmup[3].energy + warmup[4].energy + warmup[5].energy) / 3;
  assert.ok(
    warmupSecondHalf > warmupFirstHalf,
    `warmup-peak should ascend (${warmupFirstHalf} -> ${warmupSecondHalf})`,
  );

  const cooldown = orderSet(tracks, { arc: 'peak-cooldown' });
  const coolFirstHalf = (cooldown[0].energy + cooldown[1].energy + cooldown[2].energy) / 3;
  const coolSecondHalf = (cooldown[3].energy + cooldown[4].energy + cooldown[5].energy) / 3;
  assert.ok(
    coolFirstHalf > coolSecondHalf,
    `peak-cooldown should descend (${coolFirstHalf} -> ${coolSecondHalf})`,
  );

  const smooth = orderSet(tracks, { arc: 'smooth' });
  assert.equal(smooth.length, tracks.length);
  assert.ok(scoreOrder(smooth, { arc: 'smooth' }) > 0);
});

test('scoreSeams reports transition assessments, rough seams, and outliers', () => {
  const ordered = orderSet(CLUSTER, { startUri: 'spotify:track:a1' });
  const analysis = scoreSeams(ordered);

  assert.equal(analysis.seams.length, ordered.length - 1);
  assert.ok(analysis.averageScore > 0);
  assert.deepEqual(analysis.roughIndices, [ordered.length - 1]);
  assert.deepEqual(analysis.outlierIndices, [ordered.length - 1]);
  assert.equal(analysis.seams.at(-1).level, 'clash');

  const empty = scoreSeams([]);
  assert.deepEqual(empty.seams, []);
  assert.deepEqual(empty.roughIndices, []);
});

test('no track is lost or duplicated and degenerate inputs do not throw', () => {
  const order = sequenceTracks(CLUSTER);
  assert.deepEqual(order.map((item) => item.uri).sort(), CLUSTER.map((item) => item.uri).sort());
  assert.deepEqual(sequenceTracks([]), []);
  assert.deepEqual(sequenceTracks(null), []);
  const single = [track('8A', 124, 'only')];
  assert.deepEqual(sequenceTracks(single), single);
  assert.equal(sequenceTracks(CLUSTER, { startUri: 'spotify:track:nope' }).length, CLUSTER.length);
});

test('exportM3U8, exportCSV, and exportRekordboxXML produce valid, properly escaped output', () => {
  const sample = [
    {
      uri: 'spotify:track:t1',
      title: 'Intro, "Live" & Extended',
      artist: 'DJ <Alpha>',
      key: 9,
      mode: 0,
      name: 'Am',
      camelot: '8A',
      tempo: 124,
      energy: 65,
      duration_ms: 312000,
    },
    {
      uri: 'spotify:track:t2',
      title: "Peak's Edge",
      artist: 'Beta',
      key: 1,
      mode: 0,
      name: 'C♯m',
      camelot: '12A',
      tempo: 128.5,
      energy: null,
    },
  ];

  // M3U8
  const m3u = exportM3U8(sample, { title: 'Friday\nSet' });
  const m3uLines = m3u.split('\n');
  assert.equal(m3uLines[0], '#EXTM3U');
  assert.equal(m3uLines[1], '#PLAYLIST:Friday Set');
  assert.ok(m3u.includes('# 8A · 124 BPM'));
  assert.ok(m3u.includes('#EXTINF:312,DJ <Alpha> - Intro, "Live" & Extended'));
  assert.ok(m3u.includes("#EXTINF:-1,Beta - Peak's Edge"));
  assert.ok(m3u.includes('spotify:track:t1'));

  // RFC-4180 CSV
  const csv = exportCSV(sample);
  const csvLines = csv.split('\n');
  assert.equal(csvLines[0], 'Position,Title,Artist,Key,Camelot,BPM,Energy,URI');
  assert.equal(
    csvLines[1],
    '1,"Intro, ""Live"" & Extended",DJ <Alpha>,Am,8A,124,65,spotify:track:t1',
  );
  assert.equal(csvLines[2], "2,Peak's Edge,Beta,C♯m,12A,129,,spotify:track:t2");

  // Rekordbox XML
  const xml = exportRekordboxXML(sample, { playlistName: 'Club & "Peak" <Set>' });
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<DJ_PLAYLISTS Version="1.0.0">'));
  assert.ok(xml.includes('<COLLECTION Entries="2">'));
  assert.ok(
    xml.includes(
      'TrackID="1" Name="Intro, &quot;Live&quot; &amp; Extended" Artist="DJ &lt;Alpha&gt;" AverageBpm="124.00" Tonality="Am"',
    ),
  );
  assert.ok(
    xml.includes('Name="Peak&apos;s Edge" Artist="Beta" AverageBpm="128.50" Tonality="C#m"'),
  );
  assert.ok(
    xml.includes(
      '<NODE Name="Club &amp; &quot;Peak&quot; &lt;Set&gt;" Type="1" KeyType="0" Entries="2">',
    ),
  );
  assert.ok(xml.includes('<TRACK Key="1"/>'));
  assert.ok(xml.includes('<TRACK Key="2"/>'));
});
