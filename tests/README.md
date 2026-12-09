# Tests

```
npm test              # unit tests: Node's built-in runner, no browser (about 1 s)
npm run dev &         # then, for the browser smoke test:
npm run qa:smoke      # each starter city: one road, one zone, one bulldoze with real mouse input
```

## How it works

The game is browser ES modules that import `three` through the import map in `index.html`. `npm test` runs `node --import ./tests/setup.mjs --test tests/*.test.mjs`. `tests/setup.mjs` registers `tests/three-loader.mjs`, which maps `three` and `three/addons/…` to `vendor/three/`, so every game module loads in Node unchanged (three.js math and geometry need no GPU).

`tests/harness.mjs` builds a headless game with the same wiring as `js/main.js` (world grid, roads, growth, city, tech, culture, traffic, undo, saves), minus rendering, camera, sound and DOM. Modules keep world state at module level, so there is one game per test file. `makeGame()` resets it between tests. Tests run on the Compressed map by default (`MAP7=real` or `region` overrides it). Randomness is seeded with `seeded(n)`.

## What is covered

| File | Covers |
|---|---|
| `sim.test.mjs` | All 9 tiers at and below their thresholds; demand (an empty city wants homes; homes without jobs make jobs wanted); lot fitting (every grown lot is inside its zone, off the road, fronting a street); upgrades in a mixed district; no growth off-road or on unzoned land |
| `roads.test.mjs` | Crossing roads split into four at one junction; an end stopping on a road snaps into a T; shared ends; refusals (already there, too short, ending in water); Bezier curves; a road across the bay is rendered as a bridge and creates no buildable land |
| `zoning.test.mjs` | Brush (and a 1-cell brush), rectangle, block fill (exactly the enclosed land; refuses roads and open areas), de-zone removes growth buildings, undo and redo |
| `traffic.test.mjs` | Capacity by road type and lanes; avenues get lights, streets stop signs; a player override wins and is stored in `city.junctions`; trips take the quicker of two routes; the same demand on a narrower road means more load, slower cars, longer commutes |
| `save.test.mjs` | Current-format round trip (roads, zoning, buildings, clock, population, junction overrides, a 30° turned structure); bad files rejected with clear errors without touching the city |
| `save-legacy.test.mjs` | The v1 and first-v2 file shapes (`fixtures/`, made by `fixtures/make-fixtures.mjs`) load on the real-scale map and save again as current |
| `undo.test.mjs` | Undo and redo of roads (including split pieces), a brush stroke and a block fill, bulldozing, demolition by a new road, Smart-fill |
| `tech.test.mjs` | A boom lifts land value most near offices; a bust takes it back below where it started |
| `plan.test.mjs`, `design-api.test.mjs` | Smart-fill 2.0 planning and the design endpoint (Phase 12) |
| `build-scroll.test.mjs` | Build panel horizontal scrolling |

`qa/smoke.mjs` is the browser check (Playwright, software WebGL). For each starter city it draws a street on free land, zones beside it with a rectangle drag, bulldozes the tallest building, and fails on any console error, warning, page error or failed request.

Not covered here: rendering output (see `qa/pair.mjs` and `qa/capture.mjs`), audio, the cloud save server (`qa/cloud-faults.mjs` exercises the client against a fake gateway), and anything that needs an API key.
