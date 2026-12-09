// Undo and redo (js/undo.js) for roads, zoning, bulldozing and fills, as the tools use them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, day, seeded, MISSION, W, sim } from './harness.mjs';
import { makeZoning } from '../js/zoning.js';
import { smartFill } from '../js/place.js';

const zoned = () => { let n = 0; for (let o = 0; o < W.zone.length; o++) if (W.zone[o]) n++; return n; };
const roadCells = () => { let n = 0; for (let o = 0; o < W.road.length; o++) if (W.road[o]) n++; return n; };

test('roads: undo removes a road (and its split pieces), redo puts it back', () => {
  const game = makeGame(), [x, z] = MISSION();
  game.undo.begin('road'); game.roads.add('street', [x - 150, z, x + 150, z]); game.undo.commit();
  const cells1 = roadCells();
  game.undo.begin('road'); game.roads.add('street', [x, z - 150, x, z + 150]); game.undo.commit();
  assert.equal(game.roads.segs.size, 4);
  assert.equal(game.undo.undo(), 'road'); assert.equal(game.roads.segs.size, 1); assert.equal(roadCells(), cells1);
  assert.equal(game.undo.redo(), 'road'); assert.equal(game.roads.segs.size, 4);
  game.undo.undo(); game.undo.undo(); assert.equal(game.roads.segs.size, 0); assert.equal(roadCells(), 0);
  assert.equal(game.undo.undo(), null, 'nothing left to undo');
});

test('zoning: a brush stroke and a block fill are one step each', () => {
  const game = makeGame(), Z = makeZoning(game.undo), [x, z] = MISSION();
  game.undo.begin('zone'); for (let k = 0; k < 10; k++) Z.disc(x + k * 6, z, 1, 3); game.undo.commit();
  const n = zoned(); assert.ok(n > 20);
  game.undo.undo(); assert.equal(zoned(), 0); game.undo.redo(); assert.equal(zoned(), n);
});

test('bulldoze: removed buildings and roads return on undo, go again on redo', () => {
  const game = makeGame(), Z = makeZoning(game.undo), [x, z] = MISSION(); sim.rand = seeded(6);
  game.roads.add('street', [x - 150, z, x + 150, z]);
  game.undo.begin('zone'); Z.rect({ x: x - 140, z: z - 40 }, { x: x + 140, z: z - 6 }, 1); game.undo.commit();
  day(game, 8); const n = W.stats.count, pop = W.stats.pop; assert.ok(n > 5);
  const ids = [...W.buildings.keys()].slice(0, 3);
  game.undo.begin('bulldoze'); for (const id of ids) game.undo.logBuilding(W.removeBuilding(id)); game.undo.commit();
  assert.equal(W.stats.count, n - 3);
  game.undo.undo(); assert.equal(W.stats.count, n); assert.equal(W.stats.pop, pop); for (const id of ids) assert.ok(W.buildings.has(id));
  game.undo.redo(); assert.equal(W.stats.count, n - 3);
});

test('a road through buildings demolishes them, and undo restores road and buildings together', () => {
  const game = makeGame(), Z = makeZoning(game.undo), [x, z] = MISSION(); sim.rand = seeded(7);
  game.roads.add('street', [x - 150, z, x + 150, z]);
  game.undo.begin('zone'); Z.rect({ x: x - 140, z: z - 40 }, { x: x + 140, z: z - 6 }, 1); game.undo.commit();
  day(game, 8); const n = W.stats.count;
  game.undo.begin('road'); game.roads.add('avenue', [x, z, x, z - 100]); game.undo.commit();
  assert.ok(W.stats.count < n, 'the new road cleared buildings');
  game.undo.undo(); assert.equal(W.stats.count, n);
});

test('fills: Smart-fill places street furniture as one step', () => {
  const game = makeGame(), [x, z] = MISSION();
  game.roads.add('street', [x - 100, z, x + 100, z]);
  const placed = smartFill(game, { x: x - 90, z: z - 60 }, { x: x + 90, z: z - 6 }, { tree: true, bench: true, lamp: true }, 0.8);
  assert.ok(placed > 10, `${placed} items`); assert.equal(W.stats.count, placed);
  assert.equal(game.undo.undo(), 'smart-fill'); assert.equal(W.stats.count, 0);
  assert.equal(game.undo.redo(), 'smart-fill'); assert.equal(W.stats.count, placed);
});

test('Budget mode: undo gives back what a building cost, redo charges it again', async () => {
  const game = makeGame(), [x, z] = MISSION(), { city } = await import('../js/city.js'), { place, costOf } = await import('../js/place.js');
  city.cfg.money = 'budget'; city.treasury = 100000;
  game.undo.begin('build'); const b = place(game, 'fountain', W.toI(x), W.toJ(z), 2, 2, 2, { quiet: true }); game.undo.commit();
  const cost = costOf('fountain', 2, 2); assert.ok(b && cost > 0);
  assert.equal(city.treasury, 100000 - cost);
  game.undo.undo(); assert.equal(city.treasury, 100000); assert.equal(W.stats.count, 0);
  game.undo.redo(); assert.equal(city.treasury, 100000 - cost); assert.equal(W.stats.count, 1);
  city.cfg.money = 'unlimited';
});
