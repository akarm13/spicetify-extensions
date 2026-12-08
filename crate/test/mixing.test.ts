import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assessTransition,
  describeMove,
  effectiveTempoRatio,
  energyScore,
  harmonicBiasBonus,
  mixScore,
  mixableSet,
  mixesWith,
  pitchPercent,
  prepareTrack,
  scoreComponents,
  scorePrepared,
  suggestScore,
  transitionWord,
} from '../src/music/mixing.ts';

test('mixable set is the wheel neighbourhood, in try order, with unified normalization', () => {
  assert.deepEqual(mixableSet('12B'), ['12B', '11B', '1B', '12A', '2B']);
  assert.deepEqual(mixableSet('1A'), ['1A', '12A', '2A', '1B', '3A']);
  assert.deepEqual(mixableSet(' 08a '), mixableSet('8A'));
  assert.deepEqual(mixableSet('nope'), []);
});

test('mixesWith accepts the set and rejects the rest consistently across normalization', () => {
  for (const code of mixableSet('8A')) assert.equal(mixesWith('8A', code), true, code);
  assert.equal(mixesWith('08A', '8A'), true);
  assert.equal(mixesWith(' 8a ', '09A'), true);
  assert.equal(mixesWith('8A', '3B'), false);
  assert.equal(mixesWith('8A', null), false);
  assert.equal(mixesWith(null, '8A'), false);
});

test('mixScore orders DJ harmonic moves cleanly', () => {
  const same = mixScore('12B', '12B');
  const relative = mixScore('12B', '12A');
  const adjacent = mixScore('12B', '11B');
  const energy = mixScore('12B', '2B');
  const preferredDiagBA = mixScore('12B', '1A');
  const preferredDiagAB = mixScore('1A', '12B');
  const moodSwitch = mixScore('8A', '11B');
  const reverseDiagBA = mixScore('12B', '11A');
  const reverseDiagAB = mixScore('11A', '12B');
  const semitone = mixScore('8A', '3A');
  const tritone = mixScore('12B', '6A');

  assert.equal(same, 1);
  assert.equal(preferredDiagBA, 0.65);
  assert.equal(preferredDiagAB, 0.65);
  assert.equal(reverseDiagBA, 0.48);
  assert.equal(reverseDiagAB, 0.48);
  assert.ok(same > relative && relative > adjacent && adjacent > energy);
  assert.ok(energy > preferredDiagBA && preferredDiagBA > moodSwitch);
  assert.ok(moodSwitch > reverseDiagBA && reverseDiagBA > semitone);
  assert.ok(semitone > tritone);
  assert.equal(mixScore('08A', '8A'), 1);
});

test('unknown keys never score', () => {
  assert.equal(mixScore(null, '8A'), 0);
  assert.equal(mixScore('8A', undefined), 0);
  assert.equal(mixScore('13A', '8A'), 0);
});

test('effectiveTempoRatio and pitchPercent handle 1x, 0.5x, and 2x tempos', () => {
  assert.equal(effectiveTempoRatio(128, 128), 1);
  assert.equal(pitchPercent(128, 128), 0);

  // Half-time and double-time match at 0% pitch.
  assert.equal(effectiveTempoRatio(128, 64), 1);
  assert.equal(pitchPercent(128, 64), 0);
  assert.equal(effectiveTempoRatio(64, 128), 1);
  assert.equal(pitchPercent(64, 128), 0);
  assert.equal(pitchPercent(174, 87), 0);

  // Signed percentage shifts.
  assert.ok(Math.abs(effectiveTempoRatio(120, 126) - 1.05) < 1e-9);
  assert.ok(Math.abs(pitchPercent(120, 126) - 5) < 1e-9);
  assert.ok(Math.abs(pitchPercent(120, 114) - -5) < 1e-9);

  // Half-time + small pitch offset (67 * 2 = 134 vs 128 -> +4.6875%).
  assert.ok(Math.abs(pitchPercent(128, 67) - ((134 - 128) / 128) * 100) < 1e-9);

  // Invalid inputs return null.
  for (const [a, b] of [
    [0, 128],
    [128, 0],
    [-120, 120],
    [null, 128],
    [128, undefined],
    [NaN, 128],
  ]) {
    assert.equal(effectiveTempoRatio(a, b), null, `ratio(${a}, ${b})`);
    assert.equal(pitchPercent(a, b), null, `pitch(${a}, ${b})`);
  }
});

