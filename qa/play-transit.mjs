// Draws a cable car line and a ferry line by hand with the Transit tool, removes a line with its chip, and undoes
// the removal. Real clicks throughout; checks city.lines, the vehicles on screen and that ferries stay on the water.
//   node qa/play-transit.mjs [--out qa/screenshots/phase-4/transit]
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, problems } from './capture.mjs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const out = o.out || 'qa/screenshots/transit';
const browser = await launch(), logs = [], { page } = await openPage(browser, { logs });
let n = 1; const res = {};
const snap = async (name) => { await advance(page, 300); return shot(page, join(out, `${String(n++).padStart(2, '0')}-${name}.png`)); };
const lines = () => page.evaluate(() => window.game.city.lines.map((l) => `${l.id}:${l.type}:${l.name}:${l.stops.length / 2}`));
const toScreen = (p) => page.evaluate(([x, z]) => window.game.worldToScreen(x, z), p);
const view = (x, z, d) => page.evaluate(([x, z, d]) => { const r = window.game.rig; r.set(x, z, d, r.gYaw, 1.35, true); }, [x, z, d]);

await startCity(page, { city: 'market', money: 'budget' }); await setTime(page, 13, 'real');
await page.evaluate(() => window.game.setSpeed(0));
res.start = await lines();

// cable car: three stops along a long street in the district
const cable = await page.evaluate(() => {
  const g = window.game, t = g.rig.gTarget, mid = (s) => [(s.pts[0] + s.pts[s.pts.length - 2]) / 2, (s.pts[1] + s.pts[s.pts.length - 1]) / 2];
  const streets = [...g.roads.segs.values()].filter((s) => s.type === 'street' && s.len > 40).map(mid);
  const a = streets.sort((p, q) => Math.hypot(p[0] - t.x, p[1] - t.z) - Math.hypot(q[0] - t.x, q[1] - t.z))[0];
  const far = (p, lo, hi) => streets.filter((q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return d > lo && d < hi; });
  const b = far(a, 180, 320)[0], c = far(a, 360, 600).filter((q) => Math.hypot(q[0] - b[0], q[1] - b[1]) > 180)[0];
  return [b, a, c];
});
await view((cable[0][0] + cable[2][0]) / 2, (cable[0][1] + cable[2][1]) / 2, 1100);
await page.click('.toolbar [data-tool="transit"]'); await page.click('#options [data-act="lineType"][data-v="cable"]');
for (const p of cable) { const s = await toScreen(p); await page.mouse.click(s[0], s[1]); await advance(page, 100); }
res.cableDraft = await page.evaluate(() => (window.game.tools.state.lineDraft || []).length / 2);
await page.click('#options [data-act="finish"]'); await advance(page, 300);
res.afterCable = await lines(); res.treasuryAfterCable = await page.evaluate(() => Math.round(window.game.city.treasury));
await snap('cable-line');

// ferry: landings at the Ferry Building, Treasure Island and Fisherman's Wharf, then Enter
// landings: the nearest point on the shore (|coast distance| under 50 m) to the Ferry Building, Treasure Island and Fisherman's Wharf
const ferry = await page.evaluate(async () => { const T = await import('/js/terrain.js'); return [[-122.3925, 37.7957], [-122.3725, 37.8215], [-122.4165, 37.8088]].map(([lo, la]) => { const [x0, z0] = window.game.ll(lo, la); for (let r = 0; r < 600; r += 10) for (let a = 0; a < 24; a++) { const x = x0 + Math.cos((a * Math.PI) / 12) * r, z = z0 + Math.sin((a * Math.PI) / 12) * r; if (Math.abs(T.coastDist(x, z)) < 50) return [x, z]; } return [x0, z0]; }); });
await view(ferry.reduce((s, p) => s + p[0], 0) / 3, ferry.reduce((s, p) => s + p[1], 0) / 3, 5200);
await page.click('#options [data-act="lineType"][data-v="ferry"]');
for (const p of ferry) { const s = await toScreen(p); await page.mouse.click(s[0], s[1]); await advance(page, 100); }
res.ferryDraft = await page.evaluate(() => (window.game.tools.state.lineDraft || []).length / 2);
await page.keyboard.press('Enter'); await advance(page, 300);
res.afterFerry = await lines();
// run a little and check the ferries stay on the water
await page.evaluate(() => { const g = window.game; g.setSpeed(1); window.advanceTime(20000); g.setSpeed(0); });
res.vehicles = await page.evaluate(() => window.game.life.counts());
// sample where the ferry boats actually are, over a few minutes of play: their instanced mesh holds 20 boats
res.ferryOnWater = await page.evaluate(async () => {
  const T = await import('/js/terrain.js'), g = window.game, m = []; g.scene.traverse((o) => { if (o.isInstancedMesh && o.instanceMatrix.count === 20) m.push(o); });
  const boats = m[0]; if (!boats) return null; let all = 0, dry = 0; const e = boats.instanceMatrix.array; g.setSpeed(1);
  for (let t = 0; t < 12; t++) { window.advanceTime(5000); for (let k = 0; k < boats.count; k++) { const x = e[k * 16 + 12], z = e[k * 16 + 14]; all++; if (T.heightAt(x, z) > 0.5 && T.coastDist(x, z) > 30) dry++; } }
  g.setSpeed(0); return { samples: all, onLand: dry };
});
await snap('ferry-line');

// remove the cable car line with its chip, then undo the removal
const cableId = await page.evaluate(() => window.game.city.lines.filter((l) => l.type === 'cable').at(-1).id);   // the line drawn above
await page.click(`#options [data-act="rmline"][data-v="${cableId}"]`); await advance(page, 300);
res.afterRemove = await lines();
await page.keyboard.press('Control+z'); await advance(page, 300);
res.afterUndo = await lines();
await page.keyboard.press('Control+Shift+z'); await advance(page, 300);
res.afterRedo = await lines();
await page.keyboard.press('Control+z'); await advance(page, 300);
res.final = await lines();
await snap('after-undo');

await browser.close();
saveConsole(out, logs, `play-transit.mjs ${process.argv.slice(2).join(' ')}`);
res.problems = problems(logs);
console.log(JSON.stringify(res, null, 1));
