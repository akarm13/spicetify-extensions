import test from 'node:test';
import assert from 'node:assert/strict';

import {
  KEY_COLORS,
  baseCss,
  chipStyle,
  contrastRatio,
  luminance,
  readableInk,
  toRgb,
  tokenCss,
} from '../src/ui/tokens.ts';
import { featureCss } from '../src/ui/styles.ts';

test('the palette parses and covers the whole wheel', () => {
  const codes = Object.keys(KEY_COLORS);
  assert.equal(codes.length, 24);
  for (const code of codes) {
    assert.match(code, /^(?:[1-9]|1[0-2])[AB]$/);
    assert.ok(toRgb(KEY_COLORS[code]), `${code} is not a #rrggbb colour`);
  }
});

test('colour helpers reject junk instead of guessing', () => {
  assert.equal(toRgb('nope'), null);
  assert.equal(toRgb('#fff'), null);
  assert.equal(chipStyle('13A'), null);
  assert.equal(chipStyle(''), null);
  assert.equal(chipStyle(undefined), null);
});

test('luminance and contrast follow WCAG', () => {
  assert.equal(luminance('#000000'), 0);
  assert.equal(luminance('#ffffff'), 1);
  assert.ok(Math.abs(contrastRatio('#000000', '#ffffff') - 21) < 0.01);
  assert.equal(contrastRatio('#123456', '#123456'), 1);
});

test('pastel fills take dark ink', () => {
  // Every wheel colour is light, so the label must resolve to black - white would be unreadable.
  for (const fill of Object.values(KEY_COLORS)) {
    assert.equal(readableInk(fill), '#0a0a0a', `${fill} should take dark ink`);
  }
});

test('every Camelot chip is readable with its own label colour', () => {
  // Design rule: the fill is the full hue, so the label has to adapt. If someone adds a hue that
  // cannot carry either black or white at 4.5:1, this fails before it ships.
  for (const code of Object.keys(KEY_COLORS)) {
    const style = chipStyle(code);
    assert.ok(
      style.contrast >= 4.5,
      `${code}: ${style.ink} on ${style.fill} is ${style.contrast.toFixed(2)}:1`,
    );
    assert.equal(style.contrast, contrastRatio(style.ink, style.fill));
  }
});

test('base and feature CSS use theme tokens for light-theme safety and define drawer/UI contracts', () => {
  const tokens = tokenCss();
  const base = baseCss();
  const feature = featureCss();

  // Inverted controls must use theme-aware ink tokens, never hardcoded #000 or #fff.
  assert.match(tokens, /--crate-ink-on-text:/);
  assert.match(tokens, /--crate-surface-field:/);
  assert.doesNotMatch(base, /color:\s*#000\b/i);
  assert.doesNotMatch(base, /background:\s*#fff\b/i);
  assert.doesNotMatch(base, /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/);
  assert.doesNotMatch(feature, /rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/);

  // Line-2 tracklist meta uses small text and bounded width so it fits in 56px rows.
  assert.match(feature, /\.crateCell \.crate-meta\s*\{[^}]*right:\s*0;[^}]*max-width:\s*100%;/s);
  assert.match(feature, /\.crate-meta\s*\{[^}]*font-size:\s*var\(--crate-fs-small\);/s);

  assert.match(tokens, /--crate-col-px:\s*6px;/);
  assert.match(tokens, /--crate-col-gap:\s*6px;/);
  assert.match(feature, /\.crateCell\s*\{[^}]*padding:\s*0 var\(--crate-col-px\);/s);
  assert.match(feature, /\.crateHeaderCol\s*\{[^}]*padding:\s*0 var\(--crate-col-px\);/s);
  assert.match(feature, /\.crate-top\s*\{[^}]*gap:\s*var\(--crate-col-gap\);/s);

  // Required Wave 2 drawer, status, grip, and Next Up selectors exist.
  const requiredClasses = [
    '.crate-drawer',
    '.crate-drawer--open',
    '.crate-drawer__head',
    '.crate-drawer__title',
    '.crate-drawer__close',
    '.crate-drawer__body',
    '.crate-drawer__foot',
    '.crate-drawer__section',
    '.crate-drawer__trail',
    '.crate-drawer__pills',
    '.crate-drawer__pill',
    '.crate-drawer__pill--active',
    '.crate-drawer__list',
    '.crate-drawer__row',
    '.crate-drawer__row--active',
    '.crate-drawer__seam',
    '.crate-drawer__seam--rough',
    '.crate-drawer__actions',
    '.crate-drawer__empty',
    '.crate-btn--primary',
    '.crate-btn--ghost',
    '.crate-status--ok',
    '.crate-status--err',
    '.crate-header-grip',
    '.crate-nextup',
    '.crate-popover__note',
  ];
  const combined = base + feature;
  for (const cls of requiredClasses) {
    assert.ok(combined.includes(cls), `Missing required stylesheet class: ${cls}`);
  }

  // Responsive Now Playing rules (with overflow clip to prevent (+) button bleed),
  // header ellipsis, hover-stable planner tools, tabbed settings, and stacked reorder bar.
  assert.match(feature, /@container now-playing-bar-left-container \(max-width:\s*540px\)/);
  assert.match(feature, /\.crate-np-info\s*\{[^}]*min-width:\s*72px;/s);
  assert.match(feature, /\.crate-np\s*\{[^}]*overflow:\s*hidden;/s);
  assert.match(feature, /\.crateHeaderCol \.crateheader\s*\{[^}]*text-overflow:\s*ellipsis;/s);
  assert.match(feature, /\.crate-plan__tools\s*\{[^}]*position:\s*absolute;/s);
  assert.match(feature, /\.crate-tabs\s*\{/);
  assert.match(feature, /\.crate-preview\s*\{/);
  assert.match(feature, /\.crate-drawer\s*\{[^}]*-webkit-app-region:\s*no-drag;/s);
  assert.match(feature, /\.crate-drawer__heading\s*\{[^}]*min-width:\s*0;/s);
  assert.match(feature, /\.crate-plan__reorder-bar\s*\{[^}]*flex-direction:\s*column;/s);
});
