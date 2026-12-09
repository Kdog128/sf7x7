// Phase 7 evidence: the citizen feed during a boom, a bust and a big event, before (the previous phase's template
// posts) and after (?feedmock=1: canned posts chosen from the city snapshot, no server), for the same city, seed and
// seasons; the menu toggle; the feed on a phone; a run with the toggle on against a server with no key (nothing in
// the console, the template posts carry on); and one continuous recording of the mock feed.
//   node qa/feed-shots.mjs [--before http://localhost:3001] [--after http://localhost:3000] [--out qa/screenshots/phase-7]
//                          [--only feeds,menu,nokey,video]
import { launch, openPage, ready, advance, shot, problems, saveConsole } from './capture.mjs';
import { join } from 'node:path';
import { mkdirSync, readdirSync, renameSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/phase-7', B = { before: o.before || 'http://localhost:3001', after: o.after || 'http://localhost:3000' };
mkdirSync(join(out, 'frames'), { recursive: true });
const only = new Set((o.only || 'feeds,menu,nokey,video').split(','));
const browser = await launch();
async function open(base, query = '', opts = {}) {
  const r = await openPage(browser, { seed: 7, ...opts });
  await r.page.goto(`${base}/?start=market&go=1${query}`); await ready(r.page);
  await r.page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); g.setWeather('clear'); });   // the same sky on both sides
  return r;
}
// a boom, a bust or a festival, set up the same way on both branches
const scenario = (page, k) => page.evaluate(async (k) => {
  const T = await import('/js/tech.js'), C = await import('/js/culture.js'), g = window.game;
  if (k === 'boom' && T.tech.phase !== 'boom') T.startWave('AI wave', 0.9);
  if (k === 'bust') T.startBust(1.5);
  if (k === 'event') { g.sim.time = 20; C.holdFest(C.FESTS.find((f) => f.k === 'outsidelands'), true); }   // still on when the season turns
}, k);
// n seasons: each starts with the daily tick (the feed asks for its posts), then most of the season plays at 4x
async function seasons(page, n, chunks = 1, pause = 0) {
  for (let k = 0; k < n; k++) {
    await page.evaluate(() => window.advanceDays(1)); await page.waitForTimeout(150);
    for (let c = 0; c < chunks; c++) { await page.evaluate((ms) => { const g = window.game; g.setSpeed(4); window.advanceTime(ms); g.setSpeed(0); }, 40000 / chunks); if (pause) await page.waitForTimeout(pause); }
  }
}
const feedTab = async (page) => { await page.evaluate(() => window.game.ui.panels.toggle(true)); await page.click('#tabs [data-tab="feed"]'); await advance(page, 300); };
const f = (name) => join(out, 'frames', name);
const pairs = [];

// 1. boom, bust, big event: the feed tab after two seasons
const LAB = { boom: 'a tech boom', bust: 'a bust', event: 'a big festival' };
for (const k of only.has('feeds') ? ['boom', 'bust', 'event'] : []) {
  for (const side of ['before', 'after']) {
    const { page, context } = await open(B[side], side === 'after' ? '&feedmock=1' : '');
    await scenario(page, k); await seasons(page, k === 'event' ? 1 : 2); await feedTab(page);   // the festival's own season on top
    await shot(page, f(`${k}-${side}.png`));
    if (k === 'boom' && side === 'after') { await page.setViewportSize({ width: 390, height: 844 }); await advance(page, 300); await page.screenshot({ path: join(out, '05-feed-phone.png') }); }
    await context.close();
  }
  pairs.push([f(`${k}-before.png`), f(`${k}-after.png`), `Before - ${LAB[k]} - template posts`, `After - ${LAB[k]} - mock AI feed (labelled AI)`, join(out, `0${pairs.length + 1}-${k}-pair.png`)]);
}

// 2. the menu toggle
for (const side of only.has('menu') ? ['before', 'after'] : []) {
  const { page, context } = await open(B[side]);
  await page.addStyleTag({ content: '#syncCode { color: transparent !important; }' });
  await page.click('#menuBtn'); await page.evaluate(() => { for (const d of document.querySelectorAll('#menu details')) d.open = true; });
  if (side === 'after') await page.check('#aiFeedOn');
  await page.waitForTimeout(800);   // the menu fades in on real time
  await page.evaluate(() => (document.getElementById('aiFeedOn') || document.getElementById('permitsOn')).scrollIntoView({ block: 'center' })); await advance(page, 200);
  await shot(page, f(`menu-${side}.png`)); await context.close();
}
if (only.has('menu')) pairs.push([f('menu-before.png'), f('menu-after.png'), 'Before - no feed setting', 'After - Citizen feed written by Claude (off by default - switched on here)', join(out, '04-menu-pair.png')]);

// 3. the toggle on, against a server with no key: the template posts carry on and nothing reaches the console
if (only.has('nokey')) {
  const { page, context, logs } = await open(B.after); const asked = [];
  page.on('request', (r) => { if (r.url().includes('/api/feed')) asked.push(r.url()); });
  await page.click('#menuBtn'); await page.evaluate(() => { for (const d of document.querySelectorAll('#menu details')) d.open = true; }); await page.check('#aiFeedOn'); await page.click('#menuClose');
  await seasons(page, 3);
  const r = await page.evaluate(async () => { const A = await import('/js/aifeed.js'); return { off: A.aiFeed.off, error: A.aiFeed.error, note: A.feedNote(), posts: window.game.city.feed.length, ai: window.game.city.feed.filter((p) => p.src).length }; });
  saveConsole(out, logs, 'feed on, server without a key');
  console.log(JSON.stringify({ nokey: { requests: asked.length, ...r, problems: problems(logs) } }));
  await context.close();
}

// 4. one continuous recording: the mock feed's setting, then two seasons with posts coming in, then the feed tab
if (only.has('video')) {
  const dir = join(out, 'video'); mkdirSync(dir, { recursive: true });
  const { page, context } = await open(B.after, '&feedmock=1', { video: dir });
  await page.addStyleTag({ content: '#syncCode { color: transparent !important; }' });   // never record a sync code
  await page.click('#menuBtn'); await page.evaluate(() => { for (const d of document.querySelectorAll('#menu details')) d.open = true; document.getElementById('aiFeedOn').scrollIntoView({ block: 'center' }); }); await advance(page, 200); await page.waitForTimeout(2500);
  await page.click('#menuClose'); await scenario(page, 'boom');
  await seasons(page, 2, 12, 700);
  await feedTab(page); await page.waitForTimeout(3500);
  await context.close();
  const v = readdirSync(dir).find((n) => n.endsWith('.webm')); if (v) renameSync(join(dir, v), join(out, '06-mock-feed-session.webm'));
}
await browser.close();

const lab = (t) => String(t).replace(/[:'\\,]/g, ' '), text = (s) => `drawtext=text='${lab(s)}':x=18:y=110:fontsize=26:fontcolor=white:box=1:boxcolor=0x000000AA:boxborderw=10`;
for (const [a, b, la, lb, file] of pairs) {
  spawnSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', a, '-i', b, '-filter_complex', `[0]${text(la)}[x];[1]${text(lb)}[y];[x][y]hstack,scale=2400:-1`, file]);
  console.log(file);
}
