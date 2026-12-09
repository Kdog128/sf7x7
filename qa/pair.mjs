// One labeled before/after pair: the same scene, camera and hour captured from two servers (for example the
// previous phase on :3001 and this branch on :3000), plus a side-by-side PNG with both labels and the
// PSNR between them (higher = more alike; ~38 dB is pngquant noise on an otherwise identical frame).
//   node qa/pair.mjs --name far-view-kdog --scene kdog --view far --hour 13 --label "Street furniture dropped beyond 2.6 km"
//        [--before http://localhost:3001] [--after http://localhost:3000] [--out qa/screenshots/phase-1] [--night real|neon] [--viewport desktop]
//        [--afterQuery perf=1] [--beforeQuery ...] (extra URL flags, starter cities only) [--hud 1] (keep the HUD visible) [--days n]
// --scene: a starter city key (market, mission, sunset, northbeach) or "kdog" (the cloud example city).
// --view: opening (the scene's own camera), far (3x further, at least 4.5 km), top, street.
import { launch, openPage, startCity, setTime, setView, camera, advance, url, ready } from './capture.mjs';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/pairs', name = o.name || `${o.scene}-${o.view}`, hour = +(o.hour ?? 13), night = o.night || 'real';
const BASES = { before: o.before || 'http://localhost:3001', after: o.after || 'http://localhost:3000' };

async function grab(browser, base, file, logs, query = '') {
  const { page, context } = await openPage(browser, { viewport: o.viewport || 'desktop', logs });
  process.env.QA_BASE = base;
  if (o.scene === 'kdog') {
    await page.goto(new URL('/?example=kdog', base).toString()); await ready(page);
    await page.waitForFunction(() => window.game.mode === 'play', null, { timeout: 180000 });
    await page.evaluate(() => { window.game.city.cfg.tips = false; document.getElementById('tip').hidden = true; window.game.setSpeed(0); });
  } else {
    await page.goto(new URL(`/?start=${o.scene || 'market'}&go=1${o.fx === '0' ? '&fx=0' : ''}${query ? '&' + query : ''}`, base).toString()); await ready(page);
    await page.evaluate(() => { window.game.city.cfg.tips = false; document.getElementById('tip').hidden = true; });
    if (o.days) await page.evaluate((n) => window.advanceDays(n), +o.days);
  }
  await setTime(page, hour, night);
  const home = await camera(page), v = o.view || 'opening';
  if (v === 'far') await page.evaluate((h) => window.game.rig.set(h.x, h.z, Math.max(h.dist * 3, 4500), h.yaw, 0.62, true), home);
  else if (v === 'opening') await page.evaluate((h) => window.game.rig.set(h.x, h.z, h.dist, h.yaw, h.pitch, true), home);
  else await setView(page, v, home);
  // let queued chunk and batch rebuilds finish, then hide the HUD so only the scene differs
  await page.evaluate(() => { const g = window.game, busy = () => g.bRender.dirty.size + g.rRender.dirty.size + (g.bRender.batch ? g.bRender.batch.dirty.size + g.rRender.batch.dirty.size : 0); for (let k = 0; k < 400 && busy(); k++) window.advanceTime(100); });
  if (o.hud !== '1') await page.evaluate(() => { document.getElementById('hud').style.visibility = 'hidden'; });
  await advance(page, 400);
  await page.screenshot({ path: file, timeout: 180000 }); await context.close();
}

mkdirSync(out, { recursive: true });
const browser = await launch(), logs = [], files = {};
for (const k of ['before', 'after']) { files[k] = join(out, `${name}-${k}.png`); logs.push(`---- ${k} ${BASES[k]}`); await grab(browser, BASES[k], files[k], logs, o[`${k}Query`] || ''); }
await browser.close();
const pair = join(out, `${name}-pair.png`), lab = (t) => String(t).replace(/[:'\\]/g, ' ');
const psnr = (spawnSync('ffmpeg', ['-hide_banner', '-i', files.before, '-i', files.after, '-lavfi', '[0]format=rgb24[a];[1]format=rgb24[b];[a][b]psnr', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/average:(\S+)/) || [])[1];
const text = (t, x) => `drawtext=text='${lab(t)}':x=${x}:y=18:fontsize=26:fontcolor=white:box=1:boxcolor=0x000000AA:boxborderw=10`;
spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', files.before, '-i', files.after, '-filter_complex', `[0]${text(`Before: ${o.beforeLabel || 'previous phase'}`, 18)}[a];[1]${text(`After: ${o.label || 'this phase'}`, 18)}[b];[a][b]hstack`, pair]);
spawnSync('pngquant', ['--quality=70-92', '--force', '--ext', '.png', '--skip-if-larger', files.before, files.after, pair]);
console.log(JSON.stringify({ pair, before: files.before, after: files.after, psnr: psnr === 'inf' ? 'identical' : +(+psnr).toFixed(1), problems: logs.filter((l) => /\[(error|pageerror)\]/.test(l)) }));
