// Smart-fill 2.0 in the game. Reads a dragged area (or a named stretch such as "from the Ferry Building to Pier 39")
// into plan.js sites, asks for a plan per segment (Claude through api/design, or the built-in planner when there is no
// key, the session cap is reached or ?designmock=1 is set), lays it out as a free preview and shows the design bar:
// Accept charges for it and records one undo step, Re-roll asks for a new plan, Density and Style re-lay the same plan.
import { MAP, ll, heightAt, lockedAt, coastDist, K } from './terrain.js';
import { CELL, GX, GZ, zone, road, bid, land, buildings, removeBuilding, inGrid, toI, toJ, refreshOverlay, state as W } from './world.js';
import { place, costOf } from './place.js';
import { hoodAt, hoodName, money, canAfford, spend, markDirty } from './city.js';
import { FREE, ROAD, BUILT, WATER, STEEP, OUT, STYLES, validatePlan, localPlan, layout, encodeSite, hashText, readPrompt } from './plan.js';
import { pointInRing } from './util.js';

const CAP = 12;          // Claude designs per page session; re-rolls count
const SEG = 40;          // longest side of one designed segment, in cells
const HOOD_STYLE = { Mission: 'mission', Marina: 'marina', Seacliff: 'marina', 'Presidio Heights': 'marina', 'North Beach': 'northbeach', 'Russian Hill': 'northbeach', Chinatown: 'chinatown', 'Financial District/South Beach': 'downtown', 'South of Market': 'downtown', Tenderloin: 'downtown', 'Mission Bay': 'downtown', 'Hayes Valley': 'downtown', 'Sunset/Parkside': 'sunset', 'Inner Sunset': 'sunset', 'Outer Richmond': 'sunset', 'Inner Richmond': 'sunset' };
const STYLE_NAMES = { auto: 'Neighborhood', mission: 'Mission', marina: 'Marina', northbeach: 'North Beach', chinatown: 'Chinatown', sunset: 'Sunset', downtown: 'Downtown' };
const SOURCE = { claude: 'Designed by Claude', local: 'Built-in planner', mock: 'Mock planner' };
// named places for "design ... from X to Y" and "design Dolores Park": lon, lat
export const PLACES = {
  'ferry building': [-122.3937, 37.7955], 'pier 39': [-122.4098, 37.8087], "fisherman's wharf": [-122.4177, 37.8080], 'fishermans wharf': [-122.4177, 37.8080],
  'aquatic park': [-122.4230, 37.8065], ghirardelli: [-122.4226, 37.8058], 'coit tower': [-122.4058, 37.8024], 'washington square': [-122.4101, 37.8008],
  'union square': [-122.4075, 37.7880], 'dolores park': [-122.4269, 37.7596], 'alamo square': [-122.4346, 37.7764], 'civic center': [-122.4180, 37.7790],
  'oracle park': [-122.3893, 37.7786], 'mission bay': [-122.3915, 37.7706], 'crissy field': [-122.4655, 37.8039], 'marina green': [-122.4405, 37.8063],
  'palace of fine arts': [-122.4484, 37.8029], soma: [-122.4030, 37.7785], 'market & 5th': [-122.4078, 37.7840], 'ocean beach': [-122.5107, 37.7594], 'twin peaks': [-122.4477, 37.7544], 'bernal heights': [-122.4145, 37.7432], 'yerba buena': [-122.4023, 37.7849],
};
const placeIn = (t) => Object.keys(PLACES).filter((k) => t.includes(k)).sort((a, b) => t.indexOf(a) - t.indexOf(b));

