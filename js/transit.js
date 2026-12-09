// The transit network: BART (in tunnels under the city and the Transbay tube under the bay, with station entrances),
// Muni Metro underground along Market Street with portals where it surfaces, Caltrain from 4th and King, presets with
// the real stations, line editing (move, extend, split, recolour, vehicles), and the daily ridership model: riders from
// the residents and jobs around each stop, headways, crowding, delays from road traffic, bunching and on-time share.
// Busy stations raise land value, and with the "Upzone near transit" policy they lift the height cap around them.
// Used by life.js (paths, tunnels, vehicles), tools.js and ui.js (editing), panels.js (the Transit tab), sim.js (growth).
import { K, ll, heightAt, HAS_AREAS, areaAt, areaOpen } from './terrain.js';
import { buildings, stats } from './world.js';
import { sim } from './sim.js';
import { city, bpos, bx, bz, markDirty, post } from './city.js';
import { TRANSIT, defaultVehicles, lineStats } from './transit-model.js';
export { TRANSIT, defaultVehicles };

// the real stations, as lon / lat
export const PRESETS = {
  bart: { name: 'BART: Daly City to Oakland', type: 'bart', color: '#2f8fc8', stops: [[-122.4692, 37.7062], [-122.4474, 37.7215], [-122.4339, 37.7330], [-122.4182, 37.7522], [-122.4197, 37.7650], [-122.4141, 37.7796], [-122.4079, 37.7844], [-122.4018, 37.7894], [-122.3970, 37.7929], [-122.2945, 37.8048], [-122.2715, 37.8037], [-122.2686, 37.8084]] },
  caltrain: { name: 'Caltrain', type: 'caltrain', color: '#a8443a', stops: [[-122.3946, 37.7766], [-122.3925, 37.7574], [-122.4016, 37.7097], [-122.4054, 37.6558]] },
};
// Muni Metro runs under Market Street from the Embarcadero to Castro; outside this corridor it is on the street
const MARKET = [[-122.3937, 37.7930], [-122.4180, 37.7790], [-122.4350, 37.7625]];
let marketPts = null;
const marketDist = (x, z) => {
  if (!marketPts) marketPts = MARKET.map((p) => ll(...p));
  let best = 1e9; for (let k = 0; k + 1 < marketPts.length; k++) { const [ax, az] = marketPts[k], [ex1, ez1] = marketPts[k + 1], ex = ex1 - ax, ez = ez1 - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t)); }
  return best;
};
// is this point of a line's route below ground?
export function isUnder(type, x, z) {
  if (type === 'bart') return heightAt(x, z) < 0.5 || !HAS_AREAS || areaAt(x, z) === 0;   // tunnels in the city, the tube under the bay; on the surface in the East Bay
  if (type === 'metro') return marketDist(x, z) < 160 * Math.max(K, 0.6);
  return false;
}
export const railType = (type) => type === 'bart' || type === 'caltrain';   // their own right of way, straight between stations
export function unlocked(type) {
  if (type !== 'bart') return true;
  return HAS_AREAS ? areaOpen(1) || areaOpen(3) : stats.pop >= 25000;
}
export const unlockNote = () => (HAS_AREAS ? 'BART opens with Daly City or Oakland' : 'BART opens at 25,000 residents');

