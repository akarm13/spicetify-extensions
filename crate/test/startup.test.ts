import test from 'node:test';
import assert from 'node:assert/strict';

import { shouldSkipStartup, startupApisReady, tryOptional } from '../src/main.ts';

const complete = () => ({
  showNotification: () => {},
  Platform: { History: { listen: () => () => {} } },
  Menu: { Item: class {} },
  ContextMenu: { Item: class {} },
});

test('startup waits for every API it dereferences, not just Platform', () => {
  assert.equal(startupApisReady(complete()), true);
  assert.equal(startupApisReady(undefined), false);

  // What the old check accepted: Platform is there, but History and the menus are not yet.
  assert.equal(startupApisReady({ showNotification: () => {}, Platform: {} }), false);

  for (const drop of ['showNotification', 'Menu', 'ContextMenu']) {
    const spicetify = complete();
    delete spicetify[drop];
    assert.equal(startupApisReady(spicetify), false, `without ${drop}`);
  }
  const noHistory = complete();
  delete noHistory.Platform.History;
  assert.equal(startupApisReady(noHistory), false);
});

test('one optional piece failing is logged and does not stop startup', (t) => {
  const logged = t.mock.method(console, 'error', () => {});

  assert.equal(
    tryOptional('working piece', () => 'disposer'),
    'disposer',
  );
  assert.equal(logged.mock.callCount(), 0);

  const result = tryOptional('settings menu', () => {
    throw new Error('Menu.Item is not a constructor');
  });
  assert.equal(result, undefined);
  assert.equal(logged.mock.callCount(), 1);
  assert.match(String(logged.mock.calls[0].arguments[0]), /^Diaton: settings menu/);
});

test('shouldSkipStartup blocks older cached bundles from downgrading a newer active bundle', () => {
  assert.equal(shouldSkipStartup('1.0.3', '1.1.1'), true);
  assert.equal(shouldSkipStartup('1.1.0', '1.1.1'), true);
  assert.equal(shouldSkipStartup('1.1.1', '1.1.1'), false);
  assert.equal(shouldSkipStartup('1.1.2', '1.1.1'), false);
  assert.equal(shouldSkipStartup('1.1.1', undefined), false);
});
