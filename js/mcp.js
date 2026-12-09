// Play 7x7 from Claude: the game end of the MCP bridge. Menu > Claude shows a pairing code and joins that code's
// relay channel (js/relay.js); commands from api/mcp.js run through the shared dispatcher (js/mcp-tools.js), which
// enforces the "Allow AI building" switch and rate limits, then the tool implementations below. Every AI change is
// one undo step labelled "AI ...", posted in the feed as an AI post, and only AI changes can be undone by the AI.
import { MAP, MAPMODE, K, heightAt, lockedAt, ll } from './terrain.js';
import { CELL, GX, GZ, zone, road, bid, land, buildings, stats, ZONES, TIERS, tierOf, toI, toJ, refreshOverlay, state as W } from './world.js';
import { sim, frontierSize } from './sim.js';
import { city, post, hoodAt, hoodName, money, markDirty, dateLabel } from './city.js';
import { CAT, CATALOG } from './structures.js';
import { place, placeLot, placeAtSite, siteOf, snapToStreet, turnedLot, checkPlace, costOf } from './place.js';
import { PLACES } from './designer.js';
import { makeDispatcher, newCode, channelName, ZONE_IDS, TOOLS } from './mcp-tools.js';
import { joinChannel } from './relay.js';
import { pointInRing } from './util.js';

const DOCS = 'https://github.com/Kdog128/sf7x7/blob/main/docs/MCP.md';
const r1 = (v) => Math.round(v * 10) / 10;
const fail = (m) => { const e = new Error(m); e.game = true; throw e; };
const cellBox = (a) => [Math.max(0, toI(a.x0)), Math.max(0, toJ(a.z0)), Math.min(GX - 1, toI(a.x1)), Math.min(GZ - 1, toJ(a.z1))];
const onLand = (x, z) => x > MAP.minX + 8 && x < MAP.maxX - 8 && z > MAP.minZ + 8 && z < MAP.maxZ - 8 && heightAt(x, z) >= 0.55 && !lockedAt(x, z);

