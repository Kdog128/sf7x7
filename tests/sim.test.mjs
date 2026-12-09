// Growth simulation (js/sim.js, js/world.js): tiers, demand, lot fitting and upgrades.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, day, seeded, MISSION, W, sim } from './harness.mjs';
import { MAX_LEVEL } from '../js/buildings.js';

const ZL = { RL: 1, RD: 2, CL: 3, CD: 4, OL: 5, OD: 6, IL: 7, ID: 8 };
// a straight street with zoned strips `depth` cells deep on both sides
function strip(game, zoneId, { len = 400, depth = 6, dz = 0 } = {}) {
  const [x, z0] = MISSION(), z = z0 + dz;
  assert.ok(game.roads.add('street', [x - len / 2, z, x + len / 2, z]).ok);
  const jr = W.toJ(z), i0 = W.toI(x - len / 2 + 10), i1 = W.toI(x + len / 2 - 10), j0 = jr - depth - 2, j1 = jr + depth + 2;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = j * W.GX + i; if (W.land[o] && !W.road[o]) W.zone[o] = zoneId; }
  W.refreshOverlay(i0, j0, i1, j1); W.state.hooks.cellsChanged(i0 - 1, j0 - 1, i1 + 1, j1 + 1);
  return { x, z, i0, i1, j0, j1 };
}

test('tierOf: all 9 tiers at their thresholds and just below', () => {
  W.TIERS.forEach(([name, at], k) => {
    assert.equal(W.TIERS[W.tierOf(at)][0], name, `${name} at ${at}`);
    if (k) assert.equal(W.tierOf(at - 1), k - 1, `just below ${name}`);
  });
  assert.equal(W.tierOf(5_000_000), 8);
  assert.deepEqual(W.TIERS.map((t) => t[0]), ['Rural', 'Hamlet', 'Village', 'Town', 'Big Town', 'Small City', 'City', 'Big City', 'Metropolis']);
});

test('demand: an empty city wants homes; homes without jobs make jobs wanted', () => {
  const game = makeGame(); sim.rand = seeded(1);
  day(game, 1);
  assert.ok(sim.demand.R > 0.2, `R ${sim.demand.R}`);
  strip(game, ZL.RL, { len: 600, depth: 8 }); day(game, 6);
  assert.ok(W.stats.pop > 50, `pop ${W.stats.pop}`);
  assert.equal(W.stats.jobsC + W.stats.jobsO + W.stats.jobsI, 0);
  assert.ok(sim.demand.C > 0.2 && sim.demand.I > 0.2, `C ${sim.demand.C} I ${sim.demand.I}`);
});

test('lot fitting: every grown lot is inside its zone, off the road, and fronts the street', () => {
  const game = makeGame(); sim.rand = seeded(2);
  strip(game, ZL.RL, { len: 500, depth: 6 }); day(game, 10);
  const blds = [...W.buildings.values()]; assert.ok(blds.length > 20, `${blds.length} buildings`);
  for (const b of blds) {
    let front = false;
    for (let j = b.j; j < b.j + b.d; j++) for (let i = b.i; i < b.i + b.w; i++) {
      const o = j * W.GX + i;
      assert.equal(W.zone[o], b.zone, 'lot cell in another zone'); assert.equal(W.road[o], 0, 'lot on a road'); assert.equal(W.bid[o], b.id);
      for (const [di, dj] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const q = (j + dj) * W.GX + i + di; if (W.road[q] & 2) front = true; }
    }
    assert.ok(front, `building ${b.id} has no street frontage`);
    assert.ok(b.w >= 1 && b.d >= 1 && b.w <= 6 && b.d <= 6);
  }
});

test('upgrades: light homes rise to their zone maximum once their blocks fill in', async () => {
  // a 4 x 3 grid of 96 x 80 m blocks: light homes around shops, offices and workshops that supply the jobs
  const game = makeGame(); sim.rand = seeded(3); sim.growth = 2;
  const { makeZoning } = await import('../js/zoning.js'), Z = makeZoning(game.undo), [x0, z0] = MISSION(), bw = 96, bh = 80;
  for (let r = 0; r <= 3; r++) assert.ok(game.roads.add('street', [x0, z0 + r * bh, x0 + 4 * bw, z0 + r * bh]).ok);
  for (let c = 0; c <= 4; c++) assert.ok(game.roads.add('street', [x0 + c * bw, z0, x0 + c * bw, z0 + 3 * bh]).ok);
  const ZR = [[ZL.RL, ZL.RL, ZL.RL, ZL.RL], [ZL.CL, ZL.OL, ZL.OL, ZL.CL], [ZL.RL, ZL.IL, ZL.IL, ZL.RL]];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) assert.equal(Z.fill(x0 + (c + 0.5) * bw, z0 + (r + 0.5) * bh, ZR[r][c]), '');
  day(game, 16); sim.growth = 1;
  const levels = [...W.buildings.values()].filter((b) => b.zone === ZL.RL).map((b) => b.level);
  assert.ok(levels.length > 40, `${levels.length} homes`);
  assert.ok(levels.some((l) => l >= 2), `levels ${[...new Set(levels)]}`);
  assert.ok(levels.every((l) => l <= MAX_LEVEL[ZL.RL]));
});

test('no growth without a road, none on unzoned land', () => {
  const game = makeGame(); sim.rand = seeded(4);
  const [x, z] = MISSION();
  for (let j = W.toJ(z) - 5; j < W.toJ(z); j++) for (let i = W.toI(x - 100); i < W.toI(x + 100); i++) W.zone[j * W.GX + i] = ZL.RL;   // zoned but no street
  W.state.hooks.cellsChanged(W.toI(x - 110), W.toJ(z) - 6, W.toI(x + 110), W.toJ(z) + 1);
  assert.ok(game.roads.add('street', [x - 100, z + 300, x + 100, z + 300]).ok);                 // a street with nothing zoned beside it
  day(game, 6);
  assert.equal(W.stats.count, 0);
});
