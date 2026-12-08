import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HARMONIC_STYLE_WEIGHTS,
  artistPenalty,
  estimateSetDurationMs,
  fixedSlots,
  orderSet,
  pairScore,
  primaryArtist,
  scoreOrder,
  scoreSeams,
  selectAndOrderSubset,
  sequenceTracks,
  toCandidate,
} from '../src/setbuilder/sequencer.ts';
import { suggestScore } from '../src/music/mixing.ts';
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
    valence: null,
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
  // The tempo is written to the one decimal it is stored with; a whole one stays whole (line 1).
  assert.equal(csvLines[2], "2,Peak's Edge,Beta,C♯m,12A,128.5,,spotify:track:t2");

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

// --- constraints, multi-start and artist separation ---------------------------

/** A reproducible mixed bag of tracks; `artists` bounds how many different artists it has. */
function randomSet(n, seedInit, { artists = Infinity } = {}) {
  let seed = seedInit;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: n }, (_, i) => {
    const code = `${1 + Math.floor(next() * 12)}${next() < 0.5 ? 'A' : 'B'}`;
    // One decimal place, as tempo is stored: nothing here may assume a whole number.
    const tempo = 90 + Math.floor(next() * 600) / 10;
    const item = track(code, tempo, `r${i}`, Math.floor(next() * 100));
    if (Number.isFinite(artists)) item.artist = `Artist ${Math.floor(next() * artists)}`;
    return item;
  });
}
const uris = (order) => order.map((item) => item.uri);
const ARCS = ['smooth', 'warmup-peak', 'peak-cooldown'];
const FIXTURES = [
  CLUSTER,
  randomSet(8, 3),
  randomSet(30, 11),
  randomSet(60, 5, { artists: 9 }),
  randomSet(120, 7),
  randomSet(200, 21),
];

test('with no constraints the order is exactly the unconstrained one', () => {
  for (const tracks of FIXTURES) {
    for (const arc of ARCS) {
      const plain = uris(orderSet(tracks, { arc }));
      for (const constraints of [
        undefined,
        null,
        {},
        { startUri: null, endUri: null, fixed: [] },
        // Pins and locks that name nothing in the list constrain nothing.
        {
          startUri: 'spotify:track:nope',
          endUri: 'spotify:track:gone',
          fixed: [{ uri: 'x', index: 2 }],
        },
      ]) {
        assert.deepEqual(uris(orderSet(tracks, { arc, constraints })), plain);
      }
    }
  }
  // The start given the old way and as a constraint are the same thing.
  assert.deepEqual(
    uris(orderSet(CLUSTER, { startUri: 'spotify:track:a3' })),
    uris(orderSet(CLUSTER, { constraints: { startUri: 'spotify:track:a3' } })),
  );
});

test('a pinned start and a pinned end are honoured under every arc', () => {
  for (const tracks of FIXTURES) {
    const startUri = tracks[Math.floor(tracks.length / 3)].uri;
    const endUri = tracks[tracks.length - 2].uri;
    for (const arc of ARCS) {
      const both = orderSet(tracks, { arc, constraints: { startUri, endUri } });
      assert.equal(both[0].uri, startUri, `${arc}: start`);
      assert.equal(both.at(-1).uri, endUri, `${arc}: end`);
      assert.deepEqual(uris(both).sort(), uris(tracks).sort(), 'nothing lost or doubled');

      const endOnly = orderSet(tracks, { arc, constraints: { endUri } });
      assert.equal(endOnly.at(-1).uri, endUri);
      assert.deepEqual(uris(endOnly).sort(), uris(tracks).sort());
    }
  }

  // The outlier that ordering buries at the end can be made to open the set, or to sit second.
  assert.equal(
    orderSet(CLUSTER, { constraints: { startUri: 'spotify:track:outlier' } })[0].id,
    'outlier',
  );
  // One track cannot be both: the start wins and the end is left free.
  const same = orderSet(CLUSTER, {
    constraints: { startUri: 'spotify:track:a2', endUri: 'spotify:track:a2' },
  });
  assert.equal(same[0].id, 'a2');
  assert.equal(same.length, CLUSTER.length);
});

