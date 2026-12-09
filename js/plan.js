// Smart-fill 2.0 planning: "the agent plans, the game places". Claude (api/design.js) or the built-in planner here
// returns a layout plan in the fixed PLAN_SCHEMA; layout() checks every placement against the site and returns the
// items to build. Pure and dependency-free, so the browser, the serverless function and node tests share it.
//
// site: the area as a small grid, built by designer.js from the world.
//   { w, h, cell: Uint8Array (FREE ROAD BUILT WATER STEEP OUT per cell, row-major, x east, y south),
//     ht: Float32Array ground height in metres, view: [dx, dy] towards the best view or null,
//     water: [dx, dy] towards open water or null, style: STYLES key, name: neighbourhood }
// plan: PLAN_SCHEMA. Coordinates are site cells from the top-left.
// layout(plan, site, { density, seed, style }) -> { items: [{ k, x, y, w, d, f }], skipped: { reason: n }, focal, entrances }
//   f is the side an item faces: 0 north, 1 east, 2 south, 3 west (the game's lot front).
export const FREE = 0, ROAD = 1, BUILT = 2, WATER = 3, STEEP = 4, OUT = 5;
export const ZONE_KINDS = ['plaza', 'lawn', 'garden', 'grove', 'cafe', 'play', 'market', 'lookout'];
export const FOCALS = ['fountain', 'stage', 'kiosk', 'none'];
export const FACES = ['focal', 'view', 'path', 'street'];
export const AMOUNTS = ['none', 'few', 'some', 'many'];
export const SIDES = ['n', 'e', 's', 'w'];
export const STYLES = ['auto', 'mission', 'marina', 'northbeach', 'chinatown', 'sunset', 'downtown'];

const int = { type: 'integer' }, str = (e) => ({ type: 'string', enum: e }), obj = (props) => ({ type: 'object', additionalProperties: false, required: Object.keys(props), properties: props });
const cellPt = { type: 'array', items: int };
export const PLAN_SCHEMA = obj({
  concept: { type: 'string' },
  zones: { type: 'array', items: obj({ kind: str(ZONE_KINDS), x: int, y: int, w: int, h: int }) },
  paths: { type: 'array', items: obj({ from: cellPt, to: cellPt }) },
  focal: obj({ kind: str(FOCALS), x: int, y: int }),
  seating: obj({ faces: str(FACES), amount: str(AMOUNTS) }),
  edgeTrees: obj({ sides: { type: 'array', items: str(SIDES) }, spacing: int }),
  trees: str(AMOUNTS),
  lampSpacing: int,
  style: str(STYLES),
  density: { type: 'number' },
});

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const FOOT = { fountain: 2, stage: 3, kiosk: 2, play: 3 };
const FLAT = { bench: 1.2, cafe: 1, kiosk: 1.6, stage: 1.4, play: 1.8, fountain: 1.2, mural: 2 }; // most ground fall across a footprint, metres
const KERB_OK = new Set(['tree', 'palm', 'lamp', 'lantern', 'planter', 'paving', 'lawn', 'path']); // all that may stand by the sidewalk
const KIT = {
  auto: { tree: 'tree', lamp: 'lamp' }, marina: { tree: 'tree', lamp: 'lamp' }, sunset: { tree: 'tree', lamp: 'lamp' },
  mission: { tree: 'palm', alt: 'tree', lamp: 'lamp', mural: true }, northbeach: { tree: 'tree', lamp: 'lamp', cafe: true },
  chinatown: { tree: 'tree', lamp: 'lantern' }, downtown: { tree: 'palm', alt: 'tree', lamp: 'lamp' },
};
const PAVED = new Set(['plaza', 'cafe', 'market', 'lookout']);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export function rng(seed) { let a = seed >>> 0; const f = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; return f; }

