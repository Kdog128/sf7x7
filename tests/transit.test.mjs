// The ridership model (js/transit-model.js): riders, headways, crowding, delays, bunching and on-time share.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TRANSIT, lineStats, defaultVehicles, cleanLines } from '../js/transit-model.js';

// a straight line of stops 800 m apart: homes at the west end, jobs at the east end
const line = (n = 5, homes = 4000, jobs = 4000, gap = 800) => Array.from({ length: n }, (_, k) => ({ x: k * gap, z: 0, P: k < n / 2 ? homes : 200, A: k >= n / 2 ? jobs : 200 }));
const run = (o = {}) => { const stops = o.stops || line(); return lineStats({ type: 'metro', lenM: (stops.length - 1) * 800, stops, totalA: stops.reduce((s, q) => s + q.A, 0), vehicles: 4, ...o }); };

test('riders come from homes near one stop and jobs near another', () => {
  const base = run();
  assert.ok(base.riders > 1000); assert.equal(base.board.length, 5);
  assert.ok(run({ stops: line(5, 8000) }).riders > base.riders * 1.6, 'twice the homes, about twice the riders');
  assert.equal(run({ stops: line(5, 0, 0).map((s) => ({ ...s, P: 0, A: 0 })) }).riders, 0);
  assert.ok(run({ stops: line(5, 4000, 4000, 9000), lenM: 36000 }).riders < base.riders, 'farther apart, fewer trips');
});

test('more vehicles mean shorter waits and less crowding', () => {
  const few = run({ vehicles: 2 }), many = run({ vehicles: 8 });
  assert.ok(many.headway < few.headway / 3); assert.ok(many.crowd < few.crowd / 3);
  assert.equal(run({ vehicles: 0 }).headway, run({ vehicles: 1 }).headway);   // never divides by zero
});

test('road traffic slows surface lines but not tunnels', () => {
  const free = run(), jammed = run({ delay: 1.6 }), tunnel = run({ delay: 1.6, under: 1 });
  assert.ok(jammed.roundTrip > free.roundTrip); assert.equal(tunnel.roundTrip, free.roundTrip);
  assert.ok(jammed.onTime < free.onTime - 20); assert.equal(tunnel.onTime, free.onTime);
});

test('crowded, frequent surface lines bunch', () => {
  const busy = lineStats({ type: 'bus', lenM: 3200, stops: line(5, 30000, 30000), totalA: 61000, vehicles: 10, delay: 1.3 });
  assert.ok(busy.crowd > 0.95 && busy.headway < 9); assert.equal(busy.bunching, true); assert.ok(busy.onTime < 80);
  assert.equal(lineStats({ type: 'bart', lenM: 3200, stops: line(5, 30000, 30000), totalA: 61000, vehicles: 10, delay: 1.3, under: 1 }).bunching, false);
});

test('BART carries far more per train than a bus, and lines get a sensible fleet', () => {
  assert.ok(TRANSIT.bart.cap > 10 * TRANSIT.bus.cap);
  const s = { stops: line(5, 20000, 20000), totalA: 41000, lenM: 3200, vehicles: 2 };
  assert.ok(lineStats({ type: 'bart', ...s }).crowd < lineStats({ type: 'bus', ...s }).crowd / 5);
  assert.equal(defaultVehicles({ type: 'bart' }, 24000), 10); assert.equal(defaultVehicles({ type: 'bus' }, 100), 1); assert.equal(defaultVehicles({ type: 'metro' }, 1e9), 24);
});

test('lines from a save keep only well-formed lines and fields, within limits', () => {
  const good = { id: 3, type: 'bart', name: 'BART', color: '#2f8fc8', stops: [0, 0, 900, 40], vehicles: 6, hist: [10, 12], path: [0, 0, 900, 40], sim: { riders: 1 } };
  assert.deepEqual(cleanLines([good]), [{ id: 3, type: 'bart', name: 'BART', color: '#2f8fc8', stops: [0, 0, 900, 40], vehicles: 6, hist: [10, 12] }]);
  const bad = cleanLines([{ ...good, color: '"><img src=x onerror=alert(1)>', name: 7, vehicles: 'x', hist: ['<b>'] }])[0];
  assert.equal(bad.color, '#8a8f96'); assert.equal(bad.name, '7'); assert.equal('vehicles' in bad, false); assert.equal('hist' in bad, false);
  assert.deepEqual(cleanLines([{ ...good, id: '1" onclick="x' }, { ...good, type: 'rocket' }, { ...good, stops: [0, 'a'] }, null]), []);
  assert.deepEqual(cleanLines('lines'), []);
  // sizes a crafted file could use to freeze the tab: a stop 1e12 m away, thousands of stops, a huge number of lines
  assert.deepEqual(cleanLines([{ ...good, stops: [0, 0, 1e12, 0] }]), []);
  assert.deepEqual(cleanLines([{ ...good, stops: new Array(402).fill(10) }]), []);
  assert.equal(cleanLines([{ ...good, stops: new Array(400).fill(10) }]).length, 1);
  assert.equal(cleanLines(Array.from({ length: 1000 }, (_, k) => ({ ...good, id: k }))).length, 200);
});
