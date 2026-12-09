// QA capture: boots the game in headless Chromium with software WebGL and screenshots it.
// Used as a library by the other qa/ scripts and as a CLI for the city x time x camera x viewport matrix.
//
//   node qa/capture.mjs --out qa/screenshots/phase-0/matrix [--cities market,mission,sunset,northbeach]
//        [--times day,night-real,night-neon] [--views angled,top,street] [--viewports desktop,mobile]
//        [--map region|compact|real] [--fx 1|0] [--base http://localhost:3000]
//
// The dev server must be running (npm run dev). Math.random is seeded so runs repeat, weather is held
// clear and the day-night cycle is stopped, so the same shot from two branches can be compared.
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, appendFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { spawnSync } from 'node:child_process';

export const BASE = process.env.QA_BASE || 'http://localhost:3000';
export const CITIES = ['market', 'mission', 'sunset', 'northbeach'];
export const CITY_NAMES = { market: 'Market Street', mission: 'The Mission', sunset: 'Outer Sunset', northbeach: 'North Beach' };
export const TIMES = { day: [13, 'real'], 'night-real': [22, 'real'], 'night-neon': [22, 'neon'], dawn: [7, 'real'], dusk: [18.5, 'real'] };
export const VIEWS = ['angled', 'top', 'street'];
export const VIEWPORTS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

// mulberry32, installed before any module runs
const SEED_SCRIPT = (seed) => `(() => { let a = ${seed} >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();`;

export async function launch() {
  return chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
}

