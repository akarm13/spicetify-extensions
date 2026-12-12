import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isLocalUri,
  isPlaylistUri,
  isTrackUri,
  parsePlaylistId,
  parseTrackId,
  toTrackUri,
} from '../src/spotify/uri.ts';

test('uri.ts parses track and playlist URIs/URLs consistently and rejects episodes/local files', () => {
  const trackId = '4cOdK2wGLETKBW3PvgPWqT';
  assert.equal(parseTrackId(`spotify:track:${trackId}`), trackId);
  assert.equal(parseTrackId(`https://open.spotify.com/track/${trackId}?si=abc`), trackId);
  assert.equal(parseTrackId('spotify:episode:5Xt5DXGzch68nYYamXrNxZ'), null);
  assert.equal(parseTrackId('spotify:local:Artist:Album:Title:200'), null);
  assert.equal(parseTrackId(null), null);

  assert.equal(isTrackUri(`spotify:track:${trackId}`), true);
  assert.equal(isTrackUri('spotify:local:a:b:c:10'), false);
  assert.equal(isLocalUri('spotify:local:a:b:c:10'), true);
  assert.equal(isLocalUri(`spotify:track:${trackId}`), false);

  assert.equal(
    parsePlaylistId('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M'),
    '37i9dQZF1DXcBWIGoYBM5M',
  );
  assert.equal(
    parsePlaylistId('spotify:user:someone:playlist:37i9dQZF1DXcBWIGoYBM5M'),
    '37i9dQZF1DXcBWIGoYBM5M',
  );
  assert.equal(isPlaylistUri('spotify:playlist:abc123'), true);
  assert.equal(isPlaylistUri(`spotify:track:${trackId}`), false);

  assert.equal(toTrackUri(trackId), `spotify:track:${trackId}`);
  assert.equal(toTrackUri(`https://open.spotify.com/track/${trackId}`), `spotify:track:${trackId}`);
  assert.equal(toTrackUri('not-a-track'), null);
});
