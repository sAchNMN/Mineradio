'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const appRoot = path.resolve(__dirname, '..');
const loader = fs.readFileSync(path.join(appRoot, 'public', 'js', 'index-loader.js'), 'utf8');
const listenStats = fs.readFileSync(
  path.join(appRoot, 'public', 'js', 'modules', '05-playback', '02-listen-stats.js'),
  'utf8',
);
const controls = fs.readFileSync(
  path.join(appRoot, 'public', 'js', 'modules', '05-playback', '14-player-controls.js'),
  'utf8',
);
const actions = fs.readFileSync(
  path.join(appRoot, 'public', 'js', 'modules', '05-playback', '06-track-detail-lyrics-actions.js'),
  'utf8',
);
const profileClientPath = path.join(appRoot, 'public', 'js', 'modules', '05-playback', '02a-music-profile.js');

test('music profile client loads after listen statistics and reports local facts', () => {
  assert.match(loader, /02-listen-stats\.js',[\s\S]*02a-music-profile\.js'/);

  assert.equal(fs.existsSync(profileClientPath), true, 'expected a music profile client module');
  const profileClient = fs.readFileSync(profileClientPath, 'utf8');
  assert.match(profileClient, /musicProfileRequest\('\/api\/music-profile\/event'/);
  assert.doesNotMatch(profileClient, /cookie|authorization|playbackUrl|lyric/i);
  assert.match(profileClient, /queueItemKey\(song\)/);
  assert.match(profileClient, /duration/);
  assert.match(profileClient, /listenMs/);
  assert.match(profileClient, /completed/);
  assert.match(profileClient, /userSkip/);
  assert.match(profileClient, /song\.type\s*===\s*['"]local['"]/);
  assert.match(profileClient, /song\.type\s*===\s*['"]podcast['"]/);
  assert.doesNotMatch(profileClient, /song\.(?:name|title|artist)\s*(?:\+|\|\||\?)/);
});

test('profile reporting is non-blocking and only records explicit user actions', () => {
  assert.match(listenStats, /reportMusicProfileSession\(session, completed/);
  assert.match(controls, /if\s*\(userInitiated(?:\s*&&[^)]*)?\)[\s\S]{0,260}?finalizeListenSession\(false, true\)/);
  assert.doesNotMatch(controls, /reportMusicProfileSession[\s\S]{0,100}?currentIdx\s*=/);
  assert.match(actions, /await apiJson\([\s\S]{0,500}?reportMusicProfileFavorite\(song\)/);
  assert.match(actions, /likedSongMap\[stateKey\]\s*=\s*r[\s\S]{0,180}?reportMusicProfileFavorite\(song\)/);
});

test('favorite retries keep one event id while distinct favorite actions stay distinct', async () => {
  let now = 1_000;
  const events = [];
  const context = {
    Array,
    Date: { now: () => now },
    JSON,
    Math,
    Number,
    Object,
    Promise,
    String,
    isFinite,
    queueItemKey(song) {
      return `${song.provider}:${song.id}`;
    },
    apiJson(route, options) {
      if (route === '/api/music-profile/event') events.push(JSON.parse(options.body));
      return Promise.resolve({ ok: true, profile: { enabled: false, ready: false, tags: [] } });
    },
  };
  vm.runInNewContext(fs.readFileSync(profileClientPath, 'utf8'), context, { filename: profileClientPath });

  const song = { id: '42', provider: 'netease', duration: 180 };
  await context.reportMusicProfileFavorite(song, 'favorite-action-1');
  now += 5_000;
  await context.reportMusicProfileFavorite(song, 'favorite-action-1');
  await context.reportMusicProfileFavorite(song, 'favorite-action-2');

  assert.deepEqual(events.map((event) => event.id), [
    'favorite:favorite-action-1:netease:42',
    'favorite:favorite-action-1:netease:42',
    'favorite:favorite-action-2:netease:42',
  ]);
});
