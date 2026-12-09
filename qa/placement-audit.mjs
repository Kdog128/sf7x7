// Phase 11 placement and snapping audit. Lays out a test arena of roads on open land beside the Market Street starter
// (a straight street, a 30° diagonal, a curve, an avenue × street corner, two streets 44 m apart) and measures:
//   buildings (the same snap the Build tool's ghost uses): the gap from the kerb, the angle to the street, which street
//     a lot faces at a corner, switches while the cursor jitters between the two close streets, the front line of a
//     row of three, and a landmark on the curve;
//   roads (real mouse clicks with the Roads tool): a start 5 m from a junction, an end 6 m short of a street at 37°, a
//     4 m segment, a line 3° off parallel 20 m from a street, one 87° off a street, and an end 6 m from a midpoint.
// Writes qa/placement/<label>.json and a screenshot per case under qa/screenshots/<out>/.
//   node qa/placement-audit.mjs --label before --base http://localhost:3001 [--out phase-11] [--video DIR]
import { launch, openPage, ready, setTime, advance, shot } from './capture.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const label = o.label || 'after', base = o.base || 'http://localhost:3000', out = join('qa/screenshots', o.out || 'phase-11');
mkdirSync(out, { recursive: true }); mkdirSync('qa/placement', { recursive: true });
const browser = await launch(), { page, context, logs } = await openPage(browser, { seed: 7, video: o.video || null });   // --video DIR records the whole run
await page.goto(`${base}/?start=market&go=1&permits=off`); await ready(page);
await page.evaluate(() => { const g = window.game; g.city.cfg.tips = false; document.getElementById('tip').hidden = true; g.setSpeed(0); });
await setTime(page, 13, 'real');

// the arena: free land 700 × 640 m near the starter, its roads laid with the game's own road code
const A = await page.evaluate(async () => {
  const W = await import('/js/world.js'), R = await import('/js/roads.js'), g = window.game, t = g.rig.target;
  const free = (x, z) => { const i = W.toI(x), j = W.toJ(z); if (!W.inGrid(i, j)) return false; const q = j * W.GX + i; return W.land[q] && !W.road[q] && !W.bid[q]; };
  let O = null;
  for (let r = 700; r < 4000 && !O; r += 100) for (let a = 0; a < 24 && !O; a++) {
    const x = t.x + Math.cos((a * Math.PI) / 12) * r, z = t.z + Math.sin((a * Math.PI) / 12) * r; let ok = true;
    for (let dx = -360; dx <= 360 && ok; dx += 16) for (let dz = -330; dz <= 330 && ok; dz += 16) if (!free(x + dx, z + dz)) ok = false;
    if (ok) O = { x, z };
  }
  if (!O) return null;
  const P = (dx, dz) => [O.x + dx, O.z + dz], c30 = Math.cos(Math.PI / 6), s30 = Math.sin(Math.PI / 6);
  const add = (type, pts) => { g.roads.add(type, pts); return pts; };
  const S = {
    straight: add('street', [...P(-300, -220), ...P(-60, -220)]),
    diagonal: add('street', [...P(60, -150), ...P(60 + 240 * c30, -150 - 240 * s30)]),
    curve: add('street', R.bezier({ x: O.x - 300, z: O.z - 20 }, { x: O.x - 180, z: O.z - 130 }, { x: O.x - 60, z: O.z - 20 })),
    avenue: add('avenue', [...P(60, 20), ...P(300, 20)]), cross: add('street', [...P(180, -60), ...P(180, 100)]),
    closeA: add('street', [...P(-300, 160), ...P(-60, 160)]), closeB: add('street', [...P(-300, 204), ...P(-60, 204)]),
    ref: add('street', [...P(60, 220), ...P(300, 220)]),
    odd: add('street', [...P(70, 320), ...P(70 + 100 * Math.cos(0.6458), 320 - 100 * Math.sin(0.6458))]),   // 37°: not a multiple of 15°
  };
  window.advanceTime(500);
  return { O, S };
});
if (!A) throw new Error('no free land for the arena');
const shotAt = async (name, x, z, dist = 260) => { await page.evaluate(([x, z, d]) => window.game.rig.set(x, z, d, 0, 1.553, true), [x, z, dist]); await advance(page, 400); await shot(page, join(out, `${label}-${name}.png`)); };