// ---- validation: anything a model returns becomes a plan that fits the site --------------------------
export function validatePlan(raw, site) {
  const fixes = [], o = raw && typeof raw === 'object' ? raw : {}, W = site.w, H = site.h;
  if (o !== raw) fixes.push('plan was not an object');
  const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? clamp(n, lo, hi) : d; };
  const pick = (v, list, d) => { if (list.includes(v)) return v; if (v != null) fixes.push(`unknown value ${String(v).slice(0, 20)}`); return d; };
  const pt = (p) => (Array.isArray(p) && p.length === 2 ? [num(p[0], 0, W - 1, 0), num(p[1], 0, H - 1, 0)] : null);
  const zones = (Array.isArray(o.zones) ? o.zones : []).slice(0, 24).filter((z) => z && typeof z === 'object').map((z) => {
    const x = num(z.x, 0, W - 1, 0), y = num(z.y, 0, H - 1, 0);
    return { kind: pick(z.kind, ZONE_KINDS, 'lawn'), x, y, w: num(z.w, 1, W - x, 1), h: num(z.h, 1, H - y, 1) };
  });
  const paths = (Array.isArray(o.paths) ? o.paths : []).slice(0, 12).map((p) => p && { from: pt(p.from), to: pt(p.to) }).filter((p) => p && p.from && p.to);
  const f = o.focal && typeof o.focal === 'object' ? o.focal : {}, s = o.seating && typeof o.seating === 'object' ? o.seating : {}, e = o.edgeTrees && typeof o.edgeTrees === 'object' ? o.edgeTrees : {};
  const plan = {
    concept: String(o.concept || '').slice(0, 160), zones, paths,
    focal: { kind: pick(f.kind, FOCALS, 'none'), x: num(f.x, 0, W - 1, W >> 1), y: num(f.y, 0, H - 1, H >> 1) },
    seating: { faces: pick(s.faces, FACES, 'path'), amount: pick(s.amount, AMOUNTS, 'some') },
    edgeTrees: { sides: [...new Set((Array.isArray(e.sides) ? e.sides : []).filter((q) => SIDES.includes(q)))], spacing: num(e.spacing, 2, 6, 3) },
    trees: pick(o.trees, AMOUNTS, 'some'),
    lampSpacing: o.lampSpacing === 0 ? 0 : num(o.lampSpacing, 3, 10, 5),
    style: pick(o.style, STYLES, 'auto'), density: clamp(Number(o.density) || 0.55, 0.1, 1),
  };
  return { plan, fixes };
}

// ---- the built-in planner: reads the prompt by keywords and shapes the plan to the site -------------------
const WORDS = {
  plaza: ['plaza', 'square', 'piazza', 'paved', 'civic', 'courtyard'], cafe: ['café', 'cafe', 'coffee', 'espresso', 'bistro', 'tables', 'brunch'],
  market: ['market', 'stalls', 'vendors', 'farmers'], park: ['park', 'lawn', 'green', 'picnic', 'meadow', 'grass', 'neighbors', 'neighbours'],
  water: ['waterfront', 'promenade', 'bay', 'pier', 'boardwalk', 'shore', 'beach', 'embarcadero', 'harbor', 'harbour', 'ocean'],
  view: ['view', 'skyline', 'facing the', 'sunset over'], lookout: ['lookout', 'vista', 'overlook', 'hilltop', 'summit', 'viewpoint'], small: ['parklet', 'corner', 'little', 'tiny', 'pocket'],
  play: ['playground', 'kids', 'children', 'family', 'families', 'swings', 'saturday'], music: ['stage', 'music', 'concert', 'bandstand', 'performance', 'festival', 'busker'],
  garden: ['garden', 'flower', 'planter', 'bloom', 'roses'], grove: ['forest', 'woods', 'shade', 'shady', 'grove', 'leafy'],
  fountain: ['fountain', 'water feature', 'pond'], lit: ['well lit', 'lights', 'lamps', 'night', 'safe', 'glow'],
  busy: ['busy', 'lively', 'crowded', 'saturday', 'sunday', 'buzzing', 'packed', 'popular'], quiet: ['quiet', 'cozy', 'cosy', 'calm', 'peaceful', 'intimate', 'secluded'],
  bench: ['bench', 'seat', 'sit'], tree: ['tree', 'palm'], lamp: ['lamp', 'light'],
};
const PLACES = { // named places: what they are known for
  dolores: { park: 1, play: 1, view: 1, busy: 1, style: 'mission' }, 'union square': { plaza: 1, cafe: 1, style: 'downtown' },
  'washington square': { park: 1, grove: 1, style: 'northbeach' }, crissy: { park: 1, water: 1, style: 'marina' }, alamo: { park: 1, view: 1 },
  'golden gate park': { park: 1, grove: 1 }, 'yerba buena': { park: 1, music: 1, style: 'downtown' }, 'portsmouth': { plaza: 1, style: 'chinatown' },
};
const STYLE_WORDS = { mission: ['mission'], marina: ['marina'], northbeach: ['north beach', 'italian'], chinatown: ['chinatown'], downtown: ['downtown', 'union square', 'financial district', 'soma'], sunset: ['outer sunset', 'inner sunset', 'richmond'] };
// keyword present and not negated by the words just before it ("no benches", "without any lamps")
export function mentions(text, words) {
  const t = ` ${text.toLowerCase()} `;
  return words.some((q) => { for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + 1)) if (!/(\bno|\bnot|without|skip|\bzero|\bnever)\s+(\w+\s+){0,2}$/.test(t.slice(Math.max(0, i - 28), i))) return true; return false; });
}
const negated = (text, words) => { const t = text.toLowerCase(); return words.some((q) => new RegExp(`(\\bno|\\bnot|without|\\bzero|\\bnever)\\s+(\\w+\\s+){0,2}${q}`).test(t)); };
export function readPrompt(text = '') {
  const I = {}; for (const k in WORDS) I[k] = mentions(text, WORDS[k]);
  const t = text.toLowerCase(); for (const p in PLACES) if (t.includes(p)) Object.assign(I, PLACES[p]);
  for (const s in STYLE_WORDS) if (!I.style && STYLE_WORDS[s].some((w) => t.includes(w))) I.style = s;
  I.noBench = negated(text, WORDS.bench); I.noTree = negated(text, WORDS.tree); I.noLamp = negated(text, WORDS.lamp); I.noFountain = negated(text, WORDS.fountain);
  return I;
}
// what the site is like: open cells, the sides streets run along, where the high ground is
export function surveySite(site) {
  const { w: W, h: H, cell, ht } = site; let n = 0, x0 = W, y0 = H, x1 = -1, y1 = -1, sx = 0, sy = 0, top = null, lo = 1e9, hi = -1e9;
  const roads = [0, 0, 0, 0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (cell[y * W + x] !== FREE) continue; n++; sx += x; sy += y; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    const h = ht[y * W + x]; lo = Math.min(lo, h); if (h > hi) { hi = h; top = [x, y]; }
    DIRS.forEach(([dx, dy], f) => { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < W && b < H && cell[b * W + a] === ROAD) roads[f]++; });
  }
  return { n, box: [x0, y0, x1, y1], centre: n ? [Math.round(sx / n), Math.round(sy / n)] : [W >> 1, H >> 1], top, rise: n ? hi - lo : 0, roads };
}
const sideOf = (v) => (Math.abs(v[0]) > Math.abs(v[1]) ? (v[0] > 0 ? 1 : 3) : v[1] > 0 ? 2 : 0);

