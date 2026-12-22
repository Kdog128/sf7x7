// Models built in Blender (tools/blender) and packed into assets/models.bin: landmarks, cars, a cable car, sailboats.
// They are not drawn as objects of their own. stamp() copies one into the chunk mesh being built, so a landmark costs no
// extra draw call, and toGeometry() makes the shape of an instanced one. The shade under cornices and in corners was
// worked out in Blender and is part of the colours, so it costs nothing here either.
// Until the file has loaded, or if it can't be, everything keeps the simpler shapes built in code.
import * as THREE from 'three';

export const models = new Map();   // name -> { n, ni, lo, size, pos, uv, idx, nrm, col, win, tint }
const waiting = [];
export const onModels = (f) => { if (models.size) f(); else waiting.push(f); };

// the file's layout is written down in tools/blender/kit.py pack()
export async function unpack(buf) {
  const head = new Uint8Array(buf, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();   // some servers unpack it on the way
  const dv = new DataView(buf); if (dv.getUint32(0) !== 0x4d375831) throw new Error('not a model pack');   // 'M7X1'
  const hl = dv.getUint32(4, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), out = new Map();
  for (const [name, h] of Object.entries(list)) {
    let o = 8 + hl + h.at; const take = (T, len) => { const a = new T(buf, o, len); o += Math.ceil((len * T.BYTES_PER_ELEMENT) / 4) * 4; return a; };
    out.set(name, { n: h.n, ni: h.ni, lo: h.lo, size: h.size, pos: take(Uint16Array, h.n * 3), uv: take(Int16Array, h.n * 2), idx: take(Uint16Array, h.ni), nrm: take(Int8Array, h.n * 3), col: take(Uint8Array, h.n * 3), win: take(Uint8Array, h.n * 4), tint: take(Uint8Array, h.n) });
  }
  return out;
}
export async function loadModels(url = './assets/models.bin') {
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    for (const [k, v] of await unpack(await r.arrayBuffer())) models.set(k, v); for (const f of waiting.splice(0)) f(); return true;
  } catch (e) { console.warn('Detailed models not loaded, using the simple ones:', e.message); return false; }
}

// Copy a model into MeshBuilder m, standing at world (x, y, z) and turned so its +X runs along (cs, sn).
// o: sx, sy, sz (scale), tint (0..255 colour for its paint). False when the model isn't loaded.
const NONE = {}, c = [0, 0, 0];
export function stamp(m, name, x, y, z, cs = 1, sn = 0, o = NONE) {
  const g = models.get(name); if (!g) return false; const { pos, nrm, col, uv, win, idx, lo, size } = g, sx = o.sx || 1, sy = o.sy || 1, sz = o.sz || 1, t = o.tint || null, base = m.n;
  for (let i = 0, a = 0, b = 0, w = 0; i < g.n; i++, a += 3, b += 2, w += 4) {
    const px = (lo[0] + (pos[a] / 65535) * size[0]) * sx, py = (lo[1] + (pos[a + 1] / 65535) * size[1]) * sy, pz = (lo[2] + (pos[a + 2] / 65535) * size[2]) * sz;
    const nx = nrm[a] / sx, ny = nrm[a + 1] / sy, nz = nrm[a + 2] / sz, l = Math.hypot(nx, ny, nz) || 1, k = t && g.tint[i];
    for (let q = 0; q < 3; q++) c[q] = k ? (col[a + q] * t[q]) / 255 : col[a + q];
    m.w[0] = win[w]; m.w[1] = win[w + 1]; m.w[2] = win[w + 2]; m.w[3] = win[w + 3];
    m.v(x + cs * px - sn * pz, y + py, z + sn * px + cs * pz, (cs * nx - sn * nz) / l, ny / l, (sn * nx + cs * nz) / l, uv[b] / 64, uv[b + 1] / 64, c);
  }
  for (let i = 0; i < g.ni; i += 3) m.tri(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
  m.w[0] = m.w[1] = m.w[2] = m.w[3] = 0; return true;
}

// The same model as a geometry for models.js tintMaterial(); null when it isn't loaded
export function toGeometry(name) {
  const g = models.get(name); if (!g) return null; const n = g.n * 3, pos = new Float32Array(n), col = new Float32Array(n), geo = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { pos[i] = g.lo[i % 3] + (g.pos[i] / 65535) * g.size[i % 3]; col[i] = (g.col[i] / 255) ** 2.2; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(g.nrm, 3, true)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aTint', new THREE.BufferAttribute(Float32Array.from(g.tint), 1)); geo.setAttribute('aSwing', new THREE.BufferAttribute(new Float32Array(g.n * 2), 2)); geo.setIndex(new THREE.BufferAttribute(g.idx, 1)); geo.computeBoundingSphere(); return geo;
}
