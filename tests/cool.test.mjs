// Frame pacing, Automatic graphics, the Blender model pack and what is built from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { makePace, makeAuto, RATE } from '../js/pace.js';
import { models, unpack, stamp, toGeometry, onModels } from '../js/assets.js';
import { MeshBuilder, prim } from '../js/buildings.js';
import { emitterOf, CAT, BRIDGES } from '../js/structures.js';
import '../js/landmarks.js';
import { makeSails } from '../js/sails.js';
import { coastDist } from '../js/terrain.js';

const file = async () => { const b = await readFile(new URL('../assets/models.bin', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const page = () => { const on = {}; return { on, focus: true, win: { addEventListener: (e, f) => { on[e] = f; } }, doc: { hasFocus() { return p.focus; } } }; };
let p;
const drawn = (pace, hz, moving, paused, from = 1e6) => { let n = 0; for (let k = 0; k < hz * 2; k++) if (pace.due(from + (k * 1000) / hz, moving, paused)) n++; return n / 2; };

test('draws at the full rate only while something is happening', () => {
  p = page(); const pace = makePace(p.win, p.doc);
  for (const hz of [60, 120]) {
    assert.equal(drawn(pace, hz, true, false), 60, `camera moving on a ${hz} Hz screen`); assert.equal(drawn(pace, hz, false, false, 2e6), 30, 'watching the city'); assert.equal(drawn(pace, hz, false, true, 3e6), 20, 'paused');
    p.focus = false; assert.equal(drawn(pace, hz, false, false, 4e6), 15, 'in the background'); p.focus = true;
  }
  pace.full = true; assert.equal(drawn(pace, 60, false, false, 5e6), 60, 'Always 60');
  pace.full = false; const now = performance.now(); assert.equal(pace.want(now, false, false), RATE.idle); p.on.wheel(); assert.equal(pace.want(performance.now(), false, false), RATE.active, 'input brings it straight back'); assert.equal(pace.want(performance.now() + 5000, false, false), RATE.idle);
});

test('a still camera counts as still, and shadows are drawn less often than frames', () => {
  p = page(); const pace = makePace(p.win, p.doc), rig = { target: { x: 100, z: 200 }, dist: 900, yaw: 0.4, pitch: 0.5 };
  pace.moved(rig); assert.equal(pace.moved(rig), false); rig.target.x += 0.05; assert.equal(pace.moved(rig), false); rig.target.x += 5; assert.equal(pace.moved(rig), true); rig.yaw += 0.01; assert.equal(pace.moved(rig), true);
  const count = (dist, fps) => { pace.fps = fps; let n = 0; for (let k = 0; k < 60; k++) if (pace.shadows(dist)) n++; return n; };
  assert.equal(count(300, 60), 30); assert.equal(count(300, 30), 60); assert.equal(count(4000, 60), 10);
});

test('a gliding camera keeps the full rate on a fast screen, where it only moves in drawn frames', () => {
  p = page(); const pace = makePace(p.win, p.doc), rig = { target: { x: 0, z: 0 }, dist: 900, yaw: 0, pitch: 0.5 }; let n = 0;
  for (let k = 0; k < 240; k++) if (pace.due(1e6 + (k * 1000) / 120, pace.moved(rig), false)) { n++; rig.target.x += 5; } assert.ok(n >= 118, `${n / 2} frames a second`);
});

test('Automatic graphics steps down when frames come late, and does not hunt', () => {
  let level = 4, changes = 0; const a = makeAuto({ down() { if (!level) return false; level--; changes++; return true; }, up() { if (level < 4) { level++; changes++; } } }), run = (secs, rate) => { for (let s = 0; s < secs; s++) { const got = rate(); for (let k = 0; k < got; k++) a.frame(1 / got, 60); } };
  run(20, () => 60); assert.equal(level, 4, 'left alone when it keeps up');
  run(600, () => (level >= 3 ? 38 : 60)); assert.ok(level <= 3, 'steps down'); assert.ok(changes <= 14, `settles: ${changes} changes in ten minutes`);
  let idle = 4; const b = makeAuto({ down() { idle--; return true; }, up() {} }); for (let k = 0; k < 900; k++) b.frame(1 / 30, 30); assert.equal(idle, 4, 'thirty frames a second is not late when thirty were asked for');
});

test('the model pack unpacks, and every model is sound', async () => {
  assert.equal(stamp(new MeshBuilder(), 'coit', 0, 0, 0), false, 'nothing is stamped before the pack has loaded'); let told = 0; onModels(() => told++);
  const got = await unpack(await file()); assert.ok(got.size >= 15);
  for (const [name, g] of got) {
    assert.equal(g.ni % 3, 0, name); let hi = 0; for (const i of g.idx) if (i > hi) hi = i; assert.ok(hi < g.n, `${name} points past its vertices`);
    for (let i = 0; i < g.n; i++) assert.ok(Math.hypot(g.nrm[i * 3], g.nrm[i * 3 + 1], g.nrm[i * 3 + 2]) > 100, `${name} has a normal of no length`);
    models.set(name, g); const geo = toGeometry(name); for (const v of geo.attributes.position.array) assert.ok(Number.isFinite(v));
  }
  for (const c of Object.values(BRIDGES)) assert.ok(models.has(c.tower)); assert.equal(told, 0);
});

test('landmarks are built from the models: whole, finite, and the right height', async () => {
  if (!models.size) for (const [k, g] of await unpack(await file())) models.set(k, g);
  const rng = { range: (a, b) => (a + b) / 2, pick: (l) => l[0] };
  for (const [k, tris, h] of [['coit', 3000, 64], ['palace', 8000, 49], ['paintedladies', 10000, 16], ['ferry', 7000, 78], ['transamerica', 1000, 262], ['salesforce', 3000, 326], ['sutro', 2000, 298]]) {
    const c = CAT[k], b = { w: c.w, d: c.d, i: 400, j: 400, front: 1, seed: 5, sp: k }, m = new MeshBuilder(); m.trees = []; const F = prim.frame(b); emitterOf(k)(m, F, b, rng); assert.ok(m.ni / 3 > tris, `${k}: ${m.ni / 3} triangles`);
    let top = -1e9; for (let i = 0; i < m.n * 3; i++) { assert.ok(Number.isFinite(m.pos[i]), k); if (i % 3 === 1) top = Math.max(top, m.pos[i]); }
    const tall = ['transamerica', 'salesforce', 'sutro'].includes(k); if (!tall) assert.ok(Math.abs(top - F.baseY - h) < 5, `${k} is ${(top - F.baseY).toFixed(1)} m tall, not ${h}`); else assert.ok(top - F.baseY > h * 0.8 && top - F.baseY < h * 1.05, k);
    let x0 = 1e9, x1 = -1e9; for (let i = 0; i < m.n; i++) { x0 = Math.min(x0, m.pos[i * 3]); x1 = Math.max(x1, m.pos[i * 3]); } assert.ok(x1 - x0 < Math.max(c.w, c.d) * 8 + 9, `${k} spills out of its lot: ${x1 - x0} m`);
  }
});

test('sailboats stay on the water, and go in at night', async () => {
  if (!models.size) for (const [k, g] of await unpack(await file())) models.set(k, g);
  const s = makeSails(new THREE.Scene()), day = { night: 0, rain: 0, fog: 0, on: true }; let mesh = null; const scene = new THREE.Scene(), t = makeSails(scene); mesh = scene.children[0]; assert.ok(mesh, 'boats were launched'); void s;
  for (let k = 0; k < 12000; k++) { t.update(0.1, k * 0.1, day); if (k % 400 === 399) for (let i = 0; i < mesh.count; i++) assert.ok(coastDist(mesh.instanceMatrix.array[i * 16 + 12], mesh.instanceMatrix.array[i * 16 + 14]) < -40, `boat ${i} ran aground after ${k / 10} s`); }
  assert.ok(t.count > 20); for (let k = 0; k < 400; k++) t.update(0.1, k, { ...day, night: 1 }); assert.equal(t.count, 0);
});
