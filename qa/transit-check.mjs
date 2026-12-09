// Phase 15 check in the real game: BART unlocks with the nearby cities, the BART and Caltrain presets build, BART runs
// mostly underground, a line is edited through the Transit tool (drag a stop with the mouse, undo, split, extend,
// vehicles, colour), the Transit tab and the upzoning policy work, and lines survive a save round trip.
//
//   node qa/transit-check.mjs [--out qa/screenshots/phase-15]
import { launch, openPage, startCity, setTime, advance, shot, saveConsole, problems } from './capture.mjs';
import { join } from 'node:path';

const a = process.argv.slice(2), out = a.includes('--out') ? a[a.indexOf('--out') + 1] : 'qa/screenshots/phase-15';
const results = [], check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`); };
const browser = await launch(), logs = [];
const { page, context } = await openPage(browser, { logs });
await startCity(page, { city: 'market' }); await setTime(page, 13);
const lines = () => page.evaluate(() => window.game.city.lines.map((l) => ({ id: l.id, type: l.type, name: l.name, n: l.stops.length / 2, color: l.color, vehicles: l.vehicles, headway: l.sim && l.sim.headway, stops: l.stops.slice() })));

// 1. unlocks and presets
check('BART is locked before Daly City or Oakland opens', await page.evaluate(() => window.game.transit.addPreset('bart') === null));
await page.evaluate(() => window.game.openAllAreas());
const bart = await page.evaluate(() => { const g = window.game, l = g.transit.addPreset('bart'); return l && { id: l.id, n: l.stops.length / 2, under: g.transit.undergroundShare(l) }; });
check('the BART preset builds once the East Bay is open', bart && bart.n >= 10, bart && `${bart.n} stations`);
check('BART runs mostly underground: tunnels in the city, the tube under the bay', bart && bart.under > 0.5, bart && `${Math.round(bart.under * 100)}% of the route`);
const cal = await page.evaluate(() => { const l = window.game.transit.addPreset('caltrain'); return l && l.stops.length / 2; });
check('the Caltrain preset builds from 4th and King', cal >= 3, `${cal} stations`);
const metro = await page.evaluate(() => { const g = window.game, l = g.city.lines.find((q) => q.type === 'metro'); return l ? Math.round(g.transit.undergroundShare(l) * 100) : -1; });
check('the Market Street metro runs in the subway', metro > 50, `${metro}% underground`);

// 2. edit a line through the Transit tool
await page.click('#toolbar [data-tool="transit"]');
const f = (await lines()).find((l) => l.type === 'metro');
await page.click(`#options [data-act="lineSel"][data-v="${f.id}"]`);
check('clicking a line chip selects it for editing', await page.evaluate(() => !!window.game.tools.state.lineSel) && await page.isVisible('#options [data-act="lineSplit"]'));
const k = 2, [sx, sz] = [f.stops[k * 2], f.stops[k * 2 + 1]];
await page.evaluate(([x, z]) => window.game.rig.set(x, z, 700, 0.62, 1.1, true), [sx, sz]); await advance(page, 400);
const p0 = await page.evaluate(([x, z]) => window.game.worldToScreen(x, z), [sx, sz]), target = await page.evaluate(([x, z]) => { const g = window.game, s = g.roads.nearestSeg(x + 90, z + 60, 120); return g.worldToScreen(s.x, s.z); }, [sx, sz]);
await page.mouse.move(p0[0], p0[1]); await page.mouse.down(); for (let q = 1; q <= 10; q++) await page.mouse.move(p0[0] + ((target[0] - p0[0]) * q) / 10, p0[1] + ((target[1] - p0[1]) * q) / 10); await page.mouse.up(); await advance(page, 200);
const moved = (await lines()).find((l) => l.id === f.id), d = Math.hypot(moved.stops[k * 2] - sx, moved.stops[k * 2 + 1] - sz);
check('dragging a stop with the mouse moves it', d > 30, `${Math.round(d)} m`);
await page.click('#undoBtn'); await advance(page, 100);
const back = (await lines()).find((l) => l.id === f.id);
check('undo puts the stop back', back.stops[k * 2] === sx && back.stops[k * 2 + 1] === sz);
await page.click(`#options [data-act="lineSel"][data-v="${f.id}"]`);
await page.click('#options [data-act="lineVeh"][data-v="1"]'); await page.click('#options [data-act="lineVeh"][data-v="1"]');
const veh = (await lines()).find((l) => l.id === f.id);
check('more vehicles shorten the wait', veh.vehicles === (back.vehicles || 1) + 2 && veh.headway < back.headway, `${back.headway} → ${veh.headway} min`);
await page.click('#options [data-act="lineColor"][data-v="#8a5fc8"]');
check('a swatch recolours the line', (await lines()).find((l) => l.id === f.id).color === '#8a5fc8');
await page.click('#options [data-act="lineExtend"]');
const ends = await page.evaluate((id) => { const g = window.game, l = g.city.lines.find((q) => q.id === id), n = l.stops.length; return [g.worldToScreen(l.stops[n - 2] - 160, l.stops[n - 1] + 120)]; }, f.id);
await page.evaluate(([x, z]) => window.game.rig.set(x, z, 1400, 0.62, 1.1, true), [f.stops[f.stops.length - 2], f.stops[f.stops.length - 1]]); await advance(page, 300);
const pts = await page.evaluate((id) => { const g = window.game, l = g.city.lines.find((q) => q.id === id), n = l.stops.length; const out = []; for (const [dx, dz] of [[-150, 110], [-300, 220]]) { const s = g.roads.nearestSeg(l.stops[n - 2] + dx, l.stops[n - 1] + dz, 150); if (s) out.push(g.worldToScreen(s.x, s.z)); } return out; }, f.id);
for (const p of pts) await page.mouse.click(p[0], p[1]);
await page.click('#options [data-act="finish"]'); await advance(page, 100);
const ext = (await lines()).find((l) => l.id === f.id);
check('Extend adds stops to the end of the line', ext.n === back.n + pts.length, `${back.n} → ${ext.n} stops`); void ends;
await page.click(`#options [data-act="lineSel"][data-v="${f.id}"]`); await page.click('#options [data-act="lineSplit"]');
const mid = await page.evaluate((id) => { const g = window.game, l = g.city.lines.find((q) => q.id === id), k = 2; g.rig.set(l.stops[k * 2], l.stops[k * 2 + 1], 700, 0.62, 1.1, true); return [l.stops[k * 2], l.stops[k * 2 + 1]]; }, f.id); await advance(page, 300);
const mp = await page.evaluate(([x, z]) => window.game.worldToScreen(x, z), mid); await page.mouse.click(mp[0], mp[1]); await advance(page, 100);
const after = await lines();
check('Split cuts the line in two at the clicked stop', after.length === 5 + 1 && after.some((l) => l.name.endsWith('(2)')), after.map((l) => `${l.name}: ${l.n}`).join(', '));
await shot(page, join(out, 'check-edit.png'));

