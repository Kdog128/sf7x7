// Bay Area landmarks for the nearby cities (Phase 16): Oakland's Fox Theater, Tribune Tower and Lake Merritt with its
// Necklace of Lights; Berkeley's Sather Tower and Greek Theatre; Marin's Sausalito houseboats, Angel Island's
// Immigration Station and Mount Tam's summit; Treasure Island's Building One. Each stands at its real site and opens
// with its area (`area`, a key of terrain.js AREAS; place.js lockWhy). They join the structure catalog through
// defineStructures, flagged `bay`. Mount Tam is beyond the map edge: terrain.js shapes the mountain into the backdrop
// and makeSummit puts its summit features (the West Peak radar dome, the Gardner Lookout) on it once Marin opens.
// Used by main.js (import, makeSummit), place.js and ui.js (lockWhy), culture.js (the Bay Area achievement).
import * as THREE from 'three';
import { prim } from './buildings.js';
import { MAP, K, heightAt, ll, farY, TAM, HAS_AREAS, AREAS, areaOpen } from './terrain.js';
import { CELL } from './world.js';
import { defineStructures } from './structures.js';
import { addParody } from './city.js';
import { pointInRing } from './util.js';

const { box, lbox, lroof, lcyl, lbarrel, lpoly, cornice, tree, hx, sh, ST, P } = prim;
const GLOW = { bay: 1, fh: 1, base: 0, ww: 0, wh: 0, style: ST.glow, seed: 0 };
const win = (b, F, bay, fh, ww, wh, style, base) => ({ bay, fh, base: base ?? F.baseY, ww, wh, style, seed: b.seed & 255 });
const lit = (m, F, x0, z0, x1, z1, y0, y1, c) => lbox(m, F, x0, z0, x1, z1, y0, y1, c, c, GLOW);
const C = {
  stucco: hx('#d8c9a8'), tile: hx('#3f7f8c'), gold: hx('#c8a04a'), red: hx('#c8402e'), warm: hx('#f2e2b0'), dark: hx('#3a3836'), roof: hx('#4c4945'),
  brick: hx('#9a5a44'), terra: hx('#d9c7a0'), copper: hx('#b0482e'), granite: hx('#cfc8b6'), slate: hx('#7d8a84'), pave: hx('#b8b0a0'), stone: hx('#c9c0ad'),
  water: hx('#4f7f8f'), lawn: hx('#6d8c4a'), path: hx('#c7b38c'), post: hx('#2f3a34'), pearl: hx('#fff3cf'), wood: hx('#7a6450'), hull: hx('#5a5048'),
  cream: hx('#ddd3bc'), white: hx('#e6e2d6'),
};
const BOATS = ['#c4553a', '#e0b84a', '#3f7fb8', '#5f9c4a', '#b84a6a', '#e8e0cc', '#7a5fa8', '#3f9c8c', '#d07a4a'].map(hx);

// Lake Merritt, north up: [east, south] in the footprint, 0..1. The main lake, Adams Point between the Trestle Glen arm
// (north-east) and the Glen Echo arm (north), and the channel south to the estuary.
const MERRITT = [0.40, 0.99, 0.47, 0.99, 0.49, 0.80, 0.66, 0.72, 0.80, 0.60, 0.86, 0.46, 0.95, 0.31, 0.97, 0.22, 0.91, 0.20, 0.79, 0.33, 0.63, 0.40,
  0.56, 0.26, 0.51, 0.06, 0.44, 0.04, 0.42, 0.22, 0.32, 0.35, 0.20, 0.47, 0.17, 0.62, 0.27, 0.76, 0.38, 0.82];