test('locked tracks keep their positions and the rest is ordered around them', () => {
  for (const tracks of FIXTURES.filter((set) => set.length >= 8)) {
    const n = tracks.length;
    const fixed = [
      { uri: tracks[0].uri, index: 2 },
      { uri: tracks[1].uri, index: Math.floor(n / 2) },
      { uri: tracks[2].uri, index: n - 3 },
    ];
    for (const arc of ARCS) {
      const order = orderSet(tracks, { arc, constraints: { fixed } });
      for (const { uri, index } of fixed) assert.equal(order[index].uri, uri, `${arc} @${index}`);
      assert.deepEqual(uris(order).sort(), uris(tracks).sort());

      // Locks together with both pins.
      const startUri = tracks[5].uri;
      const endUri = tracks[6].uri;
      const pinned = orderSet(tracks, { arc, constraints: { startUri, endUri, fixed } });
      assert.equal(pinned[0].uri, startUri);
      assert.equal(pinned.at(-1).uri, endUri);
      for (const { uri, index } of fixed) assert.equal(pinned[index].uri, uri);

      // Deterministic, and the free tracks really are ordered: better than leaving them as given.
      assert.deepEqual(uris(orderSet(tracks, { arc, constraints: { fixed } })), uris(order));
      const slots = fixedSlots(tracks, { fixed });
      const rest = tracks.filter((item) => !slots.includes(item));
      const asGiven = slots.map((held) => held ?? rest.shift());
      assert.ok(scoreOrder(order, { arc }) >= scoreOrder(asGiven, { arc }) - 1e-9);
    }
  }

  // A track locked in the middle of a cluster it clashes with stays there all the same.
  const awkward = orderSet(CLUSTER, {
    constraints: { fixed: [{ uri: 'spotify:track:outlier', index: 2 }] },
  });
  assert.equal(awkward[2].id, 'outlier');

  // Everything locked: the order is the locks, whatever it scores.
  const frozen = CLUSTER.map((item, index) => ({
    uri: item.uri,
    index: CLUSTER.length - 1 - index,
  }));
  assert.deepEqual(
    uris(orderSet(CLUSTER, { constraints: { fixed: frozen } })),
    uris(CLUSTER).reverse(),
  );
});

test('fixedSlots resolves pins, clashing locks and positions past the end', () => {
  const [a, b, c, d, e] = CLUSTER;
  const at = (constraints) => fixedSlots(CLUSTER, constraints).map((item) => item?.id ?? null);

  assert.deepEqual(at({}), [null, null, null, null, null]);
  assert.deepEqual(at({ startUri: c.uri, endUri: a.uri }), ['a3', null, null, null, 'a1']);
  // Two locks on one position: the second takes the nearest free one, earlier first.
  assert.deepEqual(
    at({
      fixed: [
        { uri: a.uri, index: 2 },
        { uri: b.uri, index: 2 },
      ],
    }),
    [null, 'a2', 'a1', null, null],
  );
  // A lock past the end (the list shrank) comes to the last free position; a pin outranks a lock.
  assert.deepEqual(
    at({
      endUri: e.uri,
      fixed: [
        { uri: d.uri, index: 40 },
        { uri: e.uri, index: 0 },
      ],
    }),
    [null, null, null, 'a4', 'outlier'],
  );
  // The order locks are listed in does not matter.
  const locks = [
    { uri: a.uri, index: 4 },
    { uri: b.uri, index: 0 },
    { uri: c.uri, index: 4 },
  ];
  assert.deepEqual(at({ fixed: locks }), at({ fixed: locks.slice().reverse() }));
  assert.deepEqual(fixedSlots(null), []);
});

