// Before/after pairs for the permit queue on the cloud city: the City panel (Permits tab), a Proposed lot, the feed
// (an appeal), and a fast-tracked tower going up. Runs this branch first (it finds the lot), then the previous phase.
//   node qa/permits-pairs.mjs [--before http://localhost:3001] [--after http://localhost:3000] [--out qa/screenshots/phase-5]
import { launch, openPage, ready, setTime, advance, shot } from './capture.mjs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/phase-5', B = { before: o.before || 'http://localhost:3001', after: o.after || 'http://localhost:3000' };
const browser = await launch(); let lot = null; const files = {};
async function run(side) {
  const { page, context } = await openPage(browser, { seed: 7 });
  await page.goto(`${B[side]}/?example=kdog`); await ready(page); await page.waitForFunction(() => window.game.mode === 'play', null, { timeout: 180000 });
  await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); g.cycle = false; g.fixedHour = 13; g.setWeather('clear'); });
  if (side === 'after') { await page.click('#menuBtn'); await page.evaluate(() => { for (const d of document.querySelectorAll('#menu details')) d.open = true; }); await page.check('#permitsOn'); await page.click('#menuClose'); }
  for (let d = 0; d < 6; d++) { if (side === 'before' && d >= lot.days) break; await page.evaluate(() => window.advanceDays(1)); if (side === 'before') continue; const ok = await page.evaluate(async () => { const P = await import('/js/permits.js'); return P.permits.queue.some((a) => a.appeal) && P.permits.queue.some((a) => a.kind === 'growth' && a.floors >= 15); }); if (ok) { lot = { days: d + 1 }; break; } }
  if (side === 'after') Object.assign(lot, await page.evaluate(async () => { const P = await import('/js/permits.js'), { MAP } = await import('/js/terrain.js'), a = P.permits.queue.filter((q) => q.kind === 'growth').sort((p, q) => q.floors - p.floors)[0]; const fx = [0, 1, 0, -1][a.front], fz = [-1, 0, 1, 0][a.front]; return { id: a.id, x: MAP.minX + (a.i + a.w / 2) * 8 + fx * (a.w * 4 + 2), z: MAP.minZ + (a.j + a.d / 2) * 8 + fz * (a.d * 4 + 2), floors: a.floors, front: a.front }; }));   // the kerb in front of the lot, where the sign stands
  const f = (k) => (files[k] = files[k] || {}, files[k][side] = join(out, `${k}-${side}.png`));
  // 1. the City panel
  await page.evaluate(() => window.game.ui.panels.toggle(true)); await page.click(side === 'after' ? '#tabs [data-tab="permits"]' : '#tabs [data-tab="economy"]'); await advance(page, 300);
  await shot(page, f('01-permits-tab'));
  // 2. the feed
  await page.click('#tabs [data-tab="feed"]'); await advance(page, 300); await shot(page, f('03-appeal-in-feed'));
  await page.evaluate(() => window.game.ui.panels.toggle(false));
  // 3. the lot, close up: the camera looks at it from its street side
  const yaw = [Math.PI, Math.PI / 2, 0, -Math.PI / 2][lot.front] || 0;
  await page.evaluate(([x, z, yaw]) => window.game.rig.set(x, z, 130, yaw, 1.05, true), [lot.x, lot.z, yaw]); await advance(page, 600);
  await shot(page, f('02-proposed-lot'));
  // 4. fast-track it (this branch only) and watch it go up from the same camera
  if (side === 'after') {
    files['04-fast-track'] = { before: files['02-proposed-lot'].after, after: join(out, '04-fast-track-after.png') };
    await page.evaluate(() => window.game.ui.panels.toggle(true)); await page.click('#tabs [data-tab="permits"]'); await page.click(`#drawerBody [data-a="pfast"][data-v="${lot.id}"]`); await page.evaluate(() => window.game.ui.panels.toggle(false));
    await page.evaluate(() => window.game.setSpeed(1)); await advance(page, 900); await shot(page, files['04-fast-track'].after);
  }
  await context.close();
}
await run('after'); await run('before'); await browser.close();
const LAB = { '01-permits-tab': ['City panel, no permits', 'A Permits tab with the review queue'], '02-proposed-lot': ['The tower is simply built', 'Held for review, with a Proposed sign'], '03-appeal-in-feed': ['Feed without permit news', 'Filings, an appeal and approvals in SF voice'], '04-fast-track': ['In review, Proposed sign', 'Fast-tracked: construction starts'] };
const lab = (t) => String(t).replace(/[:'\\,]/g, ' ');
for (const [k, [b, a]] of Object.entries(LAB)) {
  const p = join(out, `${k}-pair.png`), t = (s, x) => `drawtext=text='${lab(s)}':x=${x}:y=110:fontsize=26:fontcolor=white:box=1:boxcolor=0x000000AA:boxborderw=10`;
  spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', files[k].before, '-i', files[k].after, '-filter_complex', `[0]${t(`Before - ${b}`, 18)}[a];[1]${t(`After - ${a}`, 18)}[b];[a][b]hstack,scale=2400:-1`, p]);
  console.log(p);
}
console.log(JSON.stringify(lot));
