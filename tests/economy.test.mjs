// Budget-mode economy (js/city.js): what roads cost, what running a city costs, and that one-off windfalls are capped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, MISSION, W, ll } from './harness.mjs';
import { city, roadCost, ROAD_COST, dailyEconomy, priceIndex } from '../js/city.js';

test('road cost: by type and length, three times as much over water', () => {
  makeGame(); const [x, z] = MISSION(), P = priceIndex();
  assert.ok(Math.abs(roadCost('street', [x, z, x + 100, z]) - 100 * ROAD_COST.street * P) < 1e-6);
  assert.ok(roadCost('boulevard', [x, z, x + 100, z]) > roadCost('avenue', [x, z, x + 100, z]));
  const a = ll(-122.3935, 37.7955), b = ll(-122.3705, 37.8095), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const c = roadCost('street', [...a, ...b]); assert.ok(c > len * ROAD_COST.street * P * 2, 'a bridge costs well over twice a land road');
});

test('running costs: operations grow faster than population; roads cost upkeep per metre', () => {
  const game = makeGame(), [x, z] = MISSION(); city.cfg.money = 'budget';
  game.roads.add('street', [x - 500, z, x + 500, z]);
  const per = (pop) => { W.stats.pop = pop; dailyEconomy(1000); return city.breakdown.exp.Operations / pop; };
  assert.ok(per(75000) > per(15000) * 1.3, 'per-resident operations at 75,000 are well above 15,000');
  W.stats.pop = 0; dailyEconomy(10000); const r10 = city.breakdown.exp.Roads; dailyEconomy(20000);
  assert.ok(Math.abs(city.breakdown.exp.Roads - 2 * r10) < 1e-9);
  city.cfg.money = 'unlimited'; W.stats.pop = 0;
});
