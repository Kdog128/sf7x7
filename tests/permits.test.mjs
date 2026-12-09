// Permit queue and NIMBY hearings (js/permits.js): review timing, appeal odds, and the whole flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, MISSION, W, sim, city } from './harness.mjs';
import { permits, reviewDays, appealOdds, context, permitDay, fastTrack, withdraw, HEIGHT_LIMIT, isApplication } from '../js/permits.js';
import { place, costOf } from '../js/place.js';
import { serialize, deserialize, SAVE_V } from '../js/save.js';

const base = { locked: 0, victorian: 0, light: 0, industrial: 0, core: false, hood: '' };
const tower = (floors, zone = 6) => ({ kind: 'growth', floors, zone });
const none = {};

test('review time grows with height and is shaped by the neighborhood and policies', () => {
  city.cfg.permitFloors = 8;
  assert.ok(reviewDays(tower(30), base, none) > reviewDays(tower(10), base, none), 'taller takes longer');
  assert.ok(reviewDays(tower(12), { ...base, locked: 3, victorian: 4, light: 0.6 }, none) > reviewDays(tower(12), base, none) + 2, 'historic, Victorian, low-density neighbors add time');
  assert.ok(reviewDays(tower(12), { ...base, core: true, industrial: 0.5 }, none) < reviewDays(tower(12), base, none), 'SoMa, downtown and industry are quicker');
  assert.equal(reviewDays(tower(12), base, { designReview: true }), reviewDays(tower(12), base, none) + 2, 'design review adds two game days');
  assert.equal(reviewDays(tower(30), base, { heightLimit: true }), reviewDays(tower(30), base, none) + 2, 'height limits add time over the limit');
  assert.equal(reviewDays(tower(12, 2), base, { byRight: true }), 0, 'by-right housing skips review');
  assert.ok(reviewDays(tower(HEIGHT_LIMIT + 5, 2), base, { byRight: true }) > 0, '... but not above the height limit');
  assert.ok(reviewDays(tower(12, 6), base, { byRight: true }) > 0, '... and not for offices');
  assert.ok(reviewDays(tower(9), { ...base, core: true, industrial: 1 }, none) >= 1, 'never under one day');
  assert.ok(reviewDays({ kind: 'build', key: 'transamerica', floors: 60 }, base, none) >= 4, 'landmarks take at least a year');
});

test('appeal odds: likelier near historic locks, Victorians and low-density zones; rarer downtown and in industry', () => {
  const p = (ctx, pol = none, a = tower(14)) => appealOdds(a, { ...base, ...ctx }, pol);
  assert.ok(p({ locked: 3 }) > p({}) + 0.25);
  assert.ok(p({ victorian: 4 }) > p({}) + 0.08);
  assert.ok(p({ light: 0.8 }) > p({}) + 0.15);
  assert.ok(p({ core: true }) < p({}) - 0.1);
  assert.ok(p({ industrial: 0.6 }) < p({}) - 0.1);
  assert.ok(p({}, { heightLimit: true }, tower(30)) > p({}, none, tower(30)) + 0.15);
  assert.ok(p({ locked: 4, victorian: 6, light: 1 }, { heightLimit: true }, tower(60)) <= 0.85, 'capped');
  assert.ok(p({ core: true, industrial: 1 }) >= 0.03, 'never zero');
  assert.ok(appealOdds({ kind: 'build', key: 'club', floors: 2 }, base, none) > appealOdds({ kind: 'build', key: 'arena', floors: 8 }, base, none), 'a club next door draws more appeals');
});

function towerLot() { const [x, z] = MISSION(); return { i: W.toI(x), j: W.toJ(z), w: 4, d: 4, zone: 6, front: 2 }; }
const stepDays = (n) => { for (let k = 0; k < n; k++) { sim.day++; permitDay(); } };

test('a tall growth building files an application, holds its lot, and is built when approved', () => {
  makeGame(); city.cfg.permits = true; city.cfg.permitFloors = 8; sim.rand = () => 0.99;   // no appeal
  const lot = towerLot();
  for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  assert.equal(sim.permit(lot, 5, 12345, null), true);
  const a = permits.queue[0]; assert.ok(a && a.floors > 8, `queued ${a && a.floors} floors`);
  assert.equal(W.held[lot.j * W.GX + lot.i], 1, 'lot held');
  assert.equal(sim.permit(lot, 5, 999, null), true, 'a second try waits on the first');
  assert.equal(permits.queue.length, 1);
  stepDays(a.total);
  assert.equal(permits.queue.length, 0); assert.equal(a.status, 'approved');
  const b = W.buildings.get(a.built); assert.ok(b && b.floors === a.floors, 'built as reviewed');
  assert.equal(W.held[lot.j * W.GX + lot.i], 0, 'lot released');
  assert.ok(city.feed.some((p) => p.kind === 'permit' && /Approved|Permits issued/.test(p.text)));
});

