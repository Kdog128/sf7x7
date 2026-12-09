// Lets Node import the game's browser modules for tests: maps the import map's bare specifiers
// ('three', 'three/addons/...') to the vendored files, and gives the few globals the modules read at load.
// Used by `npm test` (node --import ./tests/setup.mjs --test ...).
import { register } from 'node:module';
register('./three-loader.mjs', import.meta.url);
globalThis.__MAP7 ??= process.env.MAP7 || 'compact';   // the half-size map: same code paths, a quarter of the cells to set up
