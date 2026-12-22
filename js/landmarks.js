// Puts the Blender-built landmarks (assets.js) in the city, in place of the ones structures.js builds from boxes and
// cylinders. Those stay as the fallback while the model file loads. Also adds Sutro Tower, which had no box version.
// The bridge towers are placed by structures.js emitBridge(), because the deck and the cables hang on them.
//   refreshLandmarks(mark): called once the models are in; mark(chunk) redraws a chunk
import { prim } from './buildings.js';
import { K } from './terrain.js';
import { buildings } from './world.js';
import { defineStructures, emitterOf } from './structures.js';
import { stamp } from './assets.js';

const { lbox, lcyl, hx, sh, ST } = prim, TALL = K ** 0.3;   // towers shrink less than the map does, as in structures.js
const PAVE = hx('#aaa598'), GLASS = hx('#6f8088'), GRASS = hx('#6f8552'), CONC = hx('#a29e94'), RED = hx('#c8482c'), WHITE = hx('#e6e2d8'), WATER = hx('#5b7f8c');
const at = (m, F, name, lx, lz, y, o) => stamp(m, name, F.X(lx, lz), y, F.Z(lx, lz), F.cs, F.sn, o);
const plinth = (m, F, o, top = 0.06, c = PAVE) => lbox(m, F, o, o, F.W - o, F.D - o, F.lo - 1, F.baseY + top, c, c);
const LADIES = ['#b9a6c0', '#9db5b0', '#c9b37a', '#b58a7a', '#8fa6bd', '#c7c1ae', '#a7b38f'].map(hx);

const MODELLED = {
  transamerica(m, F) { if (!at(m, F, 'transamerica', F.W / 2, F.D / 2, F.baseY, { sy: TALL })) return false; plinth(m, F, 0.5); return true; },
  salesforce(m, F, b) {
    if (!at(m, F, 'salesforce', F.W / 2, F.D / 2, F.baseY, { sy: TALL })) return false;
    lbox(m, F, 1, 1, F.W - 1, F.D - 1, F.lo - 1, F.baseY + 14, sh(GLASS, 1.1), GRASS, { bay: 4, fh: 7, base: F.baseY, ww: 0.9, wh: 0.85, style: ST.shop | ST.front, seed: b.seed & 255 }); return true;
  },
  coit(m, F) { if (!at(m, F, 'coit', F.W / 2, F.D / 2, F.baseY)) return false; plinth(m, F, 1); return true; },
  palace(m, F, b, r) {
    if (!at(m, F, 'palace', F.W / 2, F.D * 0.42, F.baseY)) return false; const { W, D } = F, y = F.baseY; plinth(m, F, 2, 0.02, PAVE);
    lbox(m, F, 8, D - 24, W - 8, D - 4, F.lo - 1, y + 0.05, WATER, WATER); for (let k = 0; k < 8; k++) { const h = r.range(6, 11); prim.ltree(m, F, r.range(3, W - 3), D - 2 - (k & 1) * 23, h, h * r.range(0.3, 0.42), r.pick(prim.P.tree)); } return true;
  },
  paintedladies(m, F, b, r) {
    const { W, D } = F, y = F.baseY, n = 7, hw = W / n;
    for (let k = 0; k < n; k++) if (!at(m, F, 'paintedlady', (k + 0.5) * hw, 5, y + 1.2 + k * 0.25, { sx: (hw / 7.75), tint: LADIES[k] })) return false;
    for (let k = 0; k < 6; k++) { const h = r.range(5, 8); prim.ltree(m, F, r.range(4, W - 4), r.range(19, D - 1.5), h, h * r.range(0.3, 0.42), r.pick(prim.P.tree)); } return true;
  },
  ferry(m, F) { return at(m, F, 'ferry', F.W / 2, 12.6, F.baseY); },
  sutro(m, F) { return at(m, F, 'sutro', F.W / 2, F.D / 2, F.baseY, { sy: TALL }); },
};

defineStructures([
  // 977 ft (298 m), finished in 1973, on the ridge between Mount Sutro and Twin Peaks
  ['sutro', 'Sutro Tower', 'landmark', 8, 8, 298, 900, 5, 25, { tour: 4, amen: [450, 0.15] }, { site: [-122.4528, 37.7552], parody: 'Suture Tower' }],
], {
  sutro(m, F) { // three legs, until the model has loaded
    const H = 298 * TALL, y = F.baseY, cx = F.W / 2, cz = F.D / 2;
    for (let k = 0; k < 3; k++) for (let j = 0; j < 7; j++) { const a = (k * 2 * Math.PI) / 3, r = (q) => 27 - 14 * Math.sin((Math.min(q, 5) / 5) * 1.5708); lcyl(m, F, cx + Math.sin(a) * r(j), cz - Math.cos(a) * r(j), 2.4, 2.2, j ? y + (H * j) / 7 : F.lo - 1, y + (H * (j + 1)) / 7, j & 1 ? WHITE : RED, 6, false); }
    lbox(m, F, cx - 9, cz - 9, cx + 9, cz + 9, F.lo - 1, y + 5, CONC, CONC);
  },
});
for (const [k, f] of Object.entries(MODELLED)) { const plain = emitterOf(k); defineStructures([], { [k]: (m, F, b, r) => { if (!f(m, F, b, r)) plain(m, F, b, r); } }); }

export function refreshLandmarks(mark) { for (const b of buildings.values()) if (MODELLED[b.sp] || b.sp === 'goldengate' || b.sp === 'baybridge') mark(b.chunk); }