test('short buildings and reviews switched off skip the queue', () => {
  makeGame(); city.cfg.permits = true; city.cfg.permitFloors = 40;
  assert.equal(sim.permit(towerLot(), 1, 1, null), false, 'under the threshold');
  city.cfg.permits = false; city.cfg.permitFloors = 8;
  assert.equal(sim.permit(towerLot(), 5, 12345, null), false, 'reviews off');
});

test('an appeal adds a hearing, and a hearing can deny: the lot is freed and the owner waits', () => {
  makeGame(); city.cfg.permits = true; city.cfg.permitFloors = 8; sim.rand = () => 0;   // always appeal, always deny
  const lot = towerLot(); for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  sim.permit(lot, 5, 12345, null); const a = permits.queue[0];
  assert.ok(a.appealDay > a.filed);
  let saw = false; for (let k = 0; k < 30 && permits.queue.length; k++) { stepDays(1); if (a.appeal === 'filed') saw = true; }
  assert.ok(saw, 'appeal filed'); assert.equal(a.status, 'denied'); assert.equal(W.held[lot.j * W.GX + lot.i], 0);
  assert.ok(city.feed.some((p) => /appeal/i.test(p.text))); assert.ok(city.feed.some((p) => /Denied|denied/.test(p.text)));
  assert.equal(sim.permit(lot, 5, 777, null), true, 'cool-down: no new tower on that lot for two years'); assert.equal(permits.queue.length, 0, '... and no new application either');
  city.cfg.permitFloors = 60; assert.equal(sim.permit(lot, 1, 3, null), false, 'a building under the threshold may still go up'); city.cfg.permitFloors = 8;
});

test('fast-track: Budget mode pays money, Sandbox spends political capital; the neighbors mind', () => {
  makeGame(); city.cfg.permits = true; sim.rand = () => 0.99;
  const lot = towerLot(); for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  city.cfg.money = 'budget'; city.treasury = 10000; sim.permit(lot, 5, 12345, null);
  const before = city.treasury, moods = (city.moods || []).length;
  assert.equal(fastTrack(permits.queue[0].id), ''); assert.ok(city.treasury < before, 'paid'); assert.equal(permits.queue.length, 0);
  assert.equal(city.moods.length, moods + 1); assert.ok(city.moods.at(-1).v < 0, 'a local satisfaction dip');
  makeGame(); city.cfg.permits = true; city.cfg.money = 'unlimited'; sim.rand = () => 0.99;
  for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  sim.permit(lot, 5, 12345, null); permits.capital = 1;
  assert.match(fastTrack(permits.queue[0].id), /political capital/); permits.capital = 5;
  assert.equal(fastTrack(permits.queue[0].id), ''); assert.equal(permits.capital, 2);
});

test('landmarks and venues the player places file a permit; withdraw and undo give the money back', () => {
  const game = makeGame(); city.cfg.permits = true; city.cfg.money = 'budget'; city.treasury = 100000; sim.rand = () => 0.99;
  const [x, z] = MISSION(), cost = costOf('arena', 16, 16);
  game.undo.begin('build'); const a = place(game, 'arena', W.toI(x), W.toJ(z + 300), 16, 16, 2, { quiet: true }); game.undo.commit();
  assert.ok(isApplication(a), 'an application, not a building'); assert.equal(W.stats.count, 0); assert.equal(city.treasury, 100000 - cost);
  game.undo.undo(); assert.equal(permits.queue.length, 0); assert.equal(city.treasury, 100000, 'undo withdraws and refunds');
  game.undo.redo(); assert.equal(permits.queue.length, 1); assert.equal(city.treasury, 100000 - cost, 'redo files again');
  withdraw(permits.queue[0].id); assert.equal(city.treasury, 100000); assert.equal(permits.queue.length, 0);
  // and an approved one gets built, with no second charge
  place(game, 'arena', W.toI(x), W.toJ(z + 300), 16, 16, 2, { quiet: true }); const b = permits.queue[0]; stepDays(b.total);
  assert.equal(b.status, 'approved'); assert.ok(W.buildings.get(b.built)?.sp === 'arena'); assert.equal(city.treasury, 100000 - cost);
  city.cfg.money = 'unlimited';
});

