// Smart-fill decor: ground tiles (paving, lawn, path) and the street furniture that designed spaces use
// (palms, café tables, kiosks, a bandstand, a playground, mural walls, Chinatown lanterns). Registered into the
// structure catalog, so every item can also be placed by hand from Build > Parks and decor.
// Small decor sitting among tiles draws the neighbours' ground under itself, so a bench in a plaza sits on paving.
import { prim } from './buildings.js';
import { MAP, heightAt } from './terrain.js';
import { CELL, GX, GZ, bid, buildings } from './world.js';
import { defineStructures, emitterOf } from './structures.js';

const { lbox, lcyl, lroof, blob, hx, sh, ST, setWin } = prim;
const GLOW = { bay: 1, fh: 1, base: 0, ww: 0, wh: 0, style: ST.glow, seed: 0 };
const C = {
  paving: hx('#b8b0a0'), lawn: hx('#6d8c4a'), path: hx('#c7b38c'), wood: hx('#7a6450'), dark: hx('#3a3836'), cream: hx('#e8e0cc'),
  trunk: hx('#7d6a55'), palm: hx('#5f7f3f'), rubber: hx('#b8694a'), sand: hx('#d6c79c'), roof: hx('#4c4945'), lantern: hx('#c0392b'),
};
const UMBRELLA = ['#7a2f2a', '#2f5a3f', '#e8e0cc', '#b4563c', '#3f6ea8'].map(hx);
const MURAL = ['#b4563c', '#d0a23c', '#3f7f8c', '#5f8f4f', '#8a4f8c', '#d07a4a', '#2f5f8a'].map(hx);
const TOP = { paving: 0.14, lawn: 0.08, path: 0.11 };

// ground tiles hug the terrain: one quad per cell through the terrain heights at its corners (the same triangle split
// as the terrain mesh), so lawns on Dolores-like slopes stay smooth instead of stepping in terraces. Paving alternates
// two shades per cell so it reads as tiles.
function ground(m, b, kind) {
  const c = C[kind], lift = TOP[kind], y = (i, j) => Math.max(heightAt(MAP.minX + i * CELL, MAP.minZ + j * CELL), 0) + lift;
  setWin(m, null);
  for (let j = b.j; j < b.j + b.d; j++) for (let i = b.i; i < b.i + b.w; i++) {
    const x0 = MAP.minX + i * CELL, z0 = MAP.minZ + j * CELL, x1 = x0 + CELL, z1 = z0 + CELL, a = y(i, j + 1), e = y(i + 1, j + 1), f = y(i + 1, j), g = y(i, j);
    const nx = (a - e + g - f) / (2 * CELL), nz = (g - a + f - e) / (2 * CELL), l = Math.hypot(nx, 1, nz), t = kind === 'paving' ? sh(c, (i + j) & 1 ? 1.05 : 0.97) : kind === 'lawn' ? sh(c, i & 1 ? 1.02 : 0.98) : c;
    const v = [[x0, a, z1], [x1, e, z1], [x1, f, z0], [x0, g, z0]].map((p) => m.v(p[0], p[1], p[2], nx / l, 1 / l, nz / l, 0, 0, t));
    m.quad(v[0], v[1], v[2], v[3]);
  }
}
// most common ground tile on the cells around a footprint, or null
function groundAround(b) {
  const n = { paving: 0, lawn: 0, path: 0 };
  const look = (i, j) => { if (i < 0 || j < 0 || i >= GX || j >= GZ) return; const o = buildings.get(bid[j * GX + i]); if (o && o.sp in n) n[o.sp]++; };
  for (let i = b.i - 1; i <= b.i + b.w; i++) { look(i, b.j - 1); look(i, b.j + b.d); }
  for (let j = b.j; j < b.j + b.d; j++) { look(b.i - 1, j); look(b.i + b.w, j); }
  const best = Object.keys(n).sort((a, c) => n[c] - n[a])[0];
  return n[best] >= 2 ? (best === 'path' ? 'paving' : best) : null;
}
const padded = (emit) => (m, F, b, r) => { const g = !b.yaw && groundAround(b); if (g) ground(m, b, g); emit(m, F, b, r); };

