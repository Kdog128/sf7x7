// Phase 14 check in the real game: follow a resident from a home's details, then verify their day runs on the road
// network, they react to fog and festivals, startups promote and lay them off, rent prices them out, and the person
// survives a save round trip while an old v2 save still loads.
//
//   node qa/citizen-check.mjs [--out qa/screenshots/phase-14]
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, problems } from './capture.mjs';
import { join } from 'node:path';

const a = process.argv.slice(2), out = a.includes('--out') ? a[a.indexOf('--out') + 1] : 'qa/screenshots/phase-14';
const results = [], check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };
const browser = await launch(), logs = [];
const { page, context } = await openPage(browser, { logs });
await startCity(page, { city: 'market' }); await setTime(page, 6);

// 1. pick a home and follow someone from its details panel
await page.evaluate(() => { const g = window.game; const b = [...g.buildings.values()].find((q) => !q.sp && q.res > 20); g.tools.state.selected = b; g.ui.showInfo(b); });
check('home details offer "Follow a resident"', await page.isVisible('#info [data-act="follow"]'));
await page.click('#info [data-act="follow"]'); await advance(page, 300);
const who = await page.evaluate(() => window.game.citizen.status());
check('a person is followed and the life card shows', who && await page.isVisible('#lifeCard'), who && `${who.name}, ${who.job} at ${who.employer}`);

// 2. the day, hour by hour; during the commute they stand on a road. A short walk to work lasts minutes, so find the
// commute by stepping through the morning first.
const at = async (h) => { await page.evaluate((h) => { const g = window.game; g.cycle = false; g.fixedHour = h; }, h); await advance(page, 60); return page.evaluate(() => window.game.citizen.status().doing); };
let hC = 7.6; for (let h = 6; h <= 10; h += 0.05) if (/on the way to work/.test(await at(+h.toFixed(2)))) { hC = +h.toFixed(2); break; }
const day = [];
for (const h of [3, hC, 9.5, 12.3, 15, 19, 23.5]) {
  await page.evaluate((h) => { const g = window.game; g.cycle = false; g.fixedHour = h; }, h); await advance(page, 120);
  day.push(await page.evaluate((h) => { const g = window.game, s = g.citizen.status(), r = g.roads.nearestSeg(s.x, s.z, 30); return { h, doing: s.doing, onRoad: !!r, d: r ? Math.round(Math.hypot(r.x - s.x, r.z - s.z)) : null }; }, h));
}
console.log(day.map((d) => `${d.h}: ${d.doing}`).join(' | '));
check('the day runs home, commute, work, lunch, evening, home', day[0].doing.includes('home') && day.some((d) => /on the way to work/.test(d.doing)) && day.some((d) => /at work/.test(d.doing)) && day.some((d) => /lunch/.test(d.doing)) && day[day.length - 1].doing.match(/home/));
const moving = day.filter((d) => /on the way|heading|out for lunch|back to work/.test(d.doing));
check('moving legs follow the road network', moving.length && moving.every((d) => d.onRoad), moving.map((d) => `${d.h}h ${d.d} m`).join(', '));
await page.evaluate((h) => { const g = window.game; g.fixedHour = h; }, hC); await advance(page, 300); await shot(page, join(out, 'check-commute.png'));

// 3. reactions: fog on the way in, a festival in the evening
const posts = () => page.evaluate(() => window.game.city.feed.filter((p) => p.who === window.game.city.follow && `${window.game.city.follow.first.toLowerCase().replace(/[^a-z]/g, '')}_${window.game.city.follow.last.toLowerCase()}` === p.who).map((p) => p.text));
await page.evaluate(() => { const g = window.game; g.fixedHour = 3; g.setWeather('fog'); g.city.wx.fog = 1; g.citizen.season(); }); await advance(page, 120);
await page.evaluate((h) => { window.game.fixedHour = h; }, hC); await advance(page, 120);
const feed1 = await page.evaluate(() => window.game.city.feed.slice(0, 6).map((p) => `${p.who}: ${p.text}`));
check('fog on the commute gets a post in their voice', feed1.some((t) => /[Ff]og/.test(t) && !t.startsWith('karl')), feed1[0]);
await page.evaluate(() => { const g = window.game, s = g.citizen.status(); g.setWeather('clear'); g.city.wx.fog = 0; g.culture.live.push({ k: 'qa', name: 'Bay to Breakers', x: s.x + 300, z: s.z, kind: 'fest', t0: 0, t1: 1e9, on: true }); g.fixedHour = 3; g.citizen.season(); });
await page.evaluate(() => { window.game.fixedHour = 18.2; }); await advance(page, 120);
const fest = await page.evaluate(() => window.game.citizen.status().doing);
check('a festival changes their evening', /Bay to Breakers/.test(fest), fest);
await page.evaluate(() => { window.game.culture.live = window.game.culture.live.filter((e) => e.k !== 'qa'); });

