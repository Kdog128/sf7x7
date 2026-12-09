// The World's Fair (Phase 16). San Francisco hosted the 1915 Panama-Pacific International Exposition, which left the
// Palace of Fine Arts behind. Bid in any era from City panel > Events: win the vote, build the fairgrounds before the
// spring opening, and the fair runs to the fall with eight international pavilions (styled after regional building
// traditions, not copies of real buildings), a tourism boom, gate takings and visitors in the feed. When it closes the
// pavilions come down and the centre tower stays as the Exposition Tower, styled for the fair's era.
// State: culture.expo { stage 0 none, 1 bid filed, 2 won, 3 lost, 4 open, 5 hosted; day: the next date; year; tries }.
// Used by main.js (makeExpo, day), panels.js (panel, bid), place.js (lockWhy); rules in expo-rules.js.
import { prim } from './buildings.js';
import { K } from './terrain.js';
import { buildings, stats, removeBuilding, state as W } from './world.js';
import { sim, yearOf } from './sim.js';
import { city, post, nm, addParody, bpos, priceIndex, markDirty, money } from './city.js';
import { CAT, defineStructures } from './structures.js';
import { culture } from './culture.js';
import { place } from './place.js';
import { FAIR_DAYS, BID_COST, PAVILIONS, fairChecks, bidScore, openingDay, eraOf } from './expo-rules.js';

const { lbox, lroof, lcyl, lbarrel, blob, hx, sh, ST } = prim;
const GLOW = { bay: 1, fh: 1, base: 0, ww: 0, wh: 0, style: ST.glow, seed: 0 };
const lit = (m, F, x0, z0, x1, z1, y0, y1, c) => lbox(m, F, x0, z0, x1, z1, y0, y1, c, c, GLOW);
const ERA = {   // palette by era: main, second, accent
  classic: ['#e0d2b0', '#c9a46a', '#b8862c'], space: ['#eeeeea', '#4fa8b0', '#d0743a'], modern: ['#9fb0b8', '#e6e8e6', '#3f7fb8'],
};
const C = { pave: hx('#c2b8a2'), lawn: hx('#6f8f4c'), water: hx('#5b8a98'), dark: hx('#3a3836'), roof: hx('#4c4945'), tile: hx('#5a3f36'), steel: hx('#7d8488'), white: hx('#f0eee8'), warm: hx('#f2e2b0') };
const FLAGS = ['#c8402e', '#3f6ea8', '#e0b84a', '#5f9c4a', '#f0eee8', '#8a5fc8'].map(hx);