export function localPlan(prompt, site, { seed = 1 } = {}) {
  const I = readPrompt(prompt), S = surveySite(site), r = rng(seed * 7919 + 17), [x0, y0, x1, y1] = S.box, bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const style = I.style || site.style || 'auto', zones = [], paths = [];
  const roadSides = SIDES.filter((_, f) => S.roads[f] > 1), quietSide = [0, 1, 2, 3].sort((a, b) => S.roads[a] - S.roads[b] || r() - 0.5)[0];
  // the open cells within `depth` of the area's edge on side f, as a few rectangles that follow a slanted street
  const strip = (f, depth, kind) => {
    const runs = [], deep = f & 1 ? bw : bh, [t0, t1] = f & 1 ? [y0, y1] : [x0, x1]; let run = null;
    for (let t = t0; t <= t1; t++) {
      let e = -1; for (let k = 0; k < deep && e < 0; k++) { const x = f & 1 ? (f === 1 ? x1 - k : x0 + k) : t, y = f & 1 ? t : f === 2 ? y1 - k : y0 + k; if (site.cell[y * site.w + x] === FREE) e = k; }
      if (e < 0) { run = null; continue; }
      if (run && Math.abs(run.e0 - e) <= 1 && t - run.a < 6) { run.b = t; run.e0 = Math.min(run.e0, e); run.e1 = Math.max(run.e1, e); } else runs.push((run = { a: t, b: t, e0: e, e1: e }));
    }
    return runs.map(({ a, b, e0, e1 }) => { const d = Math.min(deep - e0, depth + e1 - e0); return f === 0 ? { kind, x: a, y: y0 + e0, w: b - a + 1, h: d } : f === 2 ? { kind, x: a, y: y1 - e0 - d + 1, w: b - a + 1, h: d } : f === 1 ? { kind, x: x1 - e0 - d + 1, y: a, w: d, h: b - a + 1 } : { kind, x: x0 + e0, y: a, w: d, h: b - a + 1 }; });
  };
  let focal = { kind: 'none', x: S.centre[0] - 1, y: S.centre[1] - 1 }, faces = 'path', amount = I.busy ? 'many' : I.quiet ? 'few' : 'some', spacing = I.grove ? 2 : 3, lamps = I.lit ? 4 : 6;
  let concept, sides = roadSides.length ? roadSides : SIDES.slice();
  const small = S.n < 40 || (I.small && S.n < 90);
  function lookout() {
    const [tx, ty] = S.top || S.centre, L = Math.max(3, Math.min(6, Math.round(Math.min(bw, bh) / 3)));
    zones.push({ kind: 'lookout', x: clamp(tx - (L >> 1), x0, x1), y: clamp(ty - (L >> 1), y0, y1), w: L, h: L }, { kind: I.grove ? 'grove' : 'lawn', x: x0, y: y0, w: bw, h: bh });
    paths.push({ from: S.centre, to: [tx, ty] }); faces = 'view'; lamps = I.lit ? 4 : 7; focal = { kind: 'none', x: tx, y: ty };
    return 'A lookout terrace on the high ground with benches facing the view, lawn falling away below it.';
  }
  if (small) {
    concept = 'A pocket parklet: planting, a seat and a tree, nothing that blocks the sidewalk.';
    zones.push({ kind: I.plaza || I.cafe ? 'plaza' : 'garden', x: x0, y: y0, w: bw, h: bh }); amount = I.busy ? 'some' : 'few'; faces = 'street'; lamps = I.lit ? 4 : 0;
  } else if (I.lookout && S.rise > 6) {
    concept = lookout();
  } else if (I.water && site.water) {
    const f = sideOf(site.water), along = f & 1 ? bh : bw;
    concept = 'A promenade along the water with seats facing the bay, lamps and a planted edge on the landward side.';
    zones.push(...strip(f, 3, 'lookout'), ...strip((f + 2) & 3, 2, 'grove'), { kind: 'lawn', x: x0, y: y0, w: bw, h: bh });
    // the promenade runs between the two ends of the water's edge
    const [wx, wy] = DIRS[f], edge = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const a = x + wx * 2, b = y + wy * 2; if (site.cell[y * site.w + x] === FREE && (a < 0 || b < 0 || a >= site.w || b >= site.h || site.cell[b * site.w + a] !== FREE)) edge.push([x - wx, y - wy]); }
    if (edge.length > 1) { edge.sort((p, q) => (f & 1 ? p[1] - q[1] : p[0] - q[0])); paths.push({ from: edge[0], to: edge[edge.length - 1] }); }
    const m = edge[edge.length >> 1]; if (I.cafe && along > 12 && m) focal = { kind: 'kiosk', x: m[0] - wx * 3, y: m[1] - wy * 3 };
    faces = 'view'; amount = I.quiet ? 'some' : 'many'; lamps = 4; sides = [SIDES[(f + 2) & 3]];
  } else if (I.lookout || (I.view && !I.park && !I.plaza && S.rise > 4)) {
    concept = lookout();
  } else if (I.plaza || I.cafe || I.market) {
    const front = [0, 1, 2, 3].sort((a, b) => S.roads[b] - S.roads[a] || r() - 0.5)[0];
    concept = I.cafe ? 'A paved plaza around a fountain, café tables and a kiosk along the busy street edge, trees framing it.' : 'A paved square around a fountain, framed by trees, seats facing the middle.';
    if (I.cafe || KIT[style]?.cafe) zones.push(...strip(front, 3, 'cafe'));
    if (I.market) zones.push({ kind: 'market', x: x0 + Math.round(bw / 4), y: y0 + Math.round(bh / 3), w: Math.max(3, Math.round(bw / 2)), h: Math.max(3, Math.round(bh / 3)) });
    zones.push({ kind: 'plaza', x: x0, y: y0, w: bw, h: bh });
    focal = { kind: I.noFountain ? 'none' : I.music ? 'stage' : 'fountain', x: S.centre[0] - 1, y: S.centre[1] - 1 }; faces = 'focal'; lamps = I.lit ? 3 : 4;
  } else {
    concept = `A neighborhood park: open lawn${I.play ? ', a playground by the entrance' : ''}${I.grove || bw * bh > 200 ? ', a grove on the quiet side' : ''} and paths from every street.`;
    if (I.play) { const cx = r() < 0.5 ? x0 + 1 : Math.max(x0, x1 - 4), cy = r() < 0.5 ? y0 + 1 : Math.max(y0, y1 - 4); zones.push({ kind: 'play', x: cx, y: cy, w: 4, h: 4 }); }
    if (I.garden) zones.push({ kind: 'garden', x: S.centre[0] - 2, y: S.centre[1] + 2, w: 4, h: 3 });
    if (I.grove || bw * bh > 200) zones.push(...strip(quietSide, Math.round((quietSide & 1 ? bw : bh) * 0.28), 'grove'));
    zones.push({ kind: 'lawn', x: x0, y: y0, w: bw, h: bh });
    if (I.music) focal = { kind: 'stage', x: S.centre[0] - 1, y: S.centre[1] - 1 };
    else if (!I.noFountain && (I.fountain || (S.n > 120 && !I.quiet))) focal = { kind: 'fountain', x: S.centre[0] - 1, y: S.centre[1] - 1 };
    faces = focal.kind !== 'none' ? 'focal' : I.view ? 'view' : 'path';
  }
  if (I.view && faces !== 'view' && site.view && !(I.plaza || I.cafe)) faces = 'view';
  return {
    concept, zones, paths, focal, seating: { faces, amount: I.noBench ? 'none' : amount },
    edgeTrees: { sides: I.noTree ? [] : sides, spacing }, trees: I.noTree ? 'none' : I.grove ? 'many' : I.plaza || I.cafe ? 'few' : 'some', lampSpacing: I.noLamp ? 0 : lamps, style, density: I.busy ? 0.75 : I.quiet ? 0.4 : 0.55,
  };
}