test('multi-start never scores worse than a single start, and stays deterministic', () => {
  let improved = 0;
  for (const tracks of FIXTURES) {
    for (const arc of ARCS) {
      const single = orderSet(tracks, { arc, starts: 1 });
      const multi = orderSet(tracks, { arc });
      const gain = scoreOrder(multi, { arc }) - scoreOrder(single, { arc });
      assert.ok(gain >= -1e-9, `${tracks.length} tracks, ${arc}: multi-start lost ${-gain}`);
      if (gain > 1e-9) improved += 1;

      assert.deepEqual(uris(orderSet(tracks, { arc })), uris(multi), 'same input, same order');
      assert.deepEqual(uris(multi).sort(), uris(tracks).sort());
      // More starts can only help further.
      assert.ok(
        scoreOrder(orderSet(tracks, { arc, starts: 3 }), { arc }) >=
          scoreOrder(single, { arc }) - 1e-9,
      );
    }
  }
  assert.ok(improved > 0, 'on these fixtures extra starts find at least one better order');

  // A pinned start leaves nothing to choose, so the number of starts changes nothing.
  const startUri = FIXTURES[3][4].uri;
  assert.deepEqual(
    uris(orderSet(FIXTURES[3], { constraints: { startUri } })),
    uris(orderSet(FIXTURES[3], { constraints: { startUri }, starts: 1 })),
  );
});

test('ordering stays within budget with several starts: 500 tracks, every pair scored at most once', () => {
  // Counted, not timed, like the size-cliff test: a pair score reads each track's key at most
  // once per run now, however many starts are tried.
  let reads = 0;
  const tracks = randomSet(500, 13).map((item) => {
    const code = item.camelot;
    Object.defineProperty(item, 'camelot', {
      enumerable: true,
      get() {
        reads += 1;
        return code;
      },
    });
    return item;
  });
  for (const arc of ARCS) {
    reads = 0;
    const started = performance.now();
    const order = orderSet(tracks, { arc });
    const elapsed = performance.now() - started;
    assert.equal(new Set(uris(order)).size, 500);
    assert.ok(reads <= 500, `${arc}: ${reads} key reads for 500 tracks`);
    // Generous: about a tenth of this on a quiet machine.
    assert.ok(elapsed < 1500, `${arc}: 500 tracks took ${elapsed.toFixed(0)} ms`);
  }
});