const E = {
  paving: (m, F, b) => ground(m, b, 'paving'),
  lawn: (m, F, b) => ground(m, b, 'lawn'),
  path: (m, F, b) => ground(m, b, 'path'),
  palm(m, F, b, r) {
    const y = F.baseY, h = r.range(9, 13), cx = F.W / 2, cz = F.D / 2, x = F.X(cx, cz), z = F.Z(cx, cz);
    lcyl(m, F, cx, cz, 0.34, 0.22, y - 0.4, y + h, C.trunk, 7, false);
    blob(m, x, y + h + 0.2, z, 0.9, 0.7, sh(C.palm, 1.1), true);
    for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283 + r() * 0.5; blob(m, x + Math.cos(a) * 1.7, y + h - 0.3, z + Math.sin(a) * 1.7, 1.4, 0.32, sh(C.palm, 0.9 + 0.2 * r()), true); }
  },
  cafe(m, F, b, r) {
    const y = F.baseY, u = r.pick(UMBRELLA), chair = sh(C.dark, 1.2);
    if (!b.yaw) ground(m, b, 'paving');
    const yt = y + TOP.paving;
    lcyl(m, F, 4, 4, 0.08, 0.08, yt, yt + 0.75, C.dark, 5, false); lcyl(m, F, 4, 4, 0.62, 0.62, yt + 0.72, yt + 0.8, C.cream, 10);
    for (const s of [-1, 1]) { const cx = 4 + s * 1.3; lbox(m, F, cx - 0.3, 3.6, cx + 0.3, 4.4, yt, yt + 0.45, chair, chair); lbox(m, F, cx + s * 0.25 - 0.06, 3.6, cx + s * 0.25 + 0.06, 4.4, yt, yt + 0.95, chair, chair); }
    lcyl(m, F, 4, 4, 0.05, 0.05, yt + 0.8, yt + 2.5, C.cream, 4, false); lcyl(m, F, 4, 4, 1.9, 0.08, yt + 2.1, yt + 2.7, u, 8, true);
  },
  kiosk(m, F, b, r) { // opens onto its front
    const y = F.baseY + TOP.paving, wall = r.pick([hx('#d9cdb4'), hx('#bcd0c4'), hx('#e0c3a8')]), aw = r.pick(UMBRELLA);
    if (!b.yaw) ground(m, b, 'paving');
    lbox(m, F, 4, 5, 12, 11, F.lo - 1, y + 3.4, wall, C.roof); lbox(m, F, 3.7, 4.7, 12.3, 11.3, y + 3.4, y + 3.65, sh(C.roof, 1.2), C.roof);
    lbox(m, F, 4.3, 4.9, 11.7, 5.0, y + 2.3, y + 2.85, hx('#f3e3b0'), hx('#f3e3b0'), GLOW);
    lbox(m, F, 3.6, 3.4, 12.4, 5.0, y + 2.9, y + 3.1, aw, sh(aw, 0.8)); lbox(m, F, 4.6, 4.6, 11.4, 5.0, y, y + 1.1, sh(wall, 0.85), sh(wall, 0.85));
  },
  stage(m, F) { // a bandstand facing its front
    const y = F.baseY, cr = C.cream, roof = hx('#6f8a8a');
    lbox(m, F, 4, 8, 20, 18, F.lo - 1, y + 1.2, C.wood, sh(C.wood, 1.15)); lbox(m, F, 10, 6.6, 14, 8, F.lo - 1, y + 0.6, C.wood, sh(C.wood, 1.1));
    lbox(m, F, 4, 17.4, 20, 18, y + 1.2, y + 6, cr, null);
    for (const px of [4.6, 19.4]) lcyl(m, F, px, 8.6, 0.25, 0.25, y + 1.2, y + 6, cr, 6, false);
    lroof(m, F, 3.4, 7.6, 20.6, 18.6, y + 6, 2.2, roof, cr, false, 'x'); lbox(m, F, 4.4, 8.2, 19.6, 8.5, y + 5.5, y + 5.9, hx('#ffe7b0'), hx('#ffe7b0'), GLOW);
  },
  play(m, F) {
    const y = F.baseY, top = y + 0.1, yel = hx('#d0a23c'), red = hx('#b4563c'), teal = hx('#3f7f8c'), grn = hx('#5f8f4f');
    lbox(m, F, 1, 1, F.W - 1, F.D - 1, F.lo - 1, top, C.rubber, C.rubber); lbox(m, F, 14, 13, 21, 20, top, top + 0.12, C.sand, C.sand);
    lbox(m, F, 4, 5, 7, 8, top, top + 2.6, yel, red); lroof(m, F, 3.8, 4.8, 7.2, 8.2, top + 2.6, 1.2, red, yel, false, 'x');
    for (let k = 0; k < 4; k++) lbox(m, F, 7 + k * 1.4, 6, 8.4 + k * 1.4, 7, top + 2.1 - k * 0.6, top + 2.3 - k * 0.6, teal, teal);
    for (const px of [13.5, 20.5]) lcyl(m, F, px, 6, 0.15, 0.15, top, top + 3, C.dark, 5, false);
    lbox(m, F, 13.5, 5.85, 20.5, 6.15, top + 2.85, top + 3.1, C.dark, C.dark);
    for (const sx of [15.5, 18.5]) { lcyl(m, F, sx, 6, 0.03, 0.03, top + 0.9, top + 2.9, C.dark, 3, false); lbox(m, F, sx - 0.5, 5.7, sx + 0.5, 6.3, top + 0.8, top + 0.92, red, red); }
    lcyl(m, F, 8, 17, 2.6, 0.6, top, top + 2.2, grn, 8, false);
  },
  mural(m, F, b, r) { // a freestanding painted wall, Mission style
    const y = F.baseY, wall = hx('#d8cbb2');
    lbox(m, F, 0.6, 3.6, 7.4, 4.4, F.lo - 1, y + 3.4, wall, sh(wall, 0.85));
    for (let k = 0; k < 5; k++) { const c = r.pick(MURAL), x0 = 0.8 + k * 1.32; lbox(m, F, x0, 3.5, x0 + 1.32, 3.6, y + 0.3 + r() * 0.4, y + 3.1 - r() * 0.6, c, null); }
  },
  lantern(m, F) {
    const y = F.baseY, red = C.lantern;
    lcyl(m, F, 4, 4, 0.12, 0.1, y, y + 4.2, sh(red, 0.7), 6, false); lbox(m, F, 2.8, 3.92, 5.2, 4.08, y + 4.0, y + 4.15, sh(red, 0.7), sh(red, 0.7));
    for (const lx of [3, 5]) lbox(m, F, lx - 0.32, 3.68, lx + 0.32, 4.32, y + 3.15, y + 3.9, red, hx('#d4a020'), GLOW);
  },
};
for (const k of ['palm', 'mural', 'lantern']) E[k] = padded(E[k]);
for (const k of ['bench', 'lamp', 'planter', 'tree', 'fountain']) E[k] = padded(emitterOf(k));