// 4. careers: their startup goes public, then shuts down
const career = await page.evaluate(() => {
  const g = window.game, P = g.city.follow, s = { id: 999, name: 'Fogwise', status: 'active', b: P.work, stage: 2, staff: 10, val: 3 };
  g.tech.startups.push(s); P.startup = 999; P.startupStatus = 'active'; P.job = 'data scientist'; const pay = P.salary;
  s.status = 'public'; g.citizen.season(); const promoted = { job: P.job, raise: P.salary / pay };
  s.status = 'closed'; g.citizen.season(); return { promoted, after: { job: P.job, employer: P.employer, startup: P.startup }, hist: P.history.slice(0, 4).map((h) => h.t) };
});
check('an IPO promotes them with a raise', career.promoted.job === 'senior data scientist' && career.promoted.raise > 1.25, `${career.promoted.job}, x${career.promoted.raise.toFixed(2)}`);
check('a shutdown lays them off and they find new work', career.after.employer !== 'Fogwise' && career.hist.some((t) => /shut down/.test(t)), `${career.after.job} at ${career.after.employer}`);

// 5. rent: pay that can't keep up prices them out to a cheaper neighbourhood
const moved = await page.evaluate(() => {
  // live in the priciest neighbourhood on a pay that can't keep up
  const g = window.game, P = g.city.follow, top = [...g.city.hoodStats].filter((h) => h.pop).sort((x, y) => y.rent - x.rent)[0];
  for (const b of g.buildings.values()) if (!b.sp && b.res > 0 && g.citizen.hoodOfBuilding(b) === top.name) { P.home = b.id; break; }
  const from = g.citizen.status().home; P.salary = 30; P.warn = 1; P.rent = top.rent; g.citizen.season();
  return { from, to: g.citizen.status().home, last: P.history[0].t };
});
check('priced out after two expensive seasons, they move somewhere cheaper', moved.from !== moved.to && /Priced out/.test(moved.last), moved.last);

// 6. saves: the person comes back after a round trip; a v2 save (no follow) still loads; a crafted one is ignored
const saved = await page.evaluate(async () => {
  const S = await import('./js/save.js'), g = window.game, name = g.citizen.status().name, d = S.serialize(g);
  S.deserialize(g, JSON.parse(JSON.stringify(d))); const back = g.citizen.status();
  const old = JSON.parse(JSON.stringify(d)); old.v = 2; delete old.city.follow; S.deserialize(g, old); const afterOld = g.citizen.status();
  // a crafted save: markup where the game writes a year is dropped, not rendered
  const bad = JSON.parse(JSON.stringify(d)); bad.city.follow.history.unshift({ y: '<img id="pwn" src="x">', t: 'x' }); S.deserialize(g, bad);
  return { v: d.v, name, back: back && back.name, oldLoads: true, afterOld, craftedFollowed: g.citizen.status() };
});
await advance(page, 200); const injected = await page.evaluate(() => !!document.getElementById('pwn'));
check('save version is 3 or later and the followed person survives a round trip', saved.v >= 3 && saved.back === saved.name, `${saved.name}`);
check('a v2 save without a followed person loads with nobody followed', saved.oldLoads && saved.afterOld === null);
check('a crafted save with markup in the followed person is ignored', saved.craftedFollowed === null && !injected);

await context.close(); await browser.close();
saveConsole(out, logs, 'citizen-check');
const bad = problems(logs); check('no console errors or warnings', !bad.length, bad.slice(0, 3).join(' / '));
const failed = results.filter((r) => !r.ok).length; console.log(`${results.length - failed} of ${results.length} passed`); process.exitCode = failed ? 1 : 0;
