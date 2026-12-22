// A startup's headquarters carries its brand colour on a rooftop sign (tech.js sets b.sign, a 0xrrggbb number). On a
// tower tall enough for the sign to count as a storey, High graphics also gives it near detail.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBuilder, emitBuilding, design, recordBoxes } from '../js/buildings.js';
import '../js/structures.js';
import '../js/blocks.js';
import { emitDetail } from '../js/detail.js';
import { toI, toJ } from '../js/world.js';

const hq = (sign) => { const b = { id: 1, i: toI(200), j: toJ(200), w: 6, d: 6, zone: 9, level: 5, st: 0, seed: 7919, front: 0, birth: -100, sign }; return Object.assign(b, design(b)); };
const emit = (b) => { const m = new MeshBuilder(), boxes = []; recordBoxes(boxes); emitBuilding(m, b); recordBoxes(null); emitDetail(new MeshBuilder(), b, boxes, m); return [...m.col.slice((m.n - 20) * 3, (m.n - 20) * 3 + 3)]; };

test('a tall headquarters builds with near detail on, and its sign shows the brand colour', () => {
  const b = hq(0xd05a6a); assert.ok(b.height > 117, 'tall enough for a 5 m sign');
  assert.deepEqual(emit(b), [0xd0, 0x5a, 0x6a]);
});
test('a sign that is not a number (an edited save) falls back to grey', () => { assert.deepEqual(emit(hq('#d05a6a')), [200, 200, 200]); });
