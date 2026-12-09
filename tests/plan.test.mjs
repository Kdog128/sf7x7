// Smart-fill 2.0 planning rules (js/plan.js): plan validation, the built-in planner and the checks layout() makes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FREE, ROAD, BUILT, WATER, STEEP, OUT, validatePlan, localPlan, layout, readPrompt, encodeSite, decodeSite, hashText } from '../js/plan.js';

// a block of open land ringed by roads: w x h cells including the road ring
function block(w = 16, h = 12, opts = {}) {
  const cell = new Uint8Array(w * h), ht = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cell[y * w + x] = x === 0 || y === 0 || x === w - 1 || y === h - 1 ? ROAD : FREE;
  return { w, h, cell, ht, view: null, water: null, style: 'auto', ...opts };
}
const design = (prompt, site, o = {}) => layout(validatePlan(localPlan(prompt, site, { seed: 2 }), site).plan, site, { density: 0.6, seed: 2, ...o });
const cellsOf = (it) => { const out = []; for (let y = it.y; y < it.y + it.d; y++) for (let x = it.x; x < it.x + it.w; x++) out.push([x, y]); return out; };
const kerb = (site, x, y) => [[0, -1], [1, 0], [0, 1], [-1, 0]].some(([dx, dy]) => site.cell[(y + dy) * site.w + x + dx] === ROAD);

test('validatePlan clamps anything a model returns into the site', () => {
  const site = block(10, 8), { plan, fixes } = validatePlan({ zones: [{ kind: 'moat', x: -4, y: 99, w: 50, h: 0 }], paths: [{ from: [0, 0], to: [400, 2] }, { from: 'x' }], focal: { kind: 'statue', x: 3, y: 3 }, seating: { faces: 'up', amount: 'loads' }, edgeTrees: { sides: ['n', 'q', 'n'], spacing: 40 }, lampSpacing: 1, style: 'paris', density: 7 }, site);
  assert.deepEqual(plan.zones, [{ kind: 'lawn', x: 0, y: 7, w: 10, h: 1 }]);
  assert.deepEqual(plan.paths, [{ from: [0, 0], to: [9, 2] }]);
  assert.equal(plan.focal.kind, 'none'); assert.equal(plan.seating.faces, 'path'); assert.equal(plan.seating.amount, 'some');
  assert.deepEqual(plan.edgeTrees, { sides: ['n'], spacing: 6 }); assert.equal(plan.lampSpacing, 3); assert.equal(plan.style, 'auto'); assert.equal(plan.density, 1);
  assert.ok(fixes.length >= 4);
  assert.equal(validatePlan(null, site).plan.zones.length, 0);
  assert.equal(validatePlan({ lampSpacing: 0 }, site).plan.lampSpacing, 0);
});

test('the prompt reader honours negations and named places', () => {
  const I = readPrompt('a plaza with no benches and without any lamps, but trees');
  assert.ok(I.plaza); assert.ok(I.noBench); assert.ok(I.noLamp); assert.ok(!I.noTree);
  const D = readPrompt('Dolores Park on a Saturday');
  assert.ok(D.park && D.play && D.busy); assert.equal(D.style, 'mission');
  assert.equal(readPrompt('a quiet corner in North Beach').style, 'northbeach');
});

test('every placement stays inside the open land, off roads and sidewalks, without overlaps', () => {
  for (const p of ['cozy plaza with a café feel', 'Dolores Park on a Saturday', 'a market square with stalls', 'a park with a bandstand for concerts']) {
    const site = block(18, 14), L = design(p, site), seen = new Set();
    assert.ok(L.items.length > 50, p);
    for (const it of L.items) for (const [x, y] of cellsOf(it)) {
      assert.equal(site.cell[y * site.w + x], FREE, `${p}: ${it.k} on a non-open cell`);
      assert.ok(!seen.has(`${x},${y}`), `${p}: overlap at ${x},${y}`); seen.add(`${x},${y}`);
      if (!['tree', 'palm', 'lamp', 'lantern', 'planter', 'paving', 'lawn', 'path'].includes(it.k)) assert.ok(!kerb(site, x, y), `${p}: ${it.k} blocks the sidewalk`);
    }
  }
});

