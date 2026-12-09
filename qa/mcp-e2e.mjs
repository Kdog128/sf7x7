// End-to-end MCP check: a real game tab, the real endpoint (api/mcp.js through dev-server.mjs) and the live Supabase
// Realtime relay, driven by a scripted MCP client that plays the docs/MCP.md example session:
// "lay a 4x6 grid south of Market, zone it mixed, add a plaza in the middle".
//
//   MCP_TOKEN=... npm run dev        # in another terminal
//   MCP_TOKEN=... node qa/mcp-e2e.mjs --out qa/screenshots/phase-13 [--video]
//
// This is not a Claude session: the client sends the calls a model would send, so the protocol, the relay, the
// permission switch and the tools are real, but nothing chose them.
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, problems, BASE } from './capture.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const a = process.argv.slice(2), out = a.includes('--out') ? a[a.indexOf('--out') + 1] : 'qa/screenshots/phase-13', video = a.includes('--video');
const TOKEN = process.env.MCP_TOKEN; if (!TOKEN) { console.error('Set MCP_TOKEN (the same one the dev server runs with)'); process.exit(2); }
mkdirSync(out, { recursive: true });
const transcript = [];
let rid = 0, endpoint = '';
async function mcp(method, params, notify = false) {
  const body = notify ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id: ++rid, method, params };
  const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${TOKEN}`, 'MCP-Protocol-Version': '2025-06-18' }, body: JSON.stringify(body) });
  const j = res.status === 202 ? null : await res.json();
  transcript.push({ method, params, status: res.status, response: j && (j.result || j.error) });
  return j;
}
async function tool(name, args) {
  const r = await mcp('tools/call', { name, arguments: args }), c = r.result, text = c.content[0].text;
  let data = text; try { data = JSON.parse(text); } catch { /* plain message */ }
  console.log(`${c.isError ? 'ERROR' : 'ok   '} ${name} ${JSON.stringify(args).slice(0, 90)} -> ${(typeof data === 'string' ? data : JSON.stringify(data)).slice(0, 160)}`);
  return { error: c.isError, data };
}

const browser = await launch(), logs = [];
const { page, context } = await openPage(browser, { logs, video: video ? out : null });
await startCity(page, { city: 'market' }); await setTime(page, 13);
await page.evaluate(() => window.resumeRealtime());
// the player connects Claude from the menu and allows building
await page.click('#menuBtn'); await page.click('#mcpSec [data-m="connect"]');
await page.waitForFunction(() => window.game.mcp.status().link === 'joined', null, { timeout: 30000 });
const code = await page.evaluate(() => window.game.mcp.status().code);
endpoint = `${BASE}/api/mcp?pair=${code.replace('-', '')}`;
await page.waitForTimeout(800); await shot(page, join(out, '01-menu-paired.png'));
console.log('pairing code', code);

const init = await mcp('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'qa-mcp-e2e', version: '1' } });
console.log('server', init.result.serverInfo.name, init.result.protocolVersion);
await mcp('notifications/initialized', {}, true);
const tools = (await mcp('tools/list', {})).result.tools; console.log('tools', tools.map((t) => t.name).join(' '));
const sum = (await tool('get_city_summary', {})).data;
const blocked = await tool('zone_area', { zone: 'mixed', x0: 0, z0: 0, x1: 10, z1: 10 });   // before the player allows building
await page.check('#mcpSec [data-m="allow"]'); await page.click('#menuClose');
const soma = sum.places.find((p) => p.name === 'soma');
// south of Market the grid turns to run parallel to Market Street: blocks 96 m by 176 m at 45 degrees
const area = (await tool('get_area', { place: 'soma', radius: 400 })).data;
const ang = -45, t = (ang * Math.PI) / 180, ux = Math.cos(t), uz = Math.sin(t), vx = -uz, vz = ux, W = 4 * 96, H = 6 * 176;
const ox = soma.x - (ux * W + vx * H) / 2, oz = soma.z - (uz * W + vz * H) / 2, cx = soma.x, cz = soma.z;
await page.evaluate(([x, z]) => window.game.rig.set(x, z, 1500, 0.62, 0.9, true), [cx, cz]); await page.waitForTimeout(2500);
await shot(page, join(out, '02-before.png'));
const road = await tool('place_road', { type: 'street', grid: { x: ox, z: oz, blocks_x: 4, blocks_z: 6, block_w: 96, block_h: 176, angle: ang } });
const corner = (u, v) => [Math.round(ox + ux * u + vx * v), Math.round(oz + uz * u + vz * v)];
const zoned = await tool('zone_area', { zone: 'mixed', polygon: [corner(0, 0), corner(W, 0), corner(W, H), corner(0, H)] });
// a block at the middle of the grid (the second across, the third down), inset from the kerbs
const blk = (u0, v0, u1, v1, m = 9) => [corner(u0 + m, v0 + m), corner(u1 - m, v0 + m), corner(u1 - m, v1 - m), corner(u0 + m, v1 - m)];
const [bx, bz] = corner(144, 440);
const plaza = await tool('smart_fill', { prompt: 'a plaza in the middle of the neighborhood with a fountain', polygon: blk(96, 352, 192, 528) });
const extra = await tool('place_structure', { key: 'fountain', x: bx + 150, z: bz + 150 });
const undo = await tool('undo', {});
const time = await tool('run_time', { days: 4 });
const after = (await tool('get_area', { x0: cx - 400, z0: cz - 400, x1: cx + 400, z1: cz + 400 })).data;
await page.evaluate(([x, z]) => window.game.rig.set(x, z, 1500, 0.62, 0.9, true), [cx, cz]); await page.waitForTimeout(3000);
await shot(page, join(out, '03-after.png'));
await page.evaluate(([x, z]) => window.game.rig.set(x, z, 420, 0.62, 0.8, true), [bx, bz]); await page.waitForTimeout(3000);
await shot(page, join(out, '04-plaza.png'));
await page.click('#cityBtn'); await page.click('#tabs [data-tab="feed"], #tabs button:has-text("Feed")').catch(() => {}); await page.waitForTimeout(1200);
await shot(page, join(out, '05-feed.png'));
const undoBtn = await page.evaluate(() => window.game.undo.peek());
await context.close(); await browser.close();

const result = { code, protocol: init.result.protocolVersion, tools: tools.length, blockedBeforeAllow: blocked.error, road: road.data, zoned: zoned.data, plaza: plaza.data, undo: undo.data, run_time: time.data, after: { residents: after.residents, jobs: after.jobs, buildings: after.buildings }, playerUndoNext: undoBtn };
writeFileSync(join(out, 'session.json'), JSON.stringify({ result, transcript }, null, 1));
saveConsole(out, logs, 'mcp-e2e'); console.log(JSON.stringify(result, null, 1));
const bad = problems(logs); if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; }
