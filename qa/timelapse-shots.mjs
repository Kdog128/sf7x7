// Phase 8 evidence. One continuous recording: a starter city fast-forwarded 20 years with timelapse snapshots on,
// the Timelapse dialog, a 15-second playback and a 30-second .webm export (the export is kept as the example video).
// Then: the dialog on a phone, the top bar before/after (the new button), the image-sequence fallback when the
// browser has no MediaRecorder, and the cost of one snapshot on Low and High graphics.
//   node qa/timelapse-shots.mjs [--before http://localhost:3001] [--after http://localhost:3000] [--out qa/screenshots/phase-8]
//                               [--city market] [--years 20] [--plan grid@0,downtown@6,sprawl@12|none]   (sprawl goes to the Mission, next to the rest) [--only record,phone,bar,fallback,cost]
// The 20-year runs use a scripted player (qa/patterns.mjs) that zones a new district every few years, as a player
// would; without one a starter city fills its zoned land in a few years and stops growing.
import { launch, openPage, ready, advance, shot, problems, saveConsole } from './capture.mjs';
import { applyPattern } from './patterns.mjs';
import { join } from 'node:path';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/phase-8', B = { before: o.before || 'http://localhost:3001', after: o.after || 'http://localhost:3000' };
const city = o.city || 'market', years = +(o.years || 20),
  plan = o.plan === 'none' ? {} : Object.fromEntries((o.plan || 'grid@0,downtown@6,sprawl@12').split(',').map((p) => p.split('@')).map(([n, y]) => [+y, n])), only = new Set((o.only || 'record,phone,bar,fallback,cost').split(','));
mkdirSync(join(out, 'frames'), { recursive: true });
const browser = await launch(), f = (n) => join(out, 'frames', n);
async function open(base, opts = {}, init = null) {
  const r = await openPage(browser, { seed: 7, ...opts }); if (init) await r.context.addInitScript(init);
  await r.page.goto(`${base}/?start=${city}&go=1`); await ready(r.page);
  await r.page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); g.setWeather('clear'); });
  return r;
}
// grow the city: a year (4 game days) at a time, rendering once a year so the recording shows it growing; the
// scripted player zones its next district in the years the plan names
async function grow(page, n, withPlan = true) {
  for (let y = 0; y < n; y++) {
    if (withPlan && plan[y]) await applyPattern(page, plan[y], plan[y] === 'sprawl' ? { at: [-122.418, 37.757] } : {});
    await page.evaluate(async () => { window.advanceDays(4); await new Promise((r) => setTimeout(r, 60)); });
  }
}
// the top-bar button, or Menu > City > Timelapse on a phone; the dialog fades in on real time
const dialog = async (page) => { if (await page.isVisible('#tlBtn')) await page.click('#tlBtn'); else { await page.click('#menuBtn'); await page.waitForTimeout(500); await page.click('#tlMenuBtn'); } await page.waitForTimeout(600); };
const shots = (page) => page.evaluate(() => window.game.timelapse.tl.shots.filter((s) => s.blob).length);

// 1. the recording and the example export
if (only.has('record')) {
  const dir = join(out, 'video'); mkdirSync(dir, { recursive: true });
  const { page, context, logs } = await open(B.after, { video: dir });
  await advance(page, 300); await page.waitForTimeout(1500);
  await grow(page, years); await advance(page, 300); await page.waitForTimeout(1500);
  console.log(JSON.stringify(await page.evaluate(() => { const tl = window.game.timelapse.tl; return { snapshots: tl.shots.length, every: tl.every, pops: tl.shots.map((s) => s.pop) }; })));
  await dialog(page); await page.waitForTimeout(1500); await shot(page, join(out, '02-dialog.png'));
  await page.click('#tlLen [data-v="15"]'); await page.click('#tlPlay'); await page.waitForTimeout(7000); await shot(page, join(out, '03-playing.png'));
  await page.waitForFunction(() => !document.getElementById('tlPlay').disabled, null, { timeout: 60000 }); await page.waitForTimeout(800);
  await page.click('#tlLen [data-v="30"]');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('#tlExport')]);
  await dl.saveAs(join(out, `01-${city}-${years}-years.webm`));
  await page.waitForFunction(() => /Saved/.test(document.getElementById('tlStatus').textContent), null, { timeout: 30000 }); await page.waitForTimeout(2500);
  await shot(page, f('dialog-saved.png'));
  saveConsole(out, logs, 'record and export'); console.log(JSON.stringify({ problems: problems(logs) }));
  await context.close();
  const v = readdirSync(dir).find((n) => n.endsWith('.webm')); if (v) renameSync(join(dir, v), join(out, '07-session.webm'));
}

// 2. the dialog on a phone (a short record, enough to show the layout)
if (only.has('phone')) {
  const { page, context } = await open(B.after, { viewport: 'mobile' });
  await grow(page, 3, false); await dialog(page); await page.waitForTimeout(1200); await shot(page, join(out, '04-dialog-phone.png'));
  await context.close();
}

// 3. the top bar, before and after: the new button
if (only.has('bar')) {
  for (const side of ['before', 'after']) { const { page, context } = await open(B[side]); await page.screenshot({ path: f(`bar-${side}.png`), clip: { x: 820, y: 0, width: 620, height: 80 } }); await context.close(); }
  const lab = (t) => String(t).replace(/[:'\\,]/g, ' '), text = (s) => `drawtext=text='${lab(s)}':x=12:y=8:fontsize=16:fontcolor=white:box=1:boxcolor=0x000000AA:boxborderw=6`;
  spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', f('bar-before.png'), '-i', f('bar-after.png'), '-filter_complex', `[0]pad=iw:ih+34:0:34[a];[1]pad=iw:ih+34:0:34[b];[a]${text('Before')}[x];[b]${text('After - the Timelapse button')}[y];[x][y]vstack`, join(out, '05-topbar-pair.png')]);
}

// 4. no MediaRecorder: the dialog offers the frames instead
if (only.has('fallback')) {
  const { page, context, logs } = await open(B.after, {}, () => { delete window.MediaRecorder; });
  await grow(page, 3, false); await dialog(page); await page.click('#tlExport');
  await page.waitForFunction(() => !document.getElementById('tlFrames').hidden, null, { timeout: 60000 }); await page.waitForTimeout(800);
  console.log(JSON.stringify({ fallback: await page.evaluate(() => ({ label: document.getElementById('tlExport').textContent, links: document.querySelectorAll('#tlFrames a').length, status: document.getElementById('tlStatus').textContent })) }));
  await shot(page, join(out, '06-fallback-frames.png')); saveConsole(out, logs, 'no MediaRecorder'); await context.close();
}

// 5. what one snapshot costs, next to a normal frame, on Low and High
if (only.has('cost')) {
  const { page, context } = await open(B.after); await grow(page, years);
  for (const gfx of ['low', 'high']) {
    const r = await page.evaluate((gfx) => {
      const g = window.game; g.setGfx(gfx); window.advanceTime(500);
      const gl = g.renderer.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
      const frame = [], snap = [];
      for (let k = 0; k < 7; k++) { let t = performance.now(); window.advanceTime(17); sync(); frame.push(performance.now() - t); t = performance.now(); g.timelapse.capture(); sync(); snap.push(performance.now() - t); }
      g.timelapse.tl.shots.splice(-7);   // not part of the record
      return { gfx, frameMs: +med(frame).toFixed(0), snapshotMs: +med(snap).toFixed(0) };
    }, gfx);
    console.log(JSON.stringify(r));
  }
  await context.close();
}
await browser.close();
