// Old saves still load (js/save.js): the v1 and first v2 file shapes, on the real-scale map they were made on.
// The fixtures and how they were made: tests/fixtures/make-fixtures.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.__MAP7 = 'real';   // before any game module loads: v1 files have no map field, which means real-scale
const { makeGame, W } = await import('./harness.mjs');
const { deserialize, serialize, SAVE_V } = await import('../js/save.js');
const fixture = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'));
const zoned = () => { let n = 0; for (let o = 0; o < W.zone.length; o++) if (W.zone[o]) n++; return n; };
const rleCells = (rle) => { let n = 0; for (let k = 0; k < rle.length; k += 2) if (rle[k]) n += rle[k + 1]; return n; };

for (const f of ['save-v1.json', 'save-v2-early.json']) test(`loads ${f}: roads, zoning, buildings and the clock come back`, () => {
  const game = makeGame(), d = fixture(f);
  deserialize(game, d);
  assert.equal(game.roads.segs.size, d.roads.length);
  assert.equal(zoned(), rleCells(d.zones));
  assert.equal(W.stats.count, d.buildings.length);
  for (const a of d.buildings) { const b = W.buildings.get(a[0]); assert.ok(b, `building ${a[0]}`); assert.deepEqual([b.i, b.j, b.w, b.d, b.zone, b.level], a.slice(1, 7)); }
  // and it saves again in the current format
  const again = serialize(game); assert.equal(again.v, SAVE_V); assert.equal(again.map, 'real'); assert.equal(again.buildings.length, d.buildings.length);
});
