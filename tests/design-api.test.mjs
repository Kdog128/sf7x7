// api/design.js with a fake model: request shape, structured output parsing, fallbacks, cache and limits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler, checkSite, userMessage } from '../api/design.js';
import { PLAN_SCHEMA } from '../js/plan.js';

const site = { w: 6, h: 5, rows: ['======', '=....=', '=....=', '=....=', '======'], heights: ['------', '-0011-', '-0122-', '-1239-', '------'], rise: 6, style: 'mission', name: 'Mission', view: 'north-east', water: null };
const plan = { concept: 'A tiny plaza', zones: [{ kind: 'plaza', x: 1, y: 1, w: 4, h: 3 }], paths: [], focal: { kind: 'none', x: 2, y: 2 }, seating: { faces: 'path', amount: 'few' }, edgeTrees: { sides: ['n'], spacing: 3 }, trees: 'few', lampSpacing: 5, style: 'mission', density: 0.5 };
function call(handler, body, { method = 'POST', ip = '1.2.3.4' } = {}) {
  return new Promise((resolve) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(s) { resolve({ status: this.statusCode, body: JSON.parse(s) }); } };
    handler({ method, body, headers: { 'x-forwarded-for': ip } }, res);
  });
}
function fakeModel(reply = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(plan) }] }) {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return { ok: true, status: 200, json: async () => reply }; };
  return { fetch, calls };
}

test('rejects other methods, bad sites and a missing key', async () => {
  const h = makeHandler({ env: {} });
  assert.equal((await call(h, {}, { method: 'GET' })).status, 405);
  assert.equal((await call(h, { prompt: 'x', site: { ...site, rows: ['==='] } })).status, 400);
  assert.equal((await call(h, { prompt: 'x', site: { ...site, w: 99 } })).status, 400);
  assert.deepEqual(await call(h, { prompt: 'x', site }), { status: 200, body: { plan: null, error: 'not configured' } });
});

test('mock mode answers with the built-in planner and no model call', async () => {
  const m = fakeModel(), r = await call(makeHandler({ env: { DESIGN_MOCK: '1' }, fetch: m.fetch }), { prompt: 'a cozy plaza', site });
  assert.equal(r.status, 200); assert.equal(r.body.source, 'mock'); assert.ok(r.body.plan.zones.length); assert.equal(m.calls.length, 0);
});

test('asks Claude for the fixed schema with a cached system prompt, and validates the answer', async () => {
  const m = fakeModel(), h = makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: m.fetch });
  const r = await call(h, { prompt: '  cozy   plaza ', site, variant: 1, segment: '2 of 3', session: 's1' });
  assert.equal(r.status, 200); assert.equal(r.body.source, 'claude'); assert.equal(r.body.plan.concept, 'A tiny plaza');
  const { url, init, body } = m.calls[0];
  assert.equal(url, 'https://api.anthropic.com/v1/messages'); assert.equal(init.headers['x-api-key'], 'k'); assert.equal(init.headers['anthropic-version'], '2023-06-01');
  assert.equal(body.model, 'claude-haiku-5-5'); assert.deepEqual(body.output_config.format, { type: 'json_schema', schema: PLAN_SCHEMA });
  assert.deepEqual(body.system[0].cache_control, { type: 'ephemeral' });
  const text = body.messages[0].content; assert.match(text, /Request: "cozy plaza"/); assert.match(text, /segment 2 of 3/); assert.match(text, /Variation 1/); assert.match(text, /=\.\.\.\.=/);
  // the same request again comes from the cache
  const again = await call(h, { prompt: 'cozy plaza', site, variant: 1, segment: '2 of 3', session: 's1' });
  assert.equal(again.body.cached, true); assert.equal(m.calls.length, 1);
});

test('a refusal, a cut-off answer or a model error is a 502, so the game falls back', async () => {
  for (const reply of [{ stop_reason: 'refusal', content: [] }, { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"zo' }] }, { stop_reason: 'end_turn', content: [{ type: 'text', text: 'not json' }] }]) {
    const r = await call(makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: fakeModel(reply).fetch }), { prompt: 'x', site });
    assert.equal(r.status, 502);
  }
  const down = makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: async () => ({ ok: false, status: 529, json: async () => ({}) }) });
  assert.deepEqual(await call(down, { prompt: 'x', site }), { status: 502, body: { error: 'model answered 529' } });
});

test('per-session and per-day caps answer with no plan, so the game falls back', async () => {
  const m = fakeModel(), h = makeHandler({ env: { ANTHROPIC_API_KEY: 'k' }, fetch: m.fetch });
  for (let k = 0; k < 20; k++) assert.equal((await call(h, { prompt: `p${k}`, site, session: 'one' }, { ip: `9.9.9.${k}` })).status, 200);
  assert.deepEqual((await call(h, { prompt: 'p20', site, session: 'one' })).body, { plan: null, error: 'limit' });
  const day = makeHandler({ env: { ANTHROPIC_API_KEY: 'k', DESIGN_DAILY_CAP: '2' }, fetch: m.fetch });
  await call(day, { prompt: 'a', site, session: 'a' }, { ip: '1' }); await call(day, { prompt: 'b', site, session: 'b' }, { ip: '2' });
  assert.equal((await call(day, { prompt: 'c', site, session: 'c' }, { ip: '3' })).body.error, 'limit');
});

test('site text is sanitised before it reaches the prompt', () => {
  const s = checkSite({ ...site, rows: ['======', '=.<x>=', '=....=', '=....=', '======'], name: 'Mission<script>' });
  assert.equal(s.rows[1], '=.   ='); assert.equal(s.name, 'Missionscript');
  assert.match(userMessage('a park', s, 0, ''), /Neighbourhood: Missionscript \(style mission\)\. Best view: north-east\./);
});
