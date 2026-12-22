// The geometry and bookkeeping behind the graphics: trees and their levels of detail, the landmark bridges' decks,
// zebra crossings, the shoreline texture and the noise everything samples. Shaders are checked in the browser
// (qa/smoke.mjs fails on any compile error).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { noiseTex, atmosUniforms } from '../js/atmos.js';
import { MAP, ll, coastTexture, coastDist, sculpt, setEdits, buildForests } from '../js/terrain.js';
import { CELL, CH, CXN, toI, toJ } from '../js/world.js';
import { TreeField, TREE, BROAD, TALL, PALM, YARD, STREET, WILD } from '../js/foliage.js';
import { MeshBuilder, emitBuilding, tree } from '../js/buildings.js';
import { BRIDGES } from '../js/structures.js';
import '../js/blocks.js';
import { RoadRenderer } from '../js/roads.js';
import * as models from '../js/models.js';
import { makeGame } from './harness.mjs';

const finite = (a, what) => { for (let k = 0; k < a.length; k++) if (!Number.isFinite(a[k])) assert.fail(`${what} has ${a[k]} at ${k}`); };
const at = (x, z, kind = BROAD, h = 8) => [x, 0, z, h, 2.6, 0, 90, 120, 60, kind];
const chunk = (x, z) => Math.floor((z - MAP.minZ) / (CELL * CH)) * CXN + Math.floor((x - MAP.minX) / (CELL * CH));
const drawn = (t) => t.lods.map((row) => row.map((m) => m.count));

test('the shared noise is centred and every fogged material gets it', () => {
  const d = noiseTex.image.data; for (let c = 0; c < 4; c++) { let s = 0; for (let k = c; k < d.length; k += 4) s += d[k]; assert.ok(Math.abs(s / (d.length / 4) - 127.5) < 2, `channel ${c}`); }
  for (const k of ['basic', 'lambert', 'standard']) for (const u of Object.keys(atmosUniforms)) assert.ok(THREE.ShaderLib[k].uniforms[u], `${k} ${u}`);
  assert.match(THREE.ShaderChunk.lights_fragment_begin, /atCloud/, 'the patch found its place in this version of three.js');
});

test('trees move through near, mid and far as the eye backs away, and planted ones stop', () => {
  const t = new TreeField(new THREE.Scene()), eye = (y) => { t.update({ x: 0, y, z: 0 }); return drawn(t); };
  t.set(STREET, chunk(0, 0), [...at(0, 0), ...at(5, 5, PALM)]); t.plantWild(at(40, 40, TALL));
  assert.deepEqual(eye(50), [[1, 0, 0], [1, 0, 0], [1, 0, 0]]);
  assert.deepEqual(eye(700), [[0, 1, 0], [0, 1, 0], [0, 1, 0]]);
  assert.deepEqual(eye(3000), [[0, 0, 1], [0, 0, 1], [0, 0, 1]]);
  assert.deepEqual(eye(9000), [[0, 0, 0], [0, 0, 1], [0, 0, 0]], 'the wild woods still show');
  t.setQuality('low'); assert.deepEqual(eye(50), [[0, 1, 0], [0, 1, 0], [0, 1, 0]], 'Low never draws leaf cards');
});

test('clearing land fells wild trees, a new city grows them back, and street trees are left alone', () => {
  const t = new TreeField(new THREE.Scene()), n = () => { t.update({ x: 0, y: 50, z: 0 }); return t.count; };
  t.plantWild([...at(10, 10), ...at(100, 100)]); t.set(STREET, chunk(12, 12), at(12, 12)); assert.equal(n(), 3);
  t.clearRect(0, 0, 50, 50); assert.equal(n(), 2); t.reset(); assert.equal(n(), 3); t.clear(STREET); assert.equal(n(), 2);
});

test('the tree lists grow past their first size without losing a tree', () => {
  const t = new TreeField(new THREE.Scene()), l = []; for (let k = 0; k < 1500; k++) l.push(...at(k % 40, Math.floor(k / 40)));
  t.set(YARD, chunk(20, 20), l); t.update({ x: 0, y: 60, z: 0 }); assert.equal(t.count, 1500);
  const m = t.lods[BROAD][0]; assert.ok(m.instanceMatrix.count >= 1500); assert.equal(m.instanceMatrix.array[1499 * 16 + 12], 1499 % 40); finite(m.instanceMatrix.array, 'matrices');
});

test('tree and people models have no bad normals', () => {
  const t = new TreeField(new THREE.Scene());
  for (const g of [...t.lods.flat().map((m) => m.geometry), models.person(), models.person(true), models.figure()]) {
    finite(g.attributes.position.array, 'position'); const n = g.attributes.normal.array; finite(n, 'normal'); for (let k = 0; k < n.length; k += 3) assert.ok(Math.hypot(n[k], n[k + 1], n[k + 2]) > 0.2, 'a normal is close to zero');
  }
});

test('a turned plaza turns its trees with it', () => {
  const b = { id: 1, i: toI(200), j: toJ(200), w: 1, d: 1, mw: 4, md: 1, yaw: Math.PI / 2, cx: 204, cz: 204, sp: 'tree', seed: 5, front: 0, height: 9, floors: 0, birth: -100 }, plain = { ...b, yaw: 1e-9 };
  const list = (q) => { const m = new MeshBuilder(); m.trees = []; emitBuilding(m, q); return m.trees; }, a = list(plain), t = list(b); assert.ok(a.length >= TREE && a.length === t.length);
  for (let o = 0; o < a.length; o += TREE) { assert.ok(Math.abs(t[o] - 204 + (a[o + 2] - 204)) < 1e-3 && Math.abs(t[o + 2] - 204 - (a[o] - 204)) < 1e-3, 'a quarter turn'); }
});

