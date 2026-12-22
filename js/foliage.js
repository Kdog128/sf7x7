// Every tree in the game: street trees, yards, plazas, the wild woods of the Presidio and Golden Gate Park. Emitters
// only record trees (buildings.js tree() pushes TREE numbers onto MeshBuilder.trees); this module draws them as a
// handful of instanced meshes, each species at three levels of detail:
//   near  leaf cards on a branching crown, cut out of one generated texture, with sun shining through and a sway
//   mid   three smooth lumps with leaf-scale noise       far  one 20-triangle lump
// so a city's worth of trees costs a few draw calls. The instance lists are refilled when the eye has moved or a chunk
// has changed (update), not every frame.
//   const t = new TreeField(scene); t.set(src, chunk, list); t.update(eye); t.setQuality('high');
//   t.plantWild(list) once at boot; t.clearRect(...) when roads and buildings clear the land; t.reset() for a new city.
// Used by terrain.js (buildForests), buildings.js and roads.js (set), main.js (update, clearRect, reset).
import * as THREE from 'three';
import { MAP } from './terrain.js';
import { CELL, CH, CXN, CZN } from './world.js';
import { rng } from './util.js';

export const TREE = 10;   // numbers per tree: x, y, z, height, crown radius, turn, r, g, b (bytes), species
export const BROAD = 0, TALL = 1, PALM = 2;
export const YARD = 0, STREET = 1, WILD = 2;

