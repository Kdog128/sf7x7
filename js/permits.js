// Permit queue and NIMBY hearings. When reviews are on (city.cfg.permits), a growth building taller than the threshold
// (city.cfg.permitFloors, 8 floors by default) and every landmark or venue the player places files an application
// instead of building. The lot is held (world.held) and shows a "Proposed" sign while the application is reviewed.
// Review time depends on height, the neighborhood, historic locks nearby and policies; neighbors may appeal, which
// adds a hearing that can deny the project. The player can fast-track (money in Budget mode, political capital
// otherwise, and the neighbors mind) or withdraw.
// Used by sim.js (sim.permit, for growth), place.js (landmarks and venues), main.js (daily tick, signs), panels.js
// (the Permits tab) and save.js (the queue is saved).
import * as THREE from 'three';
import { MAP } from './terrain.js';
import { CELL, GX, GZ, zone, bid, held, buildings, removeBuilding, refreshOverlay, ZONES, inGrid } from './world.js';
import { sim, spawn } from './sim.js';
import { design } from './buildings.js';
import { CAT } from './structures.js';
import { city, post, nm, hoodName, hoodAt, priceIndex, canAfford, spend, money, markDirty } from './city.js';
import { clamp } from './util.js';

export const permits = { queue: [], nextId: 1, capital: 3, cool: {} };
// the queue never holds more than MAX_QUEUE applications: growth stops filing GROWTH_ROOM short of it, so a player's
// landmark or venue always has room, and a save never needs more (loadPermits reads no more)
export const MAX_QUEUE = 200, GROWTH_ROOM = 20;
export const queueFull = () => permits.queue.length >= MAX_QUEUE;
export const HEIGHT_LIMIT = 20;    // floors: what "by right" covers, and what the Height limits policy guards
const CAPITAL_MAX = 12, FAST_CAPITAL = 3;
const KIND = (k) => (CAT[k] ? CAT[k].cat : '');
export const needsPermit = (key) => ['landmark', 'night', 'sport'].includes(KIND(key)) && !CAT[key].civic;   // civic: the city's own project on a deadline (the World's Fair grounds)
export const on = () => !!city.cfg.permits;
// place() returns an application instead of a building when a permit was filed
export const isApplication = (x) => !!x && x.kind === 'build' && typeof x.status === 'string';
export const threshold = () => city.cfg.permitFloors || 8;
const lotKey = (i, j) => `${i},${j}`;
const centre = (a) => [MAP.minX + (a.i + a.w / 2) * CELL, MAP.minZ + (a.j + a.d / 2) * CELL];
const isRes = (z) => z === 1 || z === 2 || z === 11;

// ---- the neighborhood around a lot -------------------------------------------------------------------
const CORE = ['Financial District/South Beach', 'South of Market', 'Mission Bay', 'Bayview Hunters Point', 'Potrero Hill', 'Tenderloin', 'Chinatown'];   // used to towers or industry
export function context(a) {
  const [x, z] = centre(a), r = 18;   // about 150 m in cells
  let locked = 0, victorian = 0, light = 0, cells = 0, industrial = 0;
  const seen = new Set(), ci = a.i + (a.w >> 1), cj = a.j + (a.d >> 1);
  for (let j = cj - r; j <= cj + r; j += 2) for (let i = ci - r; i <= ci + r; i += 2) {
    if (!inGrid(i, j)) continue; const o = j * GX + i, zz = zone[o];
    if (zz) { cells++; if (zz & 1 && zz <= 8) light++; if (zz === 7 || zz === 8 || zz === 12) industrial++; }
    const id = bid[o]; if (!id || seen.has(id)) continue; seen.add(id); const b = buildings.get(id); if (!b) continue;
    if (b.locked) locked++; if (b.st === 1) victorian++;
  }
  const hood = hoodName(hoodAt(x, z));
  return { hood, locked: Math.min(locked, 4), victorian: Math.min(victorian, 6), light: cells ? light / cells : 0, industrial: cells ? industrial / cells : 0, core: CORE.includes(hood) };
}

