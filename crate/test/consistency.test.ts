import test from 'node:test';
import assert from 'node:assert/strict';

const { CONFIG } = await import('../src/config.ts');
const { compactKeyLabel } = await import('../src/ui/chip.ts');
const { setFileName } = await import('../src/setbuilder/setlist.ts');
const { tempoFactorTag } = await import('../src/music/theory.ts');

test('compact key labels follow the same Key and Camelot settings as the track rows', (t) => {
  const saved = { key: CONFIG.key, camelot: CONFIG.camelot };
  t.after(() => Object.assign(CONFIG, saved));

  Object.assign(CONFIG, { key: true, camelot: true });
  assert.equal(compactKeyLabel('11A'), '11A');

  Object.assign(CONFIG, { key: true, camelot: false });
  assert.equal(compactKeyLabel('11A'), 'F♯m', 'Key only: the written key, never a code');
  assert.equal(compactKeyLabel('5B'), 'E♭');

  Object.assign(CONFIG, { key: false, camelot: true });
  assert.equal(compactKeyLabel('11A'), '11A');

  Object.assign(CONFIG, { key: false, camelot: false });
  assert.equal(compactKeyLabel('11A'), '11A', 'tools about keys still name one');

  assert.equal(compactKeyLabel('nonsense'), '?');
});

test('exported sets are named after the set, not "crate-set"', () => {
  assert.equal(setFileName('Diaton Set (Smooth)', 'm3u8'), 'diaton-set-smooth.m3u8');
  assert.equal(setFileName('Diaton Set (Warm-up → Peak)', 'xml'), 'diaton-set-warm-up-peak.xml');
  assert.equal(setFileName('Diaton Set (Café del Mar)', 'csv'), 'diaton-set-cafe-del-mar.csv');
  assert.equal(setFileName('', 'csv'), 'diaton-set.csv');
});

test('half and double time have one name everywhere', () => {
  assert.equal(tempoFactorTag(2), ' (double-time)');
  assert.equal(tempoFactorTag(0.5), ' (half-time)');
  assert.equal(tempoFactorTag(1), '');
});
