// Near detail for High and Ultra graphics: cornices on masonry tops, rooftop units on commercial roofs and fire escapes
// on the fronts of walk-up apartments. Emitted with each building into the DETAIL batch source (BuildingRenderer), which
// is only drawn within DETAIL_LOD of the eye, so far views keep the plain geometry. Built from the facade boxes the
// building emitter records (buildings.js recordBoxes): [x0, z0, x1, z1, y0, y1, wallColour, windows].
// Used by buildings.js (BuildingRenderer.rebuild while setDetail(true)).
import { box } from './buildings.js';

const IRON = [30, 31, 34], UNIT = [140, 143, 148];
const lighten = (c, k) => c.map((v) => Math.min(255, Math.round(v * k + 10)));   // colours are 0–255 bytes: clamp, don't wrap
const FRONT = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // b.front: the side the lot faces

export function emitDetail(m, b, boxes, src) {
  if (!boxes.length) return;
  m.birth = src.birth; m.baseY = src.baseY; m.dur = src.dur;   // rise with the building while it is built
  const h = (k) => (((b.seed + 1) * 2654435761 + k * 40503) >>> 0) / 4294967296;
  const B = boxes.map(([x0, z0, x1, z1, y0, y1, wc, W]) => ({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, wc, W }));
  const over = (a, q) => a.x0 < q.x1 - 0.5 && a.x1 > q.x0 + 0.5 && a.z0 < q.z1 - 0.5 && a.z1 > q.z0 + 0.5;
  let top = B[0];
  for (const q of B) {
    if (q.y1 > top.y1) top = q;
    // a cornice where a masonry mass ends (not on curtain walls, and not where another mass continues above)
    if (q.W.ww > 0.62 || q.y1 - q.y0 < 5 || B.some((o) => o !== q && o.y0 >= q.y1 - 0.6 && over(o, q))) continue;
    const c = lighten(q.wc, 1.08), o = 0.45; box(m, q.x0 - o, q.z0 - o, q.x1 + o, q.z1 + o, q.y1 - 0.7, q.y1 + 0.06, c, c);
  }
  // rooftop units: shops, offices, industry and mixed use
  if (b.zone >= 3 && top.x1 - top.x0 > 8 && top.z1 - top.z0 > 8) {
    const n = 1 + Math.floor(h(1) * 3);
    for (let k = 0; k < n; k++) {
      const w = 2 + h(10 + k) * 2, d = 1.6 + h(20 + k) * 1.6, x = top.x0 + 2 + h(30 + k) * (top.x1 - top.x0 - 4 - w), z = top.z0 + 2 + h(40 + k) * (top.z1 - top.z0 - 4 - d);
      box(m, x, z, x + w, z + d, top.y1, top.y1 + 1.1 + h(50 + k) * 0.9, UNIT, lighten(UNIT, 1.1));
    }
  }
  // fire escapes: walk-up apartments (3 to 7 floors) on half the lots, down the middle of the front
  const fh = top.W.fh || 3.2, base = top.W.base ?? top.y0;
  if ((b.zone === 1 || b.zone === 2 || b.zone === 11) && h(2) < 0.5 && top.y1 - base > 8 && top.y1 - base < 27) {
    const [fx, fz] = FRONT[b.front & 3] || FRONT[0], along = fz !== 0, len = along ? top.x1 - top.x0 : top.z1 - top.z0;
    if (len < 7) return;
    const mid = along ? (top.x0 + top.x1) / 2 : (top.z0 + top.z1) / 2, half = Math.min(2.4, len / 2 - 1), face = along ? (fz < 0 ? top.z0 : top.z1) : (fx < 0 ? top.x0 : top.x1), out = 1.3;
    const slab = (a0, a1, b0, b1, y0, y1) => (along ? box(m, a0, Math.min(b0, b1), a1, Math.max(b0, b1), y0, y1, IRON, IRON) : box(m, Math.min(b0, b1), a0, Math.max(b0, b1), a1, y0, y1, IRON, IRON));
    const s = along ? Math.sign(fz) : Math.sign(fx), f0 = face + s * 0.05, f1 = face + s * out;
    for (let y = base + fh; y < top.y1 - 1; y += fh) {
      slab(mid - half, mid + half, f0, f1, y, y + 0.14);                                  // landing
      slab(mid - half, mid + half, f1 - s * 0.05, f1, y + 0.14, y + 0.95);                // railing
    }
    slab(mid - half, mid - half + 0.08, f0, f1, base + fh, top.y1 - 1);                   // the two stringers of the ladder
    slab(mid + half - 0.08, mid + half, f0, f1, base + fh, top.y1 - 1);
  }
}
