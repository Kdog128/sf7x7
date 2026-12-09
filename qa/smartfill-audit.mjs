// Smart-fill audit: six kinds of area, each prompted in plain English through the real Build > Smart-fill UI.
// Clears the area, frames it, drags over it with the mouse and screenshots the empty area and the result.
//
//   node qa/smartfill-audit.mjs --out qa/screenshots/phase-12/before [--mode before|after] [--cases plaza,park]
//
// before: the Smart-fill that shipped before Phase 12 (prompt, Apply, drag).
// after:  Smart-fill 2.0 (prompt, drag, preview, Accept). Runs with ?designmock=1 so the plan comes from the
//         mock planner instead of a live Claude call; the placement engine is the same either way.
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, compress, problems } from './capture.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

// rect: cell box [i0, j0, i1, j1] on the default region map. keep: structure keys left standing.
export const CASES = [
  { k: 'plaza', city: 'market', rect: [917, 787, 929, 796], prompt: 'cozy plaza with a café feel', view: [0.62, 0.62, 300] },
  { k: 'park', city: 'mission', rect: [803, 1012, 815, 1028], prompt: 'Dolores Park on a Saturday', view: [0.62, 0.6, 380] },
  { k: 'waterfront', city: 'market', rect: [1043, 745, 1056, 775], prompt: 'a waterfront promenade with seats facing the bay', view: [2.2, 0.6, 420] },
  { k: 'corner', city: 'mission', rect: [829, 992, 834, 997], prompt: 'a little corner parklet with a bench and a tree', view: [0.62, 0.62, 170] },
  { k: 'block', city: 'sunset', rect: [300, 1031, 310, 1050], prompt: 'turn this empty block into a park for the neighbors', view: [0.62, 0.6, 380] },
  { k: 'hilltop', city: 'northbeach', rect: [936, 654, 947, 664], prompt: 'hilltop lookout with benches facing the bay', keep: ['coit'], view: [0.9, 0.6, 330] },
];

function args() {
  const a = process.argv.slice(2), o = {};
  for (let k = 0; k < a.length; k++) if (a[k].startsWith('--')) o[a[k].slice(2)] = a[k + 1] && !a[k + 1].startsWith('--') ? a[++k] : '1';
  return o;
}

// bulldoze and de-zone the area so every case starts from bare land, then drop the undo history
async function clearArea(page, c) {
  return page.evaluate(async ([r, keep]) => {
    const W = await import('./js/world.js'), g = window.game, ids = new Set();
    for (let j = r[1]; j <= r[3]; j++) for (let i = r[0]; i <= r[2]; i++) { const o = j * W.GX + i; if (W.bid[o]) ids.add(W.bid[o]); W.zone[o] = 0; }
    for (const id of ids) { const b = W.buildings.get(id); if (b && !keep.includes(b.sp)) W.removeBuilding(id); }
    W.refreshOverlay(r[0] - 1, r[1] - 1, r[2] + 1, r[3] + 1); W.state.hooks.cellsChanged(r[0] - 1, r[1] - 1, r[2] + 1, r[3] + 1);
    g.undo.clear(); g.setSpeed(0); return ids.size;
  }, [c.rect, c.keep || []]);
}
const centre = (page, r) => page.evaluate(async (r) => { const T = await import('./js/terrain.js'); return [T.MAP.minX + ((r[0] + r[2] + 1) / 2) * 8, T.MAP.minZ + ((r[1] + r[3] + 1) / 2) * 8]; }, r);
async function frame(page, c, pitch) {
  const [x, z] = await centre(page, c.rect);
  await page.evaluate(([x, z, v, p]) => window.game.rig.set(x, z, v[2], v[0], p ?? v[1], true), [x, z, c.view, pitch]);
  await advance(page, 500);
}
// count of each decor key inside the area
const tally = (page, r) => page.evaluate(async (r) => {
  const W = await import('./js/world.js'), seen = new Set(), out = {};
  for (let j = r[1]; j <= r[3]; j++) for (let i = r[0]; i <= r[2]; i++) { const id = W.bid[j * W.GX + i]; if (!id || seen.has(id)) continue; seen.add(id); const b = W.buildings.get(id); if (b && b.sp) out[b.sp] = (out[b.sp] || 0) + 1; }
  return out;
}, r);
// drag over the area with the real mouse, from corner to corner, seen from above so the corners are easy to hit
async function dragArea(page, c) {
  await frame(page, c, 1.2);
  const pts = await page.evaluate(async (r) => {
    const T = await import('./js/terrain.js'), g = window.game, x0 = T.MAP.minX + r[0] * 8 + 3, z0 = T.MAP.minZ + r[1] * 8 + 3, x1 = T.MAP.minX + (r[2] + 1) * 8 - 3, z1 = T.MAP.minZ + (r[3] + 1) * 8 - 3;
    return [g.worldToScreen(x0, z0), g.worldToScreen(x1, z1)];
  }, c.rect);
  await page.mouse.move(pts[0][0], pts[0][1]); await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(pts[0][0] + ((pts[1][0] - pts[0][0]) * k) / 8, pts[0][1] + ((pts[1][1] - pts[0][1]) * k) / 8);
  await page.mouse.up();
}

export async function runCase(browser, c, { out, mode, n, logs }) {
  const extra = mode === 'after' ? { designmock: '1' } : {};
  const { page, context } = await openPage(browser, { logs });
  logs.push(`---- ${mode} ${c.k} (${c.city}) "${c.prompt}"`);
  await startCity(page, { city: c.city, extra }); await setTime(page, 13);
  await clearArea(page, c);
  await page.click('#toolbar [data-tool="build"]');
  await page.click('#options [data-act="buildCat"][data-v="fill"]');
  await page.fill('#fillPrompt', c.prompt);
  const files = [];
  if (mode === 'before') {
    await page.click('#options [data-act="prompt"]');
    await page.waitForTimeout(400);
    await dragArea(page, c);
  } else {
    await dragArea(page, c);
    await page.waitForFunction(() => window.game.designer && window.game.designer.pending, null, { timeout: 20000 });
    await frame(page, c); files.push(await shot(page, join(out, `${String(n).padStart(2, '0')}-${c.k}-preview.png`)));
    await page.click('#designBar [data-d="accept"]');
  }
  await advance(page, 1200);
  await page.evaluate(() => window.game.tools.setTool('inspect'));   // hides the options bar for the result shot
  await frame(page, c);
  files.push(await shot(page, join(out, `${String(n).padStart(2, '0')}-${c.k}-${mode}.png`)));
  const items = await tally(page, c.rect), canUndo = await page.evaluate(() => window.game.undo.canUndo());
  await context.close();
  return { case: c.k, prompt: c.prompt, items, canUndo, files };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const o = args(), mode = o.mode || 'before', out = o.out || `qa/screenshots/phase-12/${mode}`, only = o.cases ? o.cases.split(',') : null;
  const browser = await launch(), logs = [], rows = [];
  let n = 1;
  for (const c of CASES) { if (only && !only.includes(c.k)) { n++; continue; } const r = await runCase(browser, c, { out, mode, n: n++, logs }); rows.push(r); console.log(JSON.stringify(r)); }
  await browser.close();
  writeFileSync(join(out, 'results.json'), JSON.stringify(rows, null, 2));
  saveConsole(out, logs, `smartfill-audit ${mode}`); compress(out);
  const bad = problems(logs); if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; }
}
