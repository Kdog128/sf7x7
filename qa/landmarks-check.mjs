// Phase 16 check in the real game: the Bay Area landmarks stay locked until their city opens, then build at their
// real sites in the right area; Mount Tam rises in the backdrop with its summit features once Marin opens; a World's
// Fair runs from the win to the opening, the pavilions and the tourism boom, to the Exposition Tower it leaves; and
// the fair survives a save round trip (version 5) while a version 4 save, from before the fair, still loads.
//
//   node qa/landmarks-check.mjs [--out qa/screenshots/phase-16]
import { launch, openPage, ready, setTime, advance, shot, saveConsole, problems, BASE } from './capture.mjs';
import { join } from 'node:path';

const a = process.argv.slice(2), out = a.includes('--out') ? a[a.indexOf('--out') + 1] : 'qa/screenshots/phase-16';
const results = [], check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };
const browser = await launch(), logs = [];
const { page, context } = await openPage(browser, { logs });
await page.goto(`${BASE}/?start=market&go=1`); await ready(page); await setTime(page, 15);
await page.evaluate(() => { window.game.city.cfg.tips = false; window.game.city.cfg.permits = false; document.getElementById('tip').hidden = true; });   // permit review has its own checks (Phase 5)
const BAY = { foxtheater: 'oak', tribune: 'oak', merritt: 'oak', sather: 'berk', greek: 'berk', houseboats: 'marin', immigration: 'marin', buildingone: 'sf' };

// 1. locked until the city opens
const locked = await page.evaluate(async () => { const P = await import('./js/place.js'), S = await import('./js/structures.js'); return ['foxtheater', 'sather', 'houseboats'].map((k) => P.lockWhy(S.CAT[k])); });
check('Oakland, Berkeley and Marin landmarks are locked until their city opens', locked[0] === 'Opens with Oakland' && locked[1] === 'Opens with Berkeley' && locked[2] === 'Opens with Marin', locked.join(' / '));
await page.click('#toolbar [data-tool="build"]'); await page.click('#options [data-act="buildCat"][data-v="landmark"]');
const chip = await page.evaluate(() => { const b = document.querySelector('#options [data-act="buildKey"][data-v="foxtheater"]'); return b && { disabled: b.disabled, title: b.title }; });
check('the Fox Theater chip in Build › Landmarks is disabled and says why', chip && chip.disabled && /Oakland/.test(chip.title), chip && chip.title);
const summitHidden = await page.evaluate(() => !window.game.summit.group.visible);
check('Mount Tam\'s summit features are hidden while Marin is closed', summitHidden);
await shot(page, join(out, 'check-locked.png'));

// 2. open the nearby cities: every landmark builds at its real site, in its own area
await page.evaluate(() => window.game.openAllAreas());
const built = await page.evaluate(async (BAY) => {
  const T = await import('./js/terrain.js'), S = await import('./js/structures.js'), g = window.game, outR = {};
  for (const k of Object.keys(BAY)) {
    const b = g.tools.siteBuild(k); if (!b) { outR[k] = null; continue; }
    const x = b.yaw ? b.cx : T.MAP.minX + (b.i + b.w / 2) * 8, z = b.yaw ? b.cz : T.MAP.minZ + (b.j + b.d / 2) * 8, [sx, sz] = T.ll(...S.CAT[k].site);
    outR[k] = { d: Math.round(Math.hypot(x - sx, z - sz)), area: T.AREAS[T.areaAt(x, z)].k };
  }
  return outR;
}, BAY);
const okAll = Object.entries(BAY).every(([k, ar]) => built[k] && built[k].d < 120 && built[k].area === ar);
check('all eight Bay Area landmarks build at their real sites, in the right area', okAll, Object.entries(built).map(([k, v]) => `${k} ${v ? `${v.d} m, ${v.area}` : 'failed'}`).join('; '));
const tam = await page.evaluate(async () => { const T = await import('./js/terrain.js'), [x, z] = T.ll(T.TAM.east[0], T.TAM.east[1]); return { h: Math.round(T.farY(x, z)), shown: window.game.summit.group.visible }; });
check('Mount Tam rises in the backdrop and its summit features show once Marin opens', tam.h > 500 && tam.shown, `East Peak ${tam.h} m`);
const bayAch = await page.evaluate(async () => { window.advanceDays(1); return !!(await import('./js/culture.js')).culture.ach.bayarea; });
check('building all eight earns the Bay Area tour achievement', bayAch);