function edgeDist(u, v, r) {   // distance to the outline, in the same units
  let best = 1e9;
  for (let i = 0, k = r.length - 2; i < r.length; k = i, i += 2) {
    const ax = r[k], az = r[k + 1], ex = r[i] - ax, ez = r[i + 1] - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((u - ax) * ex + (v - az) * ez) / l2));
    best = Math.min(best, Math.hypot(ax + ex * t - u, az + ez * t - v));
  }
  return best;
}
const TOP = { water: 0.35, path: 0.14, lawn: 0.08 };
// one terrain-following quad per cell, like Smart-fill's ground tiles
function tile(m, i, j, kind, c) {
  const y = (a, b) => Math.max(heightAt(MAP.minX + a * CELL, MAP.minZ + b * CELL), 0) + TOP[kind], x0 = MAP.minX + i * CELL, z0 = MAP.minZ + j * CELL, x1 = x0 + CELL, z1 = z0 + CELL;
  const a = y(i, j + 1), e = y(i + 1, j + 1), f = y(i + 1, j), g = y(i, j), nx = (a - e + g - f) / (2 * CELL), nz = (g - a + f - e) / (2 * CELL), l = Math.hypot(nx, 1, nz);
  const v = [[x0, a, z1], [x1, e, z1], [x1, f, z0], [x0, g, z0]].map((p) => m.v(p[0], p[1], p[2], nx / l, 1 / l, nz / l, 0, 0, c));
  m.quad(v[0], v[1], v[2], v[3]);
}