export function makeDesigner(game) {
  const params = new URLSearchParams(location.search), mock = params.get('designmock') === '1', session = Math.random().toString(36).slice(2, 10);
  const cache = new Map(), bar = document.getElementById('designBar');
  let calls = 0, offline = false, capped = false, gen = 0, P = null;   // P: the pending design

  // ---- the world as a site --------------------------------------------------------------------------
  function siteOf(i0, j0, i1, j1, mask) {
    const w = i1 - i0 + 3, h = j1 - j0 + 3, cell = new Uint8Array(w * h), ht = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = i0 - 1 + x, j = j0 - 1 + y, o = j * GX + i, k = y * w + x;
      if (!inGrid(i, j)) { cell[k] = OUT; continue; }
      const cx = MAP.minX + (i + 0.5) * CELL, cz = MAP.minZ + (j + 0.5) * CELL, inner = i >= i0 && i <= i1 && j >= j0 && j <= j1 && (!mask || mask(cx, cz));
      ht[k] = Math.max(heightAt(cx, cz), 0);
      const dry = Math.min(heightAt(cx - 4, cz - 4), heightAt(cx + 4, cz - 4), heightAt(cx - 4, cz + 4), heightAt(cx + 4, cz + 4)) > 0.6;   // the whole cell, not just its centre
      cell[k] = road[o] ? ROAD : bid[o] ? BUILT : ht[k] < 0.5 ? WATER : !inner || lockedAt(cx, cz) ? OUT : land[o] && dry ? FREE : STEEP;
    }
    const cx = MAP.minX + ((i0 + i1 + 1) / 2) * CELL, cz = MAP.minZ + ((j0 + j1 + 1) / 2) * CELL, half = (Math.hypot(i1 - i0, j1 - j0) / 2) * CELL, name = hoodName(hoodAt(cx, cz));
    // open water within about 120 m of the area, else the clearly lower side as the view
    let water = null, view = null, low = 1e9; const h0 = heightAt(cx, cz), dirs = Array.from({ length: 16 }, (_, a) => [Math.cos((a / 8) * Math.PI), Math.sin((a / 8) * Math.PI)]);
    for (let d = 8; d < half + 120 && !water; d += 8) for (const [dx, dz] of dirs) if (heightAt(cx + dx * d, cz + dz * d) < 0.3) { water = [dx, dz]; break; }
    for (const [dx, dz] of dirs) { const hh = heightAt(cx + dx * (half + 200 * K), cz + dz * (half + 200 * K)); if (hh < low) { low = hh; view = [dx, dz]; } }
    if (!water && h0 - low < 8) view = null;
    return { w, h, cell, ht, i0: i0 - 1, j0: j0 - 1, style: HOOD_STYLE[name] || 'auto', name, water, view: water || view };
  }
  // a dragged box, cut into segments of at most SEG cells along its long side
  function boxes(i0, j0, i1, j1) {
    const out = [], nx = Math.ceil((i1 - i0 + 1) / SEG), nz = Math.ceil((j1 - j0 + 1) / SEG);
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) out.push([i0 + Math.floor(((i1 - i0 + 1) * a) / nx), j0 + Math.floor(((j1 - j0 + 1) * b) / nz), i0 + Math.floor(((i1 - i0 + 1) * (a + 1)) / nx) - 1, j0 + Math.floor(((j1 - j0 + 1) * (b + 1)) / nz) - 1]);
    return out;
  }

  // ---- plans: Claude when it can, the built-in planner otherwise ------------------------------------
  async function planFor(prompt, site, variant, segment) {
    const enc = encodeSite(site), key = hashText(`${JSON.stringify(enc)}|${prompt}|${variant}|${segment || ''}`);
    if (cache.has(key)) return cache.get(key);
    let why = mock ? 'mock' : offline ? 'offline' : capped || calls >= CAP ? 'cap' : '';
    if (!why) {
      calls++;
      try {
        const res = await fetch('./api/design', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, site: enc, variant, segment, session }), signal: AbortSignal.timeout(30000) });
        const j = await res.json().catch(() => null);   // always read the body, so no request is left hanging
        if (j && j.plan) { const out = { plan: validatePlan(j.plan, site).plan, source: j.source === 'mock' ? 'mock' : 'claude' }; cache.set(key, out); return out; }
        if (j && j.error === 'limit') capped = true; else if (!j || j.error === 'not configured' || res.status >= 400 && res.status !== 502) offline = true;
        why = capped ? 'cap' : offline ? 'offline' : 'error';
      } catch { offline = true; why = 'offline'; }
    }
    const out = { plan: validatePlan(localPlan(prompt, site, { seed: variant + 1 }), site).plan, source: mock ? 'mock' : 'local', why };
    cache.set(key, out); return out;
  }

  // ---- preview: placed for free, taken back or kept as one undo step --------------------------------
  function lay() {
    P.placed = []; P.zones = new Map(); P.skipped = {}; P.box = [1e9, 1e9, -1e9, -1e9];
    P.sites.forEach((site0, k) => {
      const cell = site0.cell.map((c, q) => (c === FREE && bid[(site0.j0 + Math.floor(q / site0.w)) * GX + site0.i0 + (q % site0.w)] ? BUILT : c)), site = { ...site0, cell };   // earlier segments' items are in the way now
      const L = layout(P.plans[k].plan, site, { density: P.density, seed: P.seed + k, style: P.style === 'auto' ? null : P.style });
      for (const [r, n] of Object.entries(L.skipped)) P.skipped[r] = (P.skipped[r] || 0) + n;
      for (const it of L.items) {
        const i = site.i0 + it.x, j = site.j0 + it.y;
        for (let b = j; b < j + it.d; b++) for (let a = i; a < i + it.w; a++) { const o = b * GX + a; if (zone[o] && !P.zones.has(o)) P.zones.set(o, zone[o]); }
        const B = place(game, it.k, i, j, it.w, it.d, it.f, { quiet: true, free: true, now: -100 });
        if (B) { P.placed.push(B); P.box = [Math.min(P.box[0], i), Math.min(P.box[1], j), Math.max(P.box[2], i + it.w - 1), Math.max(P.box[3], j + it.d - 1)]; } else P.skipped['something in the way'] = (P.skipped['something in the way'] || 0) + 1;
      }
    });
    P.cost = P.placed.reduce((s, b) => s + costOf(b.sp, b.w, b.d), 0);
    game.tools.touch(); render();
  }
  function unlay() {
    for (const b of P.placed) if (buildings.get(b.id) === b) removeBuilding(b.id);
    for (const [o, z] of P.zones) if (!bid[o]) zone[o] = z;
    if (P.zones.size) { const [i0, j0, i1, j1] = P.box; refreshOverlay(i0, j0, i1, j1); W.hooks.cellsChanged(i0 - 1, j0 - 1, i1 + 1, j1 + 1); }
    P.placed = []; P.zones = new Map(); markDirty();
  }
  function accept(label = 'smart-fill') {
    if (!P || P.busy) return 0;
    if (!canAfford(P.cost)) { game.ui.toast(`Not enough in the treasury (${money(P.cost)})`, 'warn'); return 0; }
    const u = game.undo; u.begin(label); u.logCash(spend(P.cost));
    for (const [o, z] of P.zones) if (!zone[o]) u.logZone(o, z, 0);
    let n = 0; for (const b of P.placed) if (buildings.get(b.id) === b) { u.logAdded(b); n++; }
    u.commit(); P = null; render(); game.tools.touch(); game.ui.refresh(true); markDirty();
    game.ui.toast(`Smart-fill placed ${n} item${n === 1 ? '' : 's'}`); return n;
  }
  function cancel() { if (!P) return; gen++; unlay(); P = null; render(); game.tools.touch(); }
  async function fetchPlans() {
    const g = ++gen, my = P; my.busy = true; render();
    const plans = []; for (const [k, site] of my.sites.entries()) plans.push(await planFor(my.prompt, site, my.variant, my.sites.length > 1 ? `${k + 1} of ${my.sites.length}` : ''));
    if (g !== gen || my !== P) return;
    my.plans = plans; my.busy = false; lay();
    const why = plans.find((p) => p.why && p.why !== 'mock');
    if (why) game.ui.toast(why.why === 'cap' ? `Claude designs are capped at ${CAP} per session, so the built-in planner took this one` : why.why === 'offline' ? 'Smart-fill has no Claude key here, so the built-in planner designed this' : 'Claude could not answer, so the built-in planner designed this', '');
  }
  // rects: cell boxes; mask: (x, z) -> whether a cell may be designed
  function start(rects, prompt, density, mask = null) {
    if (P) cancel();
    const sites = rects.map((r) => siteOf(...r, mask)).filter((s) => s.cell.includes(FREE));
    if (!sites.length) return game.ui.toast('No open land in that area', 'warn'), false;
    P = { prompt: prompt.trim(), sites, plans: [], density, style: 'auto', seed: Math.floor(Math.random() * 9999), variant: 0, placed: [], zones: new Map(), skipped: {}, cost: 0 };
    fetchPlans(); return true;
  }

  // ---- entry points -------------------------------------------------------------------------------
  function fromDrag(a, b, prompt, density) {
    const i0 = Math.max(0, toI(Math.min(a.x, b.x))), i1 = Math.min(GX - 1, toI(Math.max(a.x, b.x))), j0 = Math.max(0, toJ(Math.min(a.z, b.z))), j1 = Math.min(GZ - 1, toJ(Math.max(a.z, b.z)));
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 40000) return game.ui.toast('Pick a smaller area', 'warn'), false;
    return start(boxes(i0, j0, i1, j1), prompt, density);
  }
  // any polygon of world points [x0, z0, x1, z1, ...]: its bounding box, with the cells outside the polygon masked out
  function fromPolygon(ring, prompt, density) {
    const xs = ring.filter((_, k) => !(k & 1)), zs = ring.filter((_, k) => k & 1);
    const i0 = Math.max(0, toI(Math.min(...xs))), i1 = Math.min(GX - 1, toI(Math.max(...xs))), j0 = Math.max(0, toJ(Math.min(...zs))), j1 = Math.min(GZ - 1, toJ(Math.max(...zs)));
    return start(boxes(i0, j0, i1, j1), prompt, density, (x, z) => pointInRing(x, z, ring));
  }
  // the street block around a point: every non-road land cell reachable without crossing a road, at most SEG + 8 cells across
  function blockAt(x, z) {
    const i = toI(x), j = toJ(z), lim = (SEG + 8) >> 1, cells = new Set(), q = [];
    const ok = (a, b) => inGrid(a, b) && Math.abs(a - i) <= lim && Math.abs(b - j) <= lim && !road[b * GX + a] && heightAt(MAP.minX + (a + 0.5) * CELL, MAP.minZ + (b + 0.5) * CELL) > 0.5;
    if (ok(i, j)) { cells.add(j * GX + i); q.push([i, j]); }
    while (q.length) { const [a, b] = q.pop(); for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (ok(a + da, b + db) && !cells.has((b + db) * GX + a + da)) { cells.add((b + db) * GX + a + da); q.push([a + da, b + db]); } }
    let i0 = GX, j0 = GZ, i1 = -1, j1 = -1; for (const o of cells) { const a = o % GX, b = (o - a) / GX; i0 = Math.min(i0, a); j0 = Math.min(j0, b); i1 = Math.max(i1, a); j1 = Math.max(j1, b); }
    return cells.size ? { rect: [i0, j0, i1, j1], mask: (cx, cz) => cells.has(toJ(cz) * GX + toI(cx)) } : null;
  }
  // "a waterfront park from the Ferry Building to Pier 39": a corridor in segments; "Dolores Park on a Saturday": the block it is in
  function fromWords(prompt, density) {
    const t = prompt.toLowerCase(), names = placeIn(t);
    if (!names.length) return game.ui.toast('Drag over an area to design it, or name a stretch: "from the Ferry Building to Pier 39"'), false;
    const I = readPrompt(prompt), [ax, az] = ll(...PLACES[names[0]]);
    if (!(names.length > 1 && /\bfrom\b/.test(t))) {
      const B = blockAt(ax, az); if (!B) return game.ui.toast(`${names[0].replace(/\b\w/g, (c) => c.toUpperCase())} is in the water on this map`, 'warn'), false;
      game.rig.set(ax, az, 420, game.rig.gYaw, 0.8);
      return start([B.rect], prompt, density, B.mask);
    }
    const [bx, bz] = ll(...PLACES[names[1]]), len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.min(10, Math.ceil(len / (SEG * 0.6 * CELL)))), pad = I.water ? 20 : 10, rects = [];
    for (let k = 0; k < n; k++) {
      const x0 = ax + ((bx - ax) * k) / n, z0 = az + ((bz - az) * k) / n, x1 = ax + ((bx - ax) * (k + 1)) / n, z1 = az + ((bz - az) * (k + 1)) / n;
      rects.push([Math.max(0, toI(Math.min(x0, x1)) - pad), Math.max(0, toJ(Math.min(z0, z1)) - pad), Math.min(GX - 1, toI(Math.max(x0, x1)) + pad), Math.min(GZ - 1, toJ(Math.max(z0, z1)) + pad)]);
    }
    const mask = I.water ? (x, z) => coastDist(x, z) < 90 * Math.max(K, 0.6) : null;
    game.rig.set((ax + bx) / 2, (az + bz) / 2, Math.max(500, len * 1.15), game.rig.gYaw, 0.75);
    return start(rects, prompt, density, mask);
  }

  // ---- the design bar ---------------------------------------------------------------------------------
  function render() {
    bar.hidden = !P; if (!P) { bar.innerHTML = ''; return; }
    if (P.busy) { bar.innerHTML = `<div class="design-head"><b>Smart-fill</b><span class="design-src">Designing${P.sites.length > 1 ? ` ${P.sites.length} segments` : ''}…</span></div><div class="design-actions"><button class="btn sm ghost" data-d="cancel">Cancel</button></div>`; return; }
    const src = [...new Set(P.plans.map((p) => p.source))].map((s) => SOURCE[s]).join(' + '), sk = Object.entries(P.skipped), nSk = sk.reduce((s, [, n]) => s + n, 0);
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    bar.innerHTML = `<div class="design-head"><b>Smart-fill preview</b><span class="design-src">${src}${P.sites.length > 1 ? ` · ${P.sites.length} segments` : ''}</span></div>
      <p class="design-concept">${esc(P.plans[0].plan.concept || 'A designed space')}</p>
      <p class="design-meta">${P.placed.length} items · ${money(P.cost)}${nSk ? ` · <span title="${esc(sk.map(([r, n]) => `${r} (${n})`).join(', '))}">${nSk} left out: ${esc(sk[0][0])}${sk.length > 1 ? '…' : ''}</span>` : ''}</p>
      <div class="design-actions"><button class="btn sm primary" data-d="accept">Accept</button><button class="btn sm" data-d="reroll" title="Ask for a different design">Re-roll</button>
      <label class="design-ctl">Density<input type="range" data-d="density" min="0.1" max="1" step="0.05" value="${P.density}" aria-label="Density" /></label>
      <label class="design-ctl">Style<select data-d="style" aria-label="Style">${STYLES.map((s) => `<option value="${s}"${s === P.style ? ' selected' : ''}>${STYLE_NAMES[s]}</option>`).join('')}</select></label>
      <button class="btn sm ghost" data-d="cancel">Cancel</button></div>`;
  }
  bar.addEventListener('click', (e) => {
    const a = e.target.closest('button[data-d]'); if (!a || !P) return;
    if (a.dataset.d === 'accept') accept(); else if (a.dataset.d === 'cancel') cancel();
    else if (a.dataset.d === 'reroll' && !P.busy) { unlay(); P.variant++; P.seed++; fetchPlans(); }
  });
  bar.addEventListener('change', (e) => {
    const d = e.target.dataset.d; if (!P || P.busy || !d) return;
    if (d === 'density') P.density = +e.target.value; else if (d === 'style') P.style = e.target.value; else return;
    unlay(); lay();
  });
  window.addEventListener('keydown', (e) => {
    if (!P || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || game.modalOpen()) return;
    if (e.code === 'Escape') { e.stopImmediatePropagation(); cancel(); } else if (e.code === 'Enter') { e.stopImmediatePropagation(); accept(); }
  }, true);

  return {
    get pending() { return !!P && !P.busy; }, get busy() { return !!P && !!P.busy; }, fromDrag, fromPolygon, fromWords, accept, cancel,
    // gold tint over the area being designed (single areas; a long stretch would tint half the map)
    outline(u) { if (!P || P.sites.length !== 1) return false; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const s of P.sites) { x0 = Math.min(x0, MAP.minX + (s.i0 + 1) * CELL); z0 = Math.min(z0, MAP.minZ + (s.j0 + 1) * CELL); x1 = Math.max(x1, MAP.minX + (s.i0 + s.w - 1) * CELL); z1 = Math.max(z1, MAP.minZ + (s.j0 + s.h - 1) * CELL); } u.uPrevCol.value.set('#dcb466'); u.uRect.value.set(x0, z0, x1, z1); u.uRectOn.value = 1; return true; },
    status: () => (P ? { busy: !!P.busy, items: P.placed.length, cost: Math.round(P.cost), sources: P.plans.map((p) => p.source), segments: P.sites.length, skipped: P.skipped } : null),
    usage: () => ({ calls, cap: CAP, offline, capped, mock }),
    siteAt: (i0, j0, i1, j1) => encodeSite(siteOf(i0, j0, i1, j1)),   // the area as the model sees it (tests, MCP)
  };
}