// 3. the World's Fair: a win, the grounds at the 1915 site, the opening, the boom, the tower it leaves
const fair = await page.evaluate(async () => {
  const g = window.game, C = await import('./js/culture.js'), P = await import('./js/place.js'), T = await import('./js/terrain.js'), W = await import('./js/world.js'), sim = (await import('./js/sim.js')).sim;
  const e = C.culture.expo, locked = P.lockWhy((await import('./js/structures.js')).CAT.expo);
  e.stage = 1; e.day = sim.day; const rnd = Math.random; Math.random = () => 0; g.expo.day(); Math.random = rnd;
  const won = e.stage === 2, opens = e.day, [x, z] = T.ll(-122.4420, 37.8010);
  const b = P.place(g, 'expo', W.toI(x) - 15, W.toJ(z) - 12, 30, 24, 2, { free: true });
  return { locked, won, opens, grounds: !!b, gx: x, gz: z, day: sim.day };
});
check('the fairgrounds stay locked until the bid is won, then build', /World's Fair bid/.test(fair.locked) && fair.won && fair.grounds, fair.locked);
check('the fair opens in a spring at least two years after the vote', fair.opens - fair.day >= 8 && (fair.opens - 1) % 4 === 1, `${fair.opens - fair.day} days`);
await page.evaluate(([x, z]) => window.game.rig.set(x, z, 420, 0.5, 0.42, true), [fair.gx, fair.gz]); await advance(page, 3500); await shot(page, join(out, 'check-fair-building.png'));
const tour0 = await page.evaluate(() => window.game.city.tourism);
const opened = await page.evaluate(async (opens) => { const sim = (await import('./js/sim.js')).sim, C = await import('./js/culture.js'); window.advanceDays(Math.max(0, opens - sim.day)); return { stage: C.culture.expo.stage, live: C.culture.live.some((q) => q.k === 'expo'), year: C.culture.expo.year }; }, fair.opens);
await advance(page, 1200); await page.evaluate(() => window.advanceDays(1)); await advance(page, 600);
const tour1 = await page.evaluate(() => window.game.city.tourism);
check('opening day puts up the pavilions and starts the fair', opened.stage === 4 && opened.live, `stage ${opened.stage}, ${opened.year}`);
check('the fair brings a tourism boom', tour1 > tour0 * 2, `${tour0.toFixed(1)} → ${tour1.toFixed(1)}`);
await setTime(page, 14); await advance(page, 400); await shot(page, join(out, 'check-fair-open.png'));
const saved = await page.evaluate(async () => { const S = await import('./js/save.js'), C = await import('./js/culture.js'), g = window.game, d = S.serialize(g), st = C.culture.expo.stage; S.deserialize(g, JSON.parse(JSON.stringify(d))); const back = C.culture.expo.stage; const old = JSON.parse(JSON.stringify(d)); old.v = 4; delete old.culture.expo; S.deserialize(g, old); const oldStage = C.culture.expo.stage; S.deserialize(g, JSON.parse(JSON.stringify(d))); return { v: d.v, st, back, oldStage }; });
check('save version is 5 and the fair survives a round trip', saved.v === 5 && saved.back === saved.st, `stage ${saved.back}`);
check('a version 4 save without a fair loads with no fair', saved.oldStage === 0);
const after = await page.evaluate(async () => { const C = await import('./js/culture.js'), g = window.game; window.advanceDays(4); const b = [...g.buildings.values()]; return { stage: C.culture.expo.stage, grounds: b.some((q) => q.sp === 'expo'), tower: b.some((q) => q.sp === 'expotower'), ach: !!C.culture.ach.fair }; });
check('when the fair closes the pavilions come down and the Exposition Tower stays', after.stage === 5 && !after.grounds && after.tower, `stage ${after.stage}`);
check('hosting it earns the World\'s Fair achievement', after.ach);
await advance(page, 1200); await shot(page, join(out, 'check-fair-after.png'));

await context.close(); await browser.close();
saveConsole(out, logs, 'landmarks-check');
const bad = problems(logs); check('no console errors or warnings', !bad.length, bad.slice(0, 3).join(' / '));
const failed = results.filter((r) => !r.ok).length; console.log(`${results.length - failed} of ${results.length} passed`); process.exitCode = failed ? 1 : 0;