test('saves keep the queue and its held lots; old saves load with reviews off', () => {
  const game = makeGame(); city.cfg.permits = true; sim.rand = () => 0.99;
  const lot = towerLot(); for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  sim.permit(lot, 5, 12345, null); const a = permits.queue[0], d = JSON.parse(JSON.stringify(serialize(game)));
  assert.equal(d.v, SAVE_V); game.resetCity(); assert.equal(permits.queue.length, 0); assert.equal(W.held[lot.j * W.GX + lot.i], 0);
  deserialize(game, d);
  assert.equal(permits.queue.length, 1); assert.equal(permits.queue[0].floors, a.floors); assert.equal(W.held[lot.j * W.GX + lot.i], 1); assert.equal(city.cfg.permits, true);
  delete d.permits; d.v = 2; delete d.city.cfg.permits; deserialize(game, d);
  assert.equal(permits.queue.length, 0); assert.equal(city.cfg.permits, false, 'a v2 save has reviews off');
  void context;
});

test('a crafted save cannot inject markup into the Permits tab or hang the load', () => {
  const game = makeGame(); city.cfg.permits = true; sim.rand = () => 0.99;
  const lot = towerLot(); for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  sim.permit(lot, 5, 12345, null); const d = JSON.parse(JSON.stringify(serialize(game))), good = d.permits.queue[0];
  d.permits.queue = [
    { ...good, left: '<img src=x onerror=alert(1)>', id: '1" onmouseover="alert(1)', hood: 'x'.repeat(500), appeal: '<b>', hearing: '<i>', odds: 'NaN', turn: { yaw: 0, cx: 0, cz: 0, mw: 1e12, md: 1e12 } },
    { ...good, i: good.i + 20, w: 1e12, d: 1e12 },                 // would loop 1e24 times in hold()
    { ...good, i: 1.5 }, { ...good, kind: 'build', key: '__proto__' }, { ...good, kind: 'evil' }, null, 'x',
  ];
  const t0 = Date.now(); deserialize(game, d); assert.ok(Date.now() - t0 < 2000, 'loads quickly');
  assert.equal(permits.queue.length, 1, 'only the well-formed application stays');
  const a = permits.queue[0];
  assert.equal(a.left, 0); assert.ok(Number.isInteger(a.id) && a.id >= 1); assert.equal(a.hood.length, 60);
  assert.equal(a.appeal, undefined); assert.equal(a.hearing, 0); assert.equal(a.odds, 0); assert.ok(a.turn.mw <= 64 && a.turn.md <= 64);
  assert.ok(permits.nextId > a.id, 'new filings get fresh ids');
});

test('saved ids stay unique, and a map-sized rectangle (a golf course) survives a reload', () => {
  const game = makeGame(); city.cfg.permits = true; sim.rand = () => 0.99;
  const lot = towerLot(); for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  sim.permit(lot, 5, 12345, null); const d = JSON.parse(JSON.stringify(serialize(game))), g = d.permits.queue[0];
  d.permits.nextId = 1;
  d.permits.queue = [{ ...g, id: 7 }, { ...g, i: g.i + 10, id: 7 }, { ...g, i: g.i + 20, id: 'x' }, { ...g, i: g.i + 30, id: 2 },
    { ...g, kind: 'build', key: 'golf', i: 0, j: 0, w: W.GX, d: 90, paid: 300, id: 9 }, { ...g, i: W.GX, w: 4 }];
  deserialize(game, d);
  const ids = permits.queue.map((a) => a.id);
  assert.equal(permits.queue.length, 5, 'only the lot wholly off the grid is dropped');
  assert.equal(new Set(ids).size, ids.length, `unique ids ${ids}`); assert.deepEqual(ids.slice(0, 2), [7, 10]);
  assert.ok(permits.nextId > Math.max(...ids));
  const golf = permits.queue.find((a) => a.key === 'golf'); assert.ok(golf && golf.w === W.GX && golf.d === 90 && golf.paid === 300);
  assert.equal(permits.queue.find((a) => a.id === 10).i, g.i + 10, 'id 10 is the second application, renumbered');
  assert.equal(permits.queue.find((a) => a.id === 7).i, g.i, 'and 7 stays with the first');
});

