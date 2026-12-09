// The MCP bridge with mocks: api/mcp.js (auth, JSON-RPC, relay, limits) and js/mcp-tools.js (permission switch,
// rate limits, argument checks, pairing codes). The relay is replaced by an in-process fake game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler, realRelay } from '../api/mcp.js';
import { TOOLS, toolList, makeDispatcher, newCode, normCode, channelName } from '../js/mcp-tools.js';

function call(handler, body, { method = 'POST', token = 'secret', query = '?pair=ABCD-EFGH', headers = {} } = {}) {
  return new Promise((resolve) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(s) { resolve({ status: this.statusCode, headers: this.headers, body: s ? JSON.parse(s) : null }); } };
    handler({ method, url: `/api/mcp${query}`, body, headers: { authorization: token ? `Bearer ${token}` : '', ...headers } }, res);
  });
}
const rpc = (method, params = {}, id = 1) => ({ jsonrpc: '2.0', id, method, params });
// a fake game on the other end of the relay, built on the real dispatcher
function fakeGame({ allow = false } = {}) {
  const calls = [], api = Object.fromEntries(Object.keys(TOOLS).map((k) => [k, async (a) => { calls.push([k, a]); return { did: k, args: a }; }]));
  const state = { allow }, dispatch = makeDispatcher({ api, allowed: () => state.allow });
  return { calls, state, relay: (code) => ({ call: async (tool, args) => { calls.code = code; return dispatch(tool, args); } }) };
}

test('needs MCP_TOKEN on the deployment and the right token on the request', async () => {
  assert.equal((await call(makeHandler({ env: {} }), rpc('ping'))).status, 503);
  const h = makeHandler({ env: { MCP_TOKEN: 'secret' } });
  const r = await call(h, rpc('ping'), { token: 'nope' }); assert.equal(r.status, 401); assert.match(r.headers['www-authenticate'], /Bearer/);
  assert.equal((await call(h, rpc('ping'), { token: '' })).status, 401);
  assert.deepEqual((await call(h, rpc('ping'), { token: '', query: '?pair=ABCDEFGH&token=secret' })).body, { jsonrpc: '2.0', id: 1, result: {} });
  assert.equal((await call(h, null, { method: 'GET' })).status, 405);
  assert.equal((await call(h, null, { method: 'OPTIONS' })).status, 204);
});