test('the placement ghost still models its own trees', () => { const m = new MeshBuilder(); tree(m, 0, 0, 0, 8, 2.5, [90, 120, 60]); assert.ok(m.n > 30); });

test('a long road draws its trees by where they stand, not by the chunk it starts in', () => {
  const t = new TreeField(new THREE.Scene()), l = [], n = 61; for (let k = 0; k < n; k++) l.push(...at(k * 100, 0)); t.set(STREET, chunk(0, 0), l);
  for (const q of ['low', 'high']) {
    t.setQuality(q); const [near, mid, end] = { low: [0, 700, 2600], high: [340, 1300, 6000] }[q];
    for (const x of [0, 3000, 6000]) { t.update({ x, y: 0, z: 40 }); const d = Array.from({ length: n }, (_, k) => Math.hypot(k * 100 - x, 40)), want = [0, 0, 0]; for (const v of d) if (v <= end) want[v < near ? 0 : v < mid ? 1 : 2]++; assert.deepEqual(t.lods[BROAD].map((m) => m.count), want, `${q} at ${x} m`); }
  }
});

test('the woods stay off the water', () => { const t = new TreeField(new THREE.Scene()), n = buildForests(t); assert.ok(n > 500, `${n} trees`); for (const l of t.parts[WILD].values()) for (let o = 0; o < l.length; o += TREE) assert.ok(coastDist(l[o], l[o + 2]) >= 25); });

test('both landmark bridges have a roadway from end to end', () => {
  for (const [key, cfg] of Object.entries(BRIDGES)) {
    const [x, z] = ll(...cfg.a), m = new MeshBuilder(); emitBuilding(m, { id: 1, i: toI(x), j: toJ(z), w: 3, d: 3, sp: key, seed: 3, front: 0, height: 30, floors: 0, birth: -100 });
    finite(m.pos.subarray(0, m.n * 3), key); const A = ll(...cfg.a), B = ll(...cfg.b), L = Math.hypot(B[0] - A[0], B[1] - A[1]), hit = new Set(), top = new Map();
    for (let k = 0; k < m.n; k++) { const r = m.col[k * 3], g = m.col[k * 3 + 1], b = m.col[k * 3 + 2]; if (r === 0x5b && g === 0x5c && b === 0x5e) hit.add(Math.round((((m.pos[k * 3] - A[0]) * (B[0] - A[0]) + (m.pos[k * 3 + 2] - A[1]) * (B[1] - A[1])) / L / L) * 20)); }
    for (let k = 0; k <= 20; k++) assert.ok(hit.has(k), `${key} has no deck at ${k * 5}%`);
    for (let k = 0; k < m.n; k++) if (m.col[k * 3] === 0x5b && m.col[k * 3 + 1] === 0x5c) { const s = Math.round((((m.pos[k * 3] - A[0]) * (B[0] - A[0]) + (m.pos[k * 3 + 2] - A[1]) * (B[1] - A[1])) / L)); top.set(s, Math.max(top.get(s) ?? -99, m.pos[k * 3 + 1])); }
    const run = [...top].filter(([s]) => s > L * cfg.towers.at(-1) + 20).sort((p, q) => p[0] - q[0]); for (let k = 1; k < run.length; k++) if (run[k][0] - run[k - 1][0] > 4) assert.ok((run[k][1] - run[k - 1][1]) / (run[k][0] - run[k - 1][0]) < 0.1, `${key} climbs too steeply at ${run[k][0]} m`);
  }
});

test('zebra crossings where streets meet, none on highways or at dead ends', () => {
  const crossings = (type) => {
    const game = makeGame(); const [x, z] = ll(-122.435, 37.765); assert.ok(game.roads.add(type, [x - 90, z, x + 90, z]).ok); assert.ok(game.roads.add(type, [x, z - 90, x, z + 90]).ok);
    let len = 0; const rr = new RoadRenderer(new THREE.Scene(), game.roads, { batch: { set() {} }, trees: { set() {} } }), set = rr.batch.set.bind(rr.batch); rr.batch.set = (s, c, p) => { if (p) for (let k = 0; k < p.n; k += 4) if (p.win[k * 4] === 8) len += Math.abs(p.uv[k * 2 + 1] - p.uv[k * 2 + 3]); set(s, c, p); };   // each quad starts with the two ends of one side
    for (const c of new Set([...game.roads.chunkSegs.entries()].filter(([, s]) => s.size).map(([c]) => c))) rr.rebuild(c); return Math.round(len * 10) / 10;
  };
  assert.equal(crossings('street'), 12, 'four of them, 3 m deep'); assert.equal(crossings('highway'), 0);
});

test('the shoreline texture follows terraforming', () => {
  const T = coastTexture(), [x, z] = ll(-122.3935, 37.7990), R = 12, W = T.image.width, o = (px, pz) => Math.floor((pz - MAP.minZ) / R) * W + Math.floor((px - MAP.minX) / R); let sx = x; while (coastDist(sx, z) > -40) sx += 12;
  assert.ok(T.image.data[o(sx, z)] > 20, 'open water'); const v = T.version; sculpt(sx, z, 90, 'fill', 1); assert.equal(T.image.data[o(sx, z)], 0, 'filled land'); assert.ok(T.version > v); setEdits([]); assert.ok(T.image.data[o(sx, z)] > 20, 'and back to water');
});
