// Microclimates (js/climate.js): where Karl the fog goes, when, and what it does to the city.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, W, ll, city } from './harness.mjs';
import { fog, fogAt, reach, marineCover, badWeatherOdds, buildFog } from '../js/climate.js';
import { recompute, grid, lidx } from '../js/city.js';
import { spawn } from '../js/sim.js';

const at = (lon, lat) => fogAt(...ll(lon, lat));
const PLACES = { sunset: [-122.495, 37.755], richmond: [-122.49, 37.778], marina: [-122.437, 37.803], downtown: [-122.403, 37.789], mission: [-122.418, 37.759], potrero: [-122.401, 37.758], dogpatch: [-122.388, 37.758] };

test('the field: foggy by the ocean, sunny in the Mission, Potrero and Dogpatch', () => {
  buildFog(); const f = Object.fromEntries(Object.entries(PLACES).map(([k, p]) => [k, at(...p)]));
  assert.ok(f.sunset > 0.45 && f.richmond > 0.4, `ocean side ${f.sunset.toFixed(2)} ${f.richmond.toFixed(2)}`);
  for (const k of ['mission', 'potrero', 'dogpatch']) assert.ok(f[k] < 0.15, `${k} ${f[k].toFixed(2)}`);
  assert.ok(f.marina > 0.3, `the Golden Gate brings fog to the Marina (${f.marina.toFixed(2)})`);
  assert.ok(f.downtown > f.mission && f.downtown < f.sunset, 'downtown in between');
  for (const v of fog) assert.ok(v >= 0 && v <= 1 && Number.isFinite(v));
});

test('Twin Peaks holds the fog back from what lies east of it', () => {
  const west = at(-122.468, 37.752), east = at(-122.432, 37.752);   // Forest Hill and Noe Valley, either side of the peaks
  assert.ok(west > east + 0.2, `west ${west.toFixed(2)} east ${east.toFixed(2)}`);
});

test('the daily bank: burns off in the morning, rolls back in from the ocean in the afternoon', () => {
  assert.ok(reach(10) > reach(6) && reach(13) > reach(10), 'burning off');
  assert.ok(reach(17) < reach(14) && reach(20) < reach(17), 'rolling in');
  const s = ll(...PLACES.sunset), m = ll(...PLACES.mission);
  assert.ok(marineCover(...s, 18, 2) > 0.5 && marineCover(...m, 18, 2) < 0.1, 'at 6pm in summer the Sunset is in it, the Mission is not');
  assert.ok(marineCover(...s, 13, 2) < marineCover(...s, 18, 2), 'clearer at 1pm');
  assert.ok(marineCover(...s, 18, 2) > marineCover(...s, 18, 0), 'summer is foggier than winter');
  assert.ok(badWeatherOdds(...s, 2) > badWeatherOdds(...m, 2) * 2, 'events by the ocean get fogged out more');
});

test('fog lowers land value and apartment dwellers\' satisfaction; sun helps shops', () => {
  makeGame(); city.cfg.landValue = true;
  const [x, z] = ll(...PLACES.sunset), lot = (dx, zone) => ({ i: W.toI(x + dx), j: W.toJ(z), w: 2, d: 2, zone, front: 2 });
  spawn(lot(0, 2), 3, 7, -100); spawn(lot(200, 4), 3, 8, -100);
  const c0 = lidx(x + 8, z + 8), c1 = lidx(x + 208, z + 8);
  recompute(); const foggy = { lv0: grid.lv[c0], sat0: grid.sat[c0], lv1: grid.lv[c1] };
  const saved = fog.slice(); fog.fill(0); recompute(); const sunny = { lv0: grid.lv[c0], sat0: grid.sat[c0], lv1: grid.lv[c1] }; fog.set(saved); recompute();
  assert.ok(foggy.lv0 < sunny.lv0, `land value ${foggy.lv0.toFixed(3)} < ${sunny.lv0.toFixed(3)}`);
  assert.ok(foggy.sat0 < sunny.sat0, `apartment satisfaction ${foggy.sat0.toFixed(3)} < ${sunny.sat0.toFixed(3)}`);
  assert.ok(sunny.lv1 - foggy.lv1 > sunny.lv0 - foggy.lv0, 'a shop gains more from sun than homes do');
});

test('a festival in the foggy park can be fogged out: fewer visitors and a post from Karl', async () => {
  makeGame(); city.cfg.wxAuto = true;
  const { FESTS, holdFest, stepCulture, culture } = await import('../js/culture.js'), f = FESTS.find((q) => q.k === 'outsidelands');
  const r = Math.random; Math.random = () => 0;
  try { holdFest(f, true); stepCulture(0.01); } finally { Math.random = r; }
  const e = culture.live.find((q) => q.k === 'outsidelands');
  assert.ok(e && e.bad, 'fogged out'); assert.ok(e.tour < f.tour); assert.ok(city.feed.some((p) => /Karl rolled into|Rain on/.test(p.text)));
});
