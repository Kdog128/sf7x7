// Plays the Olympic Games end to end in the browser on the "Kdog's Project" cloud city (the only starter big enough to
// bid): the checklist, the bid (Events tab button), the vote, building the Olympic park with the Build tool, the
// Games themselves and the aftermath. Real clicks where the game has a control; advanceDays for the waiting.
//   node qa/play-olympics.mjs [--out qa/screenshots/phase-4/olympics]
import { launch, openPage, url, ready, setTime, advance, shot, saveConsole, problems } from './capture.mjs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/olympics';
const browser = await launch(), logs = [], { page } = await openPage(browser, { logs, seed: +(o.seed || 7) });
const steps = []; let n = 1;
const log = (what, data = {}) => { steps.push({ what, ...data }); process.stdout.write(`${what} ${JSON.stringify(data)}\n`); };
const snap = async (name) => { await advance(page, 300); return shot(page, join(out, `${String(n++).padStart(2, '0')}-${name}.png`)); };
const oly = () => page.evaluate(async () => { const C = await import('/js/culture.js'), s = JSON.parse(window.render_game_to_text()); return { stage: C.culture.oly.stage, day: C.culture.oly.day, voteDay: C.culture.oly.day, tries: C.culture.oly.tries, score: +C.culture.oly.score.toFixed(2), checks: C.olyChecks().map(([k, v]) => `${v ? 'ok' : 'NO'} ${k}`), year: s.year, season: s.season, sat: s.city.sat, tourism: s.city.tourism, treasury: s.city.treasury, ach: Object.keys(C.culture.ach).includes('games'), live: s.culture.live }; });
const events = async () => { await page.evaluate(() => { if (document.getElementById('drawer').hidden) window.game.ui.panels.toggle(true); }); await page.click('#tabs [data-tab="events"]'); };

await page.goto(url({ example: 'kdog' })); await ready(page);
await page.waitForFunction(() => window.game.mode === 'play', null, { timeout: 180000 });
await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); window.__toasts = []; const t = g.ui.toast; g.ui.toast = (m, k) => { window.__toasts.push(m); return t(m, k); }; });
await setTime(page, 13, 'real');
let s = await oly(); log('loaded', s);
await events(); await snap('events-checklist');

// the bid, and a new bid after a lost vote (up to 4 tries)
for (let tries = 0; tries < 4 && s.stage !== 2; tries++) {
  await events();
  const bid = await page.$('#drawerBody [data-a="bid"]'); if (!bid) { log('no bid button', s); break; }
  await bid.click(); s = await oly(); log('bid filed', { stage: s.stage, voteDay: s.day, treasury: s.treasury, toasts: await page.evaluate(() => window.__toasts.splice(0)) });
  if (s.stage !== 1) break;
  await page.evaluate((d) => { while (window.game.sim.day < d) window.advanceDays(1); }, s.day);
  s = await oly(); log(s.stage === 2 ? 'vote won' : 'vote lost', { stage: s.stage, score: s.score, gamesDay: s.day, year: s.year });
}
if (s.stage !== 2) { log('never won the vote; stopping'); await finish(false); }
await events(); await snap('vote-won');

// build the Olympic park with the Build tool: find a free lot, fly there, Shift-click (place freely) on its centre
const spot = await page.evaluate(async () => {
  const P = await import('/js/place.js'), W = await import('/js/world.js'), S = await import('/js/structures.js'), g = window.game, c = S.CAT.olympic, t = g.rig.gTarget;
  for (let r = 0; r < 9000; r += 120) for (let a = 0; a < 32; a++) {
    const x = t.x + Math.cos((a * Math.PI) / 16) * r, z = t.z + Math.sin((a * Math.PI) / 16) * r, i = W.toI(x) - (c.w >> 1), j = W.toJ(z) - (c.d >> 1);
    if (!P.checkPlace('olympic', i, j, c.w, c.d)) return { x, z, i, j };
  }
  return null;
});
log('free lot for the park', spot);
await page.evaluate((p) => window.game.rig.set(p.x, p.z, 1400, window.game.rig.gYaw, 1.2, true), spot); await advance(page, 400);
await page.evaluate(() => window.game.ui.panels.toggle(false));
await page.click('.toolbar [data-tool="build"]'); await page.click('#options [data-act="buildCat"][data-v="sport"]'); await page.click('#options [data-act="buildKey"][data-v="olympic"]');
const at = await page.evaluate((p) => window.game.worldToScreen(p.x, p.z), spot);
await page.keyboard.down('Shift'); await page.mouse.move(at[0], at[1]); await advance(page, 200); await page.mouse.click(at[0], at[1]); await page.keyboard.up('Shift');
const park = await page.evaluate(async () => { const W = await import('/js/world.js'); const b = [...W.buildings.values()].find((q) => q.sp === 'olympic'); return b ? { id: b.id, i: b.i, j: b.j } : null; });
log('olympic park built', { park });
await page.click('.toolbar [data-tool="inspect"]'); await snap('olympic-park');

// wait for the Games, then watch them
const gamesDay = s.day;
await page.evaluate((d) => { while (window.game.sim.day < d) window.advanceDays(1); window.advanceTime(200); }, gamesDay);
await page.evaluate(() => { const g = window.game; g.setSpeed(4); let k = 0; while (!g.culture.live.some((e) => e.kind === 'games' && e.on) && k++ < 600) window.advanceTime(250); window.advanceTime(1500); g.setSpeed(0); });   // a paused game does not advance with advanceTime
s = await oly(); log('games day', { stage: s.stage, live: s.live, sat: s.sat, tourism: s.tourism, treasury: s.treasury, achievement: s.ach });
await setTime(page, 21, 'neon'); await snap('games-on');
await events(); await snap('games-events-tab');

// aftermath: the Games end, the boost fades, no second bid
await page.evaluate(() => window.advanceDays(3));
const after = await page.evaluate(async () => { const C = await import('/js/culture.js'), s = JSON.parse(window.render_game_to_text()); const before = C.culture.oly.tries; const again = C.startBid(); return { stage: C.culture.oly.stage, live: s.culture.live, hostCityAward: !!C.culture.ach.games, boost: +(window.game.city.boost || 0).toFixed(3), sat: s.city.sat, tourism: s.city.tourism, rebidAllowed: again, tries: before, olyParkStillBuildable: C.olyUnlocked() }; });
log('aftermath', after);
await events(); await snap('aftermath-events-tab');
await finish(true);

async function finish(ok) {
  await browser.close();
  saveConsole(out, logs, `play-olympics.mjs ${process.argv.slice(2).join(' ')}`);
  console.log(JSON.stringify({ ok, problems: problems(logs) }));
  process.exit(ok ? 0 : 1);
}
