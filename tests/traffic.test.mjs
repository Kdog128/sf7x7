// Traffic model (js/traffic.js): routing on a hand-built network, capacity by road type, lights versus stop
// signs, and congestion raising travel time. Homes and jobs are placed as plain buildings with set sizes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, MISSION, W, sim } from './harness.mjs';
import { ROAD_FLOW } from '../js/traffic.js';

const nk = (x, z) => Math.round(x * 10) + '_' + Math.round(z * 10);
// a 2 x 2 cell lot centred near (x, z) with fixed residents or jobs
const bld = (x, z, o) => W.addBuilding({ i: W.toI(x) - 1, j: W.toJ(z) - 1, w: 2, d: 2, zone: o.res ? 2 : 6, level: 1, seed: 1, front: 0, born: 1, birth: -100, height: 10, floors: 3, baseY: 0, topY: 20, res: o.res || 0, jobs: o.jobs || 0 });
const segAt = (game, x, z) => game.roads.nearestSeg(x, z, 3).seg.id;
function converge(game, sweeps = 6) { sim.time = 8; const T = game.traffic; T.reset(); for (let k = 0; k < 400 && T.debug.sweeps < sweeps; k++) T.update(0.3); return T; }

test('capacity follows lanes and road type on a plain stretch', () => {
  const game = makeGame(), [x, z] = MISSION(), types = ['street', 'avenue', 'boulevard', 'oneway'];
  types.forEach((t, k) => assert.ok(game.roads.add(t, [x, z + k * 60, x + 200, z + k * 60]).ok));
  game.traffic.update(0); game.traffic.reset(); game.traffic.update(0.3);
  types.forEach((t, k) => {
    const I = game.traffic.segInfo(segAt(game, x + 100, z + k * 60)), F = ROAD_FLOW[t];
    assert.equal(I.dirs.length, F.oneway ? 1 : 2, `${t} directions`);
    for (const d of I.dirs) assert.equal(d.cap, F.lanes * F.cap, `${t} capacity`);
  });
  assert.ok(ROAD_FLOW.street.lanes * ROAD_FLOW.street.cap < ROAD_FLOW.avenue.lanes * ROAD_FLOW.avenue.cap);
  assert.ok(ROAD_FLOW.avenue.lanes * ROAD_FLOW.avenue.cap < ROAD_FLOW.boulevard.lanes * ROAD_FLOW.boulevard.cap);
});

test('junctions: avenues meet at lights, streets at stop signs, a player override wins and is saved in city.junctions', async () => {
  const game = makeGame(), [x, z] = MISSION();
  game.roads.add('avenue', [x - 150, z, x + 150, z]); game.roads.add('avenue', [x, z - 150, x, z + 150]);
  game.roads.add('street', [x - 150, z + 300, x + 150, z + 300]); game.roads.add('street', [x, z + 200, x, z + 400]);
  const T = game.traffic; T.update(0.3);
  assert.equal(T.nodeCtrl(nk(x, z)), 'signal'); assert.equal(T.nodeCtrl(nk(x, z + 300)), 'stop');
  // a stop sign lets fewer cars through than lights on the same street
  const stopCap = T.segInfo(segAt(game, x - 75, z + 300)).dirs.find((d) => d.ctrl === 'stop').cap;
  T.setControl(nk(x, z + 300), 'signal'); T.update(0.3);
  assert.equal(T.nodeCtrl(nk(x, z + 300)), 'signal');
  const sigCap = T.segInfo(segAt(game, x - 75, z + 300)).dirs.find((d) => d.ctrl === 'signal').cap;
  assert.ok(stopCap < sigCap, `stop ${stopCap} < lights ${sigCap}`);
  const { city } = await import('../js/city.js'); assert.equal(city.junctions[nk(x, z + 300)], 'signal');
});

test('routing: trips take the quicker of two routes', () => {
  const game = makeGame(), [x, z] = MISSION();
  // home end and job end joined by a direct avenue and a long street detour
  game.roads.add('avenue', [x, z, x + 600, z]);
  game.roads.add('street', [x, z, x, z + 300]); game.roads.add('street', [x, z + 300, x + 600, z + 300]); game.roads.add('street', [x + 600, z + 300, x + 600, z]);
  game.roads.add('street', [x - 120, z, x, z]); game.roads.add('street', [x + 600, z, x + 720, z]);
  bld(x - 100, z - 20, { res: 600 }); bld(x + 700, z - 20, { jobs: 600 });
  const T = converge(game);
  const direct = T.volOf(segAt(game, x + 300, z), 1) + T.volOf(segAt(game, x + 300, z), -1);
  const detour = T.volOf(segAt(game, x + 300, z + 300), 1) + T.volOf(segAt(game, x + 300, z + 300), -1);
  assert.ok(direct > 50, `direct ${direct}`); assert.ok(direct > detour * 5, `direct ${direct} detour ${detour}`);
});

test('congestion: the same demand on a narrower road means slower cars and longer commutes', () => {
  const run = (type) => {
    const game = makeGame(), [x, z] = MISSION();
    game.roads.add('street', [x - 120, z, x, z]); game.roads.add(type, [x, z, x + 800, z]); game.roads.add('street', [x + 800, z, x + 920, z]);
    for (let k = 0; k < 4; k++) { bld(x - 100, z - 20 - k * 20, { res: 900 }); bld(x + 900, z - 20 - k * 20, { jobs: 900 }); }
    const T = converge(game, 8), sid = segAt(game, x + 400, z);
    return { speed: Math.min(T.speedOf(sid, 1), T.speedOf(sid, -1)), commute: T.stats.commute, worst: T.segInfo(sid).worst };
  };
  const wide = run('boulevard'), narrow = run('street');
  assert.ok(narrow.worst > wide.worst, `load ${narrow.worst} > ${wide.worst}`);
  assert.ok(narrow.speed < wide.speed, `speed ${narrow.speed} < ${wide.speed}`);
  assert.ok(narrow.commute > wide.commute, `commute ${narrow.commute} > ${wide.commute}`);
});
