import test from 'node:test';
import assert from 'node:assert/strict';

import {
  orderSet,
  scoreOrder,
  scoreSeams,
  sequenceTracks,
  toCandidate,
} from '../src/setbuilder/sequencer.ts';
import {
  countLinked,
  exportCSV,
  exportM3U8,
  exportRekordboxXML,
  rekordboxLocation,
} from '../src/setbuilder/export.ts';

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
  assert.equal(csvLines[0], '\uFEFFPosition,Title,Artist,Key,Camelot,BPM,Energy,URI');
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

test('exports point at downloaded files, and never hand Rekordbox a Spotify URI', () => {
  const set = [
    { uri: 'spotify:track:aaa', id: 'aaa', title: 'One', artist: 'A', camelot: '8A', tempo: 124 },
    { uri: 'spotify:track:bbb', id: 'bbb', title: 'Two', artist: 'B', camelot: '9A', tempo: 126 },
  ];
  const locations = new Map([['aaa', '/Users/dj/Music/Diaton/A - One [1] & more.flac']]);

  assert.equal(countLinked(set, locations), 1);
  assert.equal(countLinked(set, undefined), 0);

  const xml = exportRekordboxXML(set, { locations });
  assert.ok(
    xml.includes(
      'Location="file://localhost/Users/dj/Music/Diaton/A%20-%20One%20%5B1%5D%20%26%20more.flac"',
    ),
  );
  assert.equal(xml.match(/Location=/g).length, 1, 'no Location for a track with no file');
  assert.ok(!xml.includes('spotify:track:'));
  // Still a complete collection and playlist: the second track keeps its name, key and BPM.
  assert.ok(xml.includes('Name="Two" Artist="B" AverageBpm="126.00" Tonality="Em"'));
  assert.ok(xml.includes('<TRACK Key="2"/>'));

  assert.equal(
    rekordboxLocation('C:\\Users\\dj\\Music\\a b.aiff'),
    'file://localhost/C:/Users/dj/Music/a%20b.aiff',
  );
  assert.equal(rekordboxLocation(''), '');

  // M3U8: the file where there is one, the Spotify URI where there is not.
  const lines = exportM3U8(set, { locations }).split('\n');
  assert.ok(lines.includes('/Users/dj/Music/Diaton/A - One [1] & more.flac'));
  assert.ok(!lines.includes('spotify:track:aaa'));
  assert.ok(lines.includes('spotify:track:bbb'));
});

test('CSV cells cannot run as formulas, and control characters never reach an export', () => {
  const hostile = [
    {
      uri: 'spotify:track:x1',
      title: '=HYPERLINK("http://evil.example","click")',
      artist: '+44',
      camelot: '8A',
      tempo: 124,
      energy: 70,
    },
    { uri: 'spotify:track:x2', title: '-1', artist: '@home', camelot: '9A', tempo: 126 },
    { uri: 'spotify:track:x3', title: 'Bad\u0000Tag\u0008\tTitle', artist: 'C', tempo: 120 },
  ];

  const rows = exportCSV(hostile).split('\n');
  assert.equal(
    rows[1],
    `1,"'=HYPERLINK(""http://evil.example"",""click"")",'+44,Am,8A,124,70,spotify:track:x1`,
  );
  assert.equal(rows[2], "2,'-1,'@home,Em,9A,126,,spotify:track:x2");
  // Numbers Diaton writes itself are left as numbers.
  assert.ok(rows[1].includes(',124,70,'));

  const xml = exportRekordboxXML(hostile);
  // eslint-disable-next-line no-control-regex
  assert.ok(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(xml), 'XML 1.0 forbids these');
  assert.ok(xml.includes('Name="Bad Tag Title"'));
  // eslint-disable-next-line no-control-regex
  assert.ok(!/[\u0000\u0008\t]/.test(exportM3U8(hostile)));
});

test('ordering has no size cliff: 120 tracks cost about what 121 do, and the result is deterministic', () => {
  // The search span used to be uncapped up to 120 tracks, which took over a second on the main
  // thread there and a tenth of that at 121. Work is counted, not timed, so a busy machine cannot
  // fail this: every pair score reads both tracks' `camelot` once.
  let reads = 0;
  const make = (n) => {
    let seed = 7;
    const next = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    return Array.from({ length: n }, (_, i) => {
      const code = `${1 + Math.floor(next() * 12)}${next() < 0.5 ? 'A' : 'B'}`;
      const item = track(null, 90 + Math.floor(next() * 60), `n${i}`, Math.floor(next() * 100));
      Object.defineProperty(item, 'camelot', {
        enumerable: true,
        get() {
          reads += 1;
          return code;
        },
      });
      return item;
    });
  };
  const counted = (tracks, arc) => {
    reads = 0;
    const order = orderSet(tracks, { arc });
    return { order, reads };
  };

  for (const arc of ['smooth', 'warmup-peak']) {
    const at120 = counted(make(120), arc);
    const at121 = counted(make(121), arc);
    // No pair is scored more than once per phase: at most n² reads to build the first order and
    // 2n² to improve it. Uncapped, 120 tracks took millions.
    assert.ok(at120.reads <= 3 * 120 * 120, `${arc}: ${at120.reads} reads at 120 tracks`);
    assert.ok(
      at120.reads < at121.reads * 1.5,
      `${arc}: ${at120.reads} reads at 120 tracks against ${at121.reads} at 121`,
    );

    // And the search itself is the same size either side of the old threshold. Best of three, one
    // against the other, so a slow or busy machine slows both; uncapped, 120 was ten times 121.
    const fastest = (n) => {
      let best = Infinity;
      for (let run = 0; run < 3; run += 1) {
        const tracks = make(n);
        const started = performance.now();
        orderSet(tracks, { arc });
        best = Math.min(best, performance.now() - started);
      }
      return best;
    };
    const ms121 = fastest(121);
    const ms120 = fastest(120);
    assert.ok(
      ms120 < ms121 * 4 + 5,
      `${arc}: 120 tracks took ${ms120.toFixed(1)} ms against ${ms121.toFixed(1)} ms for 121`,
    );

    assert.equal(new Set(at120.order.map((t) => t.uri)).size, 120);
    assert.deepEqual(
      orderSet(make(120), { arc }).map((t) => t.uri),
      at120.order.map((t) => t.uri),
    );
    // Still a real improvement on the list as given, not just a fast shuffle.
    assert.ok(scoreOrder(at120.order, { arc }) > scoreOrder(make(120), { arc }));
  }
});