// ---- the leaf atlas: leaf cluster (upper left), palm frond (lower left), solid (right half) -----------
function leafAtlas() {
  const S = 512, H = S / 2, px = new Uint8Array(S * S * 4), r = rng(20261221), al = new Float32Array(S * S), lum = new Float32Array(S * S).fill(0.7);
  const leaf = (cx, cy, a, len, wid, l, x0, y0, x1, y1) => {
    const c = Math.cos(a), s = Math.sin(a), R = Math.ceil(len) + 1;
    for (let y = Math.max(y0, Math.floor(cy - R)); y <= Math.min(y1 - 1, cy + R); y++) for (let x = Math.max(x0, Math.floor(cx - R)); x <= Math.min(x1 - 1, cx + R); x++) {
      const u = ((x - cx) * c + (y - cy) * s) / len, v = (-(x - cx) * s + (y - cy) * c) / wid, w = 1 - u * u; if (w <= 0) continue;
      const d = (Math.sqrt(w) * (1 - 0.35 * u) - Math.abs(v)) * wid; if (d < -0.5) continue;
      const k = Math.min(1, d + 0.5), o = y * S + x; if (k >= al[o] || k > 0.6) { lum[o] = l * (0.86 + 0.14 * Math.min(1, Math.abs(v) * 3)) * (1 + 0.12 * u); al[o] = Math.max(al[o], k); }
    }
  };
  for (let k = 0; k < 420; k++) { const a = r() * 6.283, q = Math.pow(r(), 0.62) * 108; leaf(H / 2 + Math.cos(a) * q, H / 2 + Math.sin(a) * q, a + (r() - 0.5) * 2.4, r.range(9, 16), r.range(4, 6.5), r.range(0.5, 1), 0, 0, H, H); }
  for (let k = 0; k < 38; k++) for (const sd of [-1, 1]) { // frond: leaflets off a central rib; u runs along it
    const t = k / 37, x = 6 + t * 236, l = 92 * Math.pow(Math.sin(Math.PI * (0.12 + 0.84 * t)), 0.6); leaf(x + l * 0.32, H + H / 2 + sd * l * 0.42, sd * (1.05 - 0.45 * t), l * 0.56, 2.7, r.range(0.6, 1), 0, H, H, S);
  }
  for (let y = H + H / 2 - 2; y < H + H / 2 + 3; y++) for (let x = 0; x < 246; x++) { al[y * S + x] = 1; lum[y * S + x] = 0.95; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x, solid = x >= H, l = solid ? 1 : lum[o], q = o * 4; px[q] = px[q + 1] = px[q + 2] = l * 255; px[q + 3] = solid ? 255 : al[o] * 255; }
  // leaves keep their own brightness under the soft edge, so mipmaps don't pull in dark fringes
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ---- geometry in unit space: y 0..1 up the tree, x and z in crown radii ------------------------------
class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.l = []; this.i = []; }
  v(x, y, z, nx, ny, nz, s, u, v, leaf) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.c.push(s, s, s); this.u.push(u, v); this.l.push(leaf); return this.p.length / 3 - 1; }
  trunk(r0, r1, y1, sides, lean = 0) {
    const b = this.p.length / 3; for (let k = 0; k <= sides; k++) { const a = (k / sides) * 6.2832, c = Math.cos(a), s = Math.sin(a); this.v(c * r0, -0.06, s * r0, c, 0, s, 0.8, 0.75, 0.5, 0); this.v(c * r1 + lean, y1, s * r1, c, 0, s, 1, 0.75, 0.5, 0); }
    for (let k = 0; k < sides; k++) { const a = b + k * 2; this.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  }
  lump([cx, cy, cz, rx, ry], detail, shade, r) {
    const g = new THREE.IcosahedronGeometry(1, detail).attributes.position, seen = new Map(), idx = [];
    for (let k = 0; k < g.count; k++) {
      const x = g.getX(k), y = g.getY(k), z = g.getZ(k), key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`; let o = seen.get(key);
      if (o === undefined) { const q = 0.84 + 0.3 * r(), l = Math.hypot(x, y * 1.2, z); o = this.v(cx + x * rx * q, cy + y * ry * q, cz + z * rx * q, x / l, (y * 1.2) / l, z / l, shade * (0.62 + 0.38 * (y * 0.5 + 0.5)), 0.75, 0.5, 1); seen.set(key, o); }
      idx.push(o);
    }
    this.i.push(...idx);
  }
  // a leaf card: centre, outward direction, half size; k is the height in crown radii, so cards stay square once scaled
  card(x, y, z, d, size, k, shade, r) {
    const up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let a = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]]; const la = Math.hypot(...a); a = a.map((q) => q / la);
    const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]], t = r() * 6.283, ct = Math.cos(t) * size, st = Math.sin(t) * size, o = this.p.length / 3;
    for (const [s, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const e = s * ct - q * st, f = s * st + q * ct, wx = a[0] * e + b[0] * f, wy = a[1] * e + b[1] * f, wz = a[2] * e + b[2] * f;
      const nx = d[0] + wx * 0.8, ny = d[1] + wy * 0.8 + 0.25, nz = d[2] + wz * 0.8, l = Math.hypot(nx, ny, nz) || 1;
      this.v(x + wx, y + wy / k, z + wz, nx / l, ny / l, nz / l, shade, 0.25 + s * 0.24, 0.25 + q * 0.24, 1);
    }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.l, 1)); g.setIndex(this.i); return g;
  }
}
// crowns as lobes: [x, y, z, radius, half height]
const LOBES = {
  [BROAD]: [[0, 0.67, 0, 0.92, 0.3], [0.5, 0.56, 0.18, 0.62, 0.21], [-0.42, 0.6, 0.3, 0.6, 0.2], [0.02, 0.57, -0.52, 0.6, 0.2]],
  [TALL]: [[0.1, 0.36, 0.1, 0.86, 0.15], [-0.2, 0.52, -0.12, 0.8, 0.15], [0.2, 0.68, 0.06, 0.66, 0.14], [0, 0.86, -0.05, 0.42, 0.13]],   // cypress and eucalyptus: stacked, wind-leaned layers
};
function crown(kind, level) {
  const g = new Geo(), L = LOBES[kind], r = rng(kind * 97 + 5), k = kind === TALL ? 3.4 : 2.7;
  if (level === 2) { const c = kind === TALL ? [0, 0.56, 0, 0.8, 0.44] : [0, 0.6, 0, 1, 0.36]; g.lump(c, 0, 0.92, r); return g.build(); }
  g.trunk(0.075, 0.045, L[0][1], level ? 3 : 6);
  if (level === 1) { for (const l of L.slice(0, kind === TALL ? 4 : 3)) g.lump([l[0], l[1], l[2], l[3] * 1.08, l[4] * 1.08], 0, 1, r); return g.build(); }
  for (const l of L) {
    g.lump([l[0], l[1], l[2], l[3] * 0.66, l[4] * 0.66], 0, 0.42, r);   // a dark core, so the crown isn't see-through
    const n = kind === TALL ? 13 : l === L[0] ? 20 : 12;
    for (let c = 0; c < n; c++) { // cards spread evenly over the lobe
      const y = 1 - ((c + 0.5) / n) * 1.75, q = Math.sqrt(Math.max(0, 1 - y * y)), a = c * 2.39996 + l[0] * 9, d = [Math.cos(a) * q, y, Math.sin(a) * q];
      g.card(l[0] + d[0] * l[3] * 0.8, l[1] + d[1] * l[4] * 0.8, l[2] + d[2] * l[3] * 0.8, d, 0.42 + r() * 0.12, k, 0.66 + 0.4 * (y * 0.5 + 0.5) * (0.5 + 0.5 * l[1] / L[0][1]), r);
    }
  }
  return g.build();
}
function palm(level) { // Canary Island date palm: fat trunk, a full head of arching fronds
  const g = new Geo(), n = level ? 11 : 26, seg = level ? 2 : 4, k = 3.1; g.trunk(0.1, 0.085, 0.86, level ? 4 : 8);
  for (let f = 0; f < n; f++) {
    const a = f * 2.39996, up = 1.35 - 1.75 * (f / n), c = Math.cos(a), s = Math.sin(a), w = level ? 0.26 : 0.2; let y = 0.86, d = 0, prev = -1, slope = up;
    for (let q = 0; q <= seg; q++) {
      const t = q / seg, nl = Math.hypot(1, slope), sh = 0.6 + 0.4 * (1 - f / n), e = level ? 0.7 : 0.5;
      const o = g.v(c * d - s * w, y, s * d + c * w, (-c * slope) / nl * e, 1 / nl, (-s * slope) / nl * e, sh, t * 0.48, 0.52, 1); g.v(c * d + s * w, y, s * d - c * w, (-c * slope) / nl * e, 1 / nl, (-s * slope) / nl * e, sh, t * 0.48, 0.98, 1);
      if (prev >= 0) g.i.push(prev, prev + 1, o + 1, prev, o + 1, o); prev = o;
      d += 1.02 / seg / nl * 1.15; y += (slope / nl) * (1.02 / seg) / k * 1.15; slope -= 1.75 / seg;
    }
  }
  return g.build();
}

// ---- material -----------------------------------------------------------------------------------------
function material(atlas, near) {
  const m = new THREE.MeshLambertMaterial(near ? { map: atlas, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true } : { vertexColors: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLeaf; varying float vLeaf; varying vec3 vCrown; uniform vec4 uAtP;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvLeaf = aLeaf; vColor.rgb = mix(vec3(0.075, 0.055, 0.04) * color.rgb, vColor.rgb, aLeaf);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vCrown = mat3(instanceMatrix) * position + instanceMatrix[3].xyz;
        ${near ? 'float sw = transformed.y * transformed.y * 0.035; transformed.x += sw * sin(uAtP.z * 1.3 + instanceMatrix[3].x * 0.21 + position.z * 2.0); transformed.z += sw * cos(uAtP.z * 1.1 + instanceMatrix[3].z * 0.17 + position.x * 2.0);' : ''}
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeaf; varying vec3 vCrown;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(vNormal);   // crowns are lit as one soft volume, whichever way a card faces
      { vec4 a = texture2D(uAtNoise, vCrown.xz * 0.11 + vCrown.y * 0.07), b = texture2D(uAtNoise, vCrown.xy * 0.13 + vCrown.z * 0.09);
        float n = a.r * 0.5 + b.g * 0.5; ${near ? 'diffuseColor.rgb *= mix(1.0, 0.78 + 0.5 * n, vLeaf);' : `diffuseColor.rgb *= mix(1.0, 0.42 + 1.05 * smoothstep(0.25, 0.8, n), vLeaf);
        normal = normalize(normal + mat3(viewMatrix) * (vec3(a.g, b.r, b.b) - 0.5) * 1.1 * vLeaf);`} }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #if NUM_DIR_LIGHTS > 0   // sun through the leaves, looking toward it
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 1.05, 0.55) * directionalLights[0].color * (vLeaf * 0.09 * (0.12 + 0.88 * pow(max(dot(normalize(-vViewPosition), directionalLights[0].direction), 0.0), 3.0)));
      #endif`);
  };
  return m;
}

