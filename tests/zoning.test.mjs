// Zoning tools (js/zoning.js): brush, block fill, rectangle and de-zone, each undoable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, MISSION, W, cellAt } from './harness.mjs';
import { makeZoning } from '../js/zoning.js';

const count = (z) => { let n = 0; for (let o = 0; o < W.zone.length; o++) if (W.zone[o] === z) n++; return n; };
function block(game, w = 160, h = 112) {   // four streets around an empty block
  const [x, z] = MISSION();
  for (const p of [[x, z, x + w, z], [x + w, z, x + w, z + h], [x + w, z + h, x, z + h], [x, z + h, x, z]]) assert.ok(game.roads.add('street', p).ok);
  return { x, z, w, h };
}

test('brush paints a disc of cells and skips the road', () => {
  const game = makeGame(), Z = makeZoning(game.undo), [x, z] = MISSION();
  game.roads.add('street', [x - 100, z, x + 100, z]);
  game.undo.begin('zone'); Z.disc(x, z, 1, 7); game.undo.commit();
  const n = count(1); assert.ok(n > 20 && n < 49, `${n} cells`);
  assert.equal(W.zone[cellAt(x, z)], 0, 'road cell stays unzoned');
  game.undo.begin('zone'); Z.disc(x, z - 40, 3, 1); game.undo.commit();
  assert.equal(count(3), 1, 'a brush of 1 is a single cell');
});

test('rectangle paints every land cell between two points', () => {
  const game = makeGame(), Z = makeZoning(game.undo), [x, z] = MISSION();
  const a = { x: x - 40, z: z - 40 }, b = { x: x + 39, z: z - 1 };
  game.undo.begin('zone'); Z.rect(a, b, 5); game.undo.commit();
  assert.equal(count(5), (W.toI(b.x) - W.toI(a.x) + 1) * (W.toJ(b.z) - W.toJ(a.z) + 1));
});

test('block fill zones exactly the land inside four streets, as one undo step', () => {
  const game = makeGame(), Z = makeZoning(game.undo), B = block(game);
  assert.equal(Z.fill(B.x + B.w / 2, B.z + B.h / 2, 2), '');
  const n = count(2); assert.ok(n > 150 && n < (B.w / 8) * (B.h / 8), `${n} cells`);
  assert.equal(W.zone[cellAt(B.x - 30, B.z + B.h / 2)], 0, 'nothing outside the block');
  assert.equal(game.undo.undo(), 'zone'); assert.equal(count(2), 0);
  assert.equal(game.undo.redo(), 'zone'); assert.equal(count(2), n);
});

test('block fill refuses roads and areas that are not enclosed', () => {
  const game = makeGame(), Z = makeZoning(game.undo), [x, z] = MISSION();
  game.roads.add('street', [x - 100, z, x + 100, z]);
  assert.equal(Z.fill(x, z, 1), 'Click inside a block, not on a road');
  assert.equal(Z.fill(x, z - 60, 1), 'This area is not enclosed by roads');
  assert.equal(count(1), 0);
});

test('de-zone clears zoning and removes the growth buildings on it, and undo brings them back', async () => {
  const game = makeGame(), Z = makeZoning(game.undo), B = block(game);
  Z.fill(B.x + B.w / 2, B.z + B.h / 2, 1);
  const { day, seeded, sim } = await import('./harness.mjs'); sim.rand = seeded(9); day(game, 8);
  const built = W.stats.count; assert.ok(built > 5, `${built} buildings`);
  game.undo.begin('zone'); Z.rect({ x: B.x, z: B.z }, { x: B.x + B.w, z: B.z + B.h }, 0); game.undo.commit();
  assert.equal(count(1), 0); assert.equal(W.stats.count, 0);
  game.undo.undo(); assert.equal(W.stats.count, built); assert.ok(count(1) > 150);
});
