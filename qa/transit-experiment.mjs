// Phase 15 experiment: the same city for 10 game years three ways. With no transit; with BART plus two Muni Metro
// lines; and with that network plus the "Upzone near transit" policy. Records population, commute, satisfaction and
// transit riders every year, and screenshots each city at year 10 from the same camera.
//
//   node qa/transit-experiment.mjs [--out qa/screenshots/phase-15] [--years 10]
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, problems } from './capture.mjs';
import { applyPattern } from './patterns.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const a = process.argv.slice(2), out = a.includes('--out') ? a[a.indexOf('--out') + 1] : 'qa/screenshots/phase-15', years = a.includes('--years') ? +a[a.indexOf('--years') + 1] : 10;
mkdirSync(out, { recursive: true });
const VARIANTS = ['none', 'transit', 'transit+upzone'], results = {}, logs = [], browser = await launch();
for (const v of VARIANTS) {
  const { page, context } = await openPage(browser, { logs, seed: 7 });
  logs.push(`---- ${v}`);
  await startCity(page, { city: 'market', money: 'budget', extra: { areas: 'open' } }); await setTime(page, 13);   // Budget mode, like the Phase 0 runs that found the stall
  const grid = await applyPattern(page, 'grid');
  const setup = await page.evaluate(({ v }) => {
    const g = window.game; g.city.lines = []; g.life.rebuildTransit();
    if (v !== 'none') {
      g.transit.addPreset('bart');
      // two Muni Metro lines: one under Market Street, one across the new district, stops snapped to the street
      const snap = (lon, lat) => { const [x, z] = g.ll(lon, lat), s = g.roads.nearestSeg(x, z, 120); return s ? [Math.round(s.x), Math.round(s.z)] : null; };
      const line = (name, color, pts) => { const stops = pts.map((p) => snap(...p)).filter(Boolean).flat(); g.city.lines.push({ id: g.city.nextLine++, type: 'metro', name, color, stops }); };
      line('K Market', '#b8862c', [[-122.3960, 37.7935], [-122.4030, 37.7890], [-122.4105, 37.7835], [-122.4180, 37.7790], [-122.4250, 37.7715], [-122.4320, 37.7650]]);
      line('N Crosstown', '#5f9c4a', [[-122.4440, 37.7720], [-122.4370, 37.7720], [-122.4300, 37.7720], [-122.4230, 37.7720], [-122.4160, 37.7720], [-122.4100, 37.7745]]);
      g.life.rebuildTransit(); g.transit.simulate();
    }
    if (v === 'transit+upzone') g.city.policies.transitUpzone = true;
    g.undo.clear(); return g.city.lines.map((l) => `${l.name}: ${l.stops.length / 2} stops`);
  }, { v });
  const series = [];
  const read = () => page.evaluate(() => { const g = window.game, c = g.city; return { year: JSON.parse(window.render_game_to_text()).year, pop: g.stats.pop, jobs: g.stats.jobsC + g.stats.jobsO + g.stats.jobsI, commute: +(c.commute || 0).toFixed(1), sat: Math.round(c.sat * 100), riders: c.transitRiders || 0, share: Math.round((c.transitShare || 0) * 100), lv: Math.round(c.lvAvg * 100) }; });
  series.push(await read());
  for (let y = 1; y <= years; y++) { await page.evaluate(() => window.advanceDays(4)); series.push(await read()); }
  await page.evaluate(([x, z]) => { const g = window.game; g.rig.set(x, z, 2600, 0.62, 0.8, true); g.overlay = 'none'; }, grid.at); await setTime(page, 13); await advance(page, 900);
  await shot(page, join(out, `year${years}-${v.replace('+', '-')}.png`));
  results[v] = { setup, series };
  console.log(v, JSON.stringify(series[series.length - 1]));
  await context.close();
}
await browser.close();
writeFileSync(join(out, 'experiment.json'), JSON.stringify(results, null, 1));
saveConsole(out, logs, 'transit-experiment');
const last = (v) => results[v].series[results[v].series.length - 1];
console.log('\n| After ' + years + ' years | ' + VARIANTS.join(' | ') + ' |\n|---|' + VARIANTS.map(() => '---|').join(''));
for (const [k, n] of [['pop', 'Population'], ['jobs', 'Jobs'], ['commute', 'Average commute (min)'], ['sat', 'Satisfaction %'], ['riders', 'Transit riders a day'], ['share', 'Homes near a stop %'], ['lv', 'Land value %']]) console.log(`| ${n} | ${VARIANTS.map((v) => last(v)[k].toLocaleString('en-US')).join(' | ')} |`);
const bad = problems(logs); if (bad.length) { console.error(bad.slice(0, 5).join('\n')); process.exitCode = 1; }