const E = {
  foxtheater(m, F, b) {
    const { W, D } = F, y = F.baseY, cx = W / 2, Wn = win(b, F, 3.2, 4, 0.4, 0.55, ST.shop);
    lbox(m, F, 2, 14, W - 2, D - 2, F.lo - 1, y + 24, C.stucco, C.roof); lbox(m, F, 4, 2, W - 4, 14, F.lo - 1, y + 18, sh(C.stucco, 1.04), C.roof, Wn);
    for (const yb of [y + 12, y + 17]) lbox(m, F, 4, 1.7, W - 4, 2, yb, yb + 0.8, C.tile, C.tile);   // tile bands
    lbox(m, F, cx - 7, 1, cx + 7, 10, F.lo - 1, y + 28, sh(C.stucco, 1.08), C.roof); lbox(m, F, cx - 4, 0.6, cx + 4, 1.1, y + 3, y + 17, C.tile, C.tile);   // the tall tiled arch
    lcyl(m, F, cx, 5.5, 5.4, 0.8, y + 28, y + 35, C.tile, 12, false); lcyl(m, F, cx, 5.5, 0.4, 0.1, y + 35, y + 39, C.gold, 6, false);
    for (const tx of [8, W - 8]) { lcyl(m, F, tx, 6, 3, 3, y + 18, y + 25, sh(C.stucco, 1.06), 10, false); lcyl(m, F, tx, 6, 3.3, 0.4, y + 25, y + 31, C.gold, 10, false); }
    lit(m, F, cx - 0.7, -4, cx + 0.7, 0.6, y + 13, y + 31, C.red); lit(m, F, cx - 0.9, -4.2, cx + 0.9, -3.8, y + 13, y + 31, C.gold);   // the FOX blade sign
    lit(m, F, cx - 13, -3.2, cx + 13, 1, y + 7, y + 9.6, C.warm);   // marquee
  },
  tribune(m, F, b) {
    const { W, D } = F, y = F.baseY, H = 94 * K ** 0.3, cx = W / 2, cz = D / 2, Wo = win(b, F, 2.6, H / 22, 0.5, 0.6, ST.office, y);
    lbox(m, F, 3, 3, W - 3, D - 3, F.lo - 1, y + 9, C.brick, C.roof, win(b, F, 3, 3.6, 0.55, 0.62, ST.shop));
    lbox(m, F, cx - 6, cz - 6, cx + 6, cz + 6, y + 9, y + H * 0.72, C.brick, null, Wo);
    lbox(m, F, cx - 7, cz - 7, cx + 7, cz + 7, y + H * 0.72, y + H * 0.8, C.terra, null);
    for (const [x0, z0, x1, z1] of [[cx - 2, cz - 7.3, cx + 2, cz - 7], [cx - 2, cz + 7, cx + 2, cz + 7.3], [cx - 7.3, cz - 2, cx - 7, cz + 2], [cx + 7, cz - 2, cx + 7.3, cz + 2]]) lit(m, F, x0, z0, x1, z1, y + H * 0.735, y + H * 0.785, C.warm);   // clock faces
    lroof(m, F, cx - 7.4, cz - 7.4, cx + 7.4, cz + 7.4, y + H * 0.8, H * 0.17, C.copper, C.terra, false);
    for (const [tx, tz] of [[cx - 6.6, cz - 6.6], [cx + 6.6, cz - 6.6], [cx - 6.6, cz + 6.6], [cx + 6.6, cz + 6.6]]) { lcyl(m, F, tx, tz, 1.3, 1.3, y + H * 0.72, y + H * 0.85, C.terra, 8, false); lcyl(m, F, tx, tz, 1.5, 0.1, y + H * 0.85, y + H * 0.9, C.copper, 8, false); }
    lit(m, F, cx - 5, cz - 6.4, cx + 5, cz - 6.1, y + H * 0.66, y + H * 0.7, C.red);   // the red TRIBUNE neon
  },
  merritt(m, F, b, r) {
    const ring = [], i0 = b.i, j0 = b.j;
    for (let j = j0; j < j0 + b.d; j++) for (let i = i0; i < i0 + b.w; i++) {
      const u = (i - i0 + 0.5) / b.w, v = (j - j0 + 0.5) / b.d, inside = pointInRing(u, v, MERRITT), d = edgeDist(u, v, MERRITT) * b.w;   // d in cells
      if (inside) tile(m, i, j, 'water', sh(C.water, 0.97 + 0.06 * ((i * 7 + j * 3) % 5) / 4));
      else if (d < 1.4) tile(m, i, j, 'path', C.path);
      else { tile(m, i, j, 'lawn', sh(C.lawn, (i + j) & 1 ? 1.01 : 0.99)); if (d > 2.4 && r() < (d < 6 ? 0.07 : 0.025)) { const x = MAP.minX + (i + 0.5) * CELL, z = MAP.minZ + (j + 0.5) * CELL; tree(m, x, z, heightAt(x, z), r.range(8, 13), r.range(2.6, 3.8), r.pick(P.tree)); } }
    }
    // the Necklace of Lights: lamp posts round the shore with strings of pearl lights between them
    for (let k = 0; k < MERRITT.length; k += 2) ring.push(MAP.minX + (i0 + MERRITT[k] * b.w) * CELL, MAP.minZ + (j0 + MERRITT[k + 1] * b.d) * CELL);
    const n = ring.length, top = 4.2, post = (x, z, y) => { box(m, x - 0.14, z - 0.14, x + 0.14, z + 0.14, y, y + top, C.post, C.post); box(m, x - 0.36, z - 0.36, x + 0.36, z + 0.36, y + top, y + top + 0.7, C.pearl, C.pearl, GLOW); };
    for (let k = 0; k < n - 2; k += 2) {   // the channel mouth (last edge) stays open
      const ax = ring[k], az = ring[k + 1], bx = ring[k + 2], bz = ring[k + 3], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
      let ox = ((bz - az) / L) * 4, oz = (-(bx - ax) / L) * 4; const mx = (ax + bx) / 2 + ox, mz = (az + bz) / 2 + oz;
      if (pointInRing(((mx - MAP.minX) / CELL - i0) / b.w, ((mz - MAP.minZ) / CELL - j0) / b.d, MERRITT)) { ox = -ox; oz = -oz; }   // outwards, onto the shore
      for (let q = 0; q * 3 < L; q++) {   // a post every 18 m, a pearl every 3 m, the strings sagging between posts
        const t = (q * 3) / L, x = ax + (bx - ax) * t + ox, z = az + (bz - az) * t + oz, y = Math.max(heightAt(x, z), 0), ph = (q % 6) / 6;
        if (!ph) post(x, z, y);
        else { const yy = y + top + 0.2 - 0.9 * Math.sin(Math.PI * ph); box(m, x - 0.16, z - 0.16, x + 0.16, z + 0.16, yy, yy + 0.32, C.pearl, C.pearl, GLOW); }
      }
    }
  },
  sather(m, F, b) {
    const { W, D } = F, y = F.baseY, H = 94 * K ** 0.3, cx = W / 2, cz = D / 2, yb = y + H * 0.62, yt = y + H * 0.76;
    lbox(m, F, 0, 0, W, D, y - 1, y + 0.12, C.pave, C.pave); lbox(m, F, cx - 7, cz - 7, cx + 7, cz + 7, F.lo - 1, y + 4, C.granite, C.granite);
    lbox(m, F, cx - 5.5, cz - 5.5, cx + 5.5, cz + 5.5, y + 4, yb, C.granite, null, win(b, F, 3.7, H / 9, 0.18, 0.4, ST.office, y));
    for (const [x0, z0, x1, z1] of [[cx - 1.6, cz - 5.8, cx + 1.6, cz - 5.5], [cx - 1.6, cz + 5.5, cx + 1.6, cz + 5.8], [cx - 5.8, cz - 1.6, cx - 5.5, cz + 1.6], [cx + 5.5, cz - 1.6, cx + 5.8, cz + 1.6]]) lit(m, F, x0, z0, x1, z1, yb - 5, yb - 1.8, C.warm);   // clocks
    // the open belfry: corner piers and mullions round a dark bell chamber
    lbox(m, F, cx - 4.4, cz - 4.4, cx + 4.4, cz + 4.4, yb, yt, C.dark, null);
    for (const p of [-4.6, -1.5, 1.5, 4.6]) for (const q of [-4.6, 4.6]) { lbox(m, F, cx + p - 0.9, cz + q - 0.9, cx + p + 0.9, cz + q + 0.9, yb, yt, C.granite, C.granite); lbox(m, F, cx + q - 0.9, cz + p - 0.9, cx + q + 0.9, cz + p + 0.9, yb, yt, C.granite, C.granite); }
    cornice(m, F, cx - 5.6, cz - 5.6, cx + 5.6, cz + 5.6, yt, 1.4, C.granite, 0.5);
    lroof(m, F, cx - 5.8, cz - 5.8, cx + 5.8, cz + 5.8, yt + 1.4, H * 0.2, C.slate, C.granite, false); lcyl(m, F, cx, cz, 0.5, 0.2, yt + 1.4 + H * 0.2, yt + 4 + H * 0.2, C.gold, 6, false);
  },
  greek(m, F, b, r) {
    const { W, D } = F, y = F.baseY, cx = W / 2, oz = 24;
    lcyl(m, F, cx, oz, 13, 13, y - 0.5, y + 0.3, C.pave, 24);   // orchestra
    for (let k = 0; k < 9; k++) {   // the bowl: nine tiers of seats rising up the hill
      const ri = 14 + k * 3, ro = ri + 3, yt = y + 0.8 + k * 1.3, c = sh(C.stone, k & 1 ? 0.94 : 1.02);
      for (let s = 0; s < 14; s++) { const a0 = (s / 14) * Math.PI, a1 = ((s + 1) / 14) * Math.PI, Pt = (rr, a) => [cx + Math.cos(a) * rr, oz + Math.sin(a) * rr]; lpoly(m, F, [Pt(ri, a0), Pt(ro, a0), Pt(ro, a1), Pt(ri, a1)], F.lo - 1, yt, c, c); }
    }
    lbox(m, F, cx - 26, 8, cx + 26, 12, F.lo - 1, y + 1.4, C.wood, sh(C.wood, 1.1));   // stage
    lbox(m, F, cx - 30, 1, cx + 30, 7, F.lo - 1, y + 11, C.stone, C.roof);   // the stage building, columns in front
    for (let k = 0; k < 13; k++) lcyl(m, F, cx - 27 + k * 4.5, 8.4, 0.75, 0.65, y + 1.4, y + 9.6, C.granite, 8, false);
    lbox(m, F, cx - 29, 7.3, cx + 29, 9.4, y + 9.6, y + 11.2, C.granite, C.granite); lbox(m, F, cx - 3, 0.8, cx + 3, 1.1, y, y + 6, C.dark, C.dark);
    for (let k = 0; k < 16; k++) { const a = (k / 15) * Math.PI, rr = r.range(46, 52), x = F.X(cx + Math.cos(a) * rr, oz + Math.sin(a) * rr), z = F.Z(cx + Math.cos(a) * rr, oz + Math.sin(a) * rr); tree(m, x, z, heightAt(x, z), r.range(14, 22), r.range(2.4, 3.4), sh(P.tree[0], 0.9 + 0.2 * r())); }   // eucalyptus
  },
  houseboats(m, F, b, r) {
    const { W } = F, y = Math.max(F.baseY, 0.3);
    lbox(m, F, 2, 22, W - 2, 26, y - 0.6, y + 0.5, C.wood, sh(C.wood, 1.15));   // the dock
    for (let k = 0; k * 21 + 18 < W; k++) for (const side of [0, 1]) {
      const x0 = 4 + k * 21 + side * 6, z0 = side ? 28 : 7, x1 = x0 + 12 + r.range(-1.5, 1.5), z1 = z0 + 12, c = r.pick(BOATS), h = r.range(3, 3.8), Wn = win(b, F, 2.4, 3, 0.5, 0.6, ST.home, y + 0.8);
      lbox(m, F, x0, z0, x1, z1, y - 0.8, y + 0.8, C.hull, sh(C.wood, 1.1));
      lbox(m, F, x0 + 1, z0 + 1.5, x1 - 1, z1 - 1.5, y + 0.8, y + 0.8 + h, c, null, Wn);
      const t = r.int(0, 2);
      if (t === 0) lroof(m, F, x0 + 0.6, z0 + 1, x1 - 0.6, z1 - 1, y + 0.8 + h, 2.4, sh(c, 0.7), c, true, 'x');
      else if (t === 1) lbarrel(m, F, x0 + 0.8, z0 + 1.2, x1 - 0.8, z1 - 1.2, y + 0.8 + h, 1.8, sh(C.white, 0.9), c, 'x');
      else { lbox(m, F, x0 + 3, z0 + 3, x1 - 3, z1 - 3, y + 0.8 + h, y + 0.8 + h * 1.8, sh(c, 1.08), C.roof, Wn); }
      lbox(m, F, x0 + 4, side ? z0 - 2 : z1, x0 + 6, side ? z0 : z1 + 2, y - 0.3, y + 0.4, C.wood, C.wood);   // gangway to the dock
    }
  },
  buildingone(m, F, b) {
    const { W } = F, y = F.baseY, cx = W / 2, Wo = win(b, F, 2.2, 4, 0.82, 0.5, ST.office);
    lbox(m, F, 7, 6, W - 7, 20, F.lo - 1, y + 9, C.cream, C.roof, Wo);
    for (const ex of [7, W - 7]) lcyl(m, F, ex, 13, 7, 7, F.lo - 1, y + 9, C.cream, 16);   // the rounded wing ends
    lbox(m, F, cx - 9, 3, cx + 9, 23, F.lo - 1, y + 14, sh(C.cream, 1.04), C.roof, Wo); lbox(m, F, cx - 6, 4, cx + 6, 19, y + 14, y + 20, sh(C.cream, 1.06), C.roof, Wo);
    lbox(m, F, cx - 3.5, 5, cx + 3.5, 14, y + 20, y + 27, sh(C.cream, 1.08), C.roof);
    for (let k = -2; k <= 2; k++) lbox(m, F, cx + k * 1.4 - 0.25, 4.6, cx + k * 1.4 + 0.25, 5, y + 15, y + 27.5, C.white, C.white);   // the fins
    lcyl(m, F, cx, 9.5, 0.12, 0.08, y + 27, y + 36, C.dark, 4, false); lit(m, F, cx - 8, 2.7, cx + 8, 3, y + 11.5, y + 13, C.warm);
  },
  immigration(m, F, b) {
    const { W } = F, y = F.baseY, Wh = win(b, F, 2.4, 3.4, 0.45, 0.6, ST.home);
    lbox(m, F, 4, 6, W - 4, 18, F.lo - 1, y + 8, C.white, null, Wh); lroof(m, F, 3.6, 5.6, W - 3.6, 18.4, y + 8, 4, hx('#55595a'), C.white, true, 'x');
    lbox(m, F, 8, 22, 30, 30, F.lo - 1, y + 7, sh(C.white, 0.97), null, Wh); lroof(m, F, 7.6, 21.6, 30.4, 30.4, y + 7, 3.2, hx('#55595a'), C.white, true, 'x');
    lbox(m, F, W / 2 - 4, 1, W / 2 + 4, 6, F.lo - 1, y + 0.6, C.stone, C.stone); lcyl(m, F, W - 8, 3, 0.1, 0.07, y, y + 14, C.white, 4, false);
  },
};
// [k, name, cat, w, d, h, cost, upkeep, jobs, fx, extra] as in structures.js
const ROWS = [
  ['foxtheater', 'Fox Theater', 'landmark', 8, 10, 39, 900, 6, 80, { tour: 4, amen: [400, 0.4], noise: [200, 0.15] }, { site: [-122.2711, 37.8080], area: 'oak', parody: 'Fax Theater' }],
  ['tribune', 'Tribune Tower', 'landmark', 4, 4, 94, 1200, 8, 450, { tour: 3, amen: [350, 0.3] }, { site: [-122.2716, 37.8028], area: 'oak', parody: 'Tribulation Tower' }],
  ['merritt', 'Lake Merritt', 'landmark', 80, 64, 6, 1500, 10, 20, { tour: 5, amen: [900, 0.7] }, { site: [-122.2585, 37.8025], area: 'oak', green: true, fixed: true, parody: 'Lake Merriment' }],
  ['sather', 'Sather Tower', 'landmark', 4, 4, 94, 1100, 5, 20, { tour: 4, amen: [450, 0.45] }, { site: [-122.2578, 37.8721], area: 'berk', parody: 'Blather Tower' }],
  ['greek', 'Greek Theatre', 'landmark', 14, 12, 12, 900, 6, 40, { tour: 4, amen: [350, 0.35], noise: [380, 0.3] }, { site: [-122.2545, 37.8737], area: 'berk', parody: 'Geek Theatre' }],
  ['houseboats', 'Sausalito houseboats', 'landmark', 14, 6, 8, 500, 2, 0, { tour: 3, amen: [250, 0.3] }, { site: [-122.4975, 37.8745], area: 'marin', water: true, fixed: true, res: 40, parody: 'Saucy-lito houseboats' }],
  ['immigration', 'Angel Island Immigration Station', 'landmark', 8, 4, 12, 400, 2, 10, { tour: 3, amen: [200, 0.2] }, { site: [-122.4255, 37.8672], area: 'marin' }],
  ['buildingone', 'Treasure Island Building One', 'landmark', 10, 5, 36, 900, 6, 200, { tour: 3, amen: [300, 0.3] }, { site: [-122.3705, 37.8188], parody: 'Treasure Island Building Won' }],
];
for (const r of ROWS) r[10].bay = true;
defineStructures(ROWS, E);
for (const r of ROWS) addParody(r[1], r[10].parody);
addParody('Mount Tam', 'Mount Tamale');