// ---- the centre tower, by era -------------------------------------------------------------------------
function tower(m, F, cx, cz, y, era, built = 1) {
  const [a, b, c] = ERA[era].map(hx), s = K ** 0.3, top = (h) => y + Math.min(h, h * built);
  if (era === 'classic') {   // a stepped Beaux-Arts tower, arches on every stage and a gilded dome: the "jewel city" look
    const steps = [[12, 22], [9, 44], [6.5, 62]].map(([r, h]) => [r, h * s]);
    let y0 = y; for (const [r, h] of steps) { if (top(h) <= y0) break; lbox(m, F, cx - r, cz - r, cx + r, cz + r, y0 === y ? F.lo - 1 : y0, top(h), a, b); lbox(m, F, cx - r * 0.45, cz - r - 0.3, cx + r * 0.45, cz - r, y0 + 2, top(h) - 3, C.dark, C.dark); lit(m, F, cx - r - 0.3, cz - r - 0.3, cx + r + 0.3, cz - r, top(h) - 0.8, top(h), C.warm); y0 = top(h); }
    if (built >= 1) { lcyl(m, F, cx, cz, 6, 1.2, y + 62 * s, y + 76 * s, c, 16, false); lcyl(m, F, cx, cz, 0.6, 0.1, y + 76 * s, y + 84 * s, c, 6, false); }
  } else if (era === 'space') {   // a core on three legs carrying a lit disc
    for (let k = 0; k < 3; k++) { const t = (k / 3) * Math.PI * 2; lcyl(m, F, cx + Math.cos(t) * 9, cz + Math.sin(t) * 9, 1.4, 0.9, F.lo - 1, top(60 * s), a, 8, false); }
    lcyl(m, F, cx, cz, 2.6, 2.2, F.lo - 1, top(92 * s), a, 10, false);
    if (built >= 1) { lcyl(m, F, cx, cz, 9, 16, y + 88 * s, y + 92 * s, b, 20, false); lcyl(m, F, cx, cz, 16, 6, y + 92 * s, y + 96 * s, a, 20); for (let k = 0; k < 12; k++) { const t = (k / 12) * Math.PI * 2; lit(m, F, cx + Math.cos(t) * 15.8 - 0.6, cz + Math.sin(t) * 15.8 - 0.6, cx + Math.cos(t) * 15.8 + 0.6, cz + Math.sin(t) * 15.8 + 0.6, y + 91.6 * s, y + 92.6 * s, c); } lcyl(m, F, cx, cz, 0.5, 0.1, y + 96 * s, y + 116 * s, C.steel, 6, false); }
  } else {   // a tapering glass spire with a lit orb
    for (let k = 0; k < 10; k++) { const r = 9 - k * 0.7, y0 = y + k * 11 * s, y1 = y0 + 11 * s; if (y0 >= top(110 * s)) break; lbox(m, F, cx - r, cz - r, cx + r, cz + r, k ? y0 : F.lo - 1, Math.min(y1, top(110 * s)), k & 1 ? a : sh(a, 1.12), null, { bay: 2, fh: 3.5, base: y, ww: 0.86, wh: 0.82, style: ST.office, seed: 7 }); }
    if (built >= 1) { blob(m, F.X(cx, cz), y + 116 * s, F.Z(cx, cz), 6, 6, b); lit(m, F, cx - 1, cz - 1, cx + 1, cz + 1, y + 110 * s, y + 124 * s, c); }
  }
}
// ---- eight pavilions in regional building traditions ----------------------------------------------------
function pavilion(m, F, kind, x0, z0, x1, z1, y, era) {
  const [a, b, c] = ERA[era].map(hx), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, Wn = { bay: 3, fh: 4, base: y, ww: 0.6, wh: 0.6, style: ST.shop, seed: 3 };
  if (kind === 'dome') { lbox(m, F, x0 + 3, z0 + 3, x1 - 3, z1 - 3, F.lo - 1, y + 9, a, C.roof, Wn); lcyl(m, F, cx, cz, 9, 9, y + 9, y + 13, b, 16, false); lcyl(m, F, cx, cz, 9.4, 1, y + 13, y + 23, c, 16, false); lcyl(m, F, cx, cz, 0.6, 0.2, y + 23, y + 27, c, 6, false); }
  else if (kind === 'tiers') { lbox(m, F, cx - 9, cz - 8, cx + 9, cz + 8, F.lo - 1, y + 6, hx('#a8443a'), null, Wn); for (let k = 0; k < 3; k++) { const s = 14 - k * 4; lroof(m, F, cx - s, cz - s * 0.9, cx + s, cz + s * 0.9, y + 6 + k * 6, 2.6, C.tile, a, false); if (k < 2) lbox(m, F, cx - s + 5, cz - s * 0.9 + 5, cx + s - 5, cz + s * 0.9 - 5, y + 8.6 + k * 6, y + 12 + k * 6, hx('#a8443a'), null); } }
  else if (kind === 'gables') { for (const o of [-1, 1]) { const gx = cx + o * w * 0.22; lbox(m, F, gx - 7, z0 + 4, gx + 7, z1 - 4, F.lo - 1, y + 7, hx('#7a5a40'), null, Wn); lroof(m, F, gx - 7.5, z0 + 3.5, gx + 7.5, z1 - 3.5, y + 7, 11, hx('#3f3a34'), hx('#7a5a40'), true, 'z'); } }
  else if (kind === 'arcade') { lbox(m, F, x0 + 3, cz - 2, x1 - 3, z1 - 4, F.lo - 1, y + 10, a, b); for (let k = 0; k <= 7; k++) lcyl(m, F, x0 + 4 + k * (w - 8) / 7, cz - 4, 0.6, 0.6, y, y + 8, a, 6, false); lbox(m, F, x0 + 3, cz - 5, x1 - 3, cz - 2, y + 8, y + 10, a, b); for (const ex of [x0 + 5, x1 - 5]) { lbox(m, F, ex - 3, cz - 3, ex + 3, cz + 3, y + 10, y + 16, a, null); lcyl(m, F, ex, cz, 3.2, 0.6, y + 16, y + 21, c, 12, false); } }
  else if (kind === 'terraces') { for (let k = 0; k < 4; k++) { const s = k * 3.4; lbox(m, F, x0 + 3 + s, z0 + 3 + s, x1 - 3 - s, z1 - 3 - s, k ? y + k * 4.5 : F.lo - 1, y + (k + 1) * 4.5, k & 1 ? c : a, k & 1 ? a : c); } lbox(m, F, cx - 3, z0 + 1, cx + 3, z0 + 3 + 3 * 3.4, y, y + 0.6, b, b); }
  else if (kind === 'shells') { for (let k = 0; k < 3; k++) { const sx = x0 + 3 + k * (w - 6) / 3; lbox(m, F, sx + 0.5, z0 + 5, sx + (w - 6) / 3 - 0.5, z1 - 5, F.lo - 1, y + 4, sh(a, 0.92), null, Wn); lbarrel(m, F, sx, z0 + 4, sx + (w - 6) / 3, z1 - 4, y + 4, 6 + k * 2, C.white, a, 'z'); } }
  else if (kind === 'sphere') { for (let k = 0; k < 6; k++) { const t = (k / 6) * Math.PI * 2; lcyl(m, F, cx + Math.cos(t) * 8, cz + Math.sin(t) * 8, 0.7, 0.7, y, y + 9, C.steel, 6, false); } blob(m, F.X(cx, cz), y + 17, F.Z(cx, cz), 12, 11, sh(C.white, 0.96)); lit(m, F, cx - 9, cz - 9, cx + 9, cz + 9, y + 0.2, y + 0.5, b); }
  else { for (const [px, pz] of [[cx, cz], [x0 + 5, z0 + 5], [x1 - 5, z0 + 5], [x0 + 5, z1 - 5], [x1 - 5, z1 - 5]]) lcyl(m, F, px, pz, 0.35, 0.3, y, y + (px === cx ? 19 : 9), C.steel, 6, false); lbox(m, F, x0 + 6, z0 + 6, x1 - 6, z1 - 6, F.lo - 1, y + 4, sh(a, 0.9), null, Wn); lroof(m, F, x0 + 2, z0 + 2, x1 - 2, z1 - 2, y + 7, 11, C.white, C.white, false); }
  lit(m, F, x0 + 6, z0 + 1, x1 - 6, z0 + 1.3, y + 4, y + 5, C.warm);   // name board
}
// slots across the fairgrounds (30 x 24 cells): two pavilions in each quarter around the central court
const SLOTS = [[8, 10, 56, 74], [64, 10, 112, 74], [128, 10, 176, 74], [184, 10, 232, 74], [8, 118, 56, 182], [64, 118, 112, 182], [128, 118, 176, 182], [184, 118, 232, 182]];
const fairEra = () => eraOf(culture.expo.year || yearOf());
const E = {
  expo(m, F, b) {
    const { W, D } = F, y = F.baseY, cx = W / 2, cz = D / 2, st = culture.expo.stage, open = st === 4, era = fairEra();
    lbox(m, F, 1, 1, W - 1, D - 1, y - 1, y + 0.06, C.lawn, C.lawn); lbox(m, F, cx - 10, 0, cx + 10, D, y - 1, y + 0.14, C.pave, C.pave); lbox(m, F, 0, cz - 9, W, cz + 9, y - 1, y + 0.14, C.pave, C.pave);
    lcyl(m, F, cx, cz, 26, 26, y - 0.6, y + 0.5, C.pave, 24); lcyl(m, F, cx, cz, 22, 22, y - 0.4, y + 0.7, C.water, 24);
    tower(m, F, cx, cz, y + 0.7, era, open ? 1 : 0.5);
    SLOTS.forEach(([x0, z0, x1, z1], k) => {
      if (open) pavilion(m, F, PAVILIONS[k][0], x0 * W / 240, z0 * D / 192, x1 * W / 240, z1 * D / 192, y, era);
      else { const a = [x0 * W / 240, z0 * D / 192, x1 * W / 240, z1 * D / 192]; lbox(m, F, a[0] + 3, a[1] + 3, a[2] - 3, a[3] - 3, F.lo - 1, y + 0.8, C.steel, sh(C.pave, 0.8)); for (const [px, pz] of [[a[0] + 4, a[1] + 4], [a[2] - 4, a[1] + 4], [a[0] + 4, a[3] - 4], [a[2] - 4, a[3] - 4]]) lcyl(m, F, px, pz, 0.2, 0.2, y, y + 12, hx('#c8a04a'), 4, false); }
    });
    if (!open) { lcyl(m, F, cx + 30, cz, 0.6, 0.6, y, y + 70 * K ** 0.3, hx('#d0a23c'), 4, false); lbox(m, F, cx + 30 - 30, cz - 0.6, cx + 30 + 8, cz + 0.6, y + 70 * K ** 0.3, y + 71.5 * K ** 0.3, hx('#d0a23c'), hx('#d0a23c')); }   // a crane on the tower
    else for (let k = 0; k < 11; k++) for (const s of [-1, 1]) { const fx = cx + s * 13, fz = 6 + k * (D - 12) / 10; lcyl(m, F, fx, fz, 0.12, 0.1, y, y + 9, C.steel, 4, false); lbox(m, F, fx, fz - 0.05, fx + s * 2.4, fz + 0.05, y + 7.4, y + 9, FLAGS[(k + (s > 0 ? 3 : 0)) % FLAGS.length], null); }
  },
  expotower(m, F) {
    const { W, D } = F, y = F.baseY; lbox(m, F, 0, 0, W, D, y - 1, y + 0.14, C.pave, C.pave);
    tower(m, F, W / 2, D / 2, y + 0.14, fairEra(), 1);
  },
};
defineStructures([
  ['expo', "World's Fair grounds", 'landmark', 30, 24, 84, 2500, 20, 300, { tour: 4, amen: [500, 0.3], noise: [420, 0.25] }, { needs: 'expo', civic: true, parody: "World's Flair grounds" }],   // civic: no permit review, the opening date won't wait
  ['expotower', 'Exposition Tower', 'landmark', 6, 6, 120, 0, 4, 20, { tour: 6, amen: [500, 0.45] }, { hidden: true }],
], E);
addParody("World's Fair grounds", "World's Flair grounds"); addParody("World's Fair", "World's Flair");

