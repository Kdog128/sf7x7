// Fast-forward a starter city and record how it grows. Screenshots at chosen years, a yearly time series.
//   node qa/fastforward.mjs --city market --money budget --years 0,5,10,20 --out qa/screenshots/phase-0 --start 142
//        [--pattern grid|downtown|sprawl|transit] [--fx 0] [--perf 1] [--json file]
// --pattern lays and zones a block grid at year 0 (see patterns.mjs); without it the starter city is left alone.
// Prints a JSON summary; --json <file> writes it as well.
import { launch, openPage, startCity, setTime, setView, camera, advance, shot, saveConsole, compress, state } from './capture.mjs';
import { writeFileSync } from 'node:fs';
import { applyPattern } from './patterns.mjs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/ff', city = o.city || 'market', years = (o.years || '0,5,10,20').split(',').map(Number);
let n = +(o.start || 1);

// One reading of everything the reports need. Draw calls come from a real render of the current view.
export const reading = (page) => page.evaluate(() => {
  const s = JSON.parse(window.render_game_to_text()), r = window.game.renderer.info;
  return { year: s.year, day: s.day, pop: s.pop, tier: s.tier, jobs: s.jobs, buildings: s.buildings, treasury: s.city.treasury, income: s.city.income, expense: s.city.expense, sat: s.city.sat, landValue: s.city.landValue, wave: s.tech.wave, phase: s.tech.phase, draws: r.render.calls, tris: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures };
});

export async function run({ page, logs }) {
  await startCity(page, { city, money: o.money || 'budget', fx: o.fx !== '0', perf: o.perf, map: o.map });
  const home = await camera(page), rows = [], series = [], shots = [], tag0 = o.pattern ? `-${o.pattern}` : '';
  const pattern = o.pattern ? await applyPattern(page, o.pattern) : null;
  const y0 = (await state(page)).year;
  for (const y of years) {
    const target = y0 + y;
    while ((await state(page)).year < target) {           // one year at a time, keeping a treasury series
      await page.evaluate(() => window.advanceDays(4));
      series.push(await page.evaluate(() => { const s = JSON.parse(window.render_game_to_text()), b = window.game.city.breakdown || {}, r = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, Math.round(v)])); return { year: s.year, pop: s.pop, jobs: s.jobs, treasury: s.city.treasury, income: s.city.income, expense: s.city.expense, sat: s.city.sat, wave: s.tech.phase, inc: r(b.inc), exp: r(b.exp) }; }));
    }
    await setTime(page, 13, 'real');
    for (const [view, tag] of [['angled', 'angled'], ['far', 'far']]) {
      if (view === 'far') await page.evaluate(([h, a]) => { const x = a ? (h.x + a[0]) / 2 : h.x, z = a ? (h.z + a[1]) / 2 : h.z, d = Math.max(h.dist * 2.6, a ? Math.hypot(a[0] - h.x, a[1] - h.z) * 2.1 : 0); window.game.rig.set(x, z, d, h.yaw, 0.75, true); }, [home, pattern && pattern.at]);
      else await setView(page, 'angled', home);
      await advance(page, 700);
      const file = join(out, `${String(n++).padStart(2, '0')}-ff-${city}${tag0}-year-${String(y).padStart(2, '0')}-${tag}.png`);
      await shot(page, file); shots.push(file); process.stdout.write(`${file}\n`);
    }
    await setView(page, 'angled', home); await advance(page, 300);
    rows.push({ y, ...(await reading(page)) });
  }
  return { city, pattern: o.pattern || null, applied: pattern, rows, series, shots };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const browser = await launch(), logs = [];
  const { page } = await openPage(browser, { viewport: 'desktop', logs });
  logs.push(`---- fast-forward ${city} ${o.money || 'budget'} years ${years.join(',')}`);
  const t0 = Date.now(), res = await run({ page, logs });
  res.seconds = Math.round((Date.now() - t0) / 1000);
  await browser.close();
  saveConsole(out, logs, `fastforward.mjs ${process.argv.slice(2).join(' ')}`); compress(out);
  if (o.json) writeFileSync(o.json, JSON.stringify(res, null, 1));
  console.log(JSON.stringify(res.rows, null, 1));
}