// A page with console capture. logs collects every console message, page error and failed request.
export async function openPage(browser, { viewport = 'desktop', seed = 7, video = null, logs = [] } = {}) {
  const context = await browser.newContext({ ...VIEWPORTS[viewport], ...(video ? { recordVideo: { dir: video, size: VIEWPORTS[viewport].viewport } } : {}) });
  if (seed != null) await context.addInitScript(SEED_SCRIPT(seed));
  const page = await context.newPage();
  const stamp = () => new Date().toISOString().slice(11, 23);
  page.on('console', (m) => logs.push(`${stamp()} [${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`${stamp()} [pageerror] ${e.message}`));
  page.on('requestfailed', (r) => logs.push(`${stamp()} [requestfailed] ${r.url()} ${r.failure()?.errorText || ''}`));
  return { page, context, logs };
}

export const url = (params = {}) => { const u = new URL(BASE); for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v); return u.toString(); };

// Wait for the loading veil to go, then take the frame clock off real time so every later step is scripted.
export async function ready(page, { manual = true } = {}) {
  await page.waitForFunction(() => !document.getElementById('loading') && window.game && window.advanceTime, null, { timeout: 120000 });
  if (manual) await page.evaluate(() => window.advanceTime(50));
}

// Start a starter city (or 'empty' / 'grid' / 'south') straight from the address, as the start screen does.
export async function startCity(page, { city = 'market', map, fx = true, night = 'real', money, era, perf, extra = {} } = {}) {
  await page.goto(url({ map: map && map !== 'region' ? map : null, fx: fx ? null : '0', start: city, go: '1', night, money, era, perf, ...extra }));
  await ready(page);
  await page.evaluate(() => { window.game.city.cfg.tips = false; document.getElementById('tip').hidden = true; });  // tips are captured on their own
}

// Fixed hour, clear weather, chosen night style.
export async function setTime(page, hour, night = 'real') {
  await page.evaluate(([h, n]) => {
    const g = window.game; g.cycle = false; g.fixedHour = h; g.city.cfg.night = n;
    g.setWeather('clear'); g.city.wx.fog = 0; g.city.wx.rain = 0; g.sky.wx.fog = 0; g.sky.wx.rain = 0;
    document.getElementById('cycle').checked = false; g.ui.syncPops();
  }, [hour, night]);
}

// Camera: 'angled' is the starter city's opening view, 'top' and 'street' are the in-game camera modes.
export async function setView(page, view, home) {
  await page.evaluate(([v, h]) => {
    const g = window.game, r = g.rig;
    if (h) r.set(h.x, h.z, h.dist, h.yaw, h.pitch, true);
    if (v === 'angled') { if (h) r.set(h.x, h.z, h.dist, h.yaw, h.pitch, true); g.camMode = 'angled'; } else g.setCam(v, true);
  }, [view, home || null]);
}
export const camera = (page) => page.evaluate(() => { const r = window.game.rig; return { x: r.gTarget.x, z: r.gTarget.z, dist: r.gDist, yaw: r.gYaw, pitch: r.gPitch }; });
export const advance = (page, ms = 700) => page.evaluate((m) => window.advanceTime(m), ms);
export const state = (page) => page.evaluate(() => JSON.parse(window.render_game_to_text()));

export async function shot(page, file) {
  mkdirSync(file.slice(0, file.lastIndexOf('/')), { recursive: true });
  await page.screenshot({ path: file, timeout: 180000 });   // heavy cities take seconds a frame in SwiftShader
  return file;
}
// Every scripted run appends its console under a header to qa/logs/<folder>-console.txt, which is committed;
// the screenshots themselves are not (see upload.mjs).
export function saveConsole(dir, logs, title = 'run') {
  mkdirSync('qa/logs', { recursive: true });
  appendFileSync(join('qa/logs', `${basename(dir)}-console.txt`), `==== ${title} (${new Date().toISOString()}) ====\n${logs.length ? logs.join('\n') : '(no console output)'}\n\n`);
}
// Shrink every PNG in a folder with pngquant when it is installed (about 2.5x smaller, no visible change).
export function compress(dir) {
  if (spawnSync('pngquant', ['--version']).status !== 0) return false;
  const files = readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => join(dir, f));
  for (let k = 0; k < files.length; k += 40) spawnSync('pngquant', ['--quality=70-92', '--speed', '3', '--force', '--ext', '.png', '--skip-if-larger', ...files.slice(k, k + 40)]);
  return true;
}
// Console lines that count as problems: errors, warnings, page errors and failed requests.
export const problems = (logs) => logs.filter((l) => /\[(error|warning|pageerror|requestfailed)\]/.test(l));

// ---- CLI: the matrix -------------------------------------------------------------------------------
function args() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) if (a[k].startsWith('--')) o[a[k].slice(2)] = a[k + 1] && !a[k + 1].startsWith('--') ? a[++k] : '1';
  return o;
}
export async function matrix(o) {
  const out = o.out || 'qa/screenshots/matrix', cities = (o.cities || CITIES.join(',')).split(','), times = (o.times || 'day,night-real,night-neon').split(',');
  const views = (o.views || VIEWS.join(',')).split(','), vps = (o.viewports || 'desktop,mobile').split(','), fx = o.fx !== '0';
  const browser = await launch(), logs = [], rows = [];
  let n = +(o.start || 1);
  for (const vp of vps) for (const c of cities) {
    const { page, context } = await openPage(browser, { viewport: vp, logs });
    logs.push(`---- ${vp} ${c}${o.map ? ' map=' + o.map : ''}${fx ? '' : ' fx=0'}`);
    await startCity(page, { city: c, map: o.map, fx });
    const home = await camera(page);
    for (const t of times) for (const v of views) {
      const [hour, night] = TIMES[t];
      await setTime(page, hour, night); await setView(page, v, home); await advance(page, 700);
      const file = join(out, `${String(n++).padStart(2, '0')}-${c}-${t}-${v}-${vp}.png`);
      await shot(page, file); rows.push({ file, city: c, time: t, view: v, viewport: vp });
      process.stdout.write(`${file}\n`);
    }
    await context.close();
  }
  await browser.close();
  saveConsole(out, logs, `capture.mjs matrix ${process.argv.slice(2).join(' ')}`); compress(out);
  return rows;
}
if (import.meta.url === `file://${process.argv[1]}`) matrix(args()).catch((e) => { console.error(e); process.exit(1); });