test('the same primary artist back to back is penalised, not banned', () => {
  assert.equal(primaryArtist({ artist: 'Bicep, Hammer' }), 'bicep');
  assert.equal(primaryArtist({ artist: '  BICEP ' }), 'bicep');
  assert.equal(primaryArtist({ artist: '' }), '');
  assert.equal(primaryArtist({}), '');
  assert.equal(primaryArtist(null), '');

  const one = { camelot: '8A', tempo: 124, energy: 50, artist: 'Bicep' };
  const guest = { camelot: '8A', tempo: 124, energy: 50, artist: 'Bicep, Hammer' };
  const featured = { camelot: '8A', tempo: 124, energy: 50, artist: 'Hammer, Bicep' };
  const other = { camelot: '8A', tempo: 124, energy: 50, artist: 'Overmono' };
  assert.ok(artistPenalty(one, guest) > 0, 'the first name is what is compared');
  assert.equal(artistPenalty(one, featured), 0);
  assert.equal(artistPenalty(one, other), 0);
  // Tracks with no artist at all are not "the same artist".
  assert.equal(artistPenalty({ artist: '' }, { artist: '' }), 0);
  assert.equal(pairScore(one, other), suggestScore(one, other));
  assert.equal(pairScore(one, guest), suggestScore(one, guest) - artistPenalty(one, guest));
  // Small enough that a key clash is still worse than a repeat.
  assert.ok(pairScore(one, guest) > pairScore(one, { ...other, camelot: '2A' }));

  // Two artists, four identical tracks each: on the mix alone any order ties, so the penalty
  // decides, and the set alternates.
  const pair = (name, artist) => ({ ...track('8A', 124, name), artist });
  const twoArtists = [
    pair('a1', 'A'),
    pair('a2', 'A'),
    pair('a3', 'A'),
    pair('a4', 'A'),
    pair('b1', 'B'),
    pair('b2', 'B'),
    pair('b3', 'B'),
    pair('b4', 'B'),
  ];
  for (const arc of ARCS) {
    const order = orderSet(twoArtists, { arc });
    for (let i = 1; i < order.length; i += 1) {
      assert.notEqual(order[i].artist, order[i - 1].artist, `${arc}: repeat at ${i}`);
    }
    assert.ok(scoreOrder(order, { arc }) > scoreOrder(twoArtists, { arc }));
  }

  // A set by one artist still orders, by key and tempo as before: every seam carries the same
  // penalty, so it changes nothing about which order is best.
  const soloSet = CLUSTER.map((item) => ({ ...item, artist: 'Only One' }));
  const solo = orderSet(soloSet, { startUri: 'spotify:track:a1' });
  assert.deepEqual(uris(solo), uris(orderSet(CLUSTER, { startUri: 'spotify:track:a1' })));
  assert.equal(solo.at(-1).id, 'outlier');

  // Better a slightly weaker key move to another artist than the same artist again.
  const chain = orderSet(
    [
      { ...track('8A', 124, 'x1'), artist: 'A' },
      { ...track('8A', 124, 'x2'), artist: 'A' },
      { ...track('9A', 124, 'y1'), artist: 'B' },
    ],
    { startUri: 'spotify:track:x1' },
  );
  assert.deepEqual(
    chain.map((item) => item.id),
    ['x1', 'y1', 'x2'],
  );
});

// --- Phase 3: new arcs, harmonic styles, windowed spacing, mood, subsets ------

test('toCandidate preserves finite valence and HARMONIC_STYLE_WEIGHTS exports exact presets', () => {
  const withValence = toCandidate(
    { uri: 'spotify:track:v1', id: 'v1', title: 'Bright', artist: 'DJ' },
    { key: 9, mode: 0, tempo: 126, energy: 80, valence: 64, time_signature: 4 },
  );
  assert.equal(withValence.valence, 64);

  const badValence = toCandidate(
    { uri: 'spotify:track:v2', id: 'v2', title: 'NoVal', artist: 'DJ' },
    { key: 9, mode: 0, tempo: 126, energy: 80, valence: NaN },
  );
  assert.equal(badValence.valence, null);

  assert.deepEqual(HARMONIC_STYLE_WEIGHTS, {
    classic: { key: 0.6, tempo: 0.25, energy: 0.15 },
    dynamic: { key: 0.5, tempo: 0.3, energy: 0.2 },
    'tempo-first': { key: 0.2, tempo: 0.6, energy: 0.2 },
  });
});

