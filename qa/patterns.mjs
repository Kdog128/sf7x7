// Scripted "players" for long fast-forwards: each lays a block grid and zones it, the way a player would
// with the Blocks stamp and Block fill, but through the game's own road and zoning functions so a
// 20-year run stays repeatable. Roads and zoning are free to build in Budget mode, so nothing is skipped
// on cost; transit lines go through the Transit tool's own costing (see addLine).
//
//   import { applyPattern } from './patterns.mjs'; await applyPattern(page, 'grid');
export const PATTERNS = {
  // a mixed district west of Market Street: towers in the middle, flats around them, houses at the edge
  grid: { at: [-122.428, 37.772], nx: 10, nz: 8, bw: 112, bh: 88, main: 3, ring: ['OD', 'CD', 'RD', 'CL', 'RL'] },
  // dense downtown: small blocks, dark zoning only, avenues every other line
  downtown: { at: [-122.4135, 37.7765], nx: 8, nz: 7, bw: 96, bh: 80, main: 2, ring: ['OD', 'OD', 'CD', 'RD', 'RD'] },
  // sprawl: a big grid of houses out west, shop corridors on the avenues
  sprawl: { at: [-122.478, 37.758], nx: 16, nz: 12, bw: 112, bh: 96, main: 4, ring: ['CL', 'RL', 'RL', 'RL', 'RL'], corridor: 'CL' },
  // transit-heavy: mixed-use around stations, plus metro and bus lines through the middle
  transit: { at: [-122.428, 37.772], nx: 10, nz: 8, bw: 112, bh: 88, main: 3, ring: ['MX', 'MX', 'RD', 'MX', 'RL'], lines: true },
};

export async function applyPattern(page, name, extra = {}) {
  const P = { ...PATTERNS[name], ...extra };
  return page.evaluate(async (P) => {
    const W = await import('/js/world.js'), g = window.game, KEY = Object.fromEntries(W.ZONES.map((z, i) => [z && z.key, i]));
    const [cx, cz] = g.ll(P.at[0], P.at[1]), x0 = cx - (P.nx * P.bw) / 2, z0 = cz - (P.nz * P.bh) / 2;
    let roads = 0, cells = 0;
    const type = (k) => (k % P.main === 0 ? 'avenue' : 'street');
    // one block edge at a time, so a stretch over water or off the open land does not lose the whole line
    for (let k = 0; k <= P.nz; k++) for (let u = 0; u < P.nx; u++) { const z = z0 + k * P.bh; if (g.roads.add(type(k), [x0 + u * P.bw, z, x0 + (u + 1) * P.bw, z]).ok) roads++; }
    for (let k = 0; k <= P.nx; k++) for (let v = 0; v < P.nz; v++) { const x = x0 + k * P.bw; if (g.roads.add(type(k), [x, z0 + v * P.bh, x, z0 + (v + 1) * P.bh]).ok) roads++; }
    for (let v = 0; v < P.nz; v++) for (let u = 0; u < P.nx; u++) {
      const ring = Math.max(Math.abs(u + 0.5 - P.nx / 2) / (P.nx / 2), Math.abs(v + 0.5 - P.nz / 2) / (P.nz / 2));
      let key = P.ring[Math.min(P.ring.length - 1, Math.floor(ring * P.ring.length))];
      if (P.corridor && (u % P.main === 0 || v % P.main === 0)) key = P.corridor;
      const z = KEY[key], i0 = W.toI(x0 + u * P.bw) + 1, i1 = W.toI(x0 + (u + 1) * P.bw) - 1, j0 = W.toJ(z0 + v * P.bh) + 1, j1 = W.toJ(z0 + (v + 1) * P.bh) - 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const o = j * W.GX + i; if (W.inGrid(i, j) && W.land[o] && !W.road[o] && !W.bid[o]) { W.zone[o] = z; cells++; } }
      W.refreshOverlay(i0, j0, i1, j1); W.state.hooks.cellsChanged(i0 - 1, j0 - 1, i1 + 1, j1 + 1);
    }
    g.city && (await import('/js/city.js')).markDirty();
    return { roads, cells, at: [Math.round(cx), Math.round(cz)], size: [P.nx * P.bw, P.nz * P.bh] };
  }, P);
}
