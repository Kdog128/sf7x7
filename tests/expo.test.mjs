// The World's Fair rules (js/expo-rules.js): the bid's requirements, the chance of winning, the opening date and the era.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fairChecks, bidScore, openingDay, eraOf, PAVILIONS, FAIR_DAYS } from '../js/expo-rules.js';

test('a bid needs 10,000 residents, 50% satisfaction and a landmark, in any era', () => {
  assert.ok(fairChecks({ pop: 12000, sat: 0.55, landmarks: 1 }).every((c) => c[1]));
  assert.deepEqual(fairChecks({ pop: 9000, sat: 0.55, landmarks: 0 }).map((c) => c[1]), [false, true, false]);
});

test('the chance of winning grows with satisfaction, tourism, landmarks and earlier tries, within 25-90%', () => {
  const base = bidScore({ sat: 0.5, tourism: 10, landmarks: 1, tries: 1 });
  assert.ok(bidScore({ sat: 0.8, tourism: 10, landmarks: 1, tries: 1 }) > base);
  assert.ok(bidScore({ sat: 0.5, tourism: 60, landmarks: 1, tries: 1 }) > base);
  assert.ok(bidScore({ sat: 0.5, tourism: 10, landmarks: 4, tries: 1 }) > base);
  assert.ok(bidScore({ sat: 0.5, tourism: 10, landmarks: 1, tries: 3 }) > base);
  assert.equal(bidScore({ sat: 0, tourism: 0, landmarks: 0, tries: 0 }), 0.25);
  assert.equal(bidScore({ sat: 1, tourism: 999, landmarks: 99, tries: 9 }), 0.9);
  assert.ok(Number.isFinite(bidScore({})));
});

test('the fair opens in a spring at least two years after the vote, and runs to the fall', () => {
  for (const day of [1, 2, 3, 4, 5, 37, 100]) { const d = openingDay(day); assert.ok(d - day >= 8 && d - day < 12); assert.equal((d - 1) % 4, 1); }
  assert.equal(FAIR_DAYS, 3);
});

test('the tower and pavilions follow the era, eight pavilions in all', () => {
  assert.equal(eraOf(1915), 'classic'); assert.equal(eraOf(1962), 'space'); assert.equal(eraOf(2025), 'modern');
  assert.equal(PAVILIONS.length, 8); assert.equal(new Set(PAVILIONS.map((p) => p[0])).size, 8);
});
