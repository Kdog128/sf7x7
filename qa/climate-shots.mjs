// Phase 6 evidence: the Microclimate overlay, the same Sunset street at 8am, 1pm and 6pm, the Sunset and the Mission
// at the same moment, and a before/after of the 6pm fog bank. Weather is automatic (so the marine layer runs) with no
// random fog or rain: the game is paused, so no weather roll happens.
//   node qa/climate-shots.mjs [--before http://localhost:3001] [--after http://localhost:3000] [--out qa/screenshots/phase-6]
import { launch, openPage, ready, advance, shot } from './capture.mjs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/phase-6', B = { before: o.before || 'http://localhost:3001', after: o.after || 'http://localhost:3000' };
const browser = await launch();
async function open(base, start) {
  const { page, context } = await openPage(browser, { seed: 7 });
  await page.goto(`${base}/?start=${start}&go=1`); await ready(page);
  await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); g.cycle = false; });
  return { page, context };
}
// summer (day 3): the marine layer is strongest
const at = (page, hour) => page.evaluate((h) => { const g = window.game, w = g.city.wx; g.sim.day = 3; g.fixedHour = h; g.city.cfg.wxAuto = true; g.city.cfg.fog = true; w.manual = 0; w.fog = w.tFog = 0; w.rain = w.tRain = 0; }, hour);
const cam = (page, lon, lat, dist, yaw, pitch) => page.evaluate(([lon, lat, d, y, p]) => { const g = window.game, [x, z] = g.ll(lon, lat); g.rig.set(x, z, d, y, p, true); }, [lon, lat, dist, yaw, pitch]);
const lab = (t) => String(t).replace(/[:'\\,]/g, ' '), text = (s, x = 18) => `drawtext=text='${lab(s)}':x=${x}:y=110:fontsize=26:fontcolor=white:box=1:boxcolor=0x000000AA:boxborderw=10`;
const stack = (files, labels, file, w = 2400) => { const n = files.length, inputs = files.flatMap((f) => ['-i', f]), parts = files.map((_, k) => `[${k}]${text(labels[k])}[v${k}]`).join(';'); spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', `${parts};${files.map((_, k) => `[v${k}]`).join('')}hstack=inputs=${n},scale=${w}:-1`, file]); return file; };
const made = [];

// 1. the overlay, region-wide (after) next to the overlay list without it (before)
for (const side of ['before', 'after']) {
  const { page, context } = await open(B[side], 'sunset'); await at(page, 13);
  await cam(page, -122.445, 37.762, 9500, 0, 1.25); await page.click('#ovBtn');
  if (side === 'after') await page.click('#ovList [data-v="fog"]');
  await advance(page, 1800); await shot(page, join(out, `01-overlay-${side}.png`)); await context.close();
}
made.push(stack([join(out, '01-overlay-before.png'), join(out, '01-overlay-after.png')], ['Before - no microclimate overlay', 'After - Microclimate overlay - the Sunset foggy and the Mission sunny'], join(out, '01-overlay-pair.png')));

// 2. one Sunset street at 8am, 1pm and 6pm (after), and 6pm before/after
const street = [-122.488, 37.757, 1100, -Math.PI / 2 + 0.25, 0.3];   // looking east up the avenues from near Ocean Beach
{ const { page, context } = await open(B.after, 'sunset');
  for (const [h, tag] of [[8, '08am'], [13, '1pm'], [18, '6pm']]) { await at(page, h); await cam(page, ...street); await advance(page, 900); await shot(page, join(out, `02-sunset-${tag}.png`)); }
  // 3. the Sunset and the Mission at the same moment (6pm), same height and angle
  await at(page, 18); await cam(page, -122.49, 37.758, 900, -Math.PI / 2 + 0.25, 0.42); await advance(page, 900); await shot(page, join(out, '03-sunset-6pm.png'));
  await context.close(); }
{ const { page, context } = await open(B.after, 'mission'); await at(page, 18); await cam(page, -122.419, 37.759, 900, -Math.PI / 2 + 0.25, 0.42); await advance(page, 900); await shot(page, join(out, '03-mission-6pm.png')); await context.close(); }
{ const { page, context } = await open(B.before, 'sunset'); await at(page, 18); await cam(page, ...street); await advance(page, 900); await shot(page, join(out, '02-sunset-6pm-before.png')); await context.close(); }
await browser.close();
made.push(stack([join(out, '02-sunset-08am.png'), join(out, '02-sunset-1pm.png'), join(out, '02-sunset-6pm.png')], ['8am - the bank is burning off', '1pm - clear inland', '6pm - Karl rolls back in from the ocean'], join(out, '02-sunset-day.png'), 2880));
made.push(stack([join(out, '02-sunset-6pm-before.png'), join(out, '02-sunset-6pm.png')], ['Before - 6pm in the Sunset - no fog unless the weather says so', 'After - 6pm - the marine layer follows the microclimate'], join(out, '02-sunset-6pm-pair.png')));
made.push(stack([join(out, '03-sunset-6pm.png'), join(out, '03-mission-6pm.png')], ['Outer Sunset 6pm - in the fog', 'The Mission 6pm - still sunny'], join(out, '03-sunset-vs-mission.png')));
console.log(made.join('\n'));
