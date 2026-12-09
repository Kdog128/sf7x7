// Render batching. Buildings, street furniture and road surfaces are still built chunk by chunk (256 m),
// so a change only re-emits the chunk it touched, but they are drawn as one mesh per block of `block` x
// `block` chunks. A block re-joins the latest parts of its chunks, which is a plain copy. Fewer, larger
// meshes means fewer draw calls in the main pass and the shadow pass.
// Distance LOD: with opts.lod = { src, dist } (or a list of them), source `src` is left out of blocks whose centre is
// more than `dist` metres from the eye (street furniture is sub-pixel from that far, and it is a third of the
// triangles; the High and Ultra near detail is only drawn close up).
// Used by BuildingRenderer (buildings and street furniture share one material) and RoadRenderer (roads).
//   const b = new Batcher(scene, material, sources, { block, castShadow, receiveShadow, renderOrder, lod });
//   b.set(source, chunk, meshBuilder.part()); b.update(focusX, focusZ, budgetMs, eye); b.clear();
import * as THREE from 'three';
import { CELL, CH, CXN, CZN } from './world.js';
import { MAP } from './terrain.js';

// MeshBuilder field, attribute name, array type, item size, normalized
const ATTRS = [['pos', 'position', Float32Array, 3, false], ['nrm', 'normal', Int8Array, 3, true], ['col', 'color', Uint8Array, 3, true], ['uv', 'aUv', Float32Array, 2, false], ['win', 'aWin', Uint8Array, 4, true], ['anim', 'aAnim', Float32Array, 3, false]];

export class Batcher {
  constructor(scene, mat, sources, opts = {}) {
    this.scene = scene; this.mat = mat; this.opts = opts; this.verts = 0;
    const B = (this.block = opts.block || 2); this.bxn = Math.ceil(CXN / B); this.bzn = Math.ceil(CZN / B); this.size = CELL * CH * B;
    this.parts = Array.from({ length: sources }, () => new Array(CXN * CZN).fill(null));
    this.meshes = new Array(this.bxn * this.bzn).fill(null); this.far = new Uint8Array(this.bxn * this.bzn); this.dirty = new Set(); this.list = [];
    this.eye = { x: 1e9, y: 0, z: 1e9 }; this.lods = [].concat(opts.lod || []);   // far[k]: one bit per lod, set when block k is beyond it
  }
  blockOf(c) { const B = this.block; return Math.floor((c % CXN) / B) + Math.floor(Math.floor(c / CXN) / B) * this.bxn; }
  // part: MeshBuilder.part(), or null when the chunk has nothing from this source
  set(src, c, part) { this.parts[src][c] = part; this.dirty.add(this.blockOf(c)); }
  drop(k) { const m = this.meshes[k]; if (m) { this.verts -= m.geometry.attributes.position.count; this.scene.remove(m); m.geometry.dispose(); this.meshes[k] = null; } }
  rebuild(k) {
    this.drop(k);
    const B = this.block, bx = k % this.bxn, bz = (k - bx) / this.bxn, list = this.list, L = this.lods; let n = 0, ni = 0; list.length = 0;
    let far = 0; for (let i = 0; i < L.length; i++) if (this.isFar(k, i)) far |= 1 << i; this.far[k] = far;
    for (let s = 0; s < this.parts.length; s++) {
      let skip = false; for (let i = 0; i < L.length; i++) if (L[i].src === s && far & (1 << i)) skip = true;
      if (skip) continue;
      const P = this.parts[s];
      for (let dz = 0; dz < B; dz++) for (let dx = 0; dx < B; dx++) {
        const cx = bx * B + dx, cz = bz * B + dz; if (cx >= CXN || cz >= CZN) continue;
        const p = P[cz * CXN + cx]; if (p) { list.push(p); n += p.n; ni += p.ni; }
      }
    }
    if (!n) return;
    const g = new THREE.BufferGeometry();
    for (const [key, name, T, size, norm] of ATTRS) {
      const a = new T(n * size); let o = 0; for (const p of list) { a.set(p[key], o); o += p.n * size; }
      g.setAttribute(name, new THREE.BufferAttribute(a, size, norm));
    }
    const idx = new Uint32Array(ni); let o = 0, base = 0;
    for (const p of list) { if (base) for (let i = 0; i < p.ni; i++) idx[o + i] = p.idx[i] + base; else idx.set(p.idx, o); o += p.ni; base += p.n; }
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat), O = this.opts;
    m.castShadow = !!O.castShadow; m.receiveShadow = !!O.receiveShadow; m.renderOrder = O.renderOrder || 0; m.matrixAutoUpdate = false;
    this.scene.add(m); this.meshes[k] = m; this.verts += n;
  }
  // is block k beyond LOD i's distance from the last eye position? 10% hysteresis around the current state
  isFar(k, i) {
    const S = this.size, e = this.eye, bx = k % this.bxn, bz = (k - bx) / this.bxn, dx = MAP.minX + (bx + 0.5) * S - e.x, dz = MAP.minZ + (bz + 0.5) * S - e.z;
    return dx * dx + dz * dz + e.y * e.y > (this.lods[i].dist * (this.far[k] & (1 << i) ? 0.9 : 1.1)) ** 2;
  }
  // after the eye has moved 40 m: blocks that crossed the LOD distance are rebuilt
  relod(eye) {
    const e = this.eye; if (Math.abs(eye.x - e.x) + Math.abs(eye.y - e.y) + Math.abs(eye.z - e.z) < 40) return;
    e.x = eye.x; e.y = eye.y; e.z = eye.z;
    for (let k = 0; k < this.meshes.length; k++) {
      if (!this.meshes[k] && !this.far[k]) continue;
      for (let i = 0; i < this.lods.length; i++) if (this.isFar(k, i) !== !!(this.far[k] & (1 << i))) { this.dirty.add(k); break; }
    }
  }
  // Rebuild dirty blocks nearest the focus first; always at least one, then within the time budget.
  update(fx, fz, budgetMs = 4, eye = null) {
    if (eye && this.lods.length) this.relod(eye);
    if (!this.dirty.size) return;
    const t0 = performance.now(), list = [...this.dirty];
    if (list.length > 1) {
      const S = this.size, fi = (fx - MAP.minX) / S, fj = (fz - MAP.minZ) / S, W = this.bxn;
      const d = (k) => Math.hypot((k % W) + 0.5 - fi, Math.floor(k / W) + 0.5 - fj);
      list.sort((a, b) => d(a) - d(b));
    }
    for (const k of list) { this.rebuild(k); this.dirty.delete(k); if (performance.now() - t0 > budgetMs) break; }
  }
  clear() { for (let k = 0; k < this.meshes.length; k++) this.drop(k); for (const P of this.parts) P.fill(null); this.far.fill(0); this.dirty.clear(); this.verts = 0; this.eye.x = this.eye.z = 1e9; }
}
