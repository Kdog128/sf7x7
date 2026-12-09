// api/feed.js and js/feedkit.js with a fake model: the snapshot checks, the prompt rules, the request shape,
// structured output parsing, sanitizing, quiet fallbacks, the cache and the limits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler, MODEL } from '../api/feed.js';
import { FEED_SCHEMA, SYSTEM, checkSnapshot, userMessage, cleanPosts, mockPosts, moodOf, MAX_TEXT } from '../js/feedkit.js';

const snapshot = {
  city: 'Fogtown', year: 2031, season: 'summer', pop: 54000, rent: 3200, sat: 0.62, parody: false,
  wave: { name: 'AI wave', phase: 'boom', heat: 0.8 },
  hoods: [{ name: 'Mission', pop: 12000, rent: 2900, sat: 0.7, fog: 0.06 }, { name: 'Outer Sunset', pop: 9000, rent: 2400, sat: 0.6, fog: 0.64 }],
  events: ['Outside Lands: on now'], news: ['The AI wave is here. Everyone I know just quit their job to start a company.'], traffic: ['South of Market'], permits: [{ what: '24-story office tower', hood: 'South of Market', status: 'Appealed, hearing in 2 days' }],
};
const posts = [{ handle: 'mission_mike', text: 'Rent in the Mission is $2,900 now. For a closet.', kind: 'life' }, { handle: 'vc_vince', text: 'Three pitches in one coffee line. The AI wave is real.', kind: 'tech' }, { handle: 'fog_horn_fran', text: 'Karl came for Outside Lands again.', kind: 'fest' }];
function call(handler, body, { method = 'POST', ip = '1.2.3.4' } = {}) {
  return new Promise((resolve) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(s) { resolve({ status: this.statusCode, body: JSON.parse(s) }); } };
    handler({ method, body, headers: { 'x-forwarded-for': ip } }, res);
  });
}
function fakeModel(reply = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ posts }) }] }) {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return { ok: true, status: 200, json: async () => reply }; };
  return { fetch, calls };
}

test('malformed requests are 4xx; no key answers 200 with no posts, so the game logs nothing', async () => {
  const h = makeHandler({ env: {} });
  assert.equal((await call(h, {}, { method: 'GET' })).status, 405);
  assert.equal((await call(h, { snapshot: { city: 'x' } })).status, 400);
  assert.deepEqual(await call(h, { snapshot }), { status: 200, body: { posts: [], error: 'not configured' } });
});

test('snapshots are cleaned and bounded', () => {
  const s = checkSnapshot({ ...snapshot, city: '<b>Fog</b>town\u0007', pop: -5, sat: 7, season: 'monsoon', hoods: Array(20).fill(snapshot.hoods[0]), events: ['a'.repeat(500), '<script>x</script>'], news: ['b'.repeat(500)], wave: { phase: 'mania', heat: 9 } });
  assert.ok(!/[<>\u0007]/.test(s.city) && s.city.includes('Fog')); assert.equal(s.pop, 0); assert.equal(s.sat, 1); assert.equal(s.season, 'spring');
  assert.equal(s.hoods.length, 8); assert.equal(s.events[0].length, 80); assert.equal(s.news[0].length, 140); assert.ok(!/[<>]/.test(s.events[1]));
  assert.deepEqual(s.wave, { name: '', phase: 'calm', heat: 1 });
});

test('the prompt: SF voice, PG-13, no real private people, the snapshot\'s names only, parody when asked', () => {
  assert.match(SYSTEM, /PG-13/); assert.match(SYSTEM, /Never name or describe a real private person/); assert.match(SYSTEM, /only as the snapshot names them/);
  assert.match(SYSTEM, /never write the real name they stand for/); assert.match(SYSTEM, /5 to 10 short posts/); assert.match(SYSTEM, new RegExp(`under ${MAX_TEXT} characters`));
  const m = userMessage(checkSnapshot(snapshot));
  assert.match(m, /Summer 2031/); assert.match(m, /Mission: 12,000, \$2,900, 70%, fog 0.06/); assert.match(m, /AI wave, boom/); assert.match(m, /Happening now:\n- Outside Lands: on now/); assert.match(m, /Recent posts in the feed:\n- The AI wave is here/);
  assert.match(m, /Worst traffic: South of Market/); assert.match(m, /24-story office tower in South of Market: Appealed/); assert.match(m, /Parody names: no/);
  assert.match(userMessage(checkSnapshot({ ...snapshot, parody: true })), /Parody names: yes/);
});

test('asks Claude for the fixed schema with a cached system prompt, refusal fallback and low effort; the same snapshot is cached', async () => {
  const m = fakeModel(), h = makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: m.fetch });
  const r = await call(h, { snapshot, session: 's1' });
  assert.equal(r.status, 200); assert.equal(r.body.source, 'claude'); assert.deepEqual(r.body.posts.map((p) => p.who), ['mission_mike', 'vc_vince', 'fog_horn_fran']);
  const { url, init, body } = m.calls[0];
  assert.equal(url, 'https://api.anthropic.com/v1/messages'); assert.equal(init.headers['x-api-key'], 'k'); assert.equal(init.headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
  assert.equal(body.model, MODEL); assert.equal(body.fallbacks, 'default'); assert.deepEqual(body.output_config, { effort: 'low', format: { type: 'json_schema', schema: FEED_SCHEMA } });
  assert.deepEqual(body.system[0].cache_control, { type: 'ephemeral' }); assert.equal(body.messages[0].content, userMessage(checkSnapshot(snapshot)));
  const again = await call(h, { snapshot, session: 's1' });
  assert.equal(again.body.cached, true); assert.equal(m.calls.length, 1);
  // another model from the environment: no fallback parameters
  const o = fakeModel(); await call(makeHandler({ env: { ANTHROPIC_API_KEY: 'k', FEED_MODEL: 'claude-haiku-5-5' }, fetch: o.fetch }), { snapshot });
  assert.equal(o.calls[0].body.model, 'claude-haiku-5-5'); assert.equal(o.calls[0].body.fallbacks, undefined); assert.equal(o.calls[0].init.headers['anthropic-beta'], undefined);
});