test('suggestScore uses percentage pitch window, half/double-time, bias, and time signature', () => {
  const from = { camelot: '12B', tempo: 128, energy: 50 };
  const perfect = suggestScore(from, { camelot: '12B', tempo: 128, energy: 50 });
  const halfTime = suggestScore(from, { camelot: '12B', tempo: 64, energy: 50 });
  const wrongKey = suggestScore(from, { camelot: '6A', tempo: 128, energy: 50 });
  const wrongTempo = suggestScore(from, { camelot: '12B', tempo: 160, energy: 50 });

  assert.ok(perfect > 0.99, `perfect pair should score ~1, got ${perfect}`);
  assert.ok(halfTime > 0.98, `64 <-> 128 same-key should score near 1, got ${halfTime}`);
  assert.ok(halfTime > wrongTempo);
  assert.ok(perfect > wrongTempo && wrongTempo > wrongKey);

  // Percentage pitch window scales with tempo: +10 BPM at 70 BPM (+14.3%) is way outside ±6..10%,
  // whereas +10 BPM at 174 BPM (+5.75%) is still within the ±6% window.
  const slowJump = suggestScore(
    { camelot: '8A', tempo: 70, energy: 50 },
    { camelot: '8A', tempo: 80, energy: 50 },
  );
  const fastJump = suggestScore(
    { camelot: '8A', tempo: 174, energy: 50 },
    { camelot: '8A', tempo: 184, energy: 50 },
  );
  assert.ok(fastJump > slowJump + 0.08, `174->184 (${fastJump}) should beat 70->80 (${slowJump})`);

  // Graceful falloff between 6% and 10%, floored at 0 beyond 10%.
  const at5pct = suggestScore(
    { camelot: '8A', tempo: 100, energy: 50 },
    { camelot: '8A', tempo: 105, energy: 50 },
  );
  const at8pct = suggestScore(
    { camelot: '8A', tempo: 100, energy: 50 },
    { camelot: '8A', tempo: 108, energy: 50 },
  );
  const at12pct = suggestScore(
    { camelot: '8A', tempo: 100, energy: 50 },
    { camelot: '8A', tempo: 112, energy: 50 },
  );
  assert.ok(at5pct > at8pct && at8pct > at12pct);

  // Energy direction bias ('build' vs 'cooldown').
  const base = { camelot: '8A', tempo: 124, energy: 50 };
  const hotter = { camelot: '9A', tempo: 124, energy: 65 };
  const cooler = { camelot: '7A', tempo: 124, energy: 35 };
  assert.ok(
    suggestScore(base, hotter, { bias: 'build' }) > suggestScore(base, cooler, { bias: 'build' }),
  );
  assert.ok(
    suggestScore(base, cooler, { bias: 'cooldown' }) >
      suggestScore(base, hotter, { bias: 'cooldown' }),
  );

  // Time signature mismatch applies a light penalty when both are finite.
  const matchedMeter = suggestScore(
    { camelot: '8A', tempo: 124, energy: 50, time_signature: 4 },
    { camelot: '8A', tempo: 124, energy: 50, time_signature: 4 },
  );
  const mismatchedMeter = suggestScore(
    { camelot: '8A', tempo: 124, energy: 50, time_signature: 4 },
    { camelot: '8A', tempo: 124, energy: 50, time_signature: 3 },
  );
  assert.ok(matchedMeter > mismatchedMeter);

  // Missing data must not be treated as a perfect match.
  assert.ok(Math.abs(suggestScore({}, {}) - (0.5 * 0.25 + 0.5 * 0.15)) < 1e-9);
});

test('describeMove returns clean DJ vocabulary and signed steps', () => {
  assert.equal(describeMove('12B', '12B'), 'same key');
  assert.equal(describeMove('12B', '12A'), 'relative');
  assert.equal(describeMove('12B', '1B'), '+1');
  assert.equal(describeMove('12B', '11B'), '−1');
  assert.equal(describeMove('12B', '2B'), '+2 energy');
  assert.equal(describeMove('8A', '6A'), '−2 energy');
  assert.equal(describeMove('8A', '9B'), 'diagonal +1');
  assert.equal(describeMove('8A', '7B'), 'diagonal −1');
  assert.equal(describeMove('8A', '11B'), 'mood switch');
  assert.equal(describeMove('8B', '5A'), 'mood switch');
  assert.equal(describeMove('8A', '3A'), 'semitone boost (+7)');
  assert.equal(describeMove('8A', '5A'), '−3 steps');
  assert.equal(describeMove('8A', '10B'), 'diagonal +2');
  assert.equal(describeMove('8A', '6B'), 'diagonal −2');
  assert.equal(describeMove('8A', null), 'unknown key');

  // Never emit unsigned large numbers like "10 steps" or "11 steps".
  for (let i = 1; i <= 12; i += 1) {
    for (let j = 1; j <= 12; j += 1) {
      for (const la of ['A', 'B']) {
        for (const lb of ['A', 'B']) {
          const text = describeMove(`${i}${la}`, `${j}${lb}`);
          assert.doesNotMatch(text, /\b(?:10|11)\s+steps\b/);
        }
      }
    }
  }
});