// ---- review time and appeal odds (game days; 4 days are a year) -------------------------------------------
// by-right housing: the By-right policy approves homes up to the height limit with no review
const byRight = (a, pol = city.policies) => !!pol.byRight && a.kind === 'growth' && isRes(a.zone) && a.floors <= HEIGHT_LIMIT;
export function reviewDays(a, ctx, pol = city.policies) {
  if (byRight(a, pol)) return 0;
  let d = a.kind === 'build' ? (KIND(a.key) === 'landmark' ? 4 : 3) : 2 + Math.max(0, a.floors - threshold()) / 5;
  d += ctx.locked * 0.75 + (ctx.victorian >= 3 ? 1 : 0) + ctx.light * 2 - (ctx.core ? 1 : 0) - ctx.industrial * 2;
  if (pol.designReview) d += 2;
  if (pol.heightLimit && a.floors > HEIGHT_LIMIT) d += 2;
  if (pol.upzoning) d -= 0.5;
  return Math.max(1, Math.round(d));
}
export function appealOdds(a, ctx, pol = city.policies) {
  let p = 0.12 + 0.1 * ctx.locked + (ctx.victorian >= 3 ? 0.12 : 0.03 * ctx.victorian) + 0.25 * ctx.light + 0.015 * Math.min(20, Math.max(0, a.floors - threshold()));   // height counts, up to 20 floors over the line
  if (KIND(a.key) === 'night') p += 0.12;   // a club next door
  if (ctx.core) p -= 0.12; p -= 0.2 * ctx.industrial;
  if (pol.heightLimit && a.floors > HEIGHT_LIMIT) p += 0.2;
  if (pol.designReview) p -= 0.05;   // concerns get aired before the hearing
  return clamp(p, 0.03, 0.85);
}
// chance the hearing denies an appealed project
export const denyOdds = (a, ctx) => clamp(0.22 + 0.06 * ctx.locked + 0.15 * ctx.light - (ctx.core ? 0.12 : 0) + (a.kind === 'build' ? -0.08 : 0), 0.08, 0.7);
// what fast-tracking costs: money in Budget mode, political capital otherwise
export const fastCost = (a) => (city.cfg.money === 'budget' ? Math.round((a.kind === 'build' ? (CAT[a.key].cost || 500) * 0.25 : 40 + 12 * a.floors) * priceIndex()) : FAST_CAPITAL + (a.appeal ? 2 : 0));

// ---- filing --------------------------------------------------------------------------------------------
function hold(a, v) { for (let j = a.j; j < a.j + a.d; j++) for (let i = a.i; i < a.i + a.w; i++) if (inGrid(i, j)) held[j * GX + i] = v; refreshOverlay(a.i, a.j, a.i + a.w - 1, a.j + a.d - 1); onCells(a.i - 1, a.j - 1, a.i + a.w, a.j + a.d); }
function file(a) {
  const ctx = context(a), rnd = sim.rand;
  a.id = permits.nextId++; a.filed = sim.day; a.hood = ctx.hood; a.status = 'review';
  a.total = reviewDays(a, ctx); a.left = a.total; a.odds = +appealOdds(a, ctx).toFixed(2);
  a.appealDay = rnd() < a.odds ? a.filed + 1 + Math.floor(rnd() * Math.max(1, a.total - 1)) : 0;   // neighbors appeal partway through review
  if (a.total === 0) { a.status = 'approved'; approve(a, 'by right'); return a; }
  permits.queue.push(a); if (!a.upgrade) hold(a, 1);
  const where = a.hood ? ` in ${a.hood}` : '';
  post(a.kind === 'build' ? pick(FILED_BUILD, a.id)(nm(CAT[a.key].name), where) : pick(FILED, a.id)(a.floors, where), 'permit', 'sf_planning_desk');
  markDirty(); return a;
}
// growth (sim.permit): true when this spawn or upgrade became an application instead of being built
function growth(lot, level, seed, old) {
  if (!on() || (G && G.readOnly)) return false;
  const k = lotKey(lot.i, lot.j), q = permits.queue.find((a) => a.lot === k);
  if (q) return true;                                   // already waiting
  const b = { ...lot, level, seed, born: sim.day, fc: sim.fc }; if (sim.styleFor) b.st = sim.styleFor(b);
  const d = design(b); if (d.floors <= threshold()) return false;   // short enough to build by right
  if (permits.cool[k] && sim.day - permits.cool[k] < 8) return true;   // a tower was denied here lately: nothing tall for two years
  const a = { kind: 'growth', lot: k, i: lot.i, j: lot.j, w: lot.w, d: lot.d, zone: lot.zone, front: lot.front, level, seed, st: b.st, floors: d.floors, name: d.label, upgrade: old ? old.id : 0 };
  if (!byRight(a) && permits.queue.length >= MAX_QUEUE - GROWTH_ROOM) return true;   // the planning desk is full: tall growth waits (by-right homes never queue)
  file(a);
  return true;
}
// a landmark or venue the player places; returns the application, or null when it is not reviewed
export function fileBuild(key, i, j, w, d, front, turn, paid) {
  if (!on() || !needsPermit(key)) return null;
  return file({ kind: 'build', key, lot: lotKey(i, j), i, j, w, d, front, floors: Math.max(1, Math.round(CAT[key].h / 4.2)), turn: turn ? { yaw: turn.yaw, mw: turn.mw, md: turn.md, cx: turn.cx, cz: turn.cz } : null, paid: paid || 0, name: CAT[key].name });
}

