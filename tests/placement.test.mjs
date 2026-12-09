// Placement and snapping (js/snap.js, place.js snapToStreet): the street a lot faces, its setback, road angle and
// midpoint snaps, and a row of buildings through undo, redo and a save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, W, MISSION } from './harness.mjs';
import { pickStreet, snapAngle, refsNear, midpointSnap, pointAt, MIN_SEG } from '../js/snap.js';
import { snapToStreet, placeLot, lotCentre } from '../js/place.js';
import { ROAD_TYPES } from '../js/roads.js';
import { serialize, deserialize } from '../js/save.js';

const deg = (r) => (r * 180) / Math.PI;
function arena() {
  const g = makeGame(), [x, z] = MISSION(), add = (t, pts) => { const r = g.roads.add(t, pts); assert.ok(r.ok, r.reason); };
  add('street', [x - 200, z - 300, x + 200, z - 300]);                                   // two streets 44 m apart
  add('street', [x - 200, z - 256, x + 200, z - 256]);
  add('avenue', [x - 200, z + 200, x + 200, z + 200]); add('street', [x, z + 120, x, z + 280]);   // a corner
  add('street', [x - 260, z, x - 260 + 200 * Math.cos(0.5236), z - 200 * Math.sin(0.5236)]);      // 30° diagonal
  return { g, x, z };
}

test('the street a lot faces does not flip while the cursor jitters between two close streets', () => {
  const { g, x, z } = arena(); let prev = null, flips = 0;
  for (let k = 0; k < 30; k++) { const p = pickStreet(g.roads, x - 50 + k, z - 278 + (k % 2 ? 0.6 : -0.6), 70, prev); if (prev != null && p.seg.id !== prev) flips++; prev = p.seg.id; }
  assert.equal(flips, 0);
  // but it does change once the cursor is clearly by the other street
  const other = pickStreet(g.roads, x, z - 278, 70, null).seg.id === prev ? z - 256 : z - 300;
  assert.notEqual(pickStreet(g.roads, x, other + 4, 70, prev).seg.id, prev);
});

test('at a corner the bigger street wins', () => {
  const { g, x, z } = arena();
  for (const [dx, dz] of [[24, -26], [30, -30], [26, -40], [40, -28]]) assert.equal(pickStreet(g.roads, x + dx, z + 200 + dz, 70).seg.type, 'avenue', `${dx},${dz}`);
  // even when the side street was the one shown a moment ago
  const side = pickStreet(g.roads, x + 6, z + 150, 70); assert.equal(side.seg.type, 'street');
  assert.equal(pickStreet(g.roads, x + 24, z + 174, 70, side.seg.id).seg.type, 'avenue');
});

test('an even setback along a diagonal street', () => {
  const { g, x, z } = arena(), seg = [...g.roads.segs.values()].find((s) => Math.abs(deg(Math.atan2(s.pts[3] - s.pts[1], s.pts[2] - s.pts[0])) + 30) < 1), gaps = [];
  for (let s = 40; s <= 160; s += 10) {
    const [px, pz] = pointAt(seg, s), nx = Math.sin(-0.5236), nz = Math.cos(0.5236), L = snapToStreet(g, 'police', px - nx * 30, pz - nz * 30, 70);
    const [cx, cz] = lotCentre({ ...L, i: L.i, j: L.j }), deep = ((L.front & 1 ? 4 : 5) * 8) / 2, rt = ROAD_TYPES.street, n = g.roads.nearestSeg(cx, cz, 80);
    gaps.push(Math.hypot(n.x - cx, n.z - cz) - deep - rt.half - rt.walk);
  }
  assert.ok(Math.max(...gaps) - Math.min(...gaps) <= 0.6, `gaps ${gaps.map((v) => v.toFixed(1)).join(' ')}`);
  void x; void z;
});

test('road angles snap in 15° steps from the street nearby: parallel and perpendicular are exact', () => {
  const { g, x, z } = arena(), seg = [...g.roads.segs.values()].find((s) => Math.abs(deg(Math.atan2(s.pts[3] - s.pts[1], s.pts[2] - s.pts[0])) + 30) < 1);
  const [sx, sz] = pointAt(seg, 100), a0 = Math.atan2(seg.pts[3] - seg.pts[1], seg.pts[2] - seg.pts[0]);
  // 87° off, starting on the street: comes out at 90°
  const from = { x: sx, z: sz }, e = snapAngle(from, sx + Math.cos(a0 + 1.5184) * 80, sz + Math.sin(a0 + 1.5184) * 80, refsNear(g.roads, from, sx, sz));
  assert.ok(e); assert.ok(Math.abs(deg(Math.atan2(e.z - sz, e.x - sx) - a0) - 90) < 0.01);
  // 3° off parallel, 20 m beside it: parallel
  const f2 = { x: sx - Math.sin(a0) * 20 - 40, z: sz + Math.cos(a0) * 20 }, end = { x: f2.x + Math.cos(a0 + 0.0524) * 90, z: f2.z + Math.sin(a0 + 0.0524) * 90 };
  const p = snapAngle(f2, end.x, end.z, refsNear(g.roads, f2, end.x, end.z)); assert.ok(p); assert.ok(Math.abs(Math.atan2(p.z - f2.z, p.x - f2.x) - a0) < 1e-6);
  // far from any step: left alone
  assert.equal(snapAngle({ x: 0, z: 0 }, 100, 100 * Math.tan(0.13), [0]), null);
  void x; void z;
});

test('a road ending near the middle of a straight road joins it there, and the junction is built', () => {
  const { g, x, z } = arena(), m = midpointSnap(g.roads, x + 6, z - 300 + 6);
  assert.ok(m && m.mid); assert.ok(Math.abs(m.x - x) < 0.1 && Math.abs(m.z - (z - 300)) < 0.1);   // roads keep 0.1 m
  const r = g.roads.add('street', [x, z - 420, m.x, m.z]); assert.ok(r.ok, r.reason);
  assert.equal(g.roads.degree(m.x, m.z), 3);
  assert.ok(MIN_SEG >= 10);
});

test('a row of buildings is one undo step, comes back with redo, and survives a save', () => {
  const { g, x, z } = arena(), before = W.stats.count, ids = [];
  g.undo.begin('build');
  for (const dx of [-120, -70, -20]) { const L = snapToStreet(g, 'police', x + dx, z - 330, 70); const b = placeLot(g, 'police', L); assert.ok(b); ids.push(b.id); }
  g.undo.commit();
  assert.equal(W.stats.count, before + 3);
  g.undo.undo(); assert.equal(W.stats.count, before);
  g.undo.redo(); assert.equal(W.stats.count, before + 3);
  const d = serialize(g); deserialize(g, d); assert.equal(W.stats.count, before + 3);
});