// ---- ridership ------------------------------------------------------------------------------------------
export function makeTransit(game) {
  let busy = [];   // [x, z, radius, strength] for stations with heavy boardings

  // residents and jobs around every stop, from one pass over the buildings with stops bucketed on a 512 m grid
  function catchments() {
    const S = [], cell = 512, grid = new Map();
    for (const l of city.lines) for (let k = 0; k < l.stops.length; k += 2) {
      const s = { l, k: k / 2, x: l.stops[k], z: l.stops[k + 1], P: 0, A: 0, R: TRANSIT[l.type].R * Math.max(K, 0.6) };
      S.push(s); const key = Math.floor(s.x / cell) + ',' + Math.floor(s.z / cell); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(s);
    }
    if (!S.length) return S;
    for (const b of buildings.values()) {
      if (!b.res && !b.jobs) continue; const [x, z] = bpos(b), ci = Math.floor(x / cell), cj = Math.floor(z / cell);
      for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const list = grid.get(ci + di + ',' + (cj + dj)); if (list) for (const s of list) if (Math.abs(s.x - x) < s.R && Math.abs(s.z - z) < s.R && Math.hypot(s.x - x, s.z - z) < s.R) { s.P += b.res || 0; s.A += b.jobs || 0; } }
    }
    return S;
  }
  // average road congestion along the surface part of a route, from the traffic model (1 = free flow)
  function roadDelay(l) {
    const TS = game.traffic.stats, p = l.path; if (!TS || !TS.ready || !p || railType(l.type) || l.type === 'ferry') return 1;
    let sum = 0, n = 0; for (let k = 0; k < p.length; k += 12) { if (isUnder(l.type, p[k], p[k + 1])) continue; const s = game.roads.nearestSeg(p[k], p[k + 1], 10), I = s && game.traffic.segInfo(s.seg.id); if (I) { sum += 1 + 0.15 * Math.pow(Math.min(I.worst, 2), 4); n++; } }
    return n ? sum / n : 1;
  }
  function simulate() {
    const S = catchments(), lines = city.lines; busy = []; city.transitRiders = 0;
    const totalA = S.reduce((s, q) => s + q.A, 0) + 1;
    for (const l of lines) {
      const mine = S.filter((s) => s.l === l), len = lengthOf(l.path || l.stops) / Math.max(K, 0.6);
      if (!l.vehicles) l.vehicles = defaultVehicles(l, len * Math.max(K, 0.6));
      const st = lineStats({ type: l.type, lenM: len, stops: mine.map((q) => ({ x: q.x / Math.max(K, 0.6), z: q.z / Math.max(K, 0.6), P: q.P, A: q.A })), totalA, vehicles: l.vehicles, delay: roadDelay(l), under: undergroundShare(l) }), riders = st.riders, board = st.board;
      l.sim = { ...st, vehicles: l.vehicles };
      (l.hist = l.hist || []).push(riders); if (l.hist.length > 80) l.hist.shift();
      city.transitRiders += riders;
      mine.forEach((s, i) => { if (board[i] > 250) busy.push([s.x, s.z, 450 * Math.max(K, 0.6), Math.min(1, board[i] / 4000)]); });
    }
    const worst = lines.filter((l) => l.sim).sort((a, b) => b.sim.crowd - a.sim.crowd)[0];
    if (worst && worst.sim.crowd > 1.15 && sim.day % 2 === 0) post(`Couldn't get on the ${worst.name}. Third full one in a row. They need more ${worst.type === 'bus' ? 'buses' : 'trains'}.`, 'life', 'muni_diaries');
    else if (worst && worst.sim.bunching && sim.day % 3 === 0) post(`Waited 20 minutes for the ${worst.name}, then three showed up at once.`, 'life', 'muni_diaries');
  }
  const lengthOf = (p) => { let L = 0; for (let k = 2; k < p.length; k += 2) L += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); return L; };
  function undergroundShare(l) { const p = l.path || l.stops; let a = 0, b = 0; for (let k = 2; k < p.length; k += 2) { const d = Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); b += d; if (isUnder(l.type, (p[k] + p[k - 2]) / 2, (p[k + 1] + p[k - 1]) / 2)) a += d; } return b ? a / b : 0; }

  // ---- growth: busy stations (city.js stamps them as extra transit reach, sim.js lifts the height cap) -------------
  // called from sim.js's upgrade loop several times a frame: no allocations
  const near = (x, z) => { let s = 0; for (let k = 0; k < busy.length; k++) { const q = busy[k], d = Math.hypot(q[0] - x, q[1] - z); if (d < q[2]) s = Math.max(s, q[3] * (1 - d / q[2])); } return s; };
  function todBonus(b) { if (!city.policies.transitUpzone || !busy.length) return 0; const s = near(bx(b), bz(b)); return s > 0.35 ? 2 : s > 0.03 ? 1 : 0; }
  // the dense zone for a light residential, shop, office or works lot near a busy station; 0 when it keeps its zone
  const upzone = (b) => (b.zone <= 7 && b.zone & 1 && todBonus(b) ? b.zone + 1 : 0);

  // ---- presets and editing ------------------------------------------------------------------------------
  const copy = () => city.lines.map((l) => ({ ...l, stops: l.stops.slice() }));
  function commit(label, before) { game.undo.begin(label); game.undo.logLines(before, copy()); game.undo.commit(); game.life.rebuildTransit(); simulate(); markDirty(); game.ui.refresh(true); }
  function addPreset(key) {
    const P = PRESETS[key]; if (!unlocked(P.type)) return game.ui.toast(unlockNote(), 'warn'), null;
    const stops = []; for (const p of P.stops) { const [x, z] = ll(...p); if (Math.abs(x) < 1e5 && heightAt(x, z) > 0.4 && (!HAS_AREAS || areaOpen(areaAt(x, z)))) stops.push(Math.round(x), Math.round(z)); }
    if (stops.length < 4) return game.ui.toast('Not enough of the route is on this map yet', 'warn'), null;
    const before = copy(), l = { id: city.nextLine++, type: P.type, name: P.name, color: P.color, stops };
    city.lines.push(l); commit('transit line', before); game.ui.toast(`${P.name} is running with ${stops.length / 2} stations`); return l;
  }
  const byId = (id) => city.lines.find((l) => l.id === id);
  function setVehicles(id, n) { const l = byId(id); if (!l) return; const before = copy(); l.vehicles = Math.max(1, Math.min(40, n)); commit('vehicles', before); }
  function recolor(id, color) { const l = byId(id); if (!l) return; const before = copy(); l.color = color; commit('recolor line', before); }
  function moveStop(id, k, x, z) { const l = byId(id); if (!l) return; const before = copy(); l.stops[k * 2] = Math.round(x * 10) / 10; l.stops[k * 2 + 1] = Math.round(z * 10) / 10; commit('move stop', before); }
  function split(id, k) {
    const l = byId(id); if (!l || k < 1 || k >= l.stops.length / 2 - 1) return game.ui.toast('Split at a stop in the middle of the line', 'warn'), false;
    const before = copy(), b = { ...l, id: city.nextLine++, name: `${l.name} (2)`, stops: l.stops.slice(k * 2), vehicles: Math.max(1, Math.round((l.vehicles || 2) / 2)), hist: [] };
    l.stops = l.stops.slice(0, k * 2 + 2); l.vehicles = Math.max(1, (l.vehicles || 2) - b.vehicles); city.lines.splice(city.lines.indexOf(l) + 1, 0, b);
    commit('split line', before); game.ui.toast(`${l.name} now ends here; ${b.name} carries on`); return true;
  }
  function extend(id, pts) { const l = byId(id); if (!l || pts.length < 2) return; const before = copy(); l.stops = l.stops.concat(pts); commit('extend line', before); }
  function stopNear(id, x, z, r) { const l = byId(id); if (!l) return -1; let best = -1, bd = r; for (let k = 0; k < l.stops.length; k += 2) { const d = Math.hypot(l.stops[k] - x, l.stops[k + 1] - z); if (d < bd) { bd = d; best = k / 2; } } return best; }

  // ---- the Transit tab (City panel) ------------------------------------------------------------------------
  const fmt = (n) => Math.round(n).toLocaleString('en-US');
  function panel(esc, ro) {
    const L = city.lines.filter((l) => l.sim); if (!city.lines.length) return `<p class="note">No transit yet. Draw a line with the Transit tool, or add a preset below.</p>${ro ? '' : presetButtons()}`;
    const maxR = Math.max(1, ...L.map((l) => l.sim.riders)), share = Math.round((city.transitShare || 0) * 100), onTime = L.length ? Math.round(L.reduce((s, l) => s + l.sim.onTime * l.sim.riders, 0) / Math.max(1, L.reduce((s, l) => s + l.sim.riders, 0))) : 0;
    let h = `<div class="stats4"><span><b>${fmt(city.transitRiders || 0)}</b>riders a day</span><span><b>${share}%</b>of homes near a stop</span><span><b>${onTime}%</b>on time</span></div>`;
    h += `<h3>Riders a day</h3><div class="tbars">${L.map((l) => `<div class="tbar"><span>${esc(l.name)}</span><i><em style="width:${(l.sim.riders / maxR) * 100}%;background:${l.color}"></em></i><b>${fmt(l.sim.riders)}</b></div>`).join('')}</div>`;
    h += `<h3>Crowding at the peak</h3><div class="tbars crowd">${L.map((l) => `<div class="tbar"><span>${esc(l.name)}</span><i><em style="width:${Math.min(1.5, l.sim.crowd) / 1.5 * 100}%;background:${l.color}"></em><u title="Full"></u></i><b>${Math.round(l.sim.crowd * 100)}%${l.sim.crowd > 1 ? ' <small>over</small>' : ''}</b></div>`).join('')}</div><p class="note">The mark is a full vehicle. Over it, riders are left on the platform.</p>`;
    h += `<h3>Lines</h3>${city.lines.map((l) => { const s = l.sim || {}; return `<div class="tline"><header><i style="background:${l.color}"></i><b>${esc(l.name)}</b><span>${s.under ? `${Math.round(s.under * 100)}% underground` : esc(l.type)}</span><button class="link" data-a="tr-go" data-v="${l.id}">Go</button></header>
      <div class="kv"><span>Every</span><b>${s.headway ?? '–'} min</b></div><div class="kv"><span>Vehicles</span><b>${ro ? '' : `<button class="link" data-a="tr-veh" data-v="${l.id},-1" aria-label="Fewer vehicles">−</button>`} ${l.vehicles || '–'} ${ro ? '' : `<button class="link" data-a="tr-veh" data-v="${l.id},1" aria-label="More vehicles">+</button>`}</b></div>
      <div class="kv"><span>On time</span><b>${s.onTime ?? '–'}%${s.bunching ? ' · bunching' : ''}</b></div><div class="kv"><span>Round trip</span><b>${s.roundTrip ?? '–'} min</b></div>
      <canvas class="spark" data-tr="${l.id}" width="300" height="40" aria-label="Riders a day over time for ${esc(l.name)}"></canvas></div>`; }).join('')}`;
    if (!ro) h += `<h3>Add a line</h3>${presetButtons()}<label class="check"><input type="checkbox" data-trpol="1" ${city.policies.transitUpzone ? 'checked' : ''}/> <span>Upzone near transit<em>Busy stations allow taller, denser buildings around them, like California's transit upzoning law</em></span></label>`;
    return h;
  }
  const presetButtons = () => `<div class="row"><button class="btn sm" data-a="tr-preset" data-v="bart" ${unlocked('bart') ? '' : `disabled title="${unlockNote()}"`}>BART: Daly City to Oakland</button><button class="btn sm" data-a="tr-preset" data-v="caltrain">Caltrain from 4th and King</button></div>${unlocked('bart') ? '' : `<p class="note">${unlockNote()}.</p>`}`;
  function draw(root) {   // sparklines: 2 px in the line's colour, the latest value as a dot
    for (const cv of root.querySelectorAll('canvas[data-tr]')) {
      const l = byId(+cv.dataset.tr), d = l && l.hist, c = cv.getContext('2d'), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H); if (!d || d.length < 2) continue;
      const hi = Math.max(1, ...d), X = (i) => 4 + (i / (d.length - 1)) * (W - 8), Y = (v) => H - 4 - (v / hi) * (H - 8);
      c.beginPath(); d.forEach((v, i) => (i ? c.lineTo(X(i), Y(v)) : c.moveTo(X(i), Y(v)))); c.strokeStyle = l.color; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();
      c.beginPath(); c.arc(X(d.length - 1), Y(d[d.length - 1]), 3, 0, 6.283); c.fillStyle = l.color; c.fill();
    }
  }
  function action(a, v) {
    if (a === 'tr-preset') addPreset(v);
    else if (a === 'tr-veh') { const [id, d] = v.split(',').map(Number), l = byId(id); if (l) setVehicles(id, (l.vehicles || 1) + d); }
    else if (a === 'tr-go') { const l = byId(+v); if (l) game.rig.set(l.stops[0], l.stops[1], 2600, game.rig.gYaw, 0.8, false); }
  }
  return { simulate, todBonus, upzone, busyStations: () => busy, addPreset, setVehicles, recolor, moveStop, split, extend, stopNear, panel, draw, action, undergroundShare };
}
