// The citizen feed in the game (js/aifeed.js) with a fake server: off by default, one request a season, posts released
// across the season and labelled, quiet fallbacks to the template posts, parody names, and saves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, day, sim, city, W } from './harness.mjs';
import { aiFeed, feedDay, stepFeed, snapshot } from '../js/aifeed.js';
import { checkSnapshot } from '../js/feedkit.js';
import { parodize } from '../js/city.js';
import { serialize, deserialize } from '../js/save.js';

const POSTS = [{ who: 'mission_mike', text: 'Rent in the Mission again. Sigh.', kind: 'life' }, { who: 'vc_vince', text: 'Pitching in the burrito line.', kind: 'tech' }, { who: 'fog_horn_fran', text: 'Karl is early today.', kind: 'life' }];
const settle = () => new Promise((r) => setImmediate(r));
function server(answer) {
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); if (answer instanceof Error) throw answer; return { ok: true, status: 200, json: async () => answer }; };
  return calls;
}
function quietConsole() {
  const said = [], keep = { error: console.error, warn: console.warn };
  console.error = console.warn = (...a) => said.push(a.join(' '));
  return { said, restore: () => Object.assign(console, keep) };
}
function town() { const g = makeGame(); W.stats.pop = 5000; city.cfg.aiFeed = true; aiFeed.off = false; return g; }

test('off by default: no request, and the template post stays', () => {
  makeGame(); const calls = server({ posts: POSTS, source: 'claude' }); W.stats.pop = 5000;
  assert.equal(city.cfg.aiFeed, false);
  assert.equal(feedDay('Test City'), false); assert.equal(calls.length, 0);
});

test('on: one request a season, its posts released across the season and labelled', async () => {
  const g = town(), calls = server({ posts: POSTS, source: 'claude' });
  sim.time = 0; assert.equal(feedDay('Test City'), true); await settle();
  assert.equal(calls.length, 1); assert.equal(calls[0].url, './api/feed'); assert.ok(checkSnapshot(calls[0].body.snapshot), 'a valid snapshot');
  assert.equal(aiFeed.queue.length, 3); const n = city.feed.length;
  sim.time = 9; stepFeed(); assert.equal(city.feed.length, n + 1, 'one by mid-morning');
  sim.time = 23.9; stepFeed(); assert.equal(city.feed.length, n + 3);
  assert.deepEqual(city.feed.slice(0, 3).map((p) => [p.who, p.src]), [['fog_horn_fran', 'claude'], ['vc_vince', 'claude'], ['mission_mike', 'claude']]);
  // through the game's own daily tick: four seasons, four requests
  calls.length = 0; day(g, 4); await settle(); assert.equal(calls.length, 4);
});

test('no key on the server: a template post instead, nothing in the console, and no more requests this session', async () => {
  town(); const calls = server({ posts: [], error: 'not configured' }), c = quietConsole(), rnd = Math.random;
  try {
    Math.random = () => 0;   // the template post always fires
    const n = city.feed.length; feedDay('Test City'); await settle();
    assert.equal(city.feed.length, n + 1); assert.equal(city.feed[0].src, undefined); assert.equal(aiFeed.off, true);
    assert.equal(feedDay('Test City'), false); assert.equal(calls.length, 1);
  } finally { Math.random = rnd; c.restore(); }
  assert.deepEqual(c.said, []);
});

test('a failed request falls back to a template post that season, and tries again next season', async () => {
  town(); const calls = server(new Error('offline')), c = quietConsole(), rnd = Math.random;
  try {
    Math.random = () => 0;
    const n = city.feed.length; assert.equal(feedDay('Test City'), true); await settle();
    assert.equal(city.feed.length, n + 1); assert.equal(aiFeed.error, 'request failed'); assert.equal(aiFeed.off, false);
    sim.day++; feedDay('Test City'); await settle(); assert.equal(calls.length, 2);
  } finally { Math.random = rnd; c.restore(); }
  assert.deepEqual(c.said, []);
});

test('an answer that comes after its season is dropped', async () => {
  town(); let release; globalThis.fetch = () => new Promise((r) => { release = () => r({ ok: true, status: 200, json: async () => ({ posts: POSTS, source: 'claude' }) }); });
  feedDay('Test City'); sim.day++; release(); await settle(); await settle();
  assert.equal(aiFeed.queue.length, 0);
});

test('the snapshot: neighborhoods with fog, the economy, recent news and the permit queue', () => {
  const g = town(); day(g, 1);
  const s = checkSnapshot(snapshot('Test City'));
  assert.equal(s.city, 'Test City'); assert.ok(['winter', 'spring', 'summer', 'fall'].includes(s.season)); assert.equal(s.pop, 5000);
  for (const h of s.hoods) assert.ok(h.fog >= 0 && h.fog <= 1);
  assert.ok(['boom', 'bust', 'calm'].includes(s.wave.phase));
});

test('parody names: real names in any post show as their parodies', () => {
  makeGame(); city.cfg.parody = false;
  const t = 'Lines at the Ferry Building before the Giants game, then Outside Lands.';
  assert.equal(parodize(t), t);
  city.cfg.parody = true; assert.equal(parodize(t), 'Lines at the Fairy Building before the Giantz game, then Inside Lands.');
  city.cfg.parody = false;
});

test('saves: the toggle is saved with the city; a city saved before it loads with it off', () => {
  const g = town(); const d = serialize(g); assert.equal(d.city.cfg.aiFeed, true);
  delete d.city.cfg.aiFeed; deserialize(g, d); assert.equal(city.cfg.aiFeed, false);
});