// ---- buildings ------------------------------------------------------------------------------------------
const B = await page.evaluate(async ({ O, S }) => {
  const P = await import('/js/place.js'), R = await import('/js/roads.js'), S2 = await import('/js/structures.js'), g = window.game, CELL = 8, MAP = (await import('/js/terrain.js')).MAP;
  const tools = g.tools, lotFor = tools.lotFor ? (k, x, z) => tools.lotFor(k, { x, z }) : (k, x, z) => P.snapToStreet(g, k, x, z, 70);
  const centre = (L) => (L.yaw ? [L.cx, L.cz] : [MAP.minX + (L.i + L.w / 2) * CELL, MAP.minZ + (L.j + L.d / 2) * CELL]);
  const FA = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
  // gap: front face to the kerb (road half width plus sidewalk), angle: facing vs the direction to the street
  function measure(k, L) {
    // the street the lot faces: the one in front of its front face
    const [cx, cz] = centre(L), c = S2.CAT[k], deep = ((L.front & 1 ? c.w : c.d) * CELL) / 2, face = FA[L.front] + (L.yaw || 0);
    const n = g.roads.nearestSeg(cx + Math.cos(face) * (deep + 8), cz + Math.sin(face) * (deep + 8), 30) || g.roads.nearestSeg(cx, cz, 200); if (!n) return null;
    const rt = R.ROAD_TYPES[n.seg.type], dist = Math.abs((n.x - cx) * -n.dz + (n.z - cz) * n.dx);   // to the centreline, across it
    const want = Math.atan2(n.z - cz, n.x - cx); let da = Math.abs(face - want) % (2 * Math.PI); if (da > Math.PI) da = 2 * Math.PI - da;
    return { seg: n.seg.id, type: n.seg.type, gap: +(dist - deep - rt.half - rt.walk).toFixed(1), angle: +((da * 180) / Math.PI).toFixed(1) };
  }
  const along = (pts, t, off) => { const n = pts.length / 2 - 1, f = t * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, x0 = pts[i * 2], z0 = pts[i * 2 + 1], x1 = pts[i * 2 + 2], z1 = pts[i * 2 + 3], dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz); return [x0 + dx * u + (-dz / l) * off, z0 + dz * u + (dx / l) * off]; };
  const stats = (a) => { const v = a.filter((x) => x != null); const m = v.reduce((s, x) => s + x, 0) / v.length; return { n: v.length, min: Math.min(...v), max: Math.max(...v), spread: +(Math.max(...v) - Math.min(...v)).toFixed(1), mean: +m.toFixed(1) }; };
  const res = {};
  for (const name of ['straight', 'diagonal', 'curve']) {
    const gaps = [], angles = [];
    for (let t = 0.15; t <= 0.86; t += 0.07) for (const off of [-24, -30, -38]) { const [x, z] = along(S[name], t, off), L = lotFor('police', x, z), m = L && measure('police', L); if (m) { gaps.push(m.gap); angles.push(m.angle); } }
    res[name] = { gap: stats(gaps), angle: stats(angles) };
  }
  // corner: the quadrant between the avenue and the cross street; which street does the lot face?
  const corner = [];
  for (const [dx, dz] of [[24, 26], [30, 30], [26, 40], [40, 28], [-26, 30], [-34, 34]]) { const L = lotFor('police', O.x + 180 + dx, O.z + 20 + dz), m = L && measure('police', L); corner.push(m ? m.type : null); }
  res.corner = { faces: corner, avenue: corner.filter((t) => t === 'avenue').length, of: corner.length };
  // two close streets: the cursor jitters ±0.6 m around the line halfway between them
  const mid = O.z + 182; let last = null, switches = 0;
  for (let k = 0; k < 40; k++) { const L = lotFor('police', O.x - 180 + k * 0.4, mid + (k % 2 ? 0.6 : -0.6)), m = L && measure('police', L); if (m) { if (last != null && m.seg !== last) switches++; last = m.seg; } }
  res.close = { switches, of: 39 };
  // a row of three along the straight street, the middle one hovered 8 m further back
  const row = [[0.25, -26], [0.5, -34], [0.75, -26]].map(([t, off]) => { const [x, z] = along(S.straight, t, off), L = lotFor('police', x, z); return L && measure('police', L).gap; });
  res.row = { gaps: row, spread: +(Math.max(...row) - Math.min(...row)).toFixed(1) };
  // a landmark on the curve
  const lm = []; for (let t = 0.2; t <= 0.8; t += 0.1) { const [x, z] = along(S.curve, t, -40), L = lotFor('coit', x, z), m = L && measure('coit', L); if (m) lm.push(m.angle); }
  res.landmarkCurve = { angle: stats(lm) };
  return res;
}, A);

