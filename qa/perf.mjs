// Perf matrix: draw calls, triangles, geometries, textures and frame cost for each starter city at chosen
// fast-forward years, with post-processing on and off, at the opening camera and a far view; plus a heavy
// case (the "Kdog's Project" cloud example, about 677K residents). Runs on any branch: it only reads
// renderer.info and times window.advanceTime, and adds the update (tick) time when window.perfSample exists.
//   node qa/perf.mjs --json qa/perf/phase-1-before.json [--cities market,mission,sunset,northbeach] [--years 0,5,20] [--heavy 1]
// Frame times are from SwiftShader (software WebGL on the CPU): compare them between branches, not to a GPU.
import { launch, openPage, startCity, setTime, camera, url, ready, saveConsole, CITIES } from './capture.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const cities = o.cities === 'none' ? [] : (o.cities || CITIES.join(',')).split(','), years = (o.years || '0,5,20').split(',').map(Number), FRAMES = +(o.frames || 20);

// let every queued chunk and batch rebuild finish so the frame measured is the steady state
const settle = (page) => page.evaluate(() => {
  const g = window.game, busy = () => g.bRender.dirty.size + g.rRender.dirty.size + (g.bRender.batch ? g.bRender.batch.dirty.size + g.rRender.batch.dirty.size : 0);
  for (let k = 0; k < 400 && busy(); k++) window.advanceTime(100);
  window.advanceTime(300); return busy();
});
// WebGL returns before the frame is drawn, so each timed frame ends with a 1-pixel readPixels, which waits
// for the GPU (here SwiftShader). Warm-up frames first, so shader compiles are not counted; report the median.
const measure = (page, fx) => page.evaluate(([fx, n]) => {
  const g = window.game, gl = g.renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  g.fx = fx; for (let k = 0; k < 8; k++) { window.advanceTime(17); sync(); }
  const t = []; for (let k = 0; k < n; k++) { const a = performance.now(); window.advanceTime(17); sync(); t.push(performance.now() - a); }
  t.sort((a, b) => a - b); const i = g.renderer.info;
  const r = { fx, frameMs: +t[n >> 1].toFixed(1), p90Ms: +t[Math.floor(n * 0.9)].toFixed(1), calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures };
  if (window.perfSample) { const p = window.perfSample(n); r.tickMs = +p.tickMs.toFixed(2); }
  return r;
}, [fx, FRAMES]);
const VIEWS = { opening: (h) => [h.x, h.z, h.dist, h.yaw, h.pitch], far: (h) => [h.x, h.z, Math.max(h.dist * 3, 4500), h.yaw, 0.62] };
async function views(page, home, tag, rows, base) {
  for (const [v, f] of Object.entries(VIEWS)) {
    await page.evaluate((a) => window.game.rig.set(...a, true), f(home));
    const left = await settle(page);
    for (const fx of [true, false]) { const r = { ...base, view: v, ...(await measure(page, fx)), pending: left }; rows.push(r); process.stdout.write(`${tag} ${v} fx=${fx ? 1 : 0}: ${r.calls} calls ${Math.round(r.tris / 1000)}k tris ${r.frameMs} ms\n`); }
  }
}

const browser = await launch(), logs = [], rows = [];
for (const c of cities) {
  const { page, context } = await openPage(browser, { logs }); logs.push(`---- perf ${c}`);
  await startCity(page, { city: c }); await setTime(page, 13, 'real');
  const home = await camera(page), y0 = (await page.evaluate(() => window.game.sim.year0));
  for (const y of years) {
    await page.evaluate((y) => { const g = window.game; while ((g.sim.year0 + Math.floor((g.sim.day - 1) / 4)) - g.sim.year0 < y) window.advanceDays(4); }, y);
    await setTime(page, 13, 'real');
    const s = await page.evaluate(() => { const s = JSON.parse(window.render_game_to_text()); return { pop: s.pop, buildings: s.buildings, roads: s.roadSegments }; });
    await views(page, home, `${c} y${y}`, rows, { city: c, year: y, ...s });
  }
  void y0; await context.close();
}
if (o.heavy !== '0') {
  const { page, context } = await openPage(browser, { logs }); logs.push('---- perf heavy: Kdog\'s Project');
  await page.goto(url({ example: 'kdog' })); await ready(page);
  await page.waitForFunction(() => window.game.mode === 'play', null, { timeout: 180000 });
  await page.evaluate(() => { document.getElementById('tip').hidden = true; window.game.setSpeed(0); });
  await setTime(page, 13, 'real');
  const home = await camera(page), s = await page.evaluate(() => { const s = JSON.parse(window.render_game_to_text()); return { pop: s.pop, buildings: s.buildings, roads: s.roadSegments }; });
  await views(page, home, 'kdog', rows, { city: 'kdog', year: 'saved', ...s });
  await context.close();
}
await browser.close();
saveConsole('qa/screenshots/perf', logs, `perf.mjs ${process.argv.slice(2).join(' ')}`);
if (o.json) { mkdirSync(dirname(o.json), { recursive: true }); writeFileSync(o.json, JSON.stringify(rows, null, 1) + '\n'); }
