// Tech waves (js/tech.js, js/city.js): a boom raises land value near offices more than elsewhere, and a bust takes
// it back below where it started.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, day, seeded, MISSION, W, sim, city } from './harness.mjs';
import { makeZoning } from '../js/zoning.js';
import { recompute, sample, grid } from '../js/city.js';
import { tech, startWave, startBust, techDay } from '../js/tech.js';

function district(game, x0, z0, zid) {   // 3 x 2 blocks of one zone
  const Z = makeZoning(game.undo), bw = 96, bh = 80;
  for (let r = 0; r <= 2; r++) game.roads.add('avenue', [x0, z0 + r * bh, x0 + 3 * bw, z0 + r * bh]);
  for (let c = 0; c <= 3; c++) game.roads.add('street', [x0 + c * bw, z0, x0 + c * bw, z0 + 2 * bh]);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) Z.fill(x0 + (c + 0.5) * bw, z0 + (r + 0.5) * bh, zid);
  return [x0 + 1.5 * bw, z0 + bh];
}

test('a boom lifts land value most near offices; a bust takes it back below the start', () => {
  const game = makeGame(); sim.rand = seeded(8); Math.random = seeded(8);
  const [x, z] = MISSION(), offices = district(game, x, z, 6), homes = district(game, x, z + 1100, 1);
  day(game, 10);
  assert.ok(W.stats.jobsO > 50, `office jobs ${W.stats.jobsO}`);
  const lv = (p) => sample(grid.lv, p[0], p[1]);
  tech.random = false; city.heat = 0; recompute();
  const o0 = lv(offices), h0 = lv(homes);
  startWave('Test wave', 0.8, 4, 2); for (let k = 0; k < 6; k++) techDay(); recompute();
  assert.ok(city.heat > 0.5, `heat ${city.heat}`);
  const o1 = lv(offices), h1 = lv(homes);
  assert.ok(o1 > o0 + 0.05, `offices ${o0.toFixed(3)} -> ${o1.toFixed(3)}`);
  assert.ok(o1 - o0 > (h1 - h0) * 1.5, `boom is local: offices +${(o1 - o0).toFixed(3)}, homes 1.1 km away +${(h1 - h0).toFixed(3)}`);
  startBust(1.5); for (let k = 0; k < 4; k++) techDay(); recompute();
  assert.ok(city.heat < 0, `heat ${city.heat}`);
  assert.ok(lv(offices) < o0, `bust: offices ${o0.toFixed(3)} -> ${lv(offices).toFixed(3)}`);
});