export function makeMcp(game) {
  const sec = document.getElementById('mcpSec'), S = { code: null, ch: null, link: 'off', allow: false, calls: 0, last: null, lastAt: 0, seen: new Set() };
  const where = (x, z) => hoodName(hoodAt(x, z)) || 'the city';
  const said = (text) => { post(text, 'ai', 'claude'); game.ui.toast(`Claude: ${text}`); };

  // ---- tools ---------------------------------------------------------------------------------------
  function problems() {
    const out = [], d = sim.demand, empty = (ids) => ids.reduce((s, z) => s + frontierSize(z), 0);
    for (const [k, name, ids] of [['R', 'residential', [1, 2, 11]], ['C', 'commercial', [3, 4, 10]], ['O', 'office', [5, 6, 9]], ['I', 'industrial', [7, 8, 12]]]) if (d[k] > 0.4 && empty(ids) < 20) out.push(`Strong ${name} demand (${Math.round(d[k] * 100)}%) but almost no empty ${name} zoning along roads.`);
    if (stats.pop > 200 && city.sat < 0.5) out.push(`Residents are unhappy: satisfaction ${Math.round(city.sat * 100)}%.`);
    const TS = game.traffic.stats; if (TS && TS.ready && TS.jams.length) { const I = game.traffic.segInfo(TS.jams[0].sid); out.push(`${TS.jams.length} road${TS.jams.length > 1 ? 's are' : ' is'} over capacity; the worst is ${I ? I.label : 'a road'} at ${Math.round(TS.jams[0].x * 100)}%.`); }
    if (city.commute > 25) out.push(`The average commute is ${Math.round(city.commute)} minutes.`);
    if (city.cfg.money === 'budget' && city.treasury < 0) out.push(`The treasury is in the red (${money(city.treasury)}).`);
    if (stats.pop > 5000 && !city.lines.length) out.push('There is no transit yet.');
    const worst = city.hoodStats.filter((h) => h.pop > 500).sort((a, b) => a.sat - b.sat)[0]; if (worst && worst.sat < 0.45) out.push(`${worst.name} is struggling: satisfaction ${Math.round(worst.sat * 100)}%.`);
    return out.length ? out : ['Nothing urgent.'];
  }
  const api = {
    get_city_summary() {
      const t = tierOf(stats.pop), next = TIERS[t + 1], pct = (v) => Math.round(v * 100);
      return {
        coordinates: `World metres: x grows east, z grows south; 1 cell = ${CELL} m. This map is San Francisco at ${K}x real scale. Use these numbers for every box and point.`,
        map: { mode: MAPMODE, bounds: { x0: MAP.minX, z0: MAP.minZ, x1: MAP.maxX, z1: MAP.maxZ }, view_centre: { x: Math.round(game.rig.target.x), z: Math.round(game.rig.target.z) } },
        date: dateLabel(), population: stats.pop, jobs: stats.jobsC + stats.jobsO + stats.jobsI, tier: TIERS[t][0], next_tier: next ? `${next[0]} at ${next[1]}` : null,
        money: city.cfg.money === 'budget' ? { treasury: money(city.treasury), per_day: money(city.income - city.expense) } : 'unlimited',
        demand: { residential: pct(sim.demand.R), commercial: pct(sim.demand.C), office: pct(sim.demand.O), industrial: pct(sim.demand.I) },
        satisfaction: pct(city.sat), land_value: pct(city.lvAvg), traffic: pct(city.trafficAvg), commute_minutes: Math.round(city.commute || 0), transit_share: pct(city.transitShare), average_rent: city.rent,
        problems: problems(),
        neighborhoods: [...city.hoodStats].sort((a, b) => b.pop + b.jobs - a.pop - a.jobs).slice(0, 8).map((h) => ({ name: h.name, residents: h.pop, jobs: h.jobs, satisfaction: pct(h.sat), rent: h.rent })),
        transit_lines: city.lines.map((l) => ({ name: l.name, type: l.type, stops: l.stops.length / 2 })),
        places: Object.entries(PLACES).map(([name, p]) => { const [x, z] = ll(...p); return { name, x: Math.round(x), z: Math.round(z) }; }).filter((p) => p.x > MAP.minX && p.x < MAP.maxX && p.z > MAP.minZ && p.z < MAP.maxZ),
        structures: CATALOG.filter((c) => !c.hidden).map((c) => ({ key: c.k, name: c.name, category: c.cat, ...(c.rect ? { fills_a_box: true } : { cells: [c.w, c.d] }), cost: money(costOf(c.k, 1, 1)) + (c.per ? ' a cell' : ''), ...(c.site ? { has_real_site: true } : {}) })),
        ai_building_allowed: S.allow,
      };
    },
    get_area(a) {
      if (a.place) { const k = Object.keys(PLACES).find((p) => p.includes(a.place) || a.place.includes(p)); if (!k) fail(`Unknown place "${a.place}". Places: ${Object.keys(PLACES).join(', ')}`); const [x, z] = ll(...PLACES[k]); a = { x0: x - a.radius, z0: z - a.radius, x1: x + a.radius, z1: z + a.radius }; }
      const [i0, j0, i1, j1] = cellBox(a); if (i1 < i0 || j1 < j0) fail('That box is off the map');
      const kinds = {}, zoning = {}, seen = new Set(); let res = 0, jobs = 0, open = 0, zonedEmpty = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const o = j * GX + i, b = bid[o] && buildings.get(bid[o]);
        if (zone[o]) { const z = ZONES[zone[o]], k = z.spec ? z.name : `${z.name} ${z.density.toLowerCase()}`; zoning[k] = (zoning[k] || 0) + 1; }
        if (b && !seen.has(b.id)) { seen.add(b.id); const k = b.sp ? CAT[b.sp].name : ZONES[b.zone] ? `${ZONES[b.zone].name} building` : 'building'; kinds[k] = (kinds[k] || 0) + 1; res += b.res || 0; jobs += b.jobs || 0; }
        if (!b && !road[o] && land[o]) { if (zone[o]) zonedEmpty++; else open++; }
      }
      const roads = [...game.roads.near(a.x0, a.z0, a.x1, a.z1)].slice(0, 40).map((id) => { const s = game.roads.segs.get(id), p = s.pts, step = Math.max(1, Math.ceil(p.length / 2 / 8)), pts = []; for (let k = 0; k < p.length; k += 2 * step) pts.push([r1(p[k]), r1(p[k + 1])]); if (p.length && (p.length / 2 - 1) % step) pts.push([r1(p[p.length - 2]), r1(p[p.length - 1])]); return { type: s.type, length_m: Math.round(s.len), points: pts }; });
      const out = { box: { x0: Math.round(a.x0), z0: Math.round(a.z0), x1: Math.round(a.x1), z1: Math.round(a.z1) }, neighborhood: where((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2), residents: res, jobs, buildings: kinds, zoned_cells: zoning, empty_zoned_cells: zonedEmpty, open_land_cells: open, roads };
      if (i1 - i0 < 64 && j1 - j0 < 64) { const e = game.designer.siteAt(i0, j0, i1, j1); out.cell_map = { legend: '. open land  = road  # building  ~ water  ^ too steep  (space) outside; row 0 is the north edge, one character per 8 m cell, one cell of margin all round', origin: { x: MAP.minX + (i0 - 1) * CELL, z: MAP.minZ + (j0 - 1) * CELL }, rows: e.rows }; }
      return out;
    },
    place_road(a) {
      const lines = a.grid ? gridLines(a.grid) : a.lines; if (!lines.length) fail('None of that is on open land');
      game.undo.begin('AI road'); let added = 0; const why = new Set();
      for (const pts of lines) { const r = game.roads.add(a.type, pts); if (r.ok) added += r.added; else why.add(r.reason); }
      game.undo.commit(); markDirty(); game.ui.refresh(true);
      if (!added) fail(`No road was laid: ${[...why].join('; ') || 'nothing to lay'}`);
      const [x, z] = lines[0]; said(`laid ${added} piece${added > 1 ? 's' : ''} of ${a.type} in ${where(x, z)}${a.grid ? ` (a ${a.grid.bx} by ${a.grid.bz} grid)` : ''}.`);
      return { road_pieces_added: added, skipped: [...why], undo_label: 'AI road' };
    },
    zone_area(a) {
      const [i0, j0, i1, j1] = cellBox(a), zid = ZONE_IDS[a.zone][a.density === 'dark' ? 1 : 0], u = game.undo; let n = 0, built = 0;
      u.begin('AI zone');
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {   // open land only: unlike the player's brush, the AI never knocks buildings down by rezoning
        const o = j * GX + i; if (!land[o] || road[o] || zone[o] === zid) continue;
        if (a.polygon && !pointInRing(MAP.minX + (i + 0.5) * CELL, MAP.minZ + (j + 0.5) * CELL, a.polygon)) continue;
        if (bid[o]) { built++; continue; }
        u.logZone(o, zone[o], zid); zone[o] = zid; n++;
      }
      u.commit(); if (n) { refreshOverlay(i0, j0, i1, j1); W.hooks.cellsChanged(i0 - 1, j0 - 1, i1 + 1, j1 + 1); markDirty(); game.ui.refresh(true); }
      if (!n) fail('Nothing to zone there: no open land, or it already has that zoning');
      said(`zoned ${n} cells ${a.zone === 'none' ? 'back to unzoned' : `${a.zone}${ZONE_IDS[a.zone][0] !== ZONE_IDS[a.zone][1] ? ` (${a.density})` : ''}`} in ${where((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2)}.`);
      return { cells_zoned: n, built_cells_left_alone: built, undo_label: 'AI zone' };
    },
    place_structure(a) {
      const c = CAT[a.key] || CATALOG.find((q) => q.name.toLowerCase() === a.key.toLowerCase()); if (!c || c.hidden) fail(`Unknown structure "${a.key}". See structures in get_city_summary.`);
      const k = c.k; let b = null, why = '';
      game.undo.begin('AI build');
      if (a.real) { const s = siteOf(k); if (!s) fail(`${c.name} has no real site`); b = placeAtSite(game, k, s, { quiet: true }); why = b ? '' : 'its real site is taken'; }
      else if (c.rect) {
        if (a.x == null || a.z == null || a.x1 == null || a.z1 == null) fail(`${c.name} fills a box: give x, z, x1 and z1`);
        const [i0, j0, i1, j1] = cellBox({ x0: Math.min(a.x, a.x1), z0: Math.min(a.z, a.z1), x1: Math.max(a.x, a.x1), z1: Math.max(a.z, a.z1) });
        why = checkPlace(k, i0, j0, i1 - i0 + 1, j1 - j0 + 1); if (!why) b = place(game, k, i0, j0, i1 - i0 + 1, j1 - j0 + 1, 2, { quiet: true });
      } else {
        if (a.x == null || a.z == null) fail('Give x and z');
        const L = (!c.fixed && snapToStreet(game, k, a.x, a.z, 70)) || turnedLot(k, a.x, a.z, Math.PI / 2);
        why = checkPlace(k, L.i, L.j, L.w, L.d, false, L.yaw ? L.cells : null); if (!why) b = placeLot(game, k, L, { quiet: true });
      }
      game.undo.commit();
      if (!b) fail(`Can't build ${c.name} there: ${why || 'not enough money in the treasury'}`);
      if (game.react) game.react(b); markDirty();
      const x = MAP.minX + (b.i + b.w / 2) * CELL, z = MAP.minZ + (b.j + b.d / 2) * CELL; said(`built ${c.name} in ${where(x, z)}.`);
      return { id: b.id, name: c.name, x: Math.round(x), z: Math.round(z), cells: [b.w, b.d], undo_label: 'AI build' };
    },
    async smart_fill(a) {
      const D = game.designer; if (D.pending || D.busy) fail('The player has a Smart-fill preview open. Try again once they accept or cancel it.');
      if (!(a.polygon ? D.fromPolygon(a.polygon, a.prompt, a.density) : D.fromDrag({ x: a.x0, z: a.z0 }, { x: a.x1, z: a.z1 }, a.prompt, a.density))) fail('No open land there');
      for (let t = 0; D.busy && t < 300; t++) await new Promise((r) => setTimeout(r, 100));
      const st = D.status(); if (!st || st.busy) { D.cancel(); fail('The design took too long'); }
      const n = D.accept('AI smart-fill'); if (!n) { D.cancel(); fail(`Nothing was built: ${st.items ? `it costs ${money(st.cost)}, more than the treasury holds` : 'no room for anything'}`); }
      said(`designed "${a.prompt}" in ${where((a.x0 + a.x1) / 2, (a.z0 + a.z1) / 2)}: ${n} items.`);
      return { items: n, cost: money(st.cost), planner: [...new Set(st.sources)], left_out: st.skipped, undo_label: 'AI smart-fill' };
    },
    run_time(a) {
      const before = { date: dateLabel(), pop: stats.pop, jobs: stats.jobsC + stats.jobsO + stats.jobsI };
      window.advanceDays(a.days); window.resumeRealtime(); game.ui.refresh(true);
      said(`let ${a.days} day${a.days > 1 ? 's' : ''} pass.`);
      return { from: before.date, to: dateLabel(), population: [before.pop, stats.pop], jobs: [before.jobs, stats.jobsC + stats.jobsO + stats.jobsI], problems: problems() };
    },
    undo() {
      const l = game.undo.peek(); if (!l) fail('Nothing to undo');
      if (!l.startsWith('AI ')) fail(`The last change was the player's own (${l}). AI undo only takes back AI changes.`);
      game.doUndo(false); post(`took back the last change (${l}).`, 'ai', 'claude'); return { undid: l };
    },
  };
  // a grid of blocks as road lines, kept to dry, open land like the Blocks road tool
  function gridLines(g) {
    const t = (g.angle * Math.PI) / 180, ux = Math.cos(t), uz = Math.sin(t), vx = -uz, vz = ux, W2 = g.bx * g.w, H2 = g.bz * g.h, out = [];
    const trim = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(L / 8)), P = (i) => [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]; let i0 = 0, i1 = n; while (i0 < n && !onLand(...P(i0))) i0++; while (i1 > i0 && !onLand(...P(i1))) i1--; if (i1 - i0 >= 2) out.push([...P(i0), ...P(i1)].map(r1)); };
    for (let k = 0; k <= g.bx; k++) { const ox = g.x + ux * k * g.w, oz = g.z + uz * k * g.w; trim(ox, oz, ox + vx * H2, oz + vz * H2); }
    for (let k = 0; k <= g.bz; k++) { const ox = g.x + vx * k * g.h, oz = g.z + vz * k * g.h; trim(ox, oz, ox + ux * W2, oz + uz * W2); }
    return out;
  }
  const dispatch = makeDispatcher({ api, allowed: () => S.allow });

  // ---- the relay ----------------------------------------------------------------------------------------
  async function onCommand(p) {
    if (!p || !p.id || S.seen.has(p.id)) return; S.seen.add(p.id); if (S.seen.size > 500) S.seen = new Set([...S.seen].slice(-200));
    const r = await dispatch(p.tool, p.args); S.calls++; S.last = Object.hasOwn(TOOLS, p.tool) ? p.tool : 'unknown tool'; S.lastAt = Date.now(); render();
    if (S.ch) S.ch.send('res', { id: p.id, ...r });
  }
  async function connect() {
    if (S.ch) return; S.code = newCode(); S.link = 'connecting'; render();
    try { S.ch = await joinChannel(channelName(S.code), { reconnect: true, onMessage: (ev, p) => { if (ev === 'cmd') onCommand(p); }, onState: (st) => { S.link = st; render(); } }); }
    catch (e) { S.link = 'off'; S.code = null; game.ui.toast(`Could not open the Claude link: ${e.message}`, 'warn'); }
    render();
  }
  function disconnect() { if (S.ch) S.ch.close(); S.ch = null; S.code = null; S.link = 'off'; S.allow = false; render(); }

  // ---- Menu > Claude ------------------------------------------------------------------------------------
  const endpoint = () => `${location.origin}/api/mcp?pair=${S.code.replace('-', '')}`;
  function render() {
    if (!sec) return; sec.hidden = !!game.readOnly;
    if (!S.code) { sec.innerHTML = `<h3>Claude</h3><p class="note">Let Claude, or any MCP client, look at this city and build in it. You'll get a pairing code to give it.</p><div class="row"><button class="btn" data-m="connect">${S.link === 'connecting' ? 'Connecting…' : 'Connect Claude'}</button><a class="btn ghost" href="${DOCS}" target="_blank" rel="noopener">How it works</a></div>`; return; }
    const live = Date.now() - S.lastAt < 120000, status = S.link !== 'joined' ? (S.link === 'offline' ? 'Reconnecting…' : 'Connecting…') : live ? `Claude is connected · ${S.calls} call${S.calls === 1 ? '' : 's'}, last: ${S.last.replace(/_/g, ' ')}` : S.calls ? `Paired · ${S.calls} call${S.calls === 1 ? '' : 's'} so far` : 'Waiting for Claude';
    sec.innerHTML = `<h3>Claude</h3>
      <div class="pair"><span class="pair-code num" aria-label="Pairing code">${S.code}</span><span class="pair-state"><i class="${live ? 'on' : S.link === 'joined' ? 'wait' : ''}"></i>${status}</span></div>
      <div class="row"><input type="text" readonly value="${endpoint()}" aria-label="MCP server address" /><button class="btn" data-m="copy">Copy</button></div>
      <label class="check"><input type="checkbox" data-m="allow" ${S.allow ? 'checked' : ''}/> Allow AI building</label>
      <p class="note">Without it Claude can only look. Each AI change is marked AI in the feed and undoes in one step. The code works only while this tab is open.</p>
      <div class="row"><button class="btn ghost" data-m="disconnect">Disconnect</button><a class="btn ghost" href="${DOCS}" target="_blank" rel="noopener">How to connect</a></div>`;
  }
  sec.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b || b.tagName === 'INPUT') return;
    if (b.dataset.m === 'connect') connect(); else if (b.dataset.m === 'disconnect') disconnect();
    else if (b.dataset.m === 'copy') { try { await navigator.clipboard.writeText(endpoint()); game.ui.toast('Address copied'); } catch { sec.querySelector('input[type=text]').select(); game.ui.toast('Select the address and copy it'); } }
  });
  sec.addEventListener('change', (e) => { if (e.target.dataset.m === 'allow') { S.allow = e.target.checked; game.ui.toast(S.allow ? 'Claude may build now' : 'Claude can only look now'); } });
  setInterval(() => { if (S.code && !document.hidden && !document.getElementById('menu').hidden) render(); }, 15000);
  render();
  return { status: () => ({ code: S.code, link: S.link, allow: S.allow, calls: S.calls }), connect, disconnect, setAllow(v) { S.allow = !!v; render(); }, dispatch };
}
