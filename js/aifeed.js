// The citizen feed written by Claude. Off by default (city.cfg.aiFeed, the menu's "Citizen feed written by Claude").
// When it is on, once per game season (one game day) the game sends a compact snapshot of the city to api/feed and
// drips the 5–10 posts it gets back into the feed over the season, in place of the template post (tech.js pulse).
// With no key on the server, a failed, refused or slow call, or past the server's limits, the season falls back
// quietly to the template post; a server without a key is not asked again this session. Event, sport, tech and permit
// posts keep coming from their own systems either way. ?feedmock=1 turns the feed on with canned posts chosen from
// the snapshot (a boom, a bust, a big event) and calls no server.
// Used by main.js (feedDay once a game day, stepFeed every frame, resetFeed) and ui.js (the toggle and its note).
import { city, post, grid, hoodName, hoodAt } from './city.js';
import { sim, seasonOf, yearOf } from './sim.js';
import { tech, pulse } from './tech.js';
import { culture } from './culture.js';
import { permits, labelOf, statusOf } from './permits.js';
import { fogCell } from './climate.js';
import { MAP } from './terrain.js';
import { CELL, stats } from './world.js';
import { checkSnapshot, mockPosts, SEASONS } from './feedkit.js';

export const mock = typeof location !== 'undefined' && new URLSearchParams(location.search).get('feedmock') === '1';
export const aiFeed = { queue: [], asked: 0, off: false, source: '', error: '' };
const session = Math.random().toString(36).slice(2, 10);
export const aiOn = () => mock || !!city.cfg.aiFeed;
export function resetFeed() { aiFeed.queue.length = 0; aiFeed.asked = 0; aiFeed.source = aiFeed.error = ''; }

// what the posts react to: the busiest neighborhoods, the economy, recent news, traffic and the permit queue
export function snapshot(name = '') {
  const acc = new Map();
  for (let c = 0; c < grid.hood.length; c++) {
    const h = grid.hood[c]; if (!h || !grid.isLand[c]) continue;
    let a = acc.get(h); if (!a) acc.set(h, (a = [0, 0, 0, 0]));
    a[0] += fogCell(c); a[1]++; if (grid.traffic[c] > 0) { a[2] += grid.traffic[c]; a[3]++; }
  }
  const fog = (id) => { const a = acc.get(id); return a ? a[0] / a[1] : 0; }, jam = (id) => { const a = acc.get(id); return a && a[3] ? a[2] / a[3] : 0; };
  const live = city.hoodStats.filter((h) => h.pop > 0);
  const events = [...new Set(culture.live.filter((e) => e.kind !== 'game').map((e) => `${e.name}: on now${e.bad ? (seasonOf(Math.floor(e.t0 / 24)) === 0 ? ', rained out' : ', fogged out') : ''}`))];
  const news = [...new Set(city.feed.filter((p) => p.kind !== 'life' && !p.src && sim.day - p.d <= 1).map((p) => p.text))];
  return {
    city: name, year: yearOf(), season: SEASONS[seasonOf()], pop: stats.pop, rent: city.rent, sat: city.sat, parody: !!city.cfg.parody,
    wave: { name: tech.wave ? tech.wave.name : '', phase: tech.phase, heat: city.heat },
    hoods: live.sort((a, b) => b.pop - a.pop).slice(0, 8).map((h) => ({ name: h.name, pop: h.pop, rent: h.rent, sat: h.sat, fog: fog(h.id) })),
    events, news,
    traffic: live.filter((h) => jam(h.id) > 0.35).sort((a, b) => jam(b.id) - jam(a.id)).slice(0, 3).map((h) => h.name),
    permits: permits.queue.slice().sort((a, b) => !!b.appeal - !!a.appeal || (b.floors || 0) - (a.floors || 0)).slice(0, 5)
      .map((a) => ({ what: labelOf(a), hood: hoodName(hoodAt(MAP.minX + (a.i + a.w / 2) * CELL, MAP.minZ + (a.j + a.d / 2) * CELL)), status: statusOf(a) })),
  };
}

async function ask(snap) {
  if (mock) return { posts: mockPosts(snap), source: 'mock' };
  const r = await fetch('./api/feed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snapshot: snap, session }), signal: AbortSignal.timeout(30000) });
  const j = r.ok ? await r.json().catch(() => null) : null;
  return j && Array.isArray(j.posts) ? j : { posts: [], error: `server answered ${r.status}` };
}

// once a game day (main.js sim.onDay). True when this season's posts come from here, so the template post is skipped.
export function feedDay(name) {
  for (const p of aiFeed.queue.splice(0)) post(p.text, p.kind, p.who, p.src);   // what is left of last season goes out now
  if (!aiOn() || aiFeed.off || stats.pop < 150) return false;
  const day = sim.day, snap = checkSnapshot(snapshot(name)); aiFeed.asked++;
  ask(snap).then((j) => {
    aiFeed.source = j.source || ''; aiFeed.error = j.error || ''; if (j.error === 'not configured') aiFeed.off = true;
    if (sim.day !== day) return;   // too late: the season is over
    if (!j.posts.length) { pulse(); return; }
    const t0 = sim.time, n = j.posts.length;
    aiFeed.queue = j.posts.map((p, k) => ({ ...p, src: j.source, at: t0 + ((24 - t0) * (k + 0.3)) / n }));
  }).catch(() => { aiFeed.error = 'request failed'; if (sim.day === day) pulse(); });
  return true;
}
// every frame: release the queued posts across the season
export function stepFeed() {
  while (aiFeed.queue.length && sim.time >= aiFeed.queue[0].at) { const p = aiFeed.queue.shift(); post(p.text, p.kind, p.who, p.src); }
}
// one line for the menu, under the toggle
export const feedNote = () => (mock ? 'Mock posts (?feedmock=1): no server is called.' : !city.cfg.aiFeed ? 'Off: residents post from built-in lines.' : aiFeed.off ? 'This server has no Claude key, so the built-in lines are used.' : aiFeed.error ? `Last season fell back to the built-in lines (${aiFeed.error}).` : aiFeed.source === 'claude' ? 'On: a batch of posts each season.' : 'On: the first batch comes with the next season.');