// [key, name, category, w, d, height, cost $K, upkeep $K/day, jobs, effects, extra]; tiles are priced per cell
defineStructures([
  ['paving', 'Paving', 'park', 0, 0, 1, 0.3, 0.002, 0, {}, { rect: true, per: true }],
  ['lawn', 'Lawn', 'park', 0, 0, 1, 0.25, 0.003, 0, {}, { rect: true, per: true, green: true }],
  ['path', 'Path', 'park', 0, 0, 1, 0.2, 0.001, 0, {}, { rect: true, per: true }],
  ['palm', 'Palm tree', 'park', 1, 1, 12, 1.2, 0, 0, { amen: [50, 0.08] }, { green: true }],
  ['cafe', 'Café table', 'park', 1, 1, 3, 0.8, 0.01, 0, { amen: [60, 0.06] }],
  ['kiosk', 'Café kiosk', 'park', 2, 2, 4, 25, 0.3, 4, { amen: [120, 0.15] }],
  ['stage', 'Bandstand', 'park', 3, 3, 8, 60, 0.5, 2, { amen: [200, 0.25], noise: [120, 0.08] }],
  ['play', 'Playground', 'park', 3, 3, 4, 40, 0.3, 0, { amen: [160, 0.2] }, { green: true }],
  ['mural', 'Mural wall', 'park', 1, 1, 4, 3, 0.02, 0, { amen: [60, 0.06] }],
  ['lantern', 'Lantern post', 'park', 1, 1, 5, 0.6, 0, 0, { amen: [40, 0.04] }, { green: true }],
], E);