test('new arcs (wave, staircase, tempo-ramp) shape energy and BPM trajectories deterministically', () => {
  // 20 tracks spanning low to high energy & BPM in compatible keys so arc shapes are unambiguous.
  const ladder = Array.from({ length: 20 }, (_, i) =>
    track(i % 2 === 0 ? '8A' : '9A', 118 + i * 1.2, `l${i}`, Math.round(10 + (i / 19) * 85), {
      valence: Math.round(15 + (i / 19) * 75),
    }),
  );
  const meanEnergy = (slice) => slice.reduce((sum, t) => sum + t.energy, 0) / slice.length;

  // Wave: early first peak > mid-set valley, main peak in final quarter > valley and > opener.
  const wave = orderSet(ladder, { arc: 'wave' });
  assert.deepEqual(uris(orderSet(ladder, { arc: 'wave' })), uris(wave), 'wave deterministic');
  const firstPeak = meanEnergy(wave.slice(6, 9));
  const valley = meanEnergy(wave.slice(10, 13));
  const mainPeak = meanEnergy(wave.slice(15, 18));
  assert.ok(firstPeak > valley, `wave first peak (${firstPeak}) should exceed valley (${valley})`);
  assert.ok(mainPeak > valley, `wave main peak (${mainPeak}) should exceed valley (${valley})`);
  assert.ok(
    mainPeak > wave[0].energy,
    `wave main peak (${mainPeak}) should exceed opener (${wave[0].energy})`,
  );

  // Staircase: four ascending plateaus across equal quarters.
  const stair = orderSet(ladder, { arc: 'staircase' });
  assert.deepEqual(
    uris(orderSet(ladder, { arc: 'staircase' })),
    uris(stair),
    'staircase deterministic',
  );
  const q1 = meanEnergy(stair.slice(0, 5));
  const q2 = meanEnergy(stair.slice(5, 10));
  const q3 = meanEnergy(stair.slice(10, 15));
  const q4 = meanEnergy(stair.slice(15, 20));
  assert.ok(
    q1 < q2 && q2 < q3 && q3 < q4,
    `staircase quarters should ascend: ${q1}, ${q2}, ${q3}, ${q4}`,
  );

  // Tempo ramp: monotonic upward BPM drift and 1% backward tolerance.
  const scrambledBpm = [
    track('8A', 136, 'b1', 40),
    track('8A', 120, 'b2', 90),
    track('8A', 132, 'b3', 30),
    track('8A', 124, 'b4', 80),
    track('8A', 128, 'b5', 50),
    track('8A', 140, 'b6', 20),
  ];
  const ramp = orderSet(scrambledBpm, { arc: 'tempo-ramp' });
  assert.deepEqual(uris(orderSet(scrambledBpm, { arc: 'tempo-ramp' })), uris(ramp));
  assert.ok(ramp[0].tempo <= ramp.at(-1).tempo, 'tempo-ramp should climb from low to high BPM');
  for (let i = 1; i < ramp.length; i += 1) {
    assert.ok(
      ramp[i].tempo >= ramp[i - 1].tempo * 0.99,
      `tempo-ramp seam ${i}: ${ramp[i - 1].tempo} -> ${ramp[i].tempo}`,
    );
  }

  // Exact 1% backward tolerance check on scoreOrder:
  // 100 -> 99.2 is within 1% (>= 99.0), 100 -> 95.0 exceeds 1% and incurs the 0.15 seam deduction.
  const slightDip = scoreOrder([track('8A', 100, 's1', 50), track('8A', 99.2, 's2', 50)], {
    arc: 'tempo-ramp',
  });
  const steepDip = scoreOrder([track('8A', 100, 's1', 50), track('8A', 95.0, 's2', 50)], {
    arc: 'tempo-ramp',
  });
  assert.ok(
    slightDip - steepDip > 0.08,
    `steep BPM drop should be penalized (${slightDip} vs ${steepDip})`,
  );
});

test('harmonicStyle presets change transition priorities cleanly', () => {
  // From 8A @ 124 BPM:
  // - `keyMatch`: same key (8A) but +9% BPM (135.2)
  // - `tempoMatch`: tritone key (2A) but exact 124 BPM
  const opener = track('8A', 124, 'open', 50);
  const keyMatch = track('8A', 135.2, 'keyMatch', 50);
  const tempoMatch = track('2A', 124, 'tempoMatch', 50);

  const classicOrder = orderSet([opener, keyMatch, tempoMatch], {
    startUri: opener.uri,
    harmonicStyle: 'classic',
  });
  const tempoFirstOrder = orderSet([opener, keyMatch, tempoMatch], {
    startUri: opener.uri,
    harmonicStyle: 'tempo-first',
  });
  assert.equal(classicOrder[1].id, 'keyMatch', 'classic prefers key continuity over tempo');
  assert.equal(tempoFirstOrder[1].id, 'tempoMatch', 'tempo-first prefers tight BPM over key');

  // Dynamic style lifts +2 / +7 / directional mood switch on upward slopes compared to classic.
  const buildPair = [track('8A', 124, 'd1', 40), track('11B', 124, 'd2', 60)];
  const classicScore = scoreOrder(buildPair, { arc: 'warmup-peak', harmonicStyle: 'classic' });
  const dynamicScore = scoreOrder(buildPair, { arc: 'warmup-peak', harmonicStyle: 'dynamic' });
  assert.ok(
    dynamicScore > classicScore,
    `dynamic (${dynamicScore}) should boost directional mood switch over classic (${classicScore})`,
  );
});