// ---- decisions -----------------------------------------------------------------------------------------
function approve(a, why) {
  remove(a); a.status = 'approved'; let b = null;
  if (a.kind === 'growth') {
    const old = a.upgrade ? buildings.get(a.upgrade) : null;
    if (a.upgrade && !old) return null;                  // the old building is gone: nothing to replace
    if (!old && !free(a)) return null;
    if (old) removeBuilding(old.id);
    const s = sim.styleFor; sim.styleFor = () => a.st; b = spawn({ i: a.i, j: a.j, w: a.w, d: a.d, zone: a.zone, front: a.front }, a.level, a.seed, G ? G.clock : 0); sim.styleFor = s;
  } else b = placer(a);
  a.built = b ? b.id : 0;
  if (why !== 'by right') post(pick(why === 'fast' ? FAST : APPROVED, a.id)(label(a), a.hood ? ` in ${a.hood}` : ''), 'permit', 'sf_planning_desk');
  markDirty(); return b;
}
function deny(a) {
  remove(a); a.status = 'denied'; permits.cool[a.lot] = sim.day;
  if (a.kind === 'build' && a.paid) spend(-a.paid);       // the fee comes back
  post(pick(DENIED, a.id)(label(a), a.hood ? ` in ${a.hood}` : ''), 'permit', 'sf_planning_desk'); markDirty();
}
function remove(a) { const k = permits.queue.indexOf(a); if (k >= 0) permits.queue.splice(k, 1); if (!a.upgrade) hold(a, 0); }
const free = (a) => { for (let j = a.j; j < a.j + a.d; j++) for (let i = a.i; i < a.i + a.w; i++) { const o = j * GX + i; if (!inGrid(i, j) || bid[o] || (a.kind === 'growth' && zone[o] !== a.zone)) return false; } return true; };
export const labelOf = (a) => label(a);
// reviews switched off: everything waiting is approved and built
export function releaseAll() { for (const a of [...permits.queue]) approve(a, 'review'); }
const label = (a) => (a.kind === 'build' ? nm(CAT[a.key].name) : `${a.floors}-story ${ZONES[a.zone] ? ZONES[a.zone].name.toLowerCase() : ''} tower`.replace('  ', ' '));
const pick = (list, id) => list[id % list.length];

