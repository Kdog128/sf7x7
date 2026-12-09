// Permit queue playthrough on Market Street: waits for real applications from growth, files a landmark through the
// Build tool, follows an appeal, and fast-tracks a tower from the Permits tab. Logs the queue as it goes.
//   node qa/play-permits.mjs [--out qa/screenshots/phase-5/play] [--money budget]
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, problems } from './capture.mjs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/permits', logs = [], res = { steps: [] };
const browser = await launch(), { page } = await openPage(browser, { logs, seed: +(o.seed || 7) });
let n = 1; const snap = async (name) => { await advance(page, 400); return shot(page, join(out, `${String(n++).padStart(2, '0')}-${name}.png`)); };
const queue = () => page.evaluate(async () => { const P = await import('/js/permits.js'); return P.permits.queue.map((a) => ({ id: a.id, kind: a.kind, label: P.labelOf(a), floors: a.floors, left: a.left, appeal: a.appeal || null, odds: a.odds, hood: a.hood })); });
const log = (what, data) => { res.steps.push({ what, ...data }); process.stdout.write(`${what} ${JSON.stringify(data)}\n`); };

// "Kdog's Project" (the cloud example, a v2 save): big enough that growth builds towers, and old enough that reviews start off
const { url, ready } = await import('./capture.mjs');
await page.goto(url({ example: 'kdog' })); await ready(page); await page.waitForFunction(() => window.game.mode === 'play', null, { timeout: 180000 });
await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); });
await setTime(page, 13, 'real');
log('loaded old save', { permits: await page.evaluate(() => window.game.city.cfg.permits) });
// switch reviews on in the menu (More settings)
await page.click('#menuBtn'); await page.evaluate(() => { for (const d of document.querySelectorAll('#menu details')) d.open = true; }); await page.check('#permitsOn'); await page.click('#menuClose');
log('switched on in the menu', { permits: await page.evaluate(() => window.game.city.cfg.permits), threshold: await page.evaluate(() => window.game.city.cfg.permitFloors) });
// grow until there are applications, and at least one has an appeal
let q = [];
for (let d = 0; d < 24; d += 1) {
  await page.evaluate(() => window.advanceDays(1)); q = await queue();
  if (q.length >= 3 && q.some((a) => a.appeal)) break;
}
log('queue after growth', { day: await page.evaluate(() => window.game.sim.day), queue: q });
// a landmark through the Build tool: Salesforce Tower at its real site
await page.click('.toolbar [data-tool="build"]'); await page.click('#options [data-act="buildCat"][data-v="landmark"]'); await page.click('#options [data-act="buildKey"][data-v="coit"]');
await page.click('#options [data-act="site"]'); await advance(page, 300);
log('landmark filed', { toasts: await page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent)), queue: (await queue()).filter((a) => a.kind === 'build') });
await page.click('.toolbar [data-tool="inspect"]');
// the Permits tab
await page.evaluate(() => window.game.ui.panels.toggle(true)); await page.click('#tabs [data-tab="permits"]');
await snap('permits-tab');
// the feed with an appeal
await page.click('#tabs [data-tab="feed"]'); await snap('feed');
const appealPost = await page.evaluate(() => window.game.city.feed.find((p) => p.kind === 'permit' && /appeal/i.test(p.text)));
log('appeal in the feed', { post: appealPost || null });
await page.evaluate(() => window.game.ui.panels.toggle(false));
// a Proposed lot, close up
const tower = (await queue()).find((a) => a.kind === 'growth') || (await queue())[0];
const lotAt = await page.evaluate(async (id) => { const P = await import('/js/permits.js'), T = await import('/js/terrain.js'), a = P.permits.queue.find((q) => q.id === id); return [T.MAP.minX + (a.i + a.w / 2) * 8, T.MAP.minZ + (a.j + a.d / 2) * 8]; }, tower.id);
await page.evaluate(([x, z]) => window.game.rig.set(x, z, 140, 0.7, 0.55, true), lotAt);
await snap('proposed-lot');
// fast-track it from the Permits tab and watch it go up
await page.evaluate(() => window.game.ui.panels.toggle(true)); await page.click('#tabs [data-tab="permits"]');
const before = await page.evaluate(() => Math.round(window.game.city.treasury));
await page.click(`#drawerBody [data-a="pfast"][data-v="${tower.id}"]`);
const after = await page.evaluate(() => Math.round(window.game.city.treasury));
log('fast-tracked', { id: tower.id, treasury: [before, after], toast: await page.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).at(-1)) });
await page.evaluate(() => window.game.ui.panels.toggle(false));
await page.evaluate(([x, z]) => window.game.rig.set(x, z, 260, 0.7, 0.45, true), lotAt);
await page.evaluate(() => { window.game.setSpeed(1); }); await advance(page, 500); await snap('fast-track-rising');
await advance(page, 2500); await snap('fast-track-built');
await browser.close();
saveConsole(out, logs, `play-permits.mjs ${process.argv.slice(2).join(' ')}`);
res.problems = problems(logs); console.log(JSON.stringify({ problems: res.problems }));
