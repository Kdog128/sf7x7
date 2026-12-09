// Cloud failure modes against the real client code: what the player sees and what the console says for each.
// Playwright routes cannot fake CORS (the preflight is never routed, and fulfilled responses skip the CORS
// check), so a small local "save server" on :3999 plays a misbehaving Supabase gateway and the test page's
// fetch is pointed at it. Chrome then applies real cross-origin rules (port 3000 -> 3999). DNS failure and
// offline use route.abort / setOffline. Only the "live" case reaches Supabase (one read-only list call).
//   node qa/cloud-faults.mjs [--out qa/screenshots/phase-2] [--shots 1] [--only dns,gateway-503-no-cors]
import { launch, openPage, url, ready, shot, saveConsole } from './capture.mjs';
import { join } from 'node:path';
import { createServer } from 'node:http';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/cloud-faults';
const RPC = /supabase\.co\/rest\/v1\/rpc\//;
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey,authorization,content-type', 'access-control-allow-methods': 'POST,OPTIONS' };
// the fake save server: mode -> [preflight answer, request answer]; null headers = no CORS headers
const MODES = {
  'gateway-503-no-cors': [[503, null, '<html>503 Service Unavailable</html>'], [503, null, '<html>503 Service Unavailable</html>']],   // an unhealthy or paused project behind the edge
  'preflight-ok-then-502-no-cors': [[204, CORS, ''], [502, null, '<html>502 Bad Gateway</html>']],
  'server-500-with-cors': [[204, CORS, ''], [500, CORS, '{"message":"internal error"}']],
  'limit-reached': [[204, CORS, ''], [400, CORS, '{"message":"save limit reached"}']],
  ok: [[204, CORS, ''], [200, CORS, '[]']],
  hang: [[204, CORS, ''], null],
};
let mode = 'ok';
const fake = createServer((req, res) => { const m = MODES[mode], a = req.method === 'OPTIONS' ? m[0] : m[1]; if (!a) return; res.writeHead(a[0], { 'content-type': a[0] === 200 || a[1] ? 'application/json' : 'text/html', ...(a[1] || {}) }); res.end(a[2]); }).listen(3999);
const POINT_AT_FAKE = `(() => { const f = window.fetch; window.fetch = (u, o) => f(typeof u === 'string' ? u.replace(/^https:\\/\\/[^/]+\\.supabase\\.co/, 'http://localhost:3999') : u, o); })();`;
// each case: route handler (Playwright) or fake-server mode
const CASES = {
  live: {},
  dns: { route: (r) => r.abort('namenotresolved') },                   // paused project: its DNS record is removed
  'gateway-503-no-cors': { fake: 'gateway-503-no-cors' },
  'preflight-ok-then-502-no-cors': { fake: 'preflight-ok-then-502-no-cors' },
  'server-500-with-cors': { fake: 'server-500-with-cors' },
  'limit-reached': { fake: 'limit-reached' },
  hang: { fake: 'hang' },
  'offline-then-ok': { offline: true },
};
const browser = await launch(), logs = [], rows = [];
let n = +(o.start || 1);
for (const [name, handler] of Object.entries(CASES)) {
  if (o.only && !o.only.split(',').includes(name)) continue;
  const caseLogs = [], { page, context } = await openPage(browser, { logs: caseLogs });
  let calls = 0; await page.route(RPC, (r) => { calls++; if (handler.route) return handler.route(r); return r.fallback(); });
  if (handler.fake) { mode = handler.fake; await context.addInitScript(POINT_AT_FAKE); await context.route(/localhost:3999/, (r) => { calls++; return r.fallback(); }); }
  await page.goto(url()); await ready(page, { manual: false });
  if (handler.offline) await context.setOffline(true);   // after load: offline mode blocks localhost too
  const t0 = Date.now();
  await page.click('#startCloud');
  const waitMs = name === 'hang' ? 25000 : 12000;
  await page.waitForFunction(() => { const b = document.getElementById('titleCloud'), e = document.getElementById('titleErr'); return !/Loading/.test(b.textContent) || !e.hidden; }, null, { timeout: waitMs }).catch(() => {});
  const ms = Date.now() - t0;
  const seen = await page.evaluate(() => ({ list: document.getElementById('titleCloud').innerText.trim().slice(0, 160), error: document.getElementById('titleErr').hidden ? '' : document.getElementById('titleErr').innerText }));
  if (o.shots) { await page.evaluate(() => window.advanceTime && window.advanceTime(30)); rows.push(await shot(page, join(out, `${String(n++).padStart(2, '0')}-cloud-${name}.png`))); }
  if (handler.offline) { await context.setOffline(false); const retry = await page.$('#titleCloud [data-retry]'); if (retry) { await retry.click(); await page.waitForTimeout(4000); seen.afterRetry = await page.evaluate(() => document.getElementById('titleCloud').innerText.trim().slice(0, 120)); } }
  const consoleLines = caseLogs.map((l) => l.replace(/^\S+ /, ''));
  rows.push({ case: name, requests: calls, ms, ...seen, console: consoleLines });
  logs.push(`---- ${name}`, ...caseLogs);
  await context.close();
}
await browser.close(); fake.close();
saveConsole(out, logs, `cloud-faults.mjs ${process.argv.slice(2).join(' ')}`);
console.log(JSON.stringify(rows.filter((r) => typeof r === 'object'), null, 1));