// once a game day (main.js sim.onDay)
export function permitDay() {
  permits.capital = Math.min(CAPITAL_MAX, permits.capital + 0.5);
  for (const a of [...permits.queue]) {
    if (a.kind === 'growth' && !a.upgrade && !free(a)) { remove(a); a.status = 'lapsed'; continue; }   // built over or rezoned meanwhile
    if (a.appealDay && sim.day >= a.appealDay && !a.appeal) { a.appeal = 'filed'; a.left += 2; a.hearing = sim.day + Math.max(1, a.left - 1); post(pick(APPEAL, a.id)(label(a), a.hood ? ` in ${a.hood}` : ''), 'permit', pick(NEIGHBORS, a.id)); continue; }
    if (a.appeal === 'filed' && sim.day >= a.hearing) {
      a.appeal = 'heard'; const ctx = context(a);
      if (sim.rand() < denyOdds(a, ctx)) { deny(a); continue; }
      post(pick(HEARING, a.id)(label(a)), 'permit', 'sf_planning_desk');
    }
    a.left = Math.max(0, a.left - 1);
    if (a.left === 0 && a.appeal !== 'filed') approve(a, 'review');
  }
}

// ---- player actions ------------------------------------------------------------------------------------
export function fastTrack(id) {
  const a = permits.queue.find((q) => q.id === id); if (!a) return 'That application is gone';
  const c = fastCost(a);
  if (city.cfg.money === 'budget') { if (!canAfford(c)) return `Fast-tracking costs ${money(c)}`; spend(c); }
  else { if (permits.capital < c) return `Fast-tracking needs ${c} political capital (you have ${Math.floor(permits.capital)})`; permits.capital -= c; }
  const b = approve(a, 'fast'); if (!b) return 'The lot is no longer free';
  // the neighbors mind: satisfaction dips around the site for two years
  const [x, z] = centre(a); if (!city.moods) city.moods = []; city.moods.push({ x: Math.round(x), z: Math.round(z), r: 260, v: -0.06, d0: sim.day, id: b.id });
  return '';
}
export function withdraw(id) {
  const a = permits.queue.find((q) => q.id === id); if (!a) return;
  remove(a); a.status = 'withdrawn'; permits.cool[a.lot] = sim.day;
  if (a.kind === 'build' && a.paid) spend(-a.paid);
  post(`Application withdrawn: ${label(a)}${a.hood ? ` in ${a.hood}` : ''}.`, 'permit', 'sf_planning_desk'); markDirty();
}
export const statusOf = (a) => (a.appeal === 'filed' ? `Appealed, hearing in ${Math.max(0, a.hearing - sim.day)} day${a.hearing - sim.day === 1 ? '' : 's'}` : a.appeal === 'heard' ? 'Appeal heard, cleared' : 'In review');

// ---- voice (SF, PG-13, no real private people) --------------------------------------------------------
const FILED = [(f, w) => `Permit filed for a ${f}-story tower${w}. The comment period is open and so is the group chat.`, (f, w) => `${f} floors proposed${w}. Somebody already printed flyers.`, (f, w) => `New application: ${f} stories${w}. Planning says the review takes a while. Planning always says that.`];
const FILED_BUILD = [(n, w) => `Application filed for ${n}${w}. Expect public comment.`, (n, w) => `${n} is proposed${w}. The renderings look great. The neighbors have questions.`];
const APPEAL = [(l, w) => `We filed an appeal against the ${l}${w}. Shadows, traffic, and frankly the vibe.`, (l, w) => `Appeal filed: the ${l}${w} is "out of character with the neighborhood." See you at the hearing.`, (l, w) => `Our block association is appealing the ${l}${w}. Bring a folding chair, these go late.`];
const HEARING = [(l) => `Hearing done. Four hours of public comment, and the ${l} survives.`, (l) => `The board rejected the appeal against the ${l}. Someone booed. Someone else brought cookies.`];
const APPROVED = [(l, w) => `Approved: the ${l}${w}. Cranes by spring.`, (l, w) => `Permits issued for the ${l}${w}. Construction fencing goes up Monday.`];
const FAST = [(l, w) => `The city fast-tracked the ${l}${w}. The neighbors are not thrilled.`, (l, w) => `Fast-tracked: the ${l}${w}. Good news for housing, rough week for the neighborhood listserv.`];
const DENIED = [(l, w) => `Denied: the ${l}${w}. The lot stays a parking lot for now.`, (l, w) => `After the hearing, the ${l}${w} is denied. The developer says they will be back.`];
const NEIGHBORS = ['neighbors_for_light', 'save_our_block', 'height_watch', 'keep_it_low', 'block_assoc'];