test('assessTransition classifies great, ok, clash, and unknown transitions', () => {
  const great = assessTransition(
    { camelot: '8A', tempo: 124, energy: 60 },
    { camelot: '9A', tempo: 126, energy: 65 },
  );
  assert.equal(great.level, 'great');
  assert.equal(great.move, '+1');
  assert.equal(great.tempoFactor, 1);
  assert.ok(great.summary.includes('+1'));

  // Half-time 64 <-> 128 is great and tags the 2x / ½x factor.
  const half = assessTransition(
    { key: 9, mode: 0, tempo: 128 }, // 8A
    { key: 9, mode: 0, tempo: 64 }, // 8A
  );
  assert.equal(half.level, 'great');
  assert.equal(half.pitchPct, 0);
  assert.equal(half.tempoFactor, 2);
  assert.ok(half.summary.includes('(double-time)'));

  // Diagonal ±1 is ok.
  const ok = assessTransition({ camelot: '8A', tempo: 124 }, { camelot: '7B', tempo: 124 });
  assert.equal(ok.level, 'ok');
  assert.equal(ok.move, 'diagonal −1');

  // Tritone or large BPM jump is clash.
  assert.equal(
    assessTransition({ camelot: '8A', tempo: 124 }, { camelot: '2A', tempo: 124 }).level,
    'clash',
  );
  assert.equal(
    assessTransition({ camelot: '8A', tempo: 100 }, { camelot: '8A', tempo: 120 }).level,
    'clash',
  );

  // The reason names what clashed: the key before the tempo, and either before the meter, which
  // is the least reliable of the three.
  assert.equal(
    assessTransition({ camelot: '8A', tempo: 124 }, { camelot: '2A', tempo: 124 }).reason,
    'key',
  );
  assert.equal(
    assessTransition({ camelot: '8A', tempo: 100 }, { camelot: '8A', tempo: 120 }).reason,
    'tempo',
  );
  assert.equal(
    assessTransition(
      { camelot: '8A', tempo: 147, time_signature: 3 },
      { camelot: '5B', tempo: 90, time_signature: 4 },
    ).reason,
    'key',
  );
  assert.equal(
    assessTransition({ camelot: '8A', tempo: 124 }, { camelot: '8A', tempo: 124 }).reason,
    null,
  );

  // Missing key is unknown.
  assert.equal(
    assessTransition({ camelot: null, tempo: 124 }, { camelot: '8A', tempo: 124 }).level,
    'unknown',
  );
});

test('the verdict and the filter share one definition of what mixes', () => {
  // 10A → 8A is a −2 drop: the 10A filter dims it, so Next Up must not call it a good mix.
  assert.equal(mixesWith('10A', '8A'), false);
  const drop = assessTransition({ camelot: '10A', tempo: 124 }, { camelot: '8A', tempo: 124 });
  assert.equal(drop.move, '−2 energy');
  assert.equal(drop.level, 'ok');
  assert.equal(transitionWord(drop), 'workable');

  // The ranking score is untouched: −2 still ranks level with +2.
  assert.equal(mixScore('10A', '8A'), 0.7);
  assert.equal(mixScore('10A', '8A'), mixScore('10A', '12A'));

  // Across the whole wheel, at matched tempo, "good mix" is exactly what the filter keeps.
  const codes = [];
  for (let n = 1; n <= 12; n += 1) codes.push(`${n}A`, `${n}B`);
  for (const from of codes) {
    for (const to of codes) {
      const { level } = assessTransition(
        { camelot: from, tempo: 124 },
        { camelot: to, tempo: 124 },
      );
      assert.equal(level === 'great', mixesWith(from, to), `${from} → ${to}`);
    }
  }
});

