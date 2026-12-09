// Zoning tools: brush, rectangle and block fill. Painting zone 0 de-zones. Roads, water and special or locked
// buildings are skipped; a growth building whose zone changes is removed. Every change goes through `undo`
// (logZone / logBuilding); the caller opens and commits the step, except block fill, which is one step itself.
// Used by tools.js (the Zones tool) and the tests.
import { MAP } from './terrain.js';
import { CELL, GX, GZ, zone, road, bid, land, buildings, removeBuilding, refreshOverlay, toI, toJ, inGrid, state as W } from './world.js';
import { clamp } from './util.js';

const FILL_LIMIT = 9000;   // a block fill bigger than this is not enclosed by roads

export function makeZoning(undo) {
  let box;
  function cell(i, j, z) {
    const o = j * GX + i; if (!land[o] || road[o] || zone[o] === z) return;
    if (bid[o]) { const b = buildings.get(bid[o]); if (b && (b.sp || b.locked)) return; }
    undo.logZone(o, zone[o], z); zone[o] = z;
    if (bid[o]) { const b = buildings.get(bid[o]); if (b && b.zone !== z) undo.logBuilding(removeBuilding(b.id)); }
    if (i < box[0]) box[0] = i; if (j < box[1]) box[1] = j; if (i > box[2]) box[2] = i; if (j > box[3]) box[3] = j;
  }
  function paint(each) {
    box = [1e9, 1e9, -1e9, -1e9]; each();
    if (box[2] >= box[0]) { refreshOverlay(box[0], box[1], box[2], box[3]); W.hooks.cellsChanged(box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1); }
  }
  return {
    // cells whose centres lie within brush/2 cells of (x, z); a brush of 1 paints the cell under the cursor
    disc(x, z, zid, brush) {
      const r = brush * CELL * 0.5, i0 = Math.max(0, toI(x - r)), i1 = Math.min(GX - 1, toI(x + r)), j0 = Math.max(0, toJ(z - r)), j1 = Math.min(GZ - 1, toJ(z + r));
      if (brush <= 1) { const i = toI(x), j = toJ(z); if (inGrid(i, j)) paint(() => cell(i, j, zid)); return; }   // the one cell under the cursor
      paint(() => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(MAP.minX + (i + 0.5) * CELL - x, MAP.minZ + (j + 0.5) * CELL - z) <= r + 0.01) cell(i, j, zid); });
    },
    // every cell in the axis-aligned rectangle between two ground points
    rect(a, b, zid) {
      const i0 = clamp(toI(Math.min(a.x, b.x)), 0, GX - 1), i1 = clamp(toI(Math.max(a.x, b.x)), 0, GX - 1), j0 = clamp(toJ(Math.min(a.z, b.z)), 0, GZ - 1), j1 = clamp(toJ(Math.max(a.z, b.z)), 0, GZ - 1);
      paint(() => { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cell(i, j, zid); });
    },
    // the land enclosed by roads around (x, z), as one undo step; '' when done, otherwise why not
    fill(x, z, zid) {
      const si = toI(x), sj = toJ(z); if (!inGrid(si, sj)) return 'Off the map';
      const s0 = sj * GX + si; if (!land[s0] || road[s0]) return 'Click inside a block, not on a road';
      const seen = new Set([s0]), q = [s0];
      for (let h = 0; h < q.length; h++) {
        const o = q[h], i = o % GX, j = (o - i) / GX;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ni = i + di, nj = j + dj; if (!inGrid(ni, nj)) continue; const no = nj * GX + ni;
          if (seen.has(no) || !land[no] || road[no]) continue; seen.add(no); q.push(no);
          if (q.length > FILL_LIMIT) return 'This area is not enclosed by roads';
        }
      }
      undo.begin('zone'); paint(() => { for (const o of q) cell(o % GX, Math.floor(o / GX), zid); }); undo.commit();
      return '';
    },
  };
}