test('initialize, notifications and tools/list follow MCP', async () => {
  const h = makeHandler({ env: { MCP_TOKEN: 'secret' } });
  const init = (await call(h, rpc('initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } }))).body.result;
  assert.equal(init.protocolVersion, '2025-03-26'); assert.deepEqual(init.capabilities, { tools: { listChanged: false } }); assert.equal(init.serverInfo.name, '7x7'); assert.match(init.instructions, /get_city_summary/);
  assert.equal((await call(h, rpc('initialize', { protocolVersion: '1999-01-01' }))).body.result.protocolVersion, '2025-06-18');
  assert.equal((await call(h, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  const tools = (await call(h, rpc('tools/list'))).body.result.tools;
  assert.deepEqual(tools.map((t) => t.name), ['get_city_summary', 'get_area', 'place_road', 'zone_area', 'place_structure', 'smart_fill', 'run_time', 'undo']);
  for (const t of tools) { assert.equal(t.inputSchema.type, 'object'); assert.ok(t.description.length > 40); }
  assert.equal(tools.find((t) => t.name === 'get_area').annotations.readOnlyHint, true);
  assert.equal((await call(h, [rpc('ping')])).status, 400);
  assert.equal((await call(h, rpc('resources/list'))).body.error.code, -32601);
});

test('tools/call goes to the paired game; building waits for the player to allow it', async () => {
  const g = fakeGame(), h = makeHandler({ env: { MCP_TOKEN: 'secret' }, relay: g.relay });
  const read = (await call(h, rpc('tools/call', { name: 'get_city_summary', arguments: {} }))).body.result;
  assert.equal(read.isError, false); assert.equal(JSON.parse(read.content[0].text).did, 'get_city_summary'); assert.equal(g.calls.code, 'ABCDEFGH');
  const blocked = (await call(h, rpc('tools/call', { name: 'zone_area', arguments: { zone: 'mixed', x0: 0, z0: 0, x1: 100, z1: 100 } }))).body.result;
  assert.equal(blocked.isError, true); assert.match(blocked.content[0].text, /Allow AI building/);
  g.state.allow = true;
  const ok = (await call(h, rpc('tools/call', { name: 'zone_area', arguments: { zone: 'mixed', x0: 100, z0: 0, x1: 0, z1: 50 } }))).body.result;
  assert.equal(ok.isError, false); assert.deepEqual(g.calls.at(-1), ['zone_area', { zone: 'mixed', density: 'light', x0: 0, z0: 0, x1: 100, z1: 50 }]);
});

test('bad arguments, unknown tools and a missing pairing code come back as tool errors', async () => {
  const g = fakeGame({ allow: true }), h = makeHandler({ env: { MCP_TOKEN: 'secret' }, relay: g.relay });
  const err = async (name, args, opt) => (await call(h, rpc('tools/call', { name, arguments: args }), opt)).body.result;
  assert.match((await err('zone_area', { zone: 'lava', x0: 0, z0: 0, x1: 1, z1: 1 })).content[0].text, /zone must be one of/);
  assert.match((await err('place_road', { type: 'street' })).content[0].text, /lines or a grid/);
  assert.match((await err('zone_area', { zone: 'mixed', polygon: [[0, 0], [1, 1]] })).content[0].text, /three corners/);
  await err('zone_area', { zone: 'office', density: 'dark', polygon: [[0, 0], [100, 0], [50, 80]] });
  assert.deepEqual(g.calls.at(-1)[1], { zone: 'office', density: 'dark', polygon: [0, 0, 100, 0, 50, 80], x0: 0, z0: 0, x1: 100, z1: 80 });
  assert.match((await err('place_road', { lines: [[[0, 0]]] })).content[0].text, /at least two points/);
  assert.match((await err('get_city_summary', {}, { query: '' })).content[0].text, /pairing code/);
  assert.equal((await call(h, rpc('tools/call', { name: 'nuke', arguments: {} }))).body.error.code, -32602);
  const grid = (await call(h, rpc('tools/call', { name: 'place_road', arguments: { grid: { x: 10, z: 20, blocks_x: 40, blocks_z: 6 } } }))).body.result;
  assert.equal(grid.isError, false); assert.deepEqual(g.calls.at(-1)[1].grid, { x: 10, z: 20, bx: 12, bz: 6, w: 96, h: 176, angle: 0 });
  assert.deepEqual(g.calls.at(-1)[1].type, 'street');
});

test('rate limits per pairing on the endpoint and per minute in the game', async () => {
  let t = 0; const now = () => t;
  const g = fakeGame({ allow: true }), h = makeHandler({ env: { MCP_TOKEN: 'secret' }, relay: g.relay, now });
  for (let k = 0; k < 120; k++) await call(h, rpc('ping'));   // pings are not tool calls
  const d = makeDispatcher({ api: { undo: async () => 'ok', get_city_summary: async () => 'ok' }, allowed: () => true, now, limits: { all: 5, build: 2 } });
  assert.equal((await d('undo', {})).ok, true); assert.equal((await d('undo', {})).ok, true);
  assert.match((await d('undo', {})).error, /Rate limit/); assert.equal((await d('get_city_summary', {})).ok, true);
  t += 61000; assert.equal((await d('undo', {})).ok, true);
  const hh = makeHandler({ env: { MCP_TOKEN: 'secret' }, relay: g.relay, now });
  for (let k = 0; k < 120; k++) await call(hh, rpc('tools/call', { name: 'get_city_summary', arguments: {} }));
  assert.match((await call(hh, rpc('tools/call', { name: 'get_city_summary', arguments: {} }))).body.result.content[0].text, /120 calls a minute/);
});

test('the real relay sends a command on the code\'s channel and waits for the matching answer', async () => {
  const sent = [];
  const join = async (name, { onMessage }) => ({ send(event, p) { sent.push([name, event, p]); setTimeout(() => { onMessage('res', { id: 'other', ok: true, result: 'not mine' }); onMessage('res', { id: p.id, ok: true, result: 'mine' }); }, 5); }, close() { sent.push('closed'); } });
  const r = await realRelay('ab cd-efgh', { join }).call('get_area', { x0: 1 });
  assert.deepEqual(r, { id: sent[0][2].id, ok: true, result: 'mine' }); assert.equal(sent[0][0], 'sf7x7-mcp-ABCDEFGH'); assert.equal(sent[0][1], 'cmd'); assert.equal(sent.at(-1), 'closed');
  const silent = await realRelay('ABCDEFGH', { join: async () => ({ send() {}, close() {} }), timeout: 20 }).call('get_city_summary', {});
  assert.equal(silent.ok, false); assert.match(silent.error, /did not answer/);
});

test('pairing codes are 8 characters without look-alikes', () => {
  const codes = new Set(Array.from({ length: 200 }, () => newCode()));
  assert.ok(codes.size > 195);
  for (const c of codes) { assert.match(c, /^[A-HJKMNP-TV-Z2-9]{4}-[A-HJKMNP-TV-Z2-9]{4}$/); assert.equal(normCode(c).length, 8); }
  assert.equal(channelName(' k7q2-xm9p '), 'sf7x7-mcp-K7Q2XM9P');
  assert.equal(toolList().length, 8);
});
