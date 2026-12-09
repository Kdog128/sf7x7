// Render batching. Buildings, street furniture and road surfaces are still built chunk by chunk (256 m),
// so a change only re-emits the chunk it touched, but they are drawn as one mesh per block of BLOCK x BLOCK
// chunks. A block re-joins the latest parts of its chunks, which is a plain copy. Fewer, larger meshes means
// fewer draw calls in the main pass and the shadow pass.
// Used by BuildingRenderer (buildings and street furniture share one material) and RoadRenderer (roads).
//   const b = new Batcher(scene, material, sources, { castShadow, receiveShadow, renderOrder });
//   b.set(source, chunk, meshBuilder.part()); b.update(focusX, focusZ, budgetMs); b.clear();
import * as THREE from 'three';
import { CELL, CH, CXN, CZN } from './world.js';
import { MAP } from './terrain.js';

export const BLOCK = 2;
const BXN = Math.ceil(CXN / BLOCK), BZN = Math.ceil(CZN / BLOCK);
const blockOf = (c) => Math.floor((c % CXN) / BLOCK) + Math.floor(Math.floor(c / CXN) / BLOCK) * BXN;
// MeshBuilder field, attribute name, array type, item size, normalized
const ATTRS = [['pos', 'position', Float32Array, 3, false], ['nrm', 'normal', Int8Array, 3, true], ['col', 'color', Uint8Array, 3, true], ['uv', 'aUv', Float32Array, 2, false], ['win', 'aWin', Uint8Array, 4, true], ['anim', 'aAnim', Float32Array, 3, false]];

export class Batcher {
  constructor(scene, mat, sources, opts = {}) {
    this.scene = scene; this.mat = mat; this.opts = opts; this.verts = 0;
    this.parts = Array.from({ length: sources }, () => new Array(CXN * CZN).fill(null));
    this.meshes = new Array(BXN * BZN).fill(null); this.dirty = new Set(); this.list = [];
  }
  // part: MeshBuilder.part(), or null when the chunk has nothing from this source
  set(src, c, part) { this.parts[src][c] = part; this.dirty.add(blockOf(c)); }
  drop(k) { const m = this.meshes[k]; if (m) { this.verts -= m.geometry.attributes.position.count; this.scene.remove(m); m.geometry.dispose(); this.meshes[k] = null; } }
  rebuild(k) {
    this.drop(k);
    const bx = k % BXN, bz = (k - bx) / BXN, list = this.list; let n = 0, ni = 0; list.length = 0;
    for (const P of this.parts) for (let dz = 0; dz < BLOCK; dz++) for (let dx = 0; dx < BLOCK; dx++) {
      const cx = bx * BLOCK + dx, cz = bz * BLOCK + dz; if (cx >= CXN || cz >= CZN) continue;
      const p = P[cz * CXN + cx]; if (p) { list.push(p); n += p.n; ni += p.ni; }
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
  // Rebuild dirty blocks nearest the focus first; always at least one, then within the time budget.
  update(fx, fz, budgetMs = 4) {
    if (!this.dirty.size) return;
    const t0 = performance.now(), list = [...this.dirty];
    if (list.length > 1) {
      const S = CELL * CH * BLOCK, fi = (fx - MAP.minX) / S, fj = (fz - MAP.minZ) / S;
      const d = (k) => Math.hypot((k % BXN) + 0.5 - fi, Math.floor(k / BXN) + 0.5 - fj);
      list.sort((a, b) => d(a) - d(b));
    }
    for (const k of list) { this.rebuild(k); this.dirty.delete(k); if (performance.now() - t0 > budgetMs) break; }
  }
  clear() { for (let k = 0; k < this.meshes.length; k++) this.drop(k); for (const P of this.parts) P.fill(null); this.dirty.clear(); this.verts = 0; }
}
