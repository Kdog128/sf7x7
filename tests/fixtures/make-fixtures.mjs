// Writes the legacy save fixtures used by tests/save-legacy.test.mjs: a small grown district on the real-scale map,
// saved in the v1 shape (ca2bf97..7186ce2: no map, no city/tech/culture, 11-column buildings) and the first v2 shape
// (7186ce2: map, year0, terra, city, tech, culture, 14-column buildings, no areas, no building extras).
//   MAP7=real node --import ./tests/setup.mjs tests/fixtures/make-fixtures.mjs
import { writeFileSync } from 'node:fs';
import { makeGame, day, seeded, ll, W, sim } from '../harness.mjs';
import { makeZoning } from '../../js/zoning.js';
import { serialize } from '../../js/save.js';

const game = makeGame(); sim.rand = seeded(11);
const Z = makeZoning(game.undo), [x0, z0] = ll(-122.4194, 37.7599), bw = 96, bh = 80;
for (let r = 0; r <= 2; r++) game.roads.add(r === 1 ? 'avenue' : 'street', [x0, z0 + r * bh, x0 + 3 * bw, z0 + r * bh]);
for (let c = 0; c <= 3; c++) game.roads.add('street', [x0 + c * bw, z0, x0 + c * bw, z0 + 2 * bh]);
const ZR = [[1, 3, 1], [2, 5, 7]];
for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) Z.fill(x0 + (c + 0.5) * bw, z0 + (r + 0.5) * bh, ZR[r][c]);
day(game, 12);
const d = serialize(game), when = '2026-11-10T12:00:00.000Z';
const v1 = { app: '7x7', v: 1, savedAt: when, grid: d.grid, day: d.day, time: d.time, growth: d.growth, speed: d.speed, pop: d.pop, cam: d.cam, roads: d.roads, zones: d.zones, buildings: d.buildings.map((b) => b.slice(0, 11)), nextId: d.nextId };
const v2 = { app: '7x7', v: 2, map: 'real', savedAt: when, grid: d.grid, day: d.day, time: d.time, growth: d.growth, speed: d.speed, year0: d.year0, pop: d.pop, cam: d.cam, roads: d.roads, zones: d.zones, buildings: d.buildings.map((b) => b.slice(0, 14)), nextId: d.nextId, terra: [], city: d.city, tech: d.tech, culture: d.culture };
writeFileSync(new URL('./save-v1.json', import.meta.url), JSON.stringify(v1));
writeFileSync(new URL('./save-v2-early.json', import.meta.url), JSON.stringify(v2));
console.log({ buildings: d.buildings.length, roads: d.roads.length, pop: d.pop, bytes: [JSON.stringify(v1).length, JSON.stringify(v2).length] });
