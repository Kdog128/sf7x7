// Phase 11: row placement by mouse drag with the Build tool (seven police stations along a new street), then one undo.
//   node qa/row-drag-check.mjs   (against http://localhost:3000)
import { launch, openPage, ready, setTime, advance, problems } from './capture.mjs';
const b = await launch(), { page, context, logs } = await openPage(b, { seed: 7 });
await page.goto('http://localhost:3000/?start=market&go=1&permits=off'); await ready(page);
await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); });
await setTime(page, 13, 'real');
const O = await page.evaluate(async () => { const W = await import('/js/world.js'), g = window.game, t = g.rig.target;
  const free = (x, z) => { const i = W.toI(x), j = W.toJ(z); if (!W.inGrid(i, j)) return false; const q = j * W.GX + i; return W.land[q] && !W.road[q] && !W.bid[q]; };
  for (let r = 700; r < 4000; r += 100) for (let a = 0; a < 24; a++) { const x = t.x + Math.cos(a * 0.2618) * r, z = t.z + Math.sin(a * 0.2618) * r; let ok = true; for (let dx = -200; dx <= 200 && ok; dx += 16) for (let dz = -100; dz <= 100 && ok; dz += 16) if (!free(x + dx, z + dz)) ok = false; if (ok) { g.roads.add('street', [x - 180, z, x + 180, z]); g.rig.set(x, z - 40, 420, 0, 1.553, true); return { x, z }; } } return null; });
await advance(page, 400);
await page.click('.toolbar [data-tool="build"]'); await page.click('#options [data-act="buildCat"][data-v="service"]'); await page.click('#options [data-act="buildKey"][data-v="police"]');
const s = (x, z) => page.evaluate(([x, z]) => window.game.worldToScreen(x, z), [x, z]);
const n0 = await page.evaluate(async () => (await import('/js/world.js')).stats.count);
const a = await s(O.x - 120, O.z - 30), c = await s(O.x + 120, O.z - 30);
await page.mouse.move(a[0], a[1]); await advance(page, 100); await page.mouse.down(); for (let k = 1; k <= 10; k++) { await page.mouse.move(a[0] + ((c[0] - a[0]) * k) / 10, a[1]); await advance(page, 40); } await page.mouse.up(); await advance(page, 300);
const n1 = await page.evaluate(async () => (await import('/js/world.js')).stats.count);
await page.click('.toolbar [data-tool="inspect"]'); await advance(page, 1500); await page.screenshot({ path: 'qa/screenshots/phase-11/frames/after-row-drag.png' });
await page.keyboard.press('Control+z'); await advance(page, 200); const n2 = await page.evaluate(async () => (await import('/js/world.js')).stats.count);
console.log(JSON.stringify({ placed: n1 - n0, afterUndo: n2 - n0, toasts: await page.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.textContent)), problems: problems(logs) }));
await context.close(); await b.close();