// ---- layout: plan -> checked placements -----------------------------------------------------------
export function layout(plan, site, { density = 0.55, seed = 1, style = null, max = 1600 } = {}) {
  const { w: W, h: H, cell, ht } = site, N = W * H, used = new Uint8Array(N), zoneOf = new Int8Array(N).fill(-1), reach = new Uint8Array(N);
  const items = [], skipped = {}, r = rng(seed * 2654435761 + 7), kit = KIT[style || (plan.style !== 'auto' ? plan.style : site.style)] || KIT.auto, S = surveySite(site);
  const id = (x, y) => y * W + x, inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const isRoad = (x, y) => inside(x, y) && cell[id(x, y)] === ROAD;
  const kerb = (x, y) => DIRS.some(([dx, dy]) => isRoad(x + dx, y + dy));
  const open = (x, y) => inside(x, y) && cell[id(x, y)] === FREE && !used[id(x, y)] && reach[id(x, y)];
  const skip = (why) => { skipped[why] = (skipped[why] || 0) + 1; };
  // can k stand with its top-left cell at (x, y)? '' when it can, otherwise the reason
  const why = (k, x, y, w, d) => {
    let lo = 1e9, hi = -1e9;
    for (let b = y; b < y + d; b++) for (let a = x; a < x + w; a++) {
      if (!inside(a, b)) return 'outside the area'; const c = cell[id(a, b)];
      if (c === ROAD) return 'on a road'; if (c === WATER) return 'in the water'; if (c === STEEP) return 'too steep'; if (c !== FREE || used[id(a, b)]) return 'something in the way';
      if (!reach[id(a, b)]) return 'no street access'; if (!KERB_OK.has(k) && kerb(a, b)) return 'blocks the sidewalk';
      lo = Math.min(lo, ht[id(a, b)]); hi = Math.max(hi, ht[id(a, b)]);
    }
    return hi - lo > (FLAT[k] ?? 99) ? 'too steep' : '';
  };
  const put = (k, x, y, w = 1, d = 1, f = 2, mark = 2) => {
    if (items.length >= max) { skip('item limit'); return false; }
    if (why(k, x, y, w, d)) return false;
    for (let b = y; b < y + d; b++) for (let a = x; a < x + w; a++) used[id(a, b)] = mark;
    items.push({ k, x, y, w, d, f }); return true;
  };
  const faceTo = (dx, dy) => { let best = 2, bd = -2; DIRS.forEach(([ax, ay], f) => { const l = Math.hypot(dx, dy) || 1, v = (ax * dx + ay * dy) / l; if (v > bd + 1e-6) { bd = v; best = f; } }); return best; };

  // 1. what streets reach: open cells joined to a cell beside a road
  const q = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (cell[id(x, y)] === FREE && kerb(x, y)) { reach[id(x, y)] = 1; q.push(id(x, y)); }
  if (!q.length) return { items, skipped: { 'no street touches this area': 1 }, focal: null, entrances: [] };
  while (q.length) { const o = q.pop(), x = o % W, y = (o - x) / W; for (const [dx, dy] of DIRS) { const a = x + dx, b = y + dy; if (inside(a, b) && !reach[id(a, b)] && cell[id(a, b)] === FREE) { reach[id(a, b)] = 1; q.push(id(a, b)); } } }
  let cut = 0; for (let o = 0; o < N; o++) if (cell[o] === FREE && !reach[o]) cut++;
  if (cut) skipped['cells with no street access'] = cut;
  plan.zones.forEach((z, k) => { for (let y = z.y; y < z.y + z.h; y++) for (let x = z.x; x < z.x + z.w; x++) if (inside(x, y) && zoneOf[id(x, y)] < 0) zoneOf[id(x, y)] = k; });
  const zoneKind = (x, y) => (inside(x, y) && zoneOf[id(x, y)] >= 0 ? plan.zones[zoneOf[id(x, y)]].kind : null);
  const pathKey = (x, y) => (PAVED.has(zoneKind(x, y)) ? 'paving' : 'path');

  // 2. entrances: open cells along a street, grouped into frontages by the side the street lies on (judged from the
  // 8 cells around, so the staircase of a slanted street stays one frontage), one entrance per 12 cells of frontage
  const side = new Int8Array(N).fill(-1), entrances = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!open(x, y) || !kerb(x, y)) continue; let vx = 0, vy = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && isRoad(x + dx, y + dy)) { const l = Math.hypot(dx, dy); vx += dx / l; vy += dy / l; }
    side[id(x, y)] = faceTo(vx, vy);
  }
  for (let o = 0; o < N; o++) {
    if (side[o] < 0) continue; const f = side[o], run = [o], ax = f & 1 ? 0 : 1; side[o] = -1;
    for (let k = 0; k < run.length; k++) { const x = run[k] % W, y = (run[k] - x) / W; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (inside(a, b) && side[id(a, b)] === f) { side[id(a, b)] = -1; run.push(id(a, b)); } } }
    if (run.length < 2) continue;
    run.sort((p, q) => (ax ? p % W - q % W : p - q)); const n = Math.max(1, Math.round(run.length / 12));
    for (let k = 0; k < n; k++) { const e = run[Math.floor(((k + 0.5) * run.length) / n)]; entrances.push([e % W, Math.floor(e / W)]); }
  }
  entrances.splice(8);
  // 3. focal point, nearest fitting spot to the planned one, ringed with paving
  let focal = null;
  if (plan.focal.kind !== 'none') {
    const k = plan.focal.kind, s = FOOT[k] || 2; let best = null, reason = 'no room';
    for (let rad = 0; rad <= 9 && !best; rad++) for (let dy = -rad; dy <= rad && !best; dy++) for (let dx = -rad; dx <= rad; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue; const x = plan.focal.x + dx, y = plan.focal.y + dy, w = why(k, x, y, s, s);
      if (!w) { best = [x, y]; break; } if (rad === 0) reason = w;
    }
    if (best) {
      const cx = best[0] + s / 2 - 0.5, cy = best[1] + s / 2 - 0.5, f = k === 'fountain' ? 2 : faceTo((entrances[0] || [cx, cy + 1])[0] - cx, (entrances[0] || [cx, cy + 1])[1] - cy);
      put(k, best[0], best[1], s, s, f); focal = { k, x: cx, y: cy, ring: [] };
      for (let y = best[1] - 1; y <= best[1] + s; y++) for (let x = best[0] - 1; x <= best[0] + s; x++) if (put('paving', x, y, 1, 1, 2, 1)) focal.ring.push([x, y]);
    } else skip(`${k}: ${reason}`);
  }
  // 4. paths: planned routes, then one from every entrance into the network
  const net = new Set(focal ? focal.ring.map(([x, y]) => id(x, y)) : []), pathCells = [];
  const lay = (o) => { if (!net.has(o)) { net.add(o); const x = o % W, y = (o - x) / W; if (!used[o]) { put(pathKey(x, y), x, y, 1, 1, 2, 1); pathCells.push([x, y]); } } };
  const route = (from, goal) => { // cheapest walk over open land: paved zones are cheaper, turns, slopes and the kerb cost extra; goal(o) says where it may end
    const best = new Float64Array(N * 4).fill(1e9), prev = new Int32Array(N * 4).fill(-1), heap = [];
    const push = (s, c) => { heap.push([c, s]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, rr = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (rr < heap.length && heap[rr][0] < heap[m][0]) m = rr; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const o0 = id(from[0], from[1]); for (let f = 0; f < 4; f++) { best[o0 * 4 + f] = 0; push(o0 * 4 + f, 0); }
    while (heap.length) {
      const [c, s] = pop(); if (c > best[s]) continue; const o = s >> 2, f = s & 3;
      if (o !== o0 && goal(o)) { const out = []; for (let t = s; t >= 0; t = prev[t]) out.push(t >> 2); return out; }
      const x = o % W, y = (o - x) / W;
      for (let g = 0; g < 4; g++) {
        const a = x + DIRS[g][0], b = y + DIRS[g][1]; if (!inside(a, b)) continue; const p = id(a, b), onNet = net.has(p);
        if (!onNet && !open(a, b) && !goal(p)) continue;
        const nc = c + (onNet ? 0.3 : PAVED.has(zoneKind(a, b)) ? 0.5 : 1) + (g !== f ? 0.35 : 0) + Math.abs(ht[p] - ht[o]) * 0.4 + (kerb(a, b) ? 2 : 0), ns = p * 4 + g;
        if (nc < best[ns]) { best[ns] = nc; prev[ns] = s; push(ns, nc); }
      }
    }
    return null;
  };
  const near = (p) => { if (open(p[0], p[1]) || net.has(id(p[0], p[1]))) return p; for (let rad = 1; rad < 5; rad++) for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (open(p[0] + dx, p[1] + dy)) return [p[0] + dx, p[1] + dy]; return null; };
  const budget = Math.round(S.n * 0.4);
  for (const p of plan.paths) { const a = near(p.from), b = near(p.to); if (!a || !b || pathCells.length > budget) continue; const g = id(b[0], b[1]), ro = route(a, (o) => o === g); if (ro) ro.forEach(lay); }
  for (const e of entrances) {
    const o = id(e[0], e[1]); if (net.has(o)) continue;
    if (!net.size) { lay(o); continue; }
    const ro = route(e, (p) => net.has(p)); if (ro) ro.forEach(lay); else lay(o);
  }
  // 5. big zone pieces: a playground per play zone; kiosks along café and market zones, opening onto the space
  const target = focal ? [focal.x, focal.y] : S.centre;
  plan.zones.forEach((z) => {
    if (z.kind !== 'play') return; const cx = Math.round(z.x + z.w / 2 - 1.5), cy = Math.round(z.y + z.h / 2 - 1.5); let done = false;
    for (let rad = 0; rad < 4 && !done; rad++) for (let dy = -rad; dy <= rad && !done; dy++) for (let dx = -rad; dx <= rad && !done; dx++) done = put('play', cx + dx, cy + dy, 3, 3, 2);
    if (!done) skip('playground: no flat 3x3 spot');
  });
  for (const kind of ['cafe', 'market']) {
    const spots = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (zoneKind(x, y) === kind && zoneKind(x + 1, y + 1) === kind) spots.push([Math.hypot(x + 0.5 - target[0], y + 0.5 - target[1]) + r() * 2, x, y]);
    if (!spots.length) continue;
    let n = Math.max(1, Math.round(spots.length / (kind === 'cafe' ? 30 : 8))); spots.sort((a, b) => a[0] - b[0]);
    for (const [, x, y] of spots) { if (n <= 0) break; if (put('kiosk', x, y, 2, 2, faceTo(target[0] - x - 0.5, target[1] - y - 0.5))) n--; }
  }
  // 6. rows of trees along the chosen sides
  const kitTree = (k) => (kit.alt && k % 3 === 2 ? kit.alt : kit.tree), shade = kit.alt || kit.tree, nearEntrance = (x, y) => entrances.some((e) => Math.abs(e[0] - x) + Math.abs(e[1] - y) <= 1);
  plan.edgeTrees.sides.forEach((sd) => {
    const f = SIDES.indexOf(sd), along = f & 1 ? H : W, off = Math.floor(r() * plan.edgeTrees.spacing);
    for (let t = 0, k = 0; t < along; t++) {
      // walk in from that side to its first open cell
      let x = f & 1 ? (f === 1 ? W - 1 : 0) : t, y = f & 1 ? t : f === 2 ? H - 1 : 0; const [dx, dy] = DIRS[(f + 2) & 3];
      while (inside(x, y) && (cell[id(x, y)] === OUT || cell[id(x, y)] === ROAD)) { x += dx; y += dy; }
      if (!inside(x, y) || (t + off) % plan.edgeTrees.spacing || nearEntrance(x, y)) continue;
      if (put(kitTree(k), x, y)) k++;
    }
  });
  // 7. lamps along the paths and at entrances
  const lamps = [];
  const lampAt = (x, y) => { if (lamps.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) < Math.max(3, plan.lampSpacing - 1))) return false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (put(kit.lamp, x + dx, y + dy)) { lamps.push([x + dx, y + dy]); return true; } return false; };
  if (plan.lampSpacing) { for (const e of entrances) lampAt(e[0], e[1]); pathCells.forEach(([x, y], k) => { if (k % plan.lampSpacing === 0) lampAt(x, y); }); }
  // 8. seating that faces the focal point, the view, the path or the street
  const want = { none: 0, few: 3, some: 7, many: 13 }[plan.seating.amount];
  let seats = Math.round(want * (0.5 + density) * clamp(Math.sqrt(S.n / 180), 0.6, 2.4));
  const faces = plan.seating.faces === 'view' && !site.view ? (focal ? 'focal' : 'path') : plan.seating.faces === 'focal' && !focal ? (site.view ? 'view' : 'path') : plan.seating.faces;
  const cands = [], benches = [], [scx, scy] = [W / 2, H / 2];
  const pathNb = (x, y) => DIRS.findIndex(([dx, dy]) => inside(x + dx, y + dy) && net.has(id(x + dx, y + dy)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!open(x, y) || kerb(x, y)) continue; const pn = pathNb(x, y), zk = zoneKind(x, y); let s = pn >= 0 ? 2 : 0;
    if (faces === 'focal') { const d = Math.hypot(x - focal.x, y - focal.y); s += 3 - Math.abs(d - 3); }
    else if (faces === 'view') s += ((x - scx) * site.view[0] + (y - scy) * site.view[1]) / Math.max(W, H) * 6 + (zk === 'lookout' ? 3 : 0);
    if (zk === 'play') s += 1; if (s > 1) cands.push([s + r() * 0.5, x, y, pn]);
  }
  cands.sort((a, b) => b[0] - a[0]);
  for (const [, x, y, pn] of cands) {
    if (seats <= 0) break; if (benches.some(([a, b]) => Math.max(Math.abs(a - x), Math.abs(b - y)) < 2)) continue;
    const dir = faces === 'focal' ? [focal.x - x, focal.y - y] : faces === 'view' ? site.view : faces === 'street' ? DIRS[S.roads.indexOf(Math.max(...S.roads))] : pn >= 0 ? DIRS[pn] : [scx - x, scy - y];
    if (put('bench', x, y, 1, 1, faceTo(dir[0], dir[1]))) { benches.push([x, y]); seats--; }
  }
  if (seats > 0 && want) skip(`benches: ${benches.length} of ${benches.length + seats} fit`);
  // 9. what each zone grows: café tables, groves, gardens, scattered shade, murals in the Mission
  const shadeK = { none: 0, few: 0.5, some: 1, many: 1.6 }[plan.trees];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!open(x, y)) continue; const zk = zoneKind(x, y), u = r(), nearPath = pathNb(x, y) >= 0;
    if (zk === 'cafe' && !kerb(x, y) && (x + y) % 2 === 0 && u < 0.45 + 0.45 * density) put('cafe', x, y);
    else if (zk === 'plaza' && kit.cafe && !kerb(x, y) && nearPath && u < 0.12 * density) put('cafe', x, y);
    else if (zk === 'plaza' && (x * 7 + y * 3) % 11 === 0 && u < density) put('planter', x, y);
    else if (zk === 'grove' && !nearPath && u < (0.3 + 0.45 * density) * Math.min(1.3, shadeK)) put(shade, x, y);
    else if (zk === 'garden' && (x * 7 + y * 3) % 3 === 0 && u < 0.4 + 0.4 * density) put('planter', x, y);
    else if (zk === 'lawn' && !nearPath && u < (0.03 + 0.09 * density) * shadeK) put(shade, x, y);
    else if (!zk && u < (0.04 + 0.12 * density) * shadeK) put(shade, x, y);
  }
  if (kit.mural) for (let y = 0, n = 0; y < H && n < Math.max(1, Math.round(S.n / 160)); y++) for (let x = 0; x < W; x++) {
    if (!open(x, y)) continue; const f = DIRS.findIndex(([dx, dy]) => inside(x + dx, y + dy) && cell[id(x + dx, y + dy)] === BUILT);
    if (f >= 0 && put('mural', x, y, 1, 1, (f + 2) & 3)) { n++; break; }
  }
  // 10. ground: every open cell left in a zone gets paving or lawn
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const zk = zoneKind(x, y); if (zk && open(x, y)) put(PAVED.has(zk) ? 'paving' : 'lawn', x, y, 1, 1, 2, 3); }
  return { items, skipped, focal: focal && [focal.x, focal.y], entrances };
}

