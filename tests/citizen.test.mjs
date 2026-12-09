// The rules of a followed citizen's life (js/citizen-rules.js): jobs and pay, how they commute, rent and moving, careers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { JOBS, jobFor, commuteMode, rentStep, canMoveTo, careerStep, promote, moodNext, priceAt } from '../js/citizen-rules.js';

const seq = (...v) => { let k = 0; return () => v[k++ % v.length]; };

test('jobs come from the workplace and pay rises with the price index', () => {
  const j = jobFor('tech', seq(0.5, 0.5), 2025);
  assert.ok(JOBS.tech[0].includes(j.title)); assert.equal(j.salary, 180);
  assert.equal(jobFor('shop', seq(0, 0), 2025).salary, 38);
  assert.equal(jobFor('hospital', seq(0, 1), 2045).salary, Math.round(190 * priceAt(2045)));
  for (const k of Object.keys(JOBS)) assert.ok(JOBS[k][0].length && JOBS[k][1] < JOBS[k][2], k);
});

test('short trips are walked, covered ones go by transit, the rest mostly drive', () => {
  assert.equal(commuteMode(800, 0, false, seq(0)), 'walk');
  assert.equal(commuteMode(4000, 0.6, true, seq(0)), 'transit');
  assert.equal(commuteMode(4000, 0.6, false, seq(0)), 'car');            // coverage without a line is nothing to ride
  assert.equal(commuteMode(2500, 0.1, true, seq(0.1)), 'bike');
  assert.equal(commuteMode(2500, 0.1, true, seq(0.9)), 'car');
});

test('rent: raises are news, two expensive seasons mean moving somewhere clearly cheaper', () => {
  const p = { rent: 2000, salary: 60, warn: 0 };
  const q = rentStep(p, 2100); assert.equal(q.raised, false); assert.ok(Math.abs(q.burden - 0.42) < 1e-9); assert.equal(q.warn, 0); assert.equal(q.move, false);
  const a = rentStep(p, 2400); assert.equal(a.raised, true); assert.equal(a.warn, 1); assert.equal(a.move, false);
  assert.equal(rentStep({ ...p, rent: 2400, warn: 1 }, 2450).move, true);
  assert.equal(rentStep({ ...p, warn: 1 }, 1500).warn, 0);              // back under 45% resets the worry
  assert.ok(canMoveTo(2100, 2450)); assert.ok(!canMoveTo(2300, 2450));   // 6% cheaper isn't worth a move
});

test('startups going public promote them; closing or selling lays them off', () => {
  assert.equal(careerStep('active', 'active'), null);
  assert.equal(careerStep('active', 'public'), 'promoted');
  assert.equal(careerStep('active', 'closed'), 'laid off'); assert.equal(careerStep('public', 'acquired'), 'laid off');
  assert.equal(promote('data scientist'), 'senior data scientist'); assert.equal(promote('senior data scientist'), 'lead data scientist'); assert.equal(promote('lead data scientist'), 'lead data scientist');
});

test('mood follows the neighbourhood, and rent and long commutes wear it down', () => {
  assert.equal(moodNext(0.6, 0.6, 0.3, 20).toFixed(3), '0.600');
  assert.ok(moodNext(0.6, 0.6, 0.8, 20) < moodNext(0.6, 0.6, 0.3, 20));
  assert.ok(moodNext(0.6, 0.6, 0.3, 55) < moodNext(0.6, 0.6, 0.3, 20));
  assert.equal(moodNext(0, 0, 3, 90), 0); assert.equal(moodNext(1, 1, 0, 0) <= 1, true);
});