// ghosts for the screenshots: hover with the real mouse, Build tool, the police station
async function hover(x, z) { const s = await page.evaluate(([x, z]) => window.game.worldToScreen(x, z), [x, z]); await page.mouse.move(s[0], s[1]); await advance(page, 120); }
await page.click('.toolbar [data-tool="build"]'); await page.click('#options [data-act="buildCat"][data-v="service"]'); await page.click('#options [data-act="buildKey"][data-v="police"]');
for (const [name, x, z, hx, hz] of [['straight', -180, -220, -180, -250], ['diagonal', 160, -210, 170, -175], ['curve', -180, -80, -180, -50], ['corner', 180, 20, 210, 50], ['close', -180, 182, -180, 182]]) {
  await page.evaluate(([x, z]) => window.game.rig.set(x, z, 260, 0, 1.553, true), [A.O.x + x, A.O.z + z]); await advance(page, 300);
  await hover(A.O.x + hx, A.O.z + hz); await shot(page, join(out, `${label}-build-${name}.png`));
}
await page.keyboard.press('Escape'); await page.click('.toolbar [data-tool="inspect"]');

// ---- roads: real clicks with the Roads tool ---------------------------------------------------------------
await page.click('.toolbar [data-tool="road"]');
const before = () => page.evaluate(() => [...window.game.roads.segs.keys()]);
async function draw(name, pts, camX, camZ) {
  await page.evaluate(([x, z]) => window.game.rig.set(x, z, 420, 0, 1.553, true), [camX, camZ]); await advance(page, 300);
  const ids0 = new Set(await before());
  if (await page.evaluate(() => window.game.tools.state.tool) !== 'road') await page.click('.toolbar [data-tool="road"]');   // Esc with no chain drops back to Inspect
  for (const [x, z] of pts) { const s = await page.evaluate(([x, z]) => window.game.worldToScreen(x, z), [x, z]); await page.mouse.move(s[0], s[1]); await advance(page, 80); await page.mouse.click(s[0], s[1]); await advance(page, 80); }
  await shot(page, join(out, `${label}-road-${name}.png`)); await page.keyboard.press('Escape'); await advance(page, 100);
  return page.evaluate((ids) => { const g = window.game, segs = [...g.roads.segs.values()].filter((s) => !ids.includes(s.id)); return segs.map((s) => ({ id: s.id, type: s.type, len: +s.len.toFixed(1), a: [s.pts[0], s.pts[1]], b: [s.pts.at(-2), s.pts.at(-1)] })); }, [...ids0]);
}
const O = A.O, Rr = {};
const nodeGap = (p) => page.evaluate(([x, z]) => { const n = window.game.roads.nearestNode(x, z, 100); return n ? +Math.hypot(n.x - x, n.z - z).toFixed(1) : null; }, p);
const ang = (s) => Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0]);
// 1. start 5 m from the corner junction (180, 20), out to open land
{ const s = await draw('near-junction', [[O.x + 184, O.z + 23], [O.x + 280, O.z + 120]], O.x + 220, O.z + 60); const first = s[0]; Rr.nearJunction = { created: s.length, startGap: first ? await nodeGap(first.a) : null }; }
// 2. from open land toward the ref street at 37°, stopping 6 m short of it
{ const ex = O.x + 160, ez = O.z + 214, a = (37 * Math.PI) / 180; const s = await draw('short-of-street', [[ex - Math.cos(a) * 120, ez - Math.sin(a) * 120], [ex, ez]], O.x + 140, O.z + 180);
  const end = s.length ? s.reduce((p, q) => (q.len > p.len ? q : p)).b : null; Rr.shortOfStreet = { created: s.length, endToStreet: end ? await page.evaluate(([x, z]) => { const n = window.game.roads.nearestSeg(x, z, 50); return n ? +Math.hypot(n.x - x, n.z - z).toFixed(1) : null; }, end) : null }; }