test('a refusal, a cut-off or bad answer, too few posts or a model error: 200 with no posts, so the game falls back', async () => {
  const bad = [{ stop_reason: 'refusal', content: [] }, { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"po' }] }, { stop_reason: 'end_turn', content: [{ type: 'text', text: 'not json' }] }, { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ posts: posts.slice(0, 2) }) }] }];
  for (const reply of bad) {
    const r = await call(makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: fakeModel(reply).fetch }), { snapshot });
    assert.equal(r.status, 200); assert.deepEqual(r.body.posts, []); assert.ok(r.body.error);
  }
  const down = makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: async () => ({ ok: false, status: 529, json: async () => ({}) }) });
  assert.deepEqual(await call(down, { snapshot }), { status: 200, body: { posts: [], error: 'model answered 529' } });
  const net = makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: async () => { throw new Error('offline'); } });
  assert.deepEqual(await call(net, { snapshot }), { status: 200, body: { posts: [], error: 'request failed' } });
});

test('per-address, per-session and per-day caps', async () => {
  const m = fakeModel(), h = makeHandler({ env: { ANTHROPIC_API_KEY: 'k', FEED_DAILY_CAP: '3' }, fetch: m.fetch });
  for (let k = 0; k < 3; k++) assert.equal((await call(h, { snapshot: { ...snapshot, year: 2031 + k } }, { ip: `9.9.9.${k}` })).body.posts.length, 3);
  assert.deepEqual((await call(h, { snapshot: { ...snapshot, year: 2040 } })).body, { posts: [], error: 'limit' });
  const hourly = makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: fakeModel().fetch });
  for (let k = 0; k < 60; k++) await call(hourly, { snapshot: { ...snapshot, pop: k } });
  assert.equal((await call(hourly, { snapshot: { ...snapshot, pop: 99 } })).body.error, 'limit');
  assert.equal((await call(hourly, { snapshot: { ...snapshot, pop: 99 } }, { ip: '5.6.7.8' })).body.error, undefined);
});

test('posts are sanitized: no links or markup, trimmed, PG-13, distinct handles, at most 10', () => {
  const long = 'Rent '.repeat(80).trim();
  const out = cleanPosts([
    { handle: '@Mission Mike!', text: 'Check https://example.com <b>now</b> please', kind: 'life' },
    { handle: 'soma_sam', text: long, kind: 'weird' },
    { handle: 'x', text: 'Too short a handle for this one', kind: 'life' },
    { handle: 'mission_mike', text: 'Same handle again, dropped', kind: 'life' },
    { handle: 'rude_rick', text: 'What the fuck is this traffic', kind: 'life' },
    ...Array.from({ length: 15 }, (_, k) => ({ handle: `user_${k}`, text: `Post number ${k} about the fog.`, kind: 'life' })),
  ]);
  assert.deepEqual(out[0], { who: 'mission_mike', text: 'Check now please', kind: 'life' });
  assert.ok(out[1].text.length <= MAX_TEXT + 1 && out[1].text.endsWith('…')); assert.equal(out[1].kind, 'life');
  assert.ok(!out.some((p) => /fuck/.test(p.text) || p.who === 'x')); assert.equal(out.length, 10);
  assert.deepEqual(cleanPosts(null), []);
});

test('mock posts follow the snapshot: a boom, a bust and a big event', () => {
  const s = checkSnapshot(snapshot), boom = mockPosts(s), bust = mockPosts({ ...s, wave: { name: 'AI wave', phase: 'bust', heat: -0.5 } });
  assert.equal(moodOf(s), 'boom'); assert.ok(boom.length >= 5 && boom.length <= 10, `${boom.length} posts`);
  assert.ok(boom.some((p) => /pitch meetings|rent is|moving truck|Burrito|Open house|robotaxis|startup/.test(p.text)));
  assert.ok(bust.some((p) => /dark downtown|funemployment|negotiable|birds|liquidation|For Lease/.test(p.text)));
  assert.equal(moodOf({ ...s, wave: { name: '', phase: 'bust', heat: -0.5 } }), 'bust');
  assert.notDeepEqual(mockPosts({ ...s, season: 'fall' }).map((p) => p.text), boom.map((p) => p.text), 'each season picks different lines');
  assert.ok(boom.filter((p) => p.kind === 'fest' && /Outside Lands/.test(p.text)).length === 2, 'the event');
  assert.ok(!mockPosts({ ...s, events: [] }).some((p) => p.kind === 'fest'), 'no event, no festival posts');
  assert.ok(boom.some((p) => /Outer Sunset/.test(p.text) && /Mission/.test(p.text)), 'the fog between neighborhoods');
  assert.ok(boom.some((p) => p.kind === 'permit' && /24-story office tower/.test(p.text)));
  assert.equal(new Set(boom.map((p) => p.who)).size, boom.length, 'varied handles');
});

test('mock mode on the server: canned posts and no model call', async () => {
  const m = fakeModel(), r = await call(makeHandler({ env: { FEED_MOCK: '1' }, fetch: m.fetch }), { snapshot });
  assert.equal(r.body.source, 'mock'); assert.ok(r.body.posts.length >= 5); assert.equal(m.calls.length, 0);
});
