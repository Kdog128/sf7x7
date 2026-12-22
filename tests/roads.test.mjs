// Road network (js/roads.js): snapping ends onto roads, intersection splitting, curves and bridges over water.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeGame, MISSION, W, ll } from './harness.mjs';
import { RoadRenderer, bezier, ROAD_TYPES } from '../js/roads.js';
import { heightAt } from '../js/terrain.js';

// segments meeting at the road node nearest (x, z)
const degree = (game, x, z) => { const n = game.roads.nearestNode(x, z, 1); if (!n) return 0; const k = Math.round(n.x * 10) + '_' + Math.round(n.z * 10), node = game.roads.nodes.get(k); return node ? node.segs.size : 0; };

test('crossing roads split each other into four pieces at one junction', () => {
  const game = makeGame(), [x, z] = MISSION();
  assert.ok(game.roads.add('avenue', [x - 150, z, x + 150, z]).ok);
  assert.ok(game.roads.add('street', [x, z - 150, x, z + 150]).ok);
  assert.equal(game.roads.segs.size, 4);
  assert.equal(degree(game, x, z), 4);
  assert.deepEqual([...game.roads.segs.values()].map((s) => s.type).sort(), ['avenue', 'avenue', 'street', 'street']);
});

test('an end that stops on a road snaps onto it and makes a T junction', () => {
  const game = makeGame(), [x, z] = MISSION();
  game.roads.add('street', [x - 150, z, x + 150, z]);
  assert.ok(game.roads.add('street', [x + 20.2, z - 120, x + 20.2, z - 0.3]).ok);   // ends 0.3 m short of the first road
  assert.equal(game.roads.segs.size, 3);
  assert.equal(degree(game, x + 20.2, z), 3);
});

test('a new road starting at an existing end continues from the same node', () => {
  const game = makeGame(), [x, z] = MISSION();
  game.roads.add('street', [x - 150, z, x, z]);
  game.roads.add('street', [x, z, x + 150, z + 40]);
  assert.equal(game.roads.segs.size, 2); assert.equal(degree(game, x, z), 2);
});

test('drawing over an existing road adds nothing; too short or off land is refused', () => {
  const game = makeGame(), [x, z] = MISSION();
  game.roads.add('street', [x - 150, z, x + 150, z]);
  assert.deepEqual(game.roads.add('street', [x - 50, z, x + 50, z]), { ok: false, reason: 'A road is already there' });
  assert.equal(game.roads.add('street', [x, z + 40, x + 3, z + 40]).reason, 'Too short');
  const [sx, sz] = ll(-122.36, 37.80);   // open bay
  assert.equal(game.roads.add('street', [x, z + 60, sx, sz]).reason, 'Roads must start and end on land');
});

test('curves: the Bezier passes through both ends, bends toward the control point and keeps its length step', () => {
  const a = { x: 0, z: 0 }, c = { x: 100, z: 0 }, b = { x: 100, z: 100 }, p = bezier(a, c, b);
  assert.deepEqual(p.slice(0, 2), [0, 0]); assert.deepEqual(p.slice(-2), [100, 100]);
  const mid = p.length / 2 - (p.length / 2) % 2; assert.ok(p[mid] > 50 && p[mid + 1] < 50, 'bends toward the control point');
  for (let k = 2; k < p.length; k += 2) assert.ok(Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]) < 12);
  const game = makeGame(), [x, z] = MISSION();
  assert.ok(game.roads.add('street', bezier({ x, z }, { x: x + 150, z }, { x: x + 150, z: z + 150 })).ok);
  const s = [...game.roads.segs.values()][0];
  assert.ok(s.pts.length / 2 > 6, 'kept as a curved polyline'); assert.ok(s.len > 212 && s.len < 300, `length ${s.len}`);
});

test('a road across water becomes a bridge: deck above the water, no lots along it', () => {
  const game = makeGame();
  const a = ll(-122.3935, 37.7955), b = ll(-122.3705, 37.8095);   // Embarcadero to Yerba Buena Island, roughly the Bay Bridge line
  assert.ok(heightAt(...a) > 0.55 && heightAt(...b) > 0.55, 'both ends on land');
  const r = game.roads.add('boulevard', [...a, ...b]); assert.ok(r.ok, r.reason);
  const s = [...game.roads.segs.values()].find((q) => q.len > 1000), wet = [];
  for (let t = 0.1; t < 0.9; t += 0.05) { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; wet.push(heightAt(x, z) < 0.5); }
  assert.ok(s && wet.filter(Boolean).length > 8, 'most of the span is over water');
  // the renderer turns the wet stretch into a bridge deck
  let bridges = 0; const proto = RoadRenderer.prototype, orig = proto.emitBridge;
  proto.emitBridge = function (...args) { bridges++; return orig.apply(this, args); };
  const rr = new RoadRenderer(new THREE.Scene(), game.roads, { batch: { set() {} }, trees: { set() {} } });
  for (const c of new Set([...game.roads.chunkSegs.entries()].filter(([, set]) => set.size).map(([c]) => c))) rr.rebuild(c);
  proto.emitBridge = orig;
  assert.ok(bridges > 0, 'emitBridge was used');
  // no buildable frontage on water: road cells over the bay are not land
  const mid = W.toJ((a[1] + b[1]) / 2) * W.GX + W.toI((a[0] + b[0]) / 2); assert.equal(W.land[mid], 0);
});

test('road types carry their widths and access rules', () => {
  assert.ok(ROAD_TYPES.street.half < ROAD_TYPES.avenue.half && ROAD_TYPES.avenue.half < ROAD_TYPES.boulevard.half);
  assert.ok(!ROAD_TYPES.highway.access, 'no lots front a highway');
  assert.equal(ROAD_TYPES.street.access, true);
});
