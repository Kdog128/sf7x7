// Placement and road snapping (Phase 11), used by tools.js:
//   pickStreet(roads, x, z, range, prevId): the street a building should face. It keeps the previous street unless
//     another is clearly closer (no flicker between two close streets), and at a corner it prefers the bigger street.
//   snapAngle(from, x, z, refs): a road end turned onto the nearest 15° step from a reference direction (the street
//     it starts from, a street it runs beside, then the map axes): parallel, perpendicular and 45° come out exact.
//   refsNear(roads, from, x, z): those reference directions.
//   midpointSnap(roads, x, z, r): the middle of a nearby road segment, for a junction at its midpoint.
//   pointAt(seg, s): the point at distance s along a road segment.
//   MIN_SEG: the shortest road segment the Roads tool builds (metres).
import { nearestOn } from './roads.js';

export const RANK = { oneway: 0, ramp: 0, street: 1, avenue: 2, boulevard: 3, highway: 4 };
export const MIN_SEG = 12;
const STEP = Math.PI / 12, KEEP = 6;   // 15°; a new street must be this much closer to take over (metres)

// every street within r of (x, z), nearest first: [{ seg, d, s, x, z, dx, dz }]
export function nearSegs(roads, x, z, r) {
  const out = [];
  for (const id of roads.near(x - r, z - r, x + r, z + r)) {
    const seg = roads.segs.get(id); if (!seg || seg.type === 'highway') continue;
    const n = nearestOn(seg.pts, seg.cum, x, z); if (n.d < r) out.push({ ...n, seg });
  }
  return out.sort((a, b) => a.d - b.d);
}
export function pickStreet(roads, x, z, range, prevId = null) {
  const c = nearSegs(roads, x, z, range); if (!c.length) return null;
  let best = c[0];
  // a corner: a bigger street nearly as close, running across this one, wins
  for (const o of c.slice(1)) {
    const across = Math.abs(best.dx * o.dz - best.dz * o.dx) > 0.5;
    if (across && (RANK[o.seg.type] ?? 1) > (RANK[best.seg.type] ?? 1) && o.d < Math.max(best.d * 1.6, best.d + 12)) { best = o; break; }
  }
  // hysteresis: stay with the street already shown unless this one is clearly closer
  const prev = prevId != null && c.find((o) => o.seg.id === prevId);   // (never over a bigger street the corner rule chose)
  if (prev && prev !== best && (RANK[prev.seg.type] ?? 1) >= (RANK[best.seg.type] ?? 1) && prev.d <= best.d + KEEP) return prev;
  return best;
}

export function refsNear(roads, from, x, z) {
  const refs = [];
  if (from) { const n = nearSegs(roads, from.x, from.z, 12)[0]; if (n) refs.push(Math.atan2(n.dz, n.dx)); }
  const m = nearSegs(roads, (from ? (from.x + x) / 2 : x), (from ? (from.z + z) / 2 : z), 60)[0]; if (m) refs.push(Math.atan2(m.dz, m.dx));
  refs.push(0);
  return refs;
}
// the end point turned onto the closest step from any reference, if within `tol`; null otherwise
export function snapAngle(from, x, z, refs, tol = 0.07) {
  const dx = x - from.x, dz = z - from.z, len = Math.hypot(dx, dz); if (len < 1) return null;
  const a = Math.atan2(dz, dx); let best = null;
  for (const r of refs) { const k = Math.round((a - r) / STEP), sa = r + k * STEP, e = Math.abs(Math.atan2(Math.sin(a - sa), Math.cos(a - sa))); if (e < tol && (!best || e < best.e - 0.002)) best = { sa, e, k, r }; }   // earlier refs (streets) win near-ties with the axes
  if (!best) return null;
  const l = len * Math.cos(best.e);
  return { x: from.x + Math.cos(best.sa) * l, z: from.z + Math.sin(best.sa) * l, deg: Math.round(Math.abs(((best.k * 15) % 180 + 180) % 180)) };
}
export function midpointSnap(roads, x, z, r = 10) {
  for (const id of roads.near(x - 200, z - 200, x + 200, z + 200)) {
    const seg = roads.segs.get(id); if (!seg || seg.pts.length !== 4) continue;   // straight segments only
    const mx = (seg.pts[0] + seg.pts[2]) / 2, mz = (seg.pts[1] + seg.pts[3]) / 2;
    if (Math.hypot(mx - x, mz - z) < r) return { x: mx, z: mz, on: 'road', seg, mid: true };
  }
  return null;
}
export function pointAt(seg, s) {
  const p = seg.pts, c = seg.cum; let k = 0; while (k < c.length - 2 && c[k + 1] < s) k++;
  const t = Math.max(0, Math.min(1, (s - c[k]) / Math.max(c[k + 1] - c[k], 1e-6)));
  return [p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * t, p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * t];
}
