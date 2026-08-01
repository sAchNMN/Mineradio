'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const main = fs.readFileSync(path.join(root, 'desktop', 'main.js'), 'utf8');

test('music profile uses Electron userData and keeps listen reporting independent', () => {
  assert.match(
    main,
    /MINERADIO_MUSIC_PROFILE_FILE\s*=\s*path\.join\(STABLE_USER_DATA_PATH, 'music-profile\.json'\)/,
  );
  assert.match(server, /require\('\.\/music-profile'\)/);

  [
    '/api/music-profile',
    '/api/music-profile/enable',
    '/api/music-profile/recommendation-mode',
    '/api/music-profile/clear',
    '/api/music-profile/tag-preference',
    '/api/music-profile/event',
  ].forEach((route) => {
    assert.ok(server.includes(route), `missing ${route}`);
  });

  assert.match(
    server,
    /if \(pn === '\/api\/listen\/report'\) \{[\s\S]*?sendJSON\(res, await handlePlatformListenReport\(body\)\);[\s\S]*?\n  \}/,
  );
  assert.match(server, /console\.error\('\[ListenReport\]', err\)/);
  assert.match(server, /console\.error\('\[MusicProfile\]', err\)/);
});