test('a different time signature alone holds a transition at workable and asks for a check', () => {
  const four = (extra) => ({ camelot: '8A', tempo: 124, time_signature: 4, ...extra });

  // A perfect key and tempo match with a different meter used to be a clash. Spotify reports 3 or
  // 5 for plenty of 4/4 tracks, so on its own it now caps the level at workable.
  for (const signature of [3, 5]) {
    const alone = assessTransition(four(), four({ time_signature: signature }));
    assert.equal(alone.level, 'ok', `4/4 → ${signature}/4`);
    assert.equal(alone.reason, 'meter');
    assert.equal(transitionWord(alone), 'check the meter');
    assert.ok(alone.summary.includes(`check the meter (4/4→${signature}/4)`), alone.summary);
  }
  // The same pair with matching or unknown meters is still a good mix, with nothing to check.
  for (const to of [four(), four({ time_signature: null }), four({ time_signature: undefined })]) {
    const plain = assessTransition(four(), to);
    assert.equal(plain.level, 'great');
    assert.equal(plain.reason, null);
    assert.ok(!plain.summary.includes('meter'));
  }

  // It only tips a transition into a clash when the key or the tempo was already just workable.
  const weakKey = assessTransition(four(), four({ camelot: '7B', time_signature: 3 }));
  assert.equal(assessTransition(four(), four({ camelot: '7B' })).level, 'ok');
  assert.equal(weakKey.level, 'clash');
  assert.equal(weakKey.reason, 'meter');
  assert.equal(transitionWord(weakKey), 'meter clash');

  const weakTempo = assessTransition(four(), four({ tempo: 133, time_signature: 3 }));
  assert.equal(assessTransition(four(), four({ tempo: 133 })).level, 'ok');
  assert.equal(weakTempo.level, 'clash');
  assert.equal(weakTempo.reason, 'meter');

  // A key or tempo that clashes outright is what gets named, whatever the meter says.
  assert.equal(assessTransition(four(), four({ camelot: '2A', time_signature: 3 })).reason, 'key');
  assert.equal(assessTransition(four(), four({ tempo: 150, time_signature: 3 })).reason, 'tempo');

  // The ranking penalty is unchanged: the meter still counts against a pair, lightly.
  assert.ok(suggestScore(four(), four()) > suggestScore(four(), four({ time_signature: 3 })));
});

test('scorePrepared on prepared tracks is suggestScore on the tracks', () => {
  const tracks = [
    { camelot: '8A', tempo: 124, energy: 50, time_signature: 4 },
    { camelot: ' 09b ', tempo: 62.4, energy: 80, time_signature: 3 },
    { key: 9, mode: 0, tempo: 128.7 },
    { camelot: null, tempo: null, energy: null },
    {},
  ];
  for (const from of tracks) {
    for (const to of tracks) {
      for (const bias of ['steady', 'build', 'cooldown']) {
        assert.equal(
          scorePrepared(prepareTrack(from), prepareTrack(to), { bias }),
          suggestScore(from, to, { bias }),
        );
      }
    }
  }
});

test('scoreComponents, harmonicBiasBonus, and energyScore match scorePrepared', () => {
  const a = prepareTrack({ camelot: '8A', tempo: 124, energy: 50, time_signature: 4 });
  const b = prepareTrack({ camelot: '9A', tempo: 126, energy: 65, time_signature: 3 });
  const c = prepareTrack({ camelot: '12B', tempo: 124, energy: 50, time_signature: 4 });
  const d = prepareTrack({ camelot: '1A', tempo: 124, energy: 50, time_signature: 4 });
  const e = prepareTrack({ camelot: '11A', tempo: 124, energy: 50, time_signature: 4 });

  const ab = scoreComponents(a, b);
  assert.equal(ab.keyBase, 0.85);
  assert.ok(ab.tempo > 0.8 && ab.tempo < 1);
  assert.equal(ab.meterPenalty, 0.12);

  // Preferred vs reverse diagonal in scoreComponents.
  assert.equal(scoreComponents(c, d).keyBase, 0.65);
  assert.equal(scoreComponents(c, e).keyBase, 0.48);
  assert.equal(scoreComponents(c, d).meterPenalty, 0);

  // harmonicBiasBonus and energyScore exports.
  assert.equal(harmonicBiasBonus(a.key, b.key, 'build'), 0.04);
  assert.equal(harmonicBiasBonus(a.key, b.key, 'cooldown'), 0);
  assert.equal(harmonicBiasBonus(a.key, b.key, 'steady'), 0);
  assert.ok(energyScore(50, 60, 'build') === 1);
  assert.ok(energyScore(50, 40, 'cooldown') === 1);
  assert.ok(energyScore(50, 50, 'steady') === 1);
  assert.equal(energyScore(null, 50, 'steady'), 0.5);

  // Recombining components with SUGGESTION_WEIGHTS reproduces scorePrepared.
  for (const bias of ['steady', 'build', 'cooldown']) {
    const key = Math.min(1, ab.keyBase + harmonicBiasBonus(a.key, b.key, bias));
    const energy = energyScore(a.energy, b.energy, bias);
    const combined = Math.max(0, key * 0.6 + ab.tempo * 0.25 + energy * 0.15 - ab.meterPenalty);
    assert.ok(Math.abs(combined - scorePrepared(a, b, { bias })) < 1e-12);
  }
});
