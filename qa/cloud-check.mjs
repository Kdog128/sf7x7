// Cloud paths, run after the Supabase project came back: the cloud example on the start screen,
// "Load a saved city" and the menu's save list. A fresh browser context has no sync cookie, so the
// list is read for a brand-new code and nothing is written.
//   node qa/cloud-check.mjs --out qa/screenshots/phase-0 --start 158
import { launch, openPage, url, ready, advance, shot, saveConsole, compress } from './capture.mjs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/cloud';
let n = +(o.start || 1);
const browser = await launch(), logs = [], captions = [];
const snap = async (page, name, caption) => { await advance(page, 300); await page.waitForTimeout(350); const f = join(out, `${String(n++).padStart(2, '0')}-${name}.png`); await shot(page, f); captions.push([f, caption]); process.stdout.write(`${f}\n`); };
const wait = (page, fn, ms = 60000) => page.waitForFunction(fn, null, { timeout: ms, polling: 250 });

{ // "Load a saved city" and the menu list for a fresh sync code
  const { page, context } = await openPage(browser, { logs }); logs.push('---- load a saved city, fresh sync code');
  await page.goto(url()); await ready(page);
  await page.click('#startCloud'); await wait(page, () => !/Loading/.test(document.getElementById('titleCloud').textContent));
  await snap(page, 'cloud-restored-load-saved', '"Load a saved city" after the project came back: an empty list for a fresh sync code, no error.');
  await page.goto(url({ start: 'market', go: '1' })); await ready(page);
  await page.evaluate(() => { window.game.city.cfg.tips = false; document.getElementById('tip').hidden = true; });
  await page.click('#menuBtn'); await wait(page, () => !/Loading saves/.test(document.getElementById('cloudList').textContent));
  await snap(page, 'cloud-restored-menu', 'Menu after the project came back: "No cloud saves yet" for a fresh sync code, no error.');
  await context.close();
}
{ // the cloud example: Kdog's Project, about 676K residents
  const { page, context } = await openPage(browser, { logs }); logs.push('---- example city from the cloud');
  await page.goto(url()); await ready(page);
  await page.click('#startDemo'); const t0 = Date.now();
  await page.click('[data-ex="kdog"]');
  await wait(page, () => window.game.mode === 'play' || !document.getElementById('titleErr').hidden, 180000);
  const s = await page.evaluate(() => { const s = JSON.parse(window.render_game_to_text()); return { mode: s.mode, map: s.map, pop: s.pop, year: s.year, buildings: s.buildings, roads: s.roadSegments, err: document.getElementById('titleErr').textContent }; });
  logs.push(`example loaded in ${Date.now() - t0} ms: ${JSON.stringify(s)}`);
  await page.evaluate(() => { window.game.city.cfg.tips = false; document.getElementById('tip').hidden = true; const g = window.game; g.cycle = false; g.fixedHour = 13; g.setWeather('clear'); });
  await advance(page, 1500);
  const info = await page.evaluate(() => ({ draws: window.game.renderer.info.render.calls, tris: window.game.renderer.info.render.triangles }));
  logs.push(`example opening view: ${JSON.stringify(info)}`);
  await snap(page, 'cloud-restored-example', `"Kdog's Project" loaded from the cloud: ${s.pop.toLocaleString('en-US')} residents in ${s.year}, ${s.buildings.toLocaleString('en-US')} buildings; ${info.draws} draw calls in the saved camera view.`);
  await context.close();
}
await browser.close();
saveConsole(out, logs, `cloud-check.mjs ${process.argv.slice(2).join(' ')}`); compress(out);
console.log(JSON.stringify(captions));