// ---- Proposed signs on held lots -------------------------------------------------------------------------
let G = null, onCells = () => {}, placer = () => null, signs = null, signN = -1;
// g: the game; cellsChanged: world cells changed (sim.refreshCells); place(application): builds an approved landmark or venue
export function initPermits(g, { cellsChanged, place }) {
  G = g; onCells = cellsChanged; placer = place; sim.permit = growth;
  if (!g.scene || typeof document === 'undefined') return;   // tests run without a renderer
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#f4efe2'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#b8433a'; x.fillRect(0, 0, 256, 26);
  x.fillStyle = '#2a2723'; x.font = 'bold 44px system-ui, sans-serif'; x.textAlign = 'center'; x.fillText('PROPOSED', 128, 80); x.font = '20px system-ui, sans-serif'; x.fillText('Notice of application', 128, 108); x.fillRect(0, 122, 256, 6);   // the bottom strip colours the legs
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  // one geometry, so all the signs are one draw call: a 7 x 3.5 m board on two legs
  const parts = [new THREE.BoxGeometry(7, 3.5, 0.25).translate(0, 6, 0), new THREE.BoxGeometry(0.25, 4.3, 0.25).translate(-2.8, 2.15, 0), new THREE.BoxGeometry(0.25, 4.3, 0.25).translate(2.8, 2.15, 0)];
  const pos = [], nrm = [], uv = [];
  parts.forEach((g, k) => { const q = g.toNonIndexed(); pos.push(...q.attributes.position.array); nrm.push(...q.attributes.normal.array); const u = q.attributes.uv.array; for (let i = 0; i < u.length; i += 2) uv.push(k ? 0.5 : u[i], k ? 0.01 : u[i + 1]); });
  const sign = new THREE.BufferGeometry(); sign.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sign.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); sign.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  signs = new THREE.InstancedMesh(sign, new THREE.MeshLambertMaterial({ map: tex }), 200); signs.count = 0; signs.visible = false; signs.frustumCulled = false;
  g.scene.add(signs);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _y = new THREE.Vector3(0, 1, 0);