// ---- Mount Tam's summit: scenery on the backdrop mountain, shown while Marin is open --------------------
export function makeSummit(game) {
  const g = new THREE.Group(), mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
  // a feature sits on the backdrop vertex nearest its peak, so it stands on the drawn surface (240 m grid)
  const at = (lon, lat) => { const [x, z] = ll(lon, lat), gx = Math.round((x + 36000) / 240) * 240 - 36000, gz = Math.round((z + 36000) / 240) * 240 - 36000; return [gx, farY(gx, gz), gz]; };
  const [wx, wy, wz] = at(TAM.west[0], TAM.west[1]), [ex, ey, ez] = at(TAM.east[0], TAM.east[1]);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(11, 20, 12), mat(0xf2f0ea)); dome.position.set(wx, wy + 9, wz);   // the FAA radar dome on West Peak
  const base = new THREE.Mesh(new THREE.CylinderGeometry(9, 10, 8, 16), mat(0xd8d4ca)); base.position.set(wx, wy + 3, wz);
  const look = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 9), mat(0x8a7d6a)); look.position.set(ex, ey + 2.5, ez);   // the Gardner Lookout on East Peak
  const cab = new THREE.Mesh(new THREE.BoxGeometry(7, 3.4, 7), mat(0x6f5f4c)); cab.position.set(ex, ey + 6.7, ez);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3, 4), mat(0x4c4945)); roof.position.set(ex, ey + 9.9, ez); roof.rotation.y = Math.PI / 4;
  g.add(dome, base, look, cab, roof); for (const o of g.children) { o.castShadow = false; o.matrixAutoUpdate = false; o.updateMatrix(); }
  game.scene.add(g);
  const marin = AREAS.findIndex((a) => a.k === 'marin');
  const refresh = () => { g.visible = !HAS_AREAS || areaOpen(marin); };
  refresh();
  return { refresh, group: g };
}