test('pin and lock invariance holds across all 6 arcs including wave, staircase, and tempo-ramp', () => {
  const allArcs = ['smooth', 'warmup-peak', 'peak-cooldown', 'wave', 'staircase', 'tempo-ramp'];
  const pool = randomSet(24, 42, { artists: 6 });
  const startUri = pool[3].uri;
  const endUri = pool[19].uri;
  const fixed = [
    { uri: pool[7].uri, index: 5 },
    { uri: pool[12].uri, index: 14 },
  ];

  for (const arc of allArcs) {
    const ordered = orderSet(pool, {
      arc,
      artistWindow: 4,
      constraints: { startUri, endUri, fixed },
    });
    assert.equal(ordered[0].uri, startUri, `${arc}: start pin`);
    assert.equal(ordered.at(-1).uri, endUri, `${arc}: end pin`);
    assert.equal(ordered[5].uri, pool[7].uri, `${arc}: lock @5`);
    assert.equal(ordered[14].uri, pool[12].uri, `${arc}: lock @14`);
    assert.deepEqual(uris(ordered).sort(), uris(pool).sort(), `${arc}: permutation`);
  }
});

test('optimize() is strictly monotonic under W = 4 artist spacing and adapts W_a on 7x/5x fixtures', () => {
  const allArcs = ['smooth', 'warmup-peak', 'peak-cooldown', 'wave', 'staircase', 'tempo-ramp'];

  // 50-track Bawkaro-like fixture: 7 tracks by Artist A, 5 by Artist B, 38 unique artists.
  const bawkaro = Array.from({ length: 50 }, (_, i) => {
    const artist = i < 7 ? 'Thomas Schumacher' : i < 12 ? 'A.D.H.S.' : `Artist ${i}`;
    return {
      ...track(i % 2 === 0 ? '8A' : '9A', 132 + (i % 5), `bk${i}`, 60 + (i % 35), {
        valence: 30 + (i % 50),
      }),
      artist,
    };
  });

  for (const arc of allArcs) {
    const opts = { arc, artistWindow: 4 };
    const single = orderSet(bawkaro, { ...opts, starts: 1 });
    const multi = orderSet(bawkaro, opts);
    assert.ok(
      scoreOrder(single, opts) >= scoreOrder(bawkaro, opts) - 1e-12,
      `${arc} W=4: single start should not degrade input`,
    );
    assert.ok(
      scoreOrder(multi, opts) >= scoreOrder(single, opts) - 1e-12,
      `${arc} W=4: multi-start should match or beat single start`,
    );
  }

  // Under W = 4 on the 50-track fixture, W_a = min(4, floor(50/7)-1) = 4, so repeated artists
  // should be spread well beyond back-to-back.
  const spreadOrder = orderSet(bawkaro, { arc: 'smooth', artistWindow: 4 });
  const tsPositions = spreadOrder
    .map((t, idx) => (t.artist === 'Thomas Schumacher' ? idx : -1))
    .filter((idx) => idx >= 0);
  let minGap = Infinity;
  for (let i = 1; i < tsPositions.length; i += 1) {
    minGap = Math.min(minGap, tsPositions[i] - tsPositions[i - 1]);
  }
  assert.ok(minGap >= 3, `expected Thomas Schumacher tracks spread with gap >= 3, got ${minGap}`);

  // Dense 14-track fixture with 7x Artist A: W_a = min(4, floor(14/7) - 1) = 1.
  // Alternating A, B, A, B... has distance 2 between A's, so it must incur zero penalty under W=4!
  const dense = Array.from({ length: 14 }, (_, i) => ({
    ...track('8A', 128, `dn${i}`, 50),
    artist: i % 2 === 0 ? 'Heavy Artist' : `Other ${i}`,
  }));
  const scoreW4 = scoreOrder(dense, { arc: 'smooth', artistWindow: 4 });
  const scoreW0 = scoreOrder(dense, { arc: 'smooth', artistWindow: 0 });
  assert.ok(
    Math.abs(scoreW4 - scoreW0) < 1e-12,
    `adaptive W_a=1 should not penalize alternating 7/14 fixture (${scoreW4} vs ${scoreW0})`,
  );
});