test('paths connect every entrance', () => {
  const site = block(20, 14), L = design('a neighborhood park', site), net = new Set(L.items.filter((i) => i.k === 'path' || i.k === 'paving').map((i) => `${i.x},${i.y}`));
  assert.ok(L.entrances.length >= 4);
  // flood the path network from the first entrance: every other entrance is reached
  const start = L.entrances[0].join(','), seen = new Set([start]), q = [start];
  while (q.length) { const [x, y] = q.pop().split(',').map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${y + dy}`; if (net.has(k) && !seen.has(k)) { seen.add(k); q.push(k); } } }
  for (const e of L.entrances) assert.ok(seen.has(e.join(',')), `entrance ${e} is not on the path network`);
});

test('nothing goes where no street reaches, on steep ground or in the water', () => {
  const site = block(16, 12);
  for (let y = 4; y < 8; y++) for (let x = 4; x < 9; x++) site.cell[y * site.w + x] = BUILT;          // a building with a courtyard behind it
  for (let y = 5; y < 7; y++) site.cell[y * site.w + 6] = FREE;
  site.cell[1 * site.w + 12] = WATER; site.cell[2 * site.w + 12] = STEEP;
  const L = design('a park', site);
  assert.equal(L.skipped['cells with no street access'], 2);
  for (const it of L.items) for (const [x, y] of cellsOf(it)) assert.ok(!(x === 6 && (y === 5 || y === 6)) && !(x === 12 && y < 3));
  assert.deepEqual(layout(validatePlan({}, site).plan, { ...site, cell: site.cell.map((c) => (c === ROAD ? OUT : c)) }).skipped, { 'no street touches this area': 1 });
});

test('fountains and stages need flat ground, and move to the nearest spot that has it', () => {
  const site = block(16, 12); for (let o = 0; o < site.w * site.h; o++) site.ht[o] = (o % site.w) * 2;   // 2 m per cell, rising east
  const L = layout(validatePlan({ focal: { kind: 'fountain', x: 7, y: 5 }, zones: [{ kind: 'plaza', x: 1, y: 1, w: 14, h: 10 }] }, site).plan, site);
  assert.equal(L.items.filter((i) => i.k === 'fountain').length, 0); assert.ok(L.skipped['fountain: too steep']);
  const flat = block(16, 12), F = layout(validatePlan({ focal: { kind: 'stage', x: 0, y: 0 }, zones: [{ kind: 'lawn', x: 1, y: 1, w: 14, h: 10 }] }, flat).plan, flat).items.find((i) => i.k === 'stage');
  assert.ok(F && F.x >= 2 && F.y >= 2, 'the stage moved off the sidewalk');
});

test('seating faces the focal point or the view', () => {
  const site = block(18, 14), plan = validatePlan({ focal: { kind: 'fountain', x: 8, y: 6 }, seating: { faces: 'focal', amount: 'many' }, zones: [{ kind: 'plaza', x: 1, y: 1, w: 16, h: 12 }] }, site).plan;
  const L = layout(plan, site, { density: 0.8 }), [fx, fy] = L.focal, benches = L.items.filter((i) => i.k === 'bench'), D = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  assert.ok(benches.length >= 6);
  for (const b of benches) { const [dx, dy] = D[b.f]; assert.ok(dx * (fx - b.x) + dy * (fy - b.y) > 0, `bench at ${b.x},${b.y} faces away from the fountain`); }
  const view = block(18, 14, { view: [1, 0] }), V = layout(validatePlan({ seating: { faces: 'view', amount: 'some' }, zones: [{ kind: 'lookout', x: 1, y: 1, w: 16, h: 12 }] }, view).plan, view);
  assert.ok(V.items.filter((i) => i.k === 'bench').every((b) => b.f === 1));
});

test('density follows the slider and the same seed gives the same design', () => {
  const site = block(24, 18), count = (d) => design('a leafy park', site, { density: d }).items.filter((i) => i.k === 'tree' || i.k === 'bench').length;
  assert.ok(count(0.15) < count(0.95));
  assert.deepEqual(design('a plaza', site), design('a plaza', site));
  assert.ok(design('a plaza', site).items.length <= 1600);
});

test('rule-outs reach the layout: no benches, no trees, no lamps', () => {
  const L = design('a park with no benches, no trees and no lamps', block(18, 14));
  assert.ok(!L.items.some((i) => ['bench', 'tree', 'palm', 'lamp'].includes(i.k)));
});

test('neighborhood style changes the furniture', () => {
  const kinds = (style) => new Set(design('a park', block(20, 16, { style })).items.map((i) => i.k));
  assert.ok(kinds('mission').has('palm')); assert.ok(!kinds('marina').has('palm'));
  assert.ok(new Set(design('a lit plaza', block(20, 16, { style: 'chinatown' })).items.map((i) => i.k)).has('lantern'));
});

test('a waterfront promenade runs along the water with seats facing it', () => {
  const w = 14, h = 24, site = block(w, h, { water: [1, 0], view: [1, 0] });
  for (let y = 0; y < h; y++) for (let x = 10; x < w; x++) site.cell[y * w + x] = WATER;
  const L = design('a waterfront promenade with seats facing the bay', site), benches = L.items.filter((i) => i.k === 'bench');
  assert.ok(benches.length >= 8 && benches.every((b) => b.f === 1));
  const prom = L.items.filter((i) => (i.k === 'paving' || i.k === 'path') && i.x >= 7);
  assert.ok(new Set(prom.map((i) => i.y)).size >= h - 4, 'the promenade covers the whole waterfront');
});

test('sites survive the trip to the model and back', () => {
  const site = block(9, 7, { view: [0, -1], water: [1, 0], style: 'mission', name: 'Mission' }); site.ht[20] = 9; site.cell[11] = STEEP;
  const enc = encodeSite(site), back = decodeSite(enc);
  assert.equal(enc.rows[1], '=.^.....=');
  assert.deepEqual([...back.cell], [...site.cell]); assert.equal(back.style, 'mission'); assert.equal(enc.view, 'north'); assert.equal(enc.water, 'east');
  assert.equal(hashText(JSON.stringify(enc)), hashText(JSON.stringify(encodeSite(site))));
});