test('a save with a huge queue loads quickly: at most 200 applications, and held lots no bigger than the map', () => {
  const game = makeGame(); city.cfg.permits = true; sim.rand = () => 0.99;
  const lot = towerLot(); for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  sim.permit(lot, 5, 12345, null); const d = JSON.parse(JSON.stringify(serialize(game))), g = d.permits.queue[0];
  d.permits.queue = Array.from({ length: 50000 }, (_, k) => ({ ...g, i: 0, j: 0, w: W.GX, d: W.GZ, id: k + 1 }));
  let t0 = Date.now(); deserialize(game, d); assert.ok(Date.now() - t0 < 3000, `full-map flood loads in ${Date.now() - t0} ms`);
  assert.equal(permits.queue.length, 2, 'full-map lots stop at twice the map (room for turned boxes); the rest are ignored');
  d.permits.queue = Array.from({ length: 50000 }, (_, k) => ({ ...g, i: (k * 7) % (W.GX - 4), j: g.j, id: k + 1 }));
  t0 = Date.now(); deserialize(game, d); assert.ok(Date.now() - t0 < 3000);
  assert.equal(permits.queue.length, 200);
});

test('a turned landmark whose box hangs over the map edge survives a reload with its fee', () => {
  const game = makeGame(); city.cfg.permits = true;
  const d = JSON.parse(JSON.stringify(serialize(game)));
  d.permits = { queue: [{ kind: 'build', key: 'coit', i: -2, j: 40, w: 6, d: 6, front: 2, floors: 15, paid: 120, id: 3, total: 4, left: 4, turn: { yaw: 0.6, mw: 4, md: 4, cx: 0, cz: 0 } }], nextId: 4, capital: 3, cool: {} };
  deserialize(game, d);
  assert.equal(permits.queue.length, 1); assert.equal(permits.queue[0].i, -2); assert.equal(permits.queue[0].paid, 120);
});

test('the queue never passes MAX_QUEUE: growth leaves room, and a landmark is refused (before paying) when it is full', async () => {
  const { MAX_QUEUE, GROWTH_ROOM } = await import('../js/permits.js');
  const game = makeGame(); city.cfg.permits = true; city.cfg.money = 'budget'; city.treasury = 1e6;
  for (let k = 0; k < MAX_QUEUE - GROWTH_ROOM; k++) permits.queue.push({ kind: 'growth', lot: `x${k}`, i: 0, j: 0, w: 1, d: 1, upgrade: 1, id: k + 1, left: 9 });
  const lot = towerLot(); for (let k = 0; k < lot.d; k++) for (let i = 0; i < lot.w; i++) W.zone[(lot.j + k) * W.GX + lot.i + i] = 6;
  assert.equal(sim.permit(lot, 5, 12345, null), true, 'tall growth waits'); assert.equal(permits.queue.length, MAX_QUEUE - GROWTH_ROOM);
  // with By-right housing, a residential tower up to the height limit is approved on the spot even now
  const home = { ...towerLot(), i: towerLot().i - 12 }; for (let k = 0; k < home.d; k++) for (let i = 0; i < home.w; i++) W.zone[(home.j + k) * W.GX + home.i + i] = 2;
  city.policies.byRight = true; const n0 = W.stats.count, q0 = permits.queue.length;
  assert.equal(sim.permit({ ...home, zone: 2 }, 4, 12345, null), true, 'handled by permits');   // 12 floors: over the threshold, under the limit
  assert.equal(permits.queue.length, q0, 'not queued'); assert.equal(W.stats.count, n0 + 1, 'built by right');
  city.policies.byRight = false;
  while (permits.queue.length < MAX_QUEUE) permits.queue.push({ kind: 'growth', lot: `y${permits.queue.length}`, i: 0, j: 0, w: 1, d: 1, upgrade: 1, id: permits.queue.length + 1, left: 9 });
  const [x, z] = MISSION(), before = city.treasury;
  assert.equal(place(game, 'coit', W.toI(x) - 2, W.toJ(z) - 2, 4, 4, 2), null);
  assert.equal(permits.queue.length, MAX_QUEUE); assert.equal(city.treasury, before, 'nothing charged');
  assert.ok(game.toasts.some((t) => /planning desk is full/.test(t)));
  city.cfg.money = 'unlimited';
});
