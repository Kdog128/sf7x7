// Follow a citizen: one simulated person in detail while everyone else stays statistical. Pick someone from a home's
// details or More > Follow someone. Their day (home, commute, work, lunch, an evening out, home) runs on the game clock
// along the roads the traffic model routes over (life.route) and the stops of the real transit lines, and reacts to
// fog, congestion, a bridge closed by an earthquake and festivals. Each game day (one season) their life moves on:
// rents rise in a boom and can price them out to a cheaper neighbourhood, startups die or go public under them.
// The person is saved in city.follow; the life card is #lifeCard.
import * as THREE from 'three';
import { person } from './models.js';
import { heightAt, HAS_AREAS, areaAt, areaOpen } from './terrain.js';
import { buildings } from './world.js';
import { sim, yearOf } from './sim.js';
import { city, post, hoodAt, hoodName, grid, sample, bpos, money } from './city.js';
import { tech } from './tech.js';
import { culture } from './culture.js';
import { CAT } from './structures.js';
import { rng } from './util.js';
import { FIRST, LAST, ZONE_KIND, SERVICE_KINDS, jobFor, commuteMode, rentStep, canMoveTo, careerStep, promote, moodNext, checkPerson } from './citizen-rules.js';

const MODES = { car: 'Drives', transit: 'Takes transit', walk: 'Walks', bike: 'Bikes' };
const SPEED = { car: 9, transit: 7.5, walk: 1.4, bike: 4.2 };   // metres a second, door to door, before delays
const CHEAP = ['Sunset/Parkside', 'Outer Richmond', 'Excelsior', 'Visitacion Valley', 'Oceanview/Merced/Ingleside', 'Bayview Hunters Point', 'Oakland', 'West Oakland', 'Daly City', 'Alameda'];
const hours = (h) => { const m = Math.round((h % 24) * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const kindOf = (b) => (b.sp ? (SERVICE_KINDS.includes(b.sp) ? b.sp : null) : ZONE_KIND[b.zone]);

export function makeCitizen(game) {
  const { scene, rig } = game, card = document.getElementById('lifeCard');
  let P = null, plan = null, plannedFor = -1, legIdx = -1, follow = true, cardAcc = 9;
  const pos = { x: 0, z: 0, h: 0 };
  // the marker: a person, three times life size so it reads from the default zoom, with a beam above it
  const geo = person(), mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x3a2a08 }), body = new THREE.Mesh(geo, mat);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xdcb466, transparent: true, opacity: 0.35, depthWrite: false }));
  const marker = new THREE.Group(); body.scale.setScalar(3); beam.position.y = 34; marker.add(body, beam); marker.visible = false; scene.add(marker);

  const B = (id) => buildings.get(id), at = (b) => bpos(b), hoodOf = (b) => hoodName(hoodAt(...at(b))) || 'the city';
  // the street door of a lot: its centre moved out through the front, so the marker stands on the pavement, not inside a tower
  const door = (b) => { const [x, z] = at(b), f = b.front & 3, half = ((f & 1 ? b.w : b.d) * 8) / 2 + 3, a = (b.yaw || 0) + [-Math.PI / 2, 0, Math.PI / 2, Math.PI][f]; return [x + Math.cos(a) * half, z + Math.sin(a) * half]; };
  const rentAt = (b) => { const h = city.hoodStats.find((q) => q.id === hoodAt(...at(b))); return h ? h.rent : city.rent || 2000; };
  const startup = () => P && P.startup && tech.startups.find((s) => s.id === P.startup);
  const handle = () => `${P.first.toLowerCase().replace(/[^a-z]/g, '')}_${P.last.toLowerCase()}`;
  const say = (text, kind = 'life') => { post(text, kind, handle()); if (game.feedVoice) game.feedVoice(P, text); };   // feedVoice: the AI feed can rewrite it in their voice
  const note = (text) => { P.history.unshift({ y: yearOf(), t: text }); P.history.length = Math.min(P.history.length, 40); };
  const pickBy = (r, test) => { let best = null, n = 0; for (const b of buildings.values()) if (test(b)) { n++; if (r() < 1 / n) best = b; } return best; };

  // ---- a person ---------------------------------------------------------------------------------------
  function findJob(r, near) {
    const [hx, hz] = at(near), far = 9000 * Math.max(game.mapK, 0.6);
    return pickBy(r, (b) => (b.jobs || 0) > 0 && kindOf(b) && Math.hypot(at(b)[0] - hx, at(b)[1] - hz) < far);
  }
  function takeJob(work, r) {
    const kind = kindOf(work), s = tech.startups.find((q) => q.b === work.id && (q.status === 'active' || q.status === 'public')), j = jobFor(kind, r, yearOf());
    P.work = work.id; P.job = j.title; P.salary = j.salary;
    P.startup = s ? s.id : null; P.startupStatus = s ? s.status : null;
    P.employer = s ? s.name : work.sp ? `the ${CAT[work.sp].name.toLowerCase()}` : work.name || (kind === 'tech' ? 'a small software company' : kind === 'office' ? 'a firm downtown' : 'a local business');
  }
  function chooseMode(r) {
    const [hx, hz] = at(B(P.home)), [wx, wz] = at(B(P.work)), d = Math.hypot(wx - hx, wz - hz) / Math.max(game.mapK, 0.6);
    P.mode = commuteMode(d, Math.min(sample(grid.transit, hx, hz), sample(grid.transit, wx, wz)), city.lines.length > 0, r);
  }
  function favourites() {   // up to three named places near home: venues and landmarks first, then parks and plazas, no repeats
    const [hx, hz] = at(B(P.home)), near = [], seen = new Set(), rank = (c) => (c.fx.venue ? 0 : c.cat === 'landmark' ? 1 : 2);
    for (const b of buildings.values()) { if (!b.sp || !CAT[b.sp]) continue; const c = CAT[b.sp], d = Math.hypot(at(b)[0] - hx, at(b)[1] - hz); if (d < 1800 && (c.fx.venue || c.cat === 'landmark' || (c.rect && c.green) || b.sp === 'plaza')) near.push([rank(c) * 5000 + d, b]); }
    P.favs = near.sort((a, b) => a[0] - b[0]).map(([, b]) => b).filter((b) => { const n = spotName(b); if (seen.has(n)) return false; seen.add(n); return true; }).slice(0, 3).map((b) => b.id);
  }
  const spotName = (b) => (CAT[b.sp].fx.venue && b.vname) || (CAT[b.sp].cat === 'landmark' ? CAT[b.sp].name : `the ${CAT[b.sp].name.toLowerCase()} in ${hoodOf(b)}`);
  function create(home) {
    const r = rng((home.id * 2654435761 + sim.day * 97) >>> 0);
    P = { first: FIRST[Math.floor(r() * FIRST.length)], last: LAST[Math.floor(r() * LAST.length)], age: 22 + Math.floor(r() * 38), since: yearOf(), home: home.id, mood: 0.6, history: [], warn: 0, nightlife: r() < 0.55, seed: Math.floor(r() * 1e9) };
    const work = findJob(r, home); if (!work) return null; takeJob(work, r); chooseMode(r); favourites();
    P.rent = rentAt(home);
    note(`Living in ${hoodOf(home)} at ${money(P.rent / 1000)} a month. ${cap(P.job)} at ${P.employer}.`);
    return P;
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---- the day: legs from home and back, timed on the game clock ---------------------------------------
  const lengthOf = (p) => { let L = 0; for (let k = 2; k < p.length; k += 2) L += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]); return L; };
  function path(mode, a, b) {   // a, b: [x, z]
    if (mode === 'transit') { const t = transitPath(a, b); if (t) return t; }
    return (mode !== 'walk' || Math.hypot(b[0] - a[0], b[1] - a[1]) > 120 ? game.life.route(a[0], a[1], b[0], b[1]) : null) || [a[0], a[1], b[0], b[1]];
  }
  // walk to the nearest stop of the line that serves both ends best, ride it stop by stop, walk on
  function transitPath(a, b) {
    let best = null;
    for (const l of city.lines) {
      if (l.type === 'ferry') continue; const s = l.stops, n = s.length / 2; let ia = 0, ib = 0, da = 1e9, db = 1e9;
      for (let k = 0; k < n; k++) { const d1 = Math.hypot(s[k * 2] - a[0], s[k * 2 + 1] - a[1]), d2 = Math.hypot(s[k * 2] - b[0], s[k * 2 + 1] - b[1]); if (d1 < da) { da = d1; ia = k; } if (d2 < db) { db = d2; ib = k; } }
      if (ia !== ib && da + db < (best ? best.cost : Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.8)) best = { l, ia, ib, cost: da + db };
    }
    if (!best) return null;
    const s = best.l.stops, out = [a[0], a[1]], step = best.ib > best.ia ? 1 : -1;
    for (let k = best.ia; k !== best.ib; k += step) { const leg = game.life.route(s[k * 2], s[k * 2 + 1], s[(k + step) * 2], s[(k + step) * 2 + 1]) || [s[k * 2], s[k * 2 + 1], s[(k + step) * 2], s[(k + step) * 2 + 1]]; for (let q = 0; q < leg.length; q++) out.push(leg[q]); }
    out.push(b[0], b[1]); P.line = best.l.name; return out;
  }
  // congestion along a driven path, from the traffic model: 1 = free flow
  function delayOf(p) {
    const TS = game.traffic.stats; if (!TS || !TS.ready) return 1; let sum = 0, n = 0;
    for (let k = 0; k < p.length; k += 16) { const s = game.roads.nearestSeg(p[k], p[k + 1], 12), I = s && game.traffic.segInfo(s.seg.id); if (I) { sum += 1 + 0.15 * Math.pow(Math.min(I.worst, 2), 4); n++; } }
    return n ? sum / n : 1;
  }
  const crossesWater = (p) => { for (let k = 0; k < p.length; k += 6) if (heightAt(p[k], p[k + 1]) < 0) return true; return false; };
  function planDay() {
    const home = B(P.home), work = B(P.work), r = rng(P.seed + sim.day * 131), h = door(home), w = door(work), legs = [];
    const stay = (t0, t1, x, z, label) => legs.push({ t0, t1, p: [x, z, x, z], L: 0, label });
    const move = (t0, mode, a, b, label) => { const p = path(mode, a, b), L = lengthOf(p); let mins = L / SPEED[mode] / 60 / Math.max(game.mapK, 0.6) + 4; if (mode === 'car') mins *= delayOf(p); legs.push({ t0, t1: t0 + mins / 60, p, L, label, mode, mins }); return t0 + mins / 60; };
    P.events = [];
    let mode = P.mode;
    const closed = culture.lastQuake && sim.day - culture.lastQuake.day < 2 && culture.lastQuake.mag >= 6.2;
    if (closed && crossesWater(path(mode === 'transit' ? 'car' : mode, h, w))) { P.events.push('bridge'); mode = 'transit'; }
    const wfh = closed && P.events.includes('bridge') && !city.lines.length;
    const lunch = pickBy(r, (b) => (b.zone === 3 || b.zone === 4 || b.zone === 11 || b.zone === 10) && Math.hypot(at(b)[0] - w[0], at(b)[1] - w[1]) < 450) || work;
    const fest = culture.live.find((e) => e.on !== false && (e.kind === 'fest' || e.kind === 'parade' || e.kind === 'game'));
    const venue = P.nightlife && P.favs.map(B).find((b) => b && CAT[b.sp] && CAT[b.sp].fx.venue);
    const fav = P.favs.map(B).find(Boolean), evening = fest ? [fest.x, fest.z] : venue ? door(venue) : fav ? door(fav) : null;
    stay(0, 7, h[0], h[1], 'asleep at home');
    if (wfh) { stay(7, 24, h[0], h[1], 'working from home: the bridge is closed'); P.events.push('wfh'); }
    else {
      const commute = move(7.5, mode, h, w, `on the way to work${mode === 'transit' && P.line ? ` on the ${P.line}` : ''}`);
      stay(commute, 12, w[0], w[1], `at work at ${P.employer}`);
      const lw = door(lunch), back = move(12, 'walk', w, lw, 'out for lunch'); stay(back, 12.6, lw[0], lw[1], lunch.name ? `lunch at ${lunch.name}` : 'lunch');
      const ret = move(12.6, 'walk', lw, w, 'back to work'); stay(ret, 17.5, w[0], w[1], `at work at ${P.employer}`);
      if (evening && (fest || r() < 0.65)) { const t = move(17.5, mode === 'car' ? 'car' : 'transit', w, evening, fest ? `heading to ${fest.name}` : 'going out'); stay(t, 22.5, evening[0], evening[1], fest ? `at ${fest.name}` : venue ? `at ${spotName(venue)}` : fav ? `at ${spotName(fav)}` : 'out with friends'); const t2 = move(22.5, mode, evening, h, 'heading home'); stay(t2, 24, h[0], h[1], 'home'); if (fest) P.events.push('fest'); }
      else { const t = move(17.5, mode, w, h, 'heading home'); stay(t, 24, h[0], h[1], 'home for the evening'); }
      const c = legs.find((l) => l.mode && l.label.startsWith('on the way')); P.commute = Math.round(c.mins);
      if (mode === 'car' && c.mins > (c.L / SPEED.car / 60 / Math.max(game.mapK, 0.6) + 4) * 1.35) P.events.push('jam');
    }
    for (const l of legs) { l.cum = [0]; for (let k = 2; k < l.p.length; k += 2) l.cum.push(l.cum[l.cum.length - 1] + Math.hypot(l.p[k] - l.p[k - 2], l.p[k + 1] - l.p[k - 1])); }
    plan = legs; plannedFor = sim.day; legIdx = -1;
  }
  // things they say about today, once
  function react(leg) {
    if (!leg.mode || !leg.label.startsWith('on the way')) return;
    if (city.wx.fog > 0.5) { say(P.mode === 'car' ? 'Fog so thick on the way in I drove the whole route with my lights on.' : `Fog rolled in on the ${P.line || 'walk'}. Couldn't see a block ahead.`); P.mood -= 0.01; }
    if (P.events.includes('jam')) { say(`${P.commute} minutes to go ${Math.round(leg.L / 100) / 10} km. I could have walked.`); P.mood -= 0.03; }
    if (P.events.includes('bridge')) say(city.lines.length ? 'Bridge is closed after the quake. Squeezed onto transit with half the city.' : 'Bridge is closed after the quake. Working from the kitchen table.');
    if (P.events.includes('fest')) { const f = culture.live.find((e) => e.on !== false); if (f) say(`Leaving work early for ${f.name}. Don't tell my boss.`); P.mood += 0.03; }
  }

  // ---- a season of their life ---------------------------------------------------------------------------
  function season() {
    if (!P) return; const r = rng(P.seed + sim.day * 7919);
    P.age += 0.25; if (sim.day % 4 === 1) note(`Turned ${Math.floor(P.age)}.`);
    if (!B(P.home)) { const nb = pickBy(r, (b) => !b.sp && b.res > 0); if (!nb) return stop(); P.home = nb.id; note(`Their building came down. Moved to ${hoodOf(nb)}.`); say(`They tore down my building. New place in ${hoodOf(nb)}, more boxes than I knew I owned.`); }
    const s = startup();
    const step = s && careerStep(P.startupStatus, s.status);
    if (s && step) {
      if (step === 'promoted') { P.salary = Math.round(P.salary * 1.3); P.job = promote(P.job); note(`${s.name} went public. Promoted to ${P.job}.`); say(`${s.name} rang the bell today. I'm a ${P.job} now and my options are worth something. Drinks on me.`, 'tech'); P.mood += 0.1; }
      else { note(`${s.name} ${s.status === 'closed' ? 'shut down' : `was bought by ${s.by || 'a bigger company'}`}. Lost the job.`); say(s.status === 'closed' ? `${s.name} folded. Turned in my laptop at 10, updated LinkedIn by 11.` : `${s.by || 'Someone'} bought ${s.name}. My badge stopped working on Monday.`, 'tech'); P.mood -= 0.12; const nw = findJob(r, B(P.home)); if (nw) { takeJob(nw, r); chooseMode(r); note(`New job: ${P.job} at ${P.employer}.`); say(`New gig: ${P.job} at ${P.employer}. Starting Monday.`); } }
    }
    if (s) P.startupStatus = s.status;
    if (!B(P.work)) { const nw = findJob(r, B(P.home)); if (nw) { takeJob(nw, r); chooseMode(r); note(`The office closed. New job: ${P.job} at ${P.employer}.`); } }
    // rent: the boom pushes it up; above 45% of pay for two seasons they move somewhere clearly cheaper, the Sunset or Oakland first
    const home = B(P.home), rent = Math.round(rentAt(home) * (P.share || 1)), was = P.rent, R = rentStep(P, rent); P.rent = rent;
    if (R.raised) { note(`Rent went up to ${money(rent / 1000)}.`); say(tech.phase === 'boom' ? `Landlord says it's "the market". Rent up ${Math.round((rent / Math.max(was, 1) - 1) * 100)}% because another startup moved in down the block.` : `Rent up again, ${money(rent / 1000)} now.`); P.mood -= 0.03; }
    P.warn = R.warn;
    if (R.move) {
      const ok = (b) => !b.sp && b.res > 0 && b.id !== P.home && canMoveTo(rentAt(b), rent) && (!HAS_AREAS || areaOpen(areaAt(...at(b))));
      let nb = null, best = Infinity; for (const b of buildings.values()) if (ok(b)) { const v = rentAt(b) * (CHEAP.includes(hoodOf(b)) ? 0.85 : 1) * (0.97 + r() * 0.06); if (v < best) { best = v; nb = b; } }
      if (!nb && !P.share) { P.share = 0.6; P.rent = Math.round(rent * P.share); P.warn = 0; note('Nothing cheaper in the city. Took two roommates.'); say('Rent won. I have two roommates now and a label maker for the fridge.'); }
      if (nb) { const from = hoodOf(home); P.home = nb.id; P.rent = rentAt(nb); P.warn = 0; P.share = 0; chooseMode(r); favourites(); note(`Priced out of ${from}. Moved to ${hoodOf(nb)}, ${money(P.rent / 1000)} a month.`); say(`Priced out of ${from} after ${yearOf() - P.since} years. Moving to ${hoodOf(nb)}. The commute's longer but I can breathe.`); P.mood -= 0.05; }
    }
    P.mood = moodNext(P.mood, sample(grid.sat, ...at(B(P.home))), R.burden, P.commute || 0);
    planDay();
  }

  // ---- per frame: where they are, the marker and the camera (no allocations) --------------------------------
  function update() {
    if (!P) return;
    if (plannedFor !== sim.day || !plan) planDay();
    const t = game.cycle ? sim.time : game.fixedHour; let i = plan.length - 1; for (let q = 0; q < plan.length; q++) if (t >= plan[q].t0 && t < plan[q].t1) { i = q; break; }
    const l = plan[i]; if (i !== legIdx) { legIdx = i; react(l); cardAcc = 9; }
    const f = l.L ? Math.min(1, Math.max(0, (t - l.t0) / Math.max(l.t1 - l.t0, 1e-3))) * l.L : 0, c = l.cum; let k = 1; while (k < c.length - 1 && c[k] < f) k++;
    const seg = Math.max(c[k] - c[k - 1], 1e-3), u = Math.min(1, Math.max(0, (f - c[k - 1]) / seg)), p = l.p, x0 = p[k * 2 - 2], z0 = p[k * 2 - 1], x1 = p[k * 2], z1 = p[k * 2 + 1];
    pos.x = x0 + (x1 - x0) * u; pos.z = z0 + (z1 - z0) * u; if (Math.hypot(x1 - x0, z1 - z0) > 0.1) pos.h = Math.atan2(x1 - x0, z1 - z0);
    marker.position.set(pos.x, Math.max(heightAt(pos.x, pos.z), 0) + 0.3, pos.z); marker.rotation.y = pos.h; marker.visible = true;
    if (follow && game.mode === 'play') { rig.gTarget.x = pos.x; rig.gTarget.z = pos.z; }
    if ((cardAcc += 1 / 60) > 1) { cardAcc = 0; render(l); }
  }

  // ---- life card ------------------------------------------------------------------------------------------
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function render(leg) {
    if (!P) { card.hidden = true; return; }
    const home = B(P.home), work = B(P.work), favs = P.favs.map(B).filter(Boolean).map(spotName);
    card.innerHTML = `<button class="icon close" data-c="stop" aria-label="Stop following"><i data-lucide="x"></i></button>
      <h2>${esc(P.first)} ${esc(P.last)}</h2><div class="kind"><span class="dot"></span>${Math.floor(P.age)} · ${esc(P.job)} at ${esc(P.employer)}</div>
      <p class="life-now"><b>${hours(game.cycle ? sim.time : game.fixedHour)}</b> ${esc(cap(leg ? leg.label : 'at home'))}</p>
      <dl><dt>Home</dt><dd>${esc(home ? hoodOf(home) : '–')}, ${money(P.rent / 1000)}/mo</dd><dt>Work</dt><dd>${esc(work ? hoodOf(work) : '–')}</dd>
      <dt>Commute</dt><dd>${MODES[P.mode]}${P.mode === 'transit' && P.line ? ` (${esc(P.line)})` : ''}, ${esc(P.commute || '–')} min</dd><dt>Earns</dt><dd>${money(P.salary)} a year</dd>
      ${favs.length ? `<dt>Favorite spots</dt><dd>${favs.map(esc).join(', ')}</dd>` : ''}<dt>Mood</dt><dd><span class="life-mood"><i style="width:${Math.round(P.mood * 100)}%"></i></span>${Math.round(P.mood * 100)}%</dd></dl>
      <h3>Life</h3><ol class="life-history">${P.history.slice(0, 12).map((h) => `<li><b>${esc(h.y)}</b>${esc(h.t)}</li>`).join('')}</ol>
      <div class="row"><label class="check"><input type="checkbox" data-c="cam" ${follow ? 'checked' : ''}/> Camera follows</label><button class="btn sm ghost" data-c="other">Someone else</button></div>`;
    card.hidden = false; if (window.lucide) window.lucide.createIcons();
  }
  card.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b || b.tagName === 'INPUT') return; if (b.dataset.c === 'stop') stop(); else if (b.dataset.c === 'other') start(); });
  card.addEventListener('change', (e) => { if (e.target.dataset.c === 'cam') follow = e.target.checked; });

  function start(home = null) {
    const h = home || pickBy(Math.random, (b) => !b.sp && b.res > 0 && b.id !== (P && P.home));
    if (!h || !create(h)) { game.ui.toast('Nobody to follow yet: build some homes and jobs first', 'warn'); return null; }
    city.follow = P; follow = true; planDay(); const [x, z] = at(h); rig.set(x, z, Math.min(rig.gDist, 520), rig.gYaw, Math.max(0.55, Math.min(rig.gPitch, 0.85)), false);
    say(`Hi, I'm ${P.first}. ${cap(P.job)} at ${P.employer}, living in ${hoodOf(h)}. ${MODES[P.mode]} to work. Follow along.`);
    return P;
  }
  function stop() { P = null; city.follow = null; plan = null; marker.visible = false; card.hidden = true; }
  return {
    start, stop, update, season,
    resume() { P = checkPerson(city.follow); city.follow = P; plan = null; if (P && (!B(P.home) || !B(P.work))) stop(); marker.visible = !!P; if (!P) card.hidden = true; },
    status: () => (P ? { name: `${P.first} ${P.last}`, job: P.job, employer: P.employer, home: hoodOf(B(P.home) || { i: 0, j: 0, w: 1, d: 1 }), mode: P.mode, commute: P.commute, rent: P.rent, mood: +P.mood.toFixed(2), doing: plan && legIdx >= 0 ? plan[legIdx].label : null, x: Math.round(pos.x), z: Math.round(pos.z), history: P.history.length } : null),
    get following() { return !!P; },
    hoodOfBuilding: (b) => hoodOf(b),
  };
}