// ---- the bid, the fair and its legacy -----------------------------------------------------------------
export function makeExpo(game) {
  const grounds = () => { for (const b of buildings.values()) if (b.sp === 'expo') return b; return null; };
  const landmarks = () => { let n = 0; for (const b of buildings.values()) if (b.sp && CAT[b.sp] && CAT[b.sp].cat === 'landmark') n++; return n; };
  const checks = () => fairChecks({ pop: stats.pop, sat: city.sat, landmarks: landmarks() });
  const when = (d) => `${['winter', 'spring', 'summer', 'fall'][(d - 1) % 4]} ${sim.year0 + Math.floor((d - 1) / 4)}`;
  function bid() {
    const e = culture.expo; if (e.stage === 1 || e.stage === 2 || e.stage === 4 || e.stage === 5 || checks().some((c) => !c[1])) return false;
    const cost = BID_COST * priceIndex(); if (city.cfg.money === 'budget') { if (city.treasury < cost) { game.ui.toast('The bid costs more than the treasury holds', 'warn'); return false; } city.treasury -= cost; }
    e.stage = 1; e.day = sim.day + 4; e.tries++; game.ui.toast(`${nm("World's Fair")} bid filed. The vote is in a year.`, 'gold');
    post('We are bidding for a World\'s Fair. My grandmother still has a ticket from the last one.', 'fest'); markDirty(); return true;
  }
  function live(g) {
    if (culture.live.some((q) => q.k === 'expo')) return;
    const [x, z] = bpos(g), t0 = sim.day * 24 + sim.time; culture.live.push({ k: 'expo', name: nm("World's Fair"), x, z, kind: 'expo', t0, t1: culture.expo.day * 24 + 18, tour: 24 });
  }
  function open(g) {
    const e = culture.expo; e.stage = 4; e.year = yearOf(); e.day = sim.day + FAIR_DAYS; W.hooks.chunkDirty(g.chunk); live(g);
    city.boost = (city.boost || 0) + 0.05; game.ui.toast(`The ${nm("World's Fair")} opens: eight pavilions, until the fall`, 'gold');
    post('Opening day at the fair. Eight pavilions, a tower you can see from Oakland and a line around the block.', 'fest'); markDirty();
  }
  function close() {
    const e = culture.expo, g = grounds(); e.stage = 5;
    if (g) { const ci = g.i + (g.w >> 1) - 3, cj = g.j + (g.d >> 1) - 3, front = g.front; removeBuilding(g.id); place(game, 'expotower', ci, cj, 6, 6, front, { free: true, quiet: true, relaxed: true, now: -100 }); }   // the centre tower already stands: no rise
    culture.live = culture.live.filter((q) => q.k !== 'expo');
    game.ui.toast(`The fair is over. The pavilions come down; the ${nm('Exposition Tower')} stays.`, 'gold'); post('Last night of the fair. They are taking the pavilions down tomorrow, but the tower stays.', 'fest'); markDirty();
  }
  function day() {
    const e = culture.expo;
    if (e.stage === 1 && sim.day >= e.day) {
      e.score = bidScore({ sat: city.sat, tourism: city.tourism, landmarks: landmarks(), tries: e.tries });
      if (Math.random() < e.score) { e.stage = 2; e.day = openingDay(sim.day); game.ui.toast(`San Francisco wins the ${nm("World's Fair")}. Build the fairgrounds before ${when(e.day)}.`, 'gold'); post('WE GOT THE FAIR. Somebody find the site.', 'fest'); }
      else { e.stage = 3; game.ui.toast(`The ${nm("World's Fair")} goes to another city`, 'warn'); post('Lost the fair to another city. We will bid again.', 'fest'); }
    } else if (e.stage === 2 && sim.day >= e.day) {
      const g = grounds(); if (g) open(g);
      else { e.stage = 3; game.ui.toast('No fairgrounds. The fair moves to Chicago.', 'warn'); post('The fair moved to Chicago. We never built the grounds.', 'fest'); }
    } else if (e.stage === 4) {
      const g = grounds(); if (!g || sim.day >= e.day) { close(); return; }
      live(g); if (city.cfg.money === 'budget') city.treasury += 300 * priceIndex();   // gate takings
      const p = PAVILIONS[Math.floor(Math.random() * PAVILIONS.length)][1];
      post(Math.random() < 0.5 ? `Two hours in line for the ${p}. Worth it.` : `Took the ferry over for the fair. The ${p} at night is something else.`, 'fest');
    }
  }
  function panel(esc, ro) {
    const e = culture.expo, g = grounds(); let h = `<h3>${esc(nm("World's Fair"))}</h3>`;
    if (e.stage === 0 || e.stage === 3) {
      const cs = checks(), ok = cs.every((c) => c[1]);
      h += `<p class="note">${e.stage === 3 ? 'No fair came of the last bid. You can bid again.' : 'San Francisco hosted the 1915 Panama-Pacific Exposition; the Palace of Fine Arts is what it left behind. Bid for a fair of your own, in any era.'}</p><ul class="checks">${cs.map(([n, k]) => `<li class="${k ? 'ok' : ''}">${k ? '&#10003;' : '&#9675;'} ${n}</li>`).join('')}</ul>`;
      if (!ro) h += `<button class="btn sm" data-a="expo-bid" ${ok ? '' : 'disabled'}>File a bid${city.cfg.money === 'budget' ? ` (${money(BID_COST * priceIndex())})` : ''}</button>`;
    } else if (e.stage === 1) h += `<p class="note">Bid filed. The vote is in ${when(e.day)}.</p>`;
    else if (e.stage === 2) h += `<p class="note">The fair opens in ${when(e.day)}. ${g ? 'The fairgrounds are ready.' : "Build the fairgrounds under Build, Landmarks before then."}</p>`;
    else if (e.stage === 4) h += `<p class="note">On until ${when(e.day)}: ${PAVILIONS.map((p) => esc(p[1])).join(', ')}. Tourism is up while it runs.</p>`;
    else h += `<p class="note">San Francisco hosted the ${esc(nm("World's Fair"))} in ${e.year}. The ${esc(nm('Exposition Tower'))} still stands.</p>`;
    return h;
  }
  return { bid, day, panel, checks, grounds };
}