// 3. the Transit tab and the policy
await page.click('#toolbar [data-tool="inspect"]'); await page.evaluate(() => window.advanceDays(1));
await page.click('#cityBtn'); await page.click('#tabs [data-tab="transit"]'); await page.waitForTimeout(400);
const bars = await page.$$eval('#drawerBody .tbar', (e) => e.length);
check('the Transit tab shows riders and crowding for every line', bars === 2 * after.length, `${bars} bars`);
await page.check('#drawerBody [data-trpol]');
check('the "Upzone near transit" switch sets the policy', await page.evaluate(() => !!window.game.city.policies.transitUpzone));
await shot(page, join(out, 'check-tab.png'));

// 4. saves
const saved = await page.evaluate(async () => { const S = await import('./js/save.js'), g = window.game, before = JSON.stringify(g.city.lines.map((l) => [l.type, l.name, l.color, l.vehicles, l.stops.length])); S.deserialize(g, JSON.parse(JSON.stringify(S.serialize(g)))); return before === JSON.stringify(g.city.lines.map((l) => [l.type, l.name, l.color, l.vehicles, l.stops.length])); });
check('lines keep their type, colour, vehicles and stops through a save', saved);
await context.close(); await browser.close();
saveConsole(out, logs, 'transit-check');
const bad = problems(logs); check('no console errors or warnings', !bad.length, bad.slice(0, 3).join(' / '));
const failed = results.filter((r) => !r.ok).length; console.log(`${results.length - failed} of ${results.length} passed`); process.exitCode = failed ? 1 : 0;