// ---- the field ------------------------------------------------------------------------------------------
const QUALITY = { low: [0, 700, 2600], medium: [150, 900, 4200], high: [340, 1300, 6000], ultra: [520, 1900, 8000] };   // near and mid reach, and where planted trees stop (wild woods never do)
const D = { x: 0, y: 0, z: 0 };
// A list's own middle and radius: a long road keeps all its trees under the chunk it starts in, so the chunk says little about where they are.
function bound(l) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; for (let o = 0; o < l.length; o += TREE) { x0 = Math.min(x0, l[o]); x1 = Math.max(x1, l[o]); y0 = Math.min(y0, l[o + 1]); y1 = Math.max(y1, l[o + 1]); z0 = Math.min(z0, l[o + 2]); z1 = Math.max(z1, l[o + 2]); }
  l.x = (x0 + x1) / 2; l.y = (y0 + y1) / 2; l.z = (z0 + z1) / 2; l.r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; return l;
}
const fresh = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; };
export class TreeField {
  constructor(scene) {
    this.scene = scene; this.parts = [0, 1, 2].map(() => new Map()); this.reach = QUALITY.high; this.dirty = true; this.eye = { x: 1e9, y: 0, z: 1e9 }; this.count = 0;
    const atlas = leafAtlas(), near = material(atlas, true), flat = material(atlas, false);
    this.lods = [BROAD, TALL].map((k) => [0, 1, 2].map((l) => this.mesh(crown(k, l), l ? flat : near, l < 2))); { const p = palm(1); this.lods.push([this.mesh(palm(0), near, true), this.mesh(p, near, false), this.mesh(p, near, false)]); }
  }
  mesh(geo, mat, shadow, cap = 512) { const m = new THREE.InstancedMesh(geo, mat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; this.scene.add(m); return m; }
  // list: TREE numbers per tree, or null; replaces what this source had in the chunk
  set(src, c, list) { const P = this.parts[src]; if (list && list.length) P.set(c, bound(Float32Array.from(list))); else if (!P.delete(c)) return; this.dirty = true; }
  plantWild(list) {
    const by = new Map(), S = CELL * CH;
    for (let o = 0; o < list.length; o += TREE) { const c = Math.floor((list[o + 2] - MAP.minZ) / S) * CXN + Math.floor((list[o] - MAP.minX) / S); let l = by.get(c); if (!l) by.set(c, (l = [])); for (let k = 0; k < TREE; k++) l.push(list[o + k]); }
    for (const [c, l] of by) this.set(WILD, c, l);
  }
  // Fell the wild trees inside a world-space rectangle (roads and buildings clear the land): a negative height marks one down.
  clearRect(x0, z0, x1, z1) {
    const S = CELL * CH, P = this.parts[WILD];
    for (let j = Math.max(0, Math.floor((z0 - MAP.minZ) / S)); j <= Math.min(CZN - 1, Math.floor((z1 - MAP.minZ) / S)); j++) for (let i = Math.max(0, Math.floor((x0 - MAP.minX) / S)); i <= Math.min(CXN - 1, Math.floor((x1 - MAP.minX) / S)); i++) {
      const l = P.get(j * CXN + i); if (!l) continue;
      for (let o = 0; o < l.length; o += TREE) if (l[o + 3] > 0 && l[o] >= x0 && l[o] <= x1 && l[o + 2] >= z0 && l[o + 2] <= z1) { l[o + 3] = -l[o + 3]; this.dirty = true; }
    }
  }
  reset() { for (const l of this.parts[WILD].values()) for (let o = 3; o < l.length; o += TREE) l[o] = Math.abs(l[o]); this.dirty = true; }   // the woods grow back
  clear(src) { if (this.parts[src].size) { this.parts[src].clear(); this.dirty = true; } }
  setQuality(q) { const r = QUALITY[q] || QUALITY.high; if (r !== this.reach) { this.reach = r; this.dirty = true; } }
  update(eye) {
    const e = this.eye, step = Math.max(14, eye.y * 0.05);
    if (!this.dirty && Math.abs(eye.x - e.x) + Math.abs(eye.y - e.y) + Math.abs(eye.z - e.z) < step) return;
    this.dirty = false; e.x = eye.x; e.y = eye.y; e.z = eye.z; this.count = 0;
    const near = this.reach[0], mid = this.reach[1], end = this.reach[2];
    for (const row of this.lods) for (const m of row) m.count = 0;
    for (let src = 0; src < 3; src++) for (const l of this.parts[src].values()) {
      const cx = l.x - e.x, cz = l.z - e.z, cy = l.y - e.y, cd = Math.sqrt(cx * cx + cz * cz + cy * cy), half = l.r, wild = src === WILD;
      if (!wild && cd - half > end) continue;
      const whole = cd - half > mid && (wild || cd + half < end) ? 2 : cd - half > near && cd + half < mid ? 1 : -1;   // most lists sit inside one level
      for (let o = 0; o < l.length; o += TREE) {
        const h = l[o + 3]; if (h <= 0) continue;
        let lod = whole; if (lod < 0) { D.x = l[o] - e.x; D.y = l[o + 1] - e.y; D.z = l[o + 2] - e.z; const d = Math.sqrt(D.x * D.x + D.y * D.y + D.z * D.z); if (!wild && d > end) continue; lod = d < near ? 0 : d < mid ? 1 : 2; }
        this.put(l[o + 9], lod, l, o, h);
      }
    }
    for (const row of this.lods) for (const m of row) { const n = m.count; m.visible = n > 0; this.count += n; if (n) { fresh(m.instanceMatrix, n * 16); fresh(m.instanceColor, n * 3); } }
  }
  put(kind, lod, l, o, h) {
    let m = this.lods[kind][lod]; const i = m.count;
    if (i >= m.instanceMatrix.count) { // out of room: a mesh twice the size takes over
      const b = this.mesh(m.geometry, m.material, m.castShadow, m.instanceMatrix.count * 2); b.instanceMatrix.array.set(m.instanceMatrix.array); b.instanceColor.array.set(m.instanceColor.array); this.scene.remove(m); m.dispose(); this.lods[kind][lod] = m = b;
    }
    const A = m.instanceMatrix.array, q = i * 16, r = l[o + 4], c = Math.cos(l[o + 5]) * r, s = Math.sin(l[o + 5]) * r, C = m.instanceColor.array;
    A[q] = c; A[q + 1] = 0; A[q + 2] = -s; A[q + 3] = 0; A[q + 4] = 0; A[q + 5] = h; A[q + 6] = 0; A[q + 7] = 0; A[q + 8] = s; A[q + 9] = 0; A[q + 10] = c; A[q + 11] = 0; A[q + 12] = l[o]; A[q + 13] = l[o + 1]; A[q + 14] = l[o + 2]; A[q + 15] = 1;
    const R = (l[o + 6] / 255) ** 2.2, G = (l[o + 7] / 255) ** 2.2, B = (l[o + 8] / 255) ** 2.2, Y = (R * 0.3 + G * 0.6 + B * 0.1) * 0.13;   // the palette's greens, a little greyer
    C[i * 3] = R * 0.8 + Y; C[i * 3 + 1] = G * 0.8 + Y; C[i * 3 + 2] = B * 0.8 + Y; m.count = i + 1;
  }
}
