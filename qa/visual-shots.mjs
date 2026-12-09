// Phase 10 evidence: before (the previous phase) vs after (this branch), run in parts so each fits a short session.
//   --only pairs  every starter city at day and night from its opening camera, both on High
//   --only close  a facade close-up on High (same camera both sides), for the facade and near detail
//   --only street the street camera
//   --only same   Low and Medium by day: PSNR between the builds (they must not change), written to qa/perf/phase-10-same.json
//   --only perf   frame cost, draw calls and triangles at each preset on both builds, written to qa/perf/phase-10.json
//   node qa/visual-shots.mjs --only pairs [--cities market,mission] [--before http://localhost:3001] [--after http://localhost:3000]
import { launch, openPage, ready, setTime, advance } from './capture.mjs';
import { CITIES } from './capture.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const B = { before: o.before || 'http://localhost:3001', after: o.after || 'http://localhost:3000' }, out = o.out || 'qa/screenshots/phase-10';
const cities = (o.cities || CITIES.join(',')).split(','), only = o.only || 'pairs';
mkdirSync(out, { recursive: true });
const pair = (args) => { const r = spawnSync('node', ['qa/pair.mjs', '--before', B.before, '--after', B.after, '--out', out, ...args], { encoding: 'utf8' }); const j = (r.stdout.match(/\{"pair".*\}/) || [])[0]; if (!j) throw new Error(r.stderr || r.stdout); console.log(j); return JSON.parse(j); };
const HQ = 'High: ambient occlusion, soft shadows, sky reflections, facade and near detail';

if (only === 'pairs') for (const c of cities) {
  pair(['--name', `${c}-day`, '--scene', c, '--view', 'opening', '--hour', '13', '--label', HQ, '--beforeQuery', 'gfx=high', '--afterQuery', 'gfx=high']);
  pair(['--name', `${c}-night`, '--scene', c, '--view', 'opening', '--hour', '22', '--label', `${HQ}; darker night ground`, '--beforeQuery', 'gfx=high', '--afterQuery', 'gfx=high']);
}
if (only === 'street') pair(['--name', 'street-camera', '--scene', 'market', '--view', 'street', '--hour', '13', '--label', 'Street camera - just behind a junction, over the crowns', '--beforeQuery', 'gfx=high', '--afterQuery', 'gfx=high']);
if (only === 'same') {
  const f = 'qa/perf/phase-10-same.json', res = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  for (const c of cities) for (const g of ['low', 'medium']) {
    const r = spawnSync('node', ['qa/pair.mjs', '--before', B.before, '--after', B.after, '--out', '/home/murmur/scratch/p10same', '--name', `${c}-${g}`, '--scene', c, '--view', 'opening', '--hour', '13', '--label', g, '--beforeQuery', `gfx=${g}`, '--afterQuery', `gfx=${g}`], { encoding: 'utf8' });
    const j = JSON.parse((r.stdout.match(/\{"pair".*\}/) || ['{}'])[0]); res[`${c}-${g}`] = j.psnr; console.log(c, g, j.psnr);
  }
  writeFileSync(f, JSON.stringify(res, null, 1));
}

// a building close up: the 4th tallest plain building in the starter, 120 m away
async function closeShot(browser, base, file, hour = 13) {
  const { page, context } = await openPage(browser, { seed: 7 });
  await page.goto(`${base}/?start=market&go=1&gfx=high`); await ready(page);
  await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); });
  await setTime(page, hour, 'real');
  await page.evaluate(async () => { const W = await import('/js/world.js'), C = await import('/js/city.js'), g = window.game;
    const t = [...W.buildings.values()].filter((b) => !b.key).sort((a, b) => (b.floors || 0) - (a.floors || 0))[3], [x, z] = C.bpos(t); g.rig.set(x, z, 120, 0.7, 0.32, true); });
  await advance(page, 1500); await page.screenshot({ path: file }); await context.close();
}
if (only === 'close') {
  const browser = await launch(), lab = (t) => String(t).replace(/[:'\\,]/g, ' '), t = (s) => `drawtext=text='${lab(s)}':x=18:y=110:fontsize=26:fontcolor=white:box=1:boxcolor=0x000000AA:boxborderw=10`;
  for (const [h, tag] of [[13, 'day'], [22, 'night']]) {
    await closeShot(browser, B.before, join(out, `close-${tag}-before.png`), h); await closeShot(browser, B.after, join(out, `close-${tag}-after.png`), h);
    spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(out, `close-${tag}-before.png`), '-i', join(out, `close-${tag}-after.png`), '-filter_complex', `[0]${t('Before - High')}[a];[1]${t('After - High: brick and stone, frames, recessed glass, cornices, rooftop units, fire escapes')}[b];[a][b]hstack,scale=2400:-1`, join(out, `close-${tag}-pair.png`)]);
    console.log(join(out, `close-${tag}-pair.png`));
  }
  await browser.close();
}
if (only === 'perf') {
  const browser = await launch(), rows = [];
  for (const side of ['before', 'after']) for (const gfx of ['low', 'medium', 'high', 'ultra']) for (const view of ['opening', 'close']) {
    const { page, context } = await openPage(browser, { seed: 7 });
    await page.goto(`${B[side]}/?start=market&go=1&gfx=${gfx}`); await ready(page);
    await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; g.setSpeed(0); });
    await setTime(page, 13, 'real');
    if (view === 'close') await page.evaluate(async () => { const W = await import('/js/world.js'), C = await import('/js/city.js'), g = window.game;
      const t = [...W.buildings.values()].filter((b) => !b.key).sort((a, b) => (b.floors || 0) - (a.floors || 0))[3], [x, z] = C.bpos(t); g.rig.set(x, z, 120, 0.7, 0.32, true); });
    const r = await page.evaluate(() => {   // settle every queued rebuild, then time frames with a 1-pixel readPixels sync (as qa/perf.mjs)
      const g = window.game, busy = () => g.bRender.dirty.size + g.rRender.dirty.size + g.bRender.batch.dirty.size + g.rRender.batch.dirty.size;
      for (let k = 0; k < 400 && busy(); k++) window.advanceTime(100); window.advanceTime(300);
      const gl = g.renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), t = [];
      for (let k = 0; k < 8; k++) { window.advanceTime(17); sync(); }
      for (let k = 0; k < 12; k++) { const a = performance.now(); window.advanceTime(17); sync(); t.push(performance.now() - a); }
      t.sort((a, b) => a - b); const i = g.renderer.info;
      return { frameMs: +t[6].toFixed(1), calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries };
    });
    rows.push({ side, gfx, view, ...r }); console.log(JSON.stringify(rows.at(-1))); await context.close();
  }
  await browser.close(); writeFileSync('qa/perf/phase-10.json', JSON.stringify(rows, null, 1));
}