// 3. a 4 m segment in open land
{ const s = await draw('tiny', [[O.x + 240, O.z + 280], [O.x + 244, O.z + 280]], O.x + 240, O.z + 280); Rr.tiny = { created: s.length, lens: s.map((q) => q.len) }; }
const deg = (a) => { let d = Math.abs((a * 180) / Math.PI) % 180; return +Math.min(d, 180 - d).toFixed(1); };
// 4. 3° off parallel to the 37° street, 20 m from it
{ const a0 = -0.6458, a = a0 + (3 * Math.PI) / 180, sx = O.x + 70 + 20 * Math.sin(-a0), sz = O.z + 320 + 20 * Math.cos(a0);
  const s = await draw('near-parallel', [[sx - 20, sz + 10], [sx - 20 + Math.cos(a) * 90, sz + 10 + Math.sin(a) * 90]], O.x + 110, O.z + 290);
  const q = s.sort((p, r) => r.len - p.len)[0]; Rr.nearParallel = { created: s.length, angleToStreet: q ? deg(ang(q) - a0) : null }; }
// 5. 87° off the ref street, starting on it, ending on open land
{ const a = (-87 * Math.PI) / 180; const s = await draw('near-perpendicular', [[O.x + 120, O.z + 220], [O.x + 120 + Math.cos(a) * 70, O.z + 220 + Math.sin(a) * 70]], O.x + 120, O.z + 180);   // clear of other ends
  const e = [O.x + 120 + Math.cos(a) * 70, O.z + 220 + Math.sin(a) * 70], gap = (q) => Math.min(Math.hypot(q.a[0] - e[0], q.a[1] - e[1]), Math.hypot(q.b[0] - e[0], q.b[1] - e[1]));
  const q = s.slice().sort((p, r) => gap(p) - gap(r))[0];   // the new road: the piece whose free end is by the second click
  Rr.nearPerpendicular = { created: s.length, angleToStreet: q ? deg(ang(q)) : null }; }
// 6. end 6 m from the midpoint of the straight street, from open land
{ const mx = O.x - 180, mz = O.z - 220; const s = await draw('near-midpoint', [[mx + 10, mz + 110], [mx + 6, mz + 6]], mx, mz + 50);
  const end = s.length ? s.at(-1).b : null; Rr.nearMidpoint = { created: s.length, endToMidpoint: end ? +Math.hypot(end[0] - mx, end[1] - mz).toFixed(1) : null }; }
await page.keyboard.press('Escape'); await page.click('.toolbar [data-tool="inspect"]');
await shotAt('arena', O.x, O.z, 900);
const result = { label, base, buildings: B, roads: Rr, problems: logs.filter((l) => /\[(error|pageerror)\]/.test(l)) };
writeFileSync(`qa/placement/${label}.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
await context.close(); await browser.close();
