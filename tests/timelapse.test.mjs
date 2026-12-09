// Timelapse (js/timelapse.js): the snapshot schedule, the cap and even thinning, and the playback timing for each length.
// Capture, playback and export need a browser: qa/timelapse-shots.mjs drives them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newRecord, isDue, keep, plan, at, titleLines, fileName, CAP, EVERY, LENGTHS } from '../js/timelapse.js';

const record = (days) => { const tl = newRecord(); for (let d = 1; d <= days; d++) if (isDue(tl, d)) keep(tl, { day: d, when: `Day ${d}`, pop: d * 10 }); return tl; };
const gaps = (tl) => tl.shots.slice(1).map((s, k) => s.day - tl.shots[k].day);

test(`a snapshot every ${EVERY} game days`, () => {
  const tl = record(20);
  assert.deepEqual(tl.shots.map((s) => s.day), [1, 3, 5, 7, 9, 11, 13, 15, 17, 19]);
});

test('the record never passes the cap and stays evenly spaced, from the first day to the latest', () => {
  for (const days of [CAP * EVERY, CAP * EVERY + 2, 3000, 20000]) {
    const tl = record(days);
    assert.ok(tl.shots.length <= CAP, `${tl.shots.length} snapshots after ${days} days`);
    assert.equal(tl.shots[0].day, 1, 'the first day stays');
    assert.ok(days - tl.shots.at(-1).day < tl.every, 'and a recent one');
    assert.deepEqual([...new Set(gaps(tl))], [tl.every], `even gaps after ${days} days`);
  }
  assert.equal(record(CAP * EVERY + 2).shots.length, CAP / 2 + 1);
});

test('playback: a title card, every snapshot in order, each fading into the next, all inside the chosen length', () => {
  for (const seconds of LENGTHS) for (const n of [2, 40, CAP]) {
    const p = plan(n, seconds), seen = new Set(); let lastK = -1, lastT = 0;
    assert.ok(p.title >= 1.5 && Math.abs(p.title + n * p.slot + p.hold - seconds) < 1e-9, `${seconds}s ${n}`);
    assert.equal(at(p, n, 0).title, true);
    for (let t = p.title; t <= seconds; t += 1 / 30) {
      const f = at(p, n, t); assert.ok(!f.title && f.k >= lastK && f.k < n && f.mix >= 0 && f.mix <= 1); seen.add(f.k); lastK = f.k; lastT = t;
    }
    assert.equal(at(p, n, seconds).k, n - 1); assert.equal(at(p, n, seconds).mix, 0, 'the last frame holds');
    if (p.slot * 30 >= 1) assert.equal(seen.size, n, `every snapshot shows at ${seconds}s with ${n}`);
    void lastT;
  }
  const p = plan(10, 30), mid = p.title + 4 * p.slot;
  assert.equal(at(p, 10, mid + 0.1).mix, 0, 'a snapshot shows on its own first'); assert.ok(at(p, 10, mid + p.slot - 0.01).mix > 0.9, 'then fades into the next');
});

test('the title card and the file name', () => {
  assert.deepEqual(titleLines('Fog City', [{ when: 'Spring 2025', pop: 120 }, { when: 'Winter 2045', pop: 123456 }]), ['Fog City', 'Spring 2025 to Winter 2045', '123,456 residents']);
  assert.equal(titleLines('', [])[0], 'San Francisco');
  assert.equal(fileName('Fog City!'), 'fog-city-timelapse'); assert.equal(fileName('***'), 'city-timelapse');
});
