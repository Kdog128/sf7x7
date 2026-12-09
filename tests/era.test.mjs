// Eras (js/structures.js styleFor, js/culture.js leagues): what a 1999 start looks like.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGame, MISSION, W, sim } from './harness.mjs';
import { place } from '../js/place.js';
import { culture, LEAGUES } from '../js/culture.js';
import { styleFor } from '../js/structures.js';
import { seeded } from './harness.mjs';

test('1999: building styles mix in modernist and glass towers, never the 2040s megatowers', () => {
  const r = seeded(4), styles = new Set();
  for (let k = 0; k < 400; k++) styles.add(styleFor({ zone: [2, 4, 6, 9][k % 4] }, 'Financial District/South Beach', 1999, r));
  assert.ok(styles.has(6) && styles.has(7), [...styles].join()); assert.ok(!styles.has(8));
  const r2 = seeded(4), old = new Set(); for (let k = 0; k < 200; k++) old.add(styleFor({ zone: 6 }, 'Financial District/South Beach', 1945, r2));
  assert.deepEqual([...old], [0], 'before 1950 the big buildings are prewar stone and brick');
});

test('1999: venues get the Giants, Warriors, 49ers, Sharks and Earthquakes, but no Valkyries (2025)', () => {
  const game = makeGame(); sim.year0 = 1999; sim.day = 1;
  const [x, z] = MISSION(); let dx = 0;
  for (const key of ['ballpark', 'arena', 'stadium', 'soccer']) { const b = place(game, key, W.toI(x + dx), W.toJ(z + 400), ...{ ballpark: [22, 22], arena: [16, 16], stadium: [28, 24], soccer: [20, 18] }[key], 2, { free: true, quiet: true, relaxed: true }); assert.ok(b, `${key} placed`); dx += 260; }
  assert.deepEqual(Object.keys(culture.teams).sort(), ['MLB', 'MLS', 'NBA', 'NFL', 'NHL']);
  assert.ok(!culture.teams.WNBA && LEAGUES.WNBA.from === 2025);
});

test('a city that starts inside a wave starts in it: 1999 is the Dot-com boom, bust by 2001; 1962 starts calm', async () => {
  const game = makeGame(); const { tech, eraWave, techDay } = await import('../js/tech.js'), { city } = await import('../js/city.js');
  sim.year0 = 1999; sim.day = 1; assert.equal(eraWave(1999), 'Dot-com');
  assert.equal(tech.phase, 'boom'); assert.equal(tech.wave.name, 'Dot-com');
  const phases = []; for (let d = 1; d <= 16; d++) { sim.day = d; techDay(); phases.push([1999 + Math.floor((d - 1) / 4), tech.phase]); }
  assert.ok(phases.some(([y, p]) => y === 2000 && p === 'boom'), 'still booming in 2000');
  assert.ok(phases.some(([y, p]) => y === 2001 && p === 'bust'), 'bust in 2001');
  assert.ok(city.heat < 0 || phases.at(-1)[1] !== 'boom');
  game.resetCity(); assert.equal(eraWave(1962), null); assert.equal(tech.phase, 'calm');
});

test('the Valkyries join once 2025 comes round, at an arena built years before', async () => {
  const game = makeGame(); sim.year0 = 1999; sim.day = 1;
  const [x, z] = MISSION(); place(game, 'arena', W.toI(x), W.toJ(z + 400), 16, 16, 2, { free: true, quiet: true, relaxed: true });
  assert.ok(!culture.teams.WNBA);
  const { cultureDay } = await import('../js/culture.js'); sim.year0 = 2025; sim.day = 4; cultureDay();
  assert.ok(culture.teams.WNBA, 'Valkyries formed'); assert.equal(culture.teams.WNBA.name, 'Valkyries');
});
