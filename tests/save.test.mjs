// Saves in the current format (js/save.js): a full round trip including junction overrides and turned structures,
// and bad files rejected with a clear error.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, day, seeded, MISSION, W, sim, city } from './harness.mjs';
import { serialize, deserialize, importFile } from '../js/save.js';
import { makeZoning } from '../js/zoning.js';
import { place, turnedLot } from '../js/place.js';

const nk = (x, z) => Math.round(x * 10) + '_' + Math.round(z * 10);
function town(game) {
  sim.rand = seeded(5); const Z = makeZoning(game.undo), [x0, z0] = MISSION(), bw = 96, bh = 80;
  for (let r = 0; r <= 2; r++) game.roads.add(r === 1 ? 'avenue' : 'street', [x0, z0 + r * bh, x0 + 3 * bw, z0 + r * bh]);
  for (let c = 0; c <= 3; c++) game.roads.add(c === 1 ? 'avenue' : 'street', [x0 + c * bw, z0, x0 + c * bw, z0 + 2 * bh]);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) Z.fill(x0 + (c + 0.5) * bw, z0 + (r + 0.5) * bh, [[1, 3, 1], [2, 5, 7]][r][c]);
  day(game, 8);
  return { x0, z0, bw, bh };
}

test('round trip: roads, zoning, buildings, clock, junction overrides and a turned structure all come back', () => {
  const game = makeGame(), T = town(game);
  // a junction override, and a fountain turned 30 degrees on open land south of the town
  const jkey = nk(T.x0 + T.bw, T.z0 + T.bh); city.junctions[jkey] = 'stop';
  const L = turnedLot('fountain', T.x0 + 140, T.z0 + 2 * T.bh + 60, Math.PI / 6 - Math.PI / 2);
  game.undo.begin('build'); const f = place(game, 'fountain', L.i, L.j, L.w, L.d, L.front, { turn: L, free: true, quiet: true }); game.undo.commit();
  assert.ok(f && f.yaw, 'turned fountain placed');
  const before = { roads: game.roads.serialize(), zones: serialize(game).zones, blds: [...W.buildings.values()].map((b) => [b.id, b.i, b.j, b.w, b.d, b.zone, b.level, b.sp || 0]).sort((a, b) => a[0] - b[0]), day: sim.day, pop: W.stats.pop };
  const json = JSON.stringify(serialize(game));
  game.resetCity(); assert.equal(W.stats.count, 0);
  deserialize(game, JSON.parse(json));
  assert.deepEqual(game.roads.serialize(), before.roads);
  assert.deepEqual(serialize(game).zones, before.zones);
  assert.deepEqual([...W.buildings.values()].map((b) => [b.id, b.i, b.j, b.w, b.d, b.zone, b.level, b.sp || 0]).sort((a, b) => a[0] - b[0]), before.blds);
  assert.equal(sim.day, before.day); assert.equal(W.stats.pop, before.pop);
  assert.equal(city.junctions[jkey], 'stop');
  const g = [...W.buildings.values()].find((b) => b.sp === 'fountain');
  assert.ok(Math.abs(g.yaw - f.yaw) < 1e-3, `yaw ${g.yaw} vs ${f.yaw}`); assert.equal(g.mw, f.mw); assert.equal(g.md, f.md);
});

test('bad files are rejected with a clear error and leave the city alone', async () => {
  const game = makeGame(); town(game); const n = W.stats.count;
  assert.throws(() => deserialize(game, null), /not a 7x7 city/);
  assert.throws(() => deserialize(game, { app: 'other', roads: [], zones: [] }), /not a 7x7 city/);
  assert.throws(() => deserialize(game, { app: '7x7', roads: 'no', zones: [] }), /not a 7x7 city/);
  assert.throws(() => deserialize(game, { app: '7x7', v: 2, map: 'bay', roads: [], zones: [] }), /old Bay Area map/);
  assert.throws(() => deserialize(game, { app: '7x7', v: 2, map: 'real', roads: [], zones: [] }), (e) => e.map === 'real' && /Real-scale SF/.test(e.message));
  assert.throws(() => deserialize(game, { app: '7x7', v: 2, map: 'compact', grid: [1, 1], roads: [], zones: [] }), /different map size/);
  await assert.rejects(importFile(game, { text: async () => '{ not json' }), /not valid JSON/);
  assert.equal(W.stats.count, n, 'a rejected file does not wipe the city');
});
