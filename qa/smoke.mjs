// Smoke test in a real browser: each starter city boots, then with real mouse input draws one street on free
// land, zones beside it with a rectangle drag and bulldozes one building. Fails (exit 1) if any step has no effect
// or the console shows an error, warning, page error or failed request.
//   node qa/smoke.mjs [--cities market,mission,sunset,northbeach] [--out qa/screenshots/smoke]
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, problems, CITIES } from './capture.mjs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/smoke', cities = (o.cities || CITIES.join(',')).split(',');
const browser = await launch(), allLogs = [], results = [];

const count = (page) => page.evaluate(async () => { const W = await import('/js/world.js'); let z = 0; for (let k = 0; k < W.zone.length; k++) if (W.zone[k]) z++; return { roads: window.game.roads.segs.size, zoned: z, buildings: W.stats.count }; });
// a free 160 m east-west stretch of dry land near the view centre, on screen, with room on its north side
const freeStretch = (page) => page.evaluate(async () => {
  const W = await import('/js/world.js'), g = window.game, t = g.rig.target;
  const free = (x, z) => { const i = W.toI(x), j = W.toJ(z); if (!W.inGrid(i, j)) return false; const q = j * W.GX + i; return W.land[q] && !W.road[q] && !W.bid[q]; };
  for (let r = 150; r < 900; r += 30) for (let a = 0; a < 24; a++) {
    const x = t.x + Math.cos((a * Math.PI) / 12) * r, z = t.z + Math.sin((a * Math.PI) / 12) * r; let ok = true;
    for (let dx = -100; dx <= 100 && ok; dx += 8) for (let dz = -60; dz <= 30 && ok; dz += 8) if (!free(x + dx, z + dz)) ok = false;
    const A = g.worldToScreen(x - 80, z), B = g.worldToScreen(x + 80, z), C = g.worldToScreen(x - 70, z - 40), D = g.worldToScreen(x + 70, z - 12);
    const on = (p) => p[2] && p[0] > 40 && p[0] < innerWidth - 40 && p[1] > 140 && p[1] < innerHeight - 200;
    if (ok && [A, B, C, D].every(on)) return { x, z, A, B, C, D };
  }
  return null;
});
const tallest = (page) => page.evaluate(async () => {
  const W = await import('/js/world.js'), g = window.game; let best = null;
  for (const b of W.buildings.values()) { if (b.sp || b.locked) continue; const x = W.cellX(b.i) + b.w * 4, z = W.cellZ(b.j) + b.d * 4, s = g.worldToScreen(x, z, b.baseY + b.height * 0.6); if (s[2] && s[0] > 60 && s[0] < innerWidth - 60 && s[1] > 150 && s[1] < innerHeight - 220 && (!best || b.height > best.h)) best = { x: s[0], y: s[1], h: b.height, id: b.id }; }
  return best;
});

let n = 1;
for (const c of cities) {
  const logs = [], { page, context } = await openPage(browser, { logs });
  const r = { city: c, steps: {} };
  try {
    await startCity(page, { city: c }); await setTime(page, 13, 'real');
    await page.evaluate(() => { const g = window.game; g.setSpeed(0); g.rig.set(g.rig.gTarget.x, g.rig.gTarget.z, Math.min(g.rig.gDist, 1100), g.rig.gYaw, 0.8, true); });
    await advance(page, 600);
    const c0 = await count(page), s = await freeStretch(page); if (!s) throw new Error('no free land on screen');
    // road: straight mode, click start and end, Esc ends the chain
    await page.click('.toolbar [data-tool="road"]');
    await page.mouse.click(s.A[0], s.A[1]); await advance(page, 100); await page.mouse.click(s.B[0], s.B[1]); await advance(page, 100); await page.keyboard.press('Escape');
    const c1 = await count(page); r.steps.road = c1.roads > c0.roads;
    // zone: rectangle drag on the north side of the new street
    await page.click('.toolbar [data-tool="zone"]'); await page.click('#options [data-act="zoneMode"][data-v="rect"]');
    await page.mouse.move(s.C[0], s.C[1]); await page.mouse.down(); await page.mouse.move((s.C[0] + s.D[0]) / 2, (s.C[1] + s.D[1]) / 2, { steps: 4 }); await page.mouse.move(s.D[0], s.D[1], { steps: 4 }); await page.mouse.up();
    const c2 = await count(page); r.steps.zone = c2.zoned > c1.zoned;
    // bulldoze: click the tallest growth building on screen
    await page.click('.toolbar [data-tool="bulldoze"]'); await advance(page, 300);
    const t = await tallest(page); if (t) { await page.mouse.click(t.x, t.y); await advance(page, 300); }
    const c3 = await count(page); r.steps.bulldoze = !!t && c3.buildings < c2.buildings;
    await page.click('.toolbar [data-tool="inspect"]'); await advance(page, 400);
    await shot(page, join(out, `${String(n++).padStart(2, '0')}-smoke-${c}.png`));
    r.counts = [c0, c1, c2, c3];
  } catch (e) { r.error = e.message.split('\n')[0]; }
  r.console = problems(logs); r.ok = !r.error && Object.values(r.steps).every(Boolean) && !r.console.length && Object.keys(r.steps).length === 3;
  results.push(r); allLogs.push(`---- ${c}`, ...logs);
  process.stdout.write(`${r.ok ? 'ok  ' : 'FAIL'} ${c} ${JSON.stringify(r.steps)}${r.error ? ' ' + r.error : ''}${r.console.length ? ' console: ' + r.console.join(' | ') : ''}\n`);
  await context.close();
}
await browser.close();
saveConsole(out, allLogs, `smoke.mjs ${process.argv.slice(2).join(' ')}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