test('Mood Journey disables below 50% valence coverage and steers dark/bright journeys at >= 50%', () => {
  // 4 of 10 tracks (40% < 50%) have valence: moodDirection must be ignored.
  const sparseValence = Array.from({ length: 10 }, (_, i) =>
    track('8A', 124, `sv${i}`, 50, { valence: i < 4 ? i * 30 : null }),
  );
  assert.equal(
    scoreOrder(sparseValence, { arc: 'smooth', moodDirection: 'dark-to-bright' }),
    scoreOrder(sparseValence, { arc: 'smooth', moodDirection: 'off' }),
  );
  assert.deepEqual(
    uris(orderSet(sparseValence, { arc: 'smooth', moodDirection: 'dark-to-bright' })),
    uris(orderSet(sparseValence, { arc: 'smooth', moodDirection: 'off' })),
  );

  // 8 of 10 tracks (80% >= 50%) have valence: dark-to-bright ascends, bright-to-dark descends.
  const richValence = Array.from({ length: 10 }, (_, i) =>
    track('8A', 124, `rv${i}`, 50, { valence: i < 8 ? 10 + i * 12 : null }),
  );
  const darkToBright = orderSet(richValence, { arc: 'smooth', moodDirection: 'dark-to-bright' });
  const brightToDark = orderSet(richValence, { arc: 'smooth', moodDirection: 'bright-to-dark' });

  const avgValence = (list) => {
    const vals = list.map((t) => t.valence).filter((v) => v !== null);
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };
  assert.ok(
    avgValence(darkToBright.slice(5)) > avgValence(darkToBright.slice(0, 5)),
    'dark-to-bright should place brighter tracks in the second half',
  );
  assert.ok(
    avgValence(brightToDark.slice(0, 5)) > avgValence(brightToDark.slice(5)),
    'bright-to-dark should place brighter tracks in the first half',
  );
});