// rebuilt only when the queue changes
export function updateSigns(heightAt) {
  if (!signs) return; const n = permits.queue.length; if (n === signN) return; signN = n;
  let k = 0;
  for (const a of permits.queue) {
    if (k >= 200) break; const [x, z] = centre(a), fx = [0, 1, 0, -1][a.front] || 0, fz = [-1, 0, 1, 0][a.front] || 0;
    const sx = x + fx * ((a.w * CELL) / 2 + 2), sz = z + fz * ((a.d * CELL) / 2 + 2);   // on the kerb in front of the lot
    _p.set(sx, Math.max(heightAt(sx, sz), 0), sz); _q.setFromAxisAngle(_y, Math.atan2(fx, fz)); _m.compose(_p, _q, _s); signs.setMatrixAt(k++, _m);
  }
  signs.count = k; signs.visible = k > 0; signs.instanceMatrix.needsUpdate = true;
}
export function resetPermits() { for (const a of permits.queue) if (!a.upgrade) hold(a, 0); Object.assign(permits, { queue: [], nextId: 1, capital: 3, cool: {} }); signN = -1; }
export const serializePermits = () => ({ queue: permits.queue, nextId: permits.nextId, capital: permits.capital, cool: permits.cool });
// A saved application rebuilt from known fields only, each typed and bounded: a save file or a shared cloud city is
// untrusted, and these values reach the Permits tab's HTML and the lot loops (hold, footCells). Null when unusable.
const int = (v, lo, hi, dflt = lo) => (Number.isInteger(v) && v >= lo && v <= hi ? v : dflt);
const fin = (v, lo, hi, dflt = lo) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
function cleanApp(a) {
  if (!a || typeof a !== 'object' || !(a.kind === 'growth' || (a.kind === 'build' && typeof a.key === 'string' && Object.hasOwn(CAT, a.key)))) return null;
  // the lot's box must overlap the grid and be no bigger than it: a dragged rectangle (a golf course) can be as big as
  // the map, and a turned footprint's box can hang over its edge (placement and hold() clip it to the grid)
  const w = int(a.w, 1, GX, 0), d = int(a.d, 1, GZ, 0), i = int(a.i, 1 - w, GX - 1, null), j = int(a.j, 1 - d, GZ - 1, null);
  if (!w || !d || i === null || j === null) return null;
  const t = a.turn && typeof a.turn === 'object' ? a.turn : null, day = 1e7;
  return {
    kind: a.kind, ...(a.kind === 'build' ? { key: a.key } : {}), lot: lotKey(i, j), i, j, w, d,
    zone: int(a.zone, 0, ZONES.length - 1, 0), front: int(a.front, 0, 3, 2), level: int(a.level, 1, 9, 1), seed: int(a.seed, -2147483648, 4294967295, 1),
    st: int(a.st, 0, 31, undefined), floors: int(a.floors, 1, 300, 1), name: typeof a.name === 'string' ? a.name.slice(0, 60) : '',
    upgrade: int(a.upgrade, 0, 1e9, 0), paid: fin(a.paid, 0, 1e9, 0),
    turn: t && [t.yaw, t.cx, t.cz].every(Number.isFinite) ? { yaw: t.yaw, mw: int(t.mw, 1, Math.max(GX, GZ), w), md: int(t.md, 1, Math.max(GX, GZ), d), cx: t.cx, cz: t.cz } : null,
    id: int(a.id, 1, 1e9, 0), filed: int(a.filed, 0, day, 0), hood: typeof a.hood === 'string' ? a.hood.slice(0, 60) : '', status: 'review',
    total: int(a.total, 0, 400, 0), left: int(a.left, 0, 400, 0), odds: fin(a.odds, 0, 1, 0), appealDay: int(a.appealDay, 0, day, 0),
    appeal: a.appeal === 'filed' || a.appeal === 'heard' ? a.appeal : undefined, hearing: int(a.hearing, 0, day, 0), built: 0,
  };
}
export function loadPermits(d) {
  resetPermits(); if (!d || !Array.isArray(d.queue)) return;
  permits.nextId = d.nextId | 0 || 1; permits.capital = +d.capital || 0; permits.cool = d.cool && typeof d.cool === 'object' ? d.cool : {};
  // bounded work: at most MAX_QUEUE applications, and held lots never overlap, so their area together fits the map
  // (2x the map: turned boxes can overlap where their footprints don't). Filing keeps queues within MAX_QUEUE; an older
  // save with more keeps every landmark and venue application (their fees are paid) before growth, which re-files
  const clean = d.queue.slice(0, MAX_QUEUE * 10).map(cleanApp).filter(Boolean), apps = [], seen = new Set(); let area = 0;
  for (const a of [...clean.filter((q) => q.kind === 'build'), ...clean.filter((q) => q.kind !== 'build')]) {
    if (apps.length >= MAX_QUEUE) break; if (!a.upgrade && (area += a.w * a.d) > 2 * GX * GZ) break; apps.push(a);
  }
  apps.sort((p, q) => clean.indexOf(p) - clean.indexOf(q));   // back in filing order
  // ids must be unique (fast-track and withdraw find an application by id): keep the first holder of each saved id,
  // then number the rest after the highest one in use
  for (const a of apps) { if (a.id && seen.has(a.id)) a.id = 0; if (a.id) seen.add(a.id); }
  permits.nextId = Math.max(permits.nextId, ...[...seen].map((v) => v + 1));
  for (const a of apps) { if (!a.id) a.id = permits.nextId++; permits.queue.push(a); if (!a.upgrade) hold(a, 1); }
  signN = -1;
}
