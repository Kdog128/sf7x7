// Before/after for a Proposed lot and a fast-tracked build, in a controlled scene: an arena placed with the Build tool
// on open land beside the Market Street starter. Before (previous phase): it is simply built. After (this branch): the
// lot is held for review with a Proposed sign; fast-tracking it from the Permits tab starts construction.
//   node qa/permits-lot-pairs.mjs [--before http://localhost:3001] [--after http://localhost:3000] [--out qa/screenshots/phase-5]
import { launch, openPage, ready, setTime, advance, shot } from './capture.mjs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/phase-5', B = { before: o.before || 'http://localhost:3001', after: o.after || 'http://localhost:3000' }, f = {};
const browser = await launch();
for (const side of ['before', 'after']) {
  const { page, context } = await openPage(browser, { seed: 7 });
  await page.goto(`${B[side]}/?start=market&go=1`); await ready(page);
  await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); });
  await setTime(page, 13, 'real');
  const spot = await page.evaluate(async () => { const P = await import('/js/place.js'), W = await import('/js/world.js'), g = window.game, t = g.rig.gTarget;
    for (let r = 300; r < 1400; r += 40) for (let a = 0; a < 24; a++) { const x = t.x + Math.cos(a * 0.2618) * r, z = t.z + Math.sin(a * 0.2618) * r; if (!P.checkPlace('arena', W.toI(x) - 8, W.toJ(z) - 8, 16, 16)) return [x, z]; } return null; });
  await page.evaluate((p) => window.game.rig.set(p[0], p[1] + 40, 330, 0.5, 0.62, true), spot); await advance(page, 400);
  await page.click('.toolbar [data-tool="build"]'); await page.click('#options [data-act="buildCat"][data-v="sport"]'); await page.click('#options [data-act="buildKey"][data-v="arena"]');
  const s = await page.evaluate((p) => window.game.worldToScreen(p[0], p[1]), spot);
  await page.keyboard.down('Shift'); await page.mouse.move(s[0], s[1]); await advance(page, 100); await page.mouse.click(s[0], s[1]); await page.keyboard.up('Shift');
  await page.click('.toolbar [data-tool="inspect"]'); await page.mouse.move(5, 400);
  await page.evaluate(() => window.game.setSpeed(1)); await advance(page, 4000);   // let a direct build finish rising
  await shot(page, (f.lot = f.lot || {})[side] = join(out, `02-proposed-lot-${side}.png`));
  if (side === 'after') {
    f.fast = { before: f.lot.after };
    await page.evaluate(() => window.game.ui.panels.toggle(true)); await page.click('#tabs [data-tab="permits"]');
    const id = await page.evaluate(async () => (await import('/js/permits.js')).permits.queue.at(-1).id);
    await page.click(`#drawerBody [data-a="pfast"][data-v="${id}"]`); await page.evaluate(() => window.game.ui.panels.toggle(false));
    await advance(page, 900); await shot(page, f.fast.after = join(out, '04-fast-track-after.png'));
  }
  await context.close();
}
await browser.close();
const lab = (t) => String(t).replace(/[:'\\,]/g, ' '), t = (s) => `drawtext=text='${lab(s)}':x=18:y=110:fontsize=26:fontcolor=white:box=1:boxcolor=0x000000AA:boxborderw=10`;
for (const [k, file, b, a] of [['lot', '02-proposed-lot-pair.png', 'An arena placed on the map is simply built', 'The lot is held for review with a Proposed sign'], ['fast', '04-fast-track-pair.png', 'In review - Proposed sign', 'Fast-tracked from the Permits tab - construction starts']]) {
  spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', f[k].before, '-i', f[k].after, '-filter_complex', `[0]${t(`Before - ${b}`)}[x];[1]${t(`After - ${a}`)}[y];[x][y]hstack,scale=2400:-1`, join(out, file)]);
  console.log(join(out, file));
}