test('estimateSetDurationMs and selectAndOrderSubset handle timed subsets, proportional locks, and over-budget floor', () => {
  // Overlap subtraction: >=300s -> -30s, >=210s -> -20s, <210s -> -10s, floor 90s, fallback 210s->190s.
  assert.equal(
    estimateSetDurationMs([
      { duration_ms: 360_000 }, // 330_000
      { duration_ms: 240_000 }, // 220_000
      { duration_ms: 150_000 }, // 140_000
      { duration_ms: 60_000 }, // 90_000 floor
      {}, // 210_000 fallback - 20_000 = 190_000
    ]),
    330_000 + 220_000 + 140_000 + 90_000 + 190_000,
  );

  // 30-track crate (~95 minutes effective) -> extract 30m subset with start pin, end pin, and interior lock.
  const crate30 = Array.from({ length: 30 }, (_, i) =>
    track(i % 2 === 0 ? '8A' : '9A', 124 + (i % 4), `sub${i}`, 30 + (i % 60), {
      duration_ms: 210_000, // 190_000 effective each (~3.17m)
    }),
  );
  const startUri = crate30[2].uri;
  const endUri = crate30[27].uri;
  const lockedMid = crate30[15].uri;

  const res = selectAndOrderSubset(crate30, {
    targetMinutes: 30,
    arc: 'wave',
    artistWindow: 1,
    constraints: {
      startUri,
      endUri,
      fixed: [{ uri: lockedMid, index: 15 }],
    },
  });

  assert.equal(res.overBudgetFloor, false);
  assert.equal(res.order.length + res.excluded.length, crate30.length);
  assert.equal(new Set([...uris(res.order), ...uris(res.excluded)]).size, crate30.length);
  assert.equal(res.order[0].uri, startUri, 'start pin stays at slot 0');
  assert.equal(res.order.at(-1).uri, endUri, 'end pin stays at slot K - 1');

  const k = res.order.length;
  const expectedLockSlot = 1 + Math.round((15 / (crate30.length - 1)) * Math.max(0, k - 3));
  assert.equal(
    res.order[expectedLockSlot].uri,
    lockedMid,
    `interior lock should scale proportionally to slot ${expectedLockSlot}`,
  );

  const estMs = estimateSetDurationMs(res.order);
  assert.ok(
    Math.abs(estMs - 30 * 60_000) <= 210_000,
    `30m subset runtime ${(estMs / 60_000).toFixed(1)}m should land near 30m`,
  );

  // Deterministic across repeated runs.
  const res2 = selectAndOrderSubset(crate30, {
    targetMinutes: 30,
    arc: 'wave',
    artistWindow: 1,
    constraints: { startUri, endUri, fixed: [{ uri: lockedMid, index: 15 }] },
  });
  assert.deepEqual(uris(res2.order), uris(res.order));

  // Over-budget floor: 4 held tracks of 5.5m effective each (~22m) targeting 15m -> keep all 4 held.
  const longTracks = Array.from(
    { length: 10 },
    (_, i) => track('8A', 126, `lg${i}`, 50, { duration_ms: 360_000 }), // 330_000 effective (5.5m)
  );
  const floorRes = selectAndOrderSubset(longTracks, {
    targetMinutes: 15,
    constraints: {
      startUri: longTracks[0].uri,
      endUri: longTracks[9].uri,
      fixed: [
        { uri: longTracks[3].uri, index: 3 },
        { uri: longTracks[6].uri, index: 6 },
      ],
    },
  });
  assert.equal(floorRes.overBudgetFloor, true);
  assert.equal(floorRes.order.length, 4);
  assert.equal(floorRes.excluded.length, 6);
  assert.equal(floorRes.order[0].uri, longTracks[0].uri);
  assert.equal(floorRes.order[3].uri, longTracks[9].uri);
});

test('MEMO_TABLE_MAX_TRACKS = 2048 sparse Map fallback handles N = 2049 cleanly', () => {
  const big = randomSet(2049, 99, { artists: 500 });
  const ordered = orderSet(big, { arc: 'smooth', starts: 1 });
  assert.equal(ordered.length, 2049);
  assert.equal(new Set(uris(ordered)).size, 2049);
});

test('N = 500 completes under 300 ms across smooth, wave, and tempo-ramp with W = 4', () => {
  const tracks500 = randomSet(500, 13, { artists: 40 });
  for (const arc of ['smooth', 'wave', 'tempo-ramp']) {
    const started = performance.now();
    const ordered = orderSet(tracks500, { arc, artistWindow: 4 });
    const elapsed = performance.now() - started;
    assert.equal(ordered.length, 500);
    assert.equal(new Set(uris(ordered)).size, 500);
    assert.ok(
      elapsed < 300,
      `${arc} W=4 for N=500 took ${elapsed.toFixed(1)} ms (budget < 300 ms)`,
    );
  }
});