// ---- the site as text, for the model and the cache key ------------------------------------------
const CH = ['.', '=', '#', '~', '^', ' '];
export function encodeSite(site) {
  const { w: W, h: H, cell, ht } = site; let lo = 1e9, hi = -1e9; for (let o = 0; o < W * H; o++) if (cell[o] === FREE) { lo = Math.min(lo, ht[o]); hi = Math.max(hi, ht[o]); }
  const rows = [], heights = [], span = Math.max(1, hi - lo);
  for (let y = 0; y < H; y++) { let a = '', b = ''; for (let x = 0; x < W; x++) { const o = y * W + x; a += CH[cell[o]]; b += cell[o] === FREE || cell[o] === STEEP ? String(clamp(Math.round(((ht[o] - lo) / span) * 9), 0, 9)) : '-'; } rows.push(a); heights.push(b); }
  return { w: W, h: H, rows, heights, rise: Math.round(span), style: site.style || 'auto', name: site.name || '', view: site.view ? compass(site.view) : null, water: site.water ? compass(site.water) : null };
}
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const compass = (v) => COMPASS[(Math.round(Math.atan2(v[1], v[0]) / (Math.PI / 4)) + 8) % 8];
export function decodeSite(e) {
  const W = e.w, H = e.h, cell = new Uint8Array(W * H), ht = new Float32Array(W * H), dir = (c) => { const k = COMPASS.indexOf(c); if (k < 0) return null; const a = (k * Math.PI) / 4; return [Math.cos(a), Math.sin(a)]; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = CH.indexOf(e.rows[y][x]); cell[y * W + x] = c < 0 ? OUT : c; const d = +e.heights[y][x]; ht[y * W + x] = Number.isFinite(d) ? (d / 9) * (e.rise || 1) : 0; }
  return { w: W, h: H, cell, ht, style: STYLES.includes(e.style) ? e.style : 'auto', name: String(e.name || ''), view: dir(e.view), water: dir(e.water) };
}
// FNV-1a over the encoded site: same area, same text
export function hashText(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); }
