// The 7x7 MCP tool set, shared by the remote endpoint (api/mcp.js: tools/list) and the game tab (js/mcp.js: tools/call).
// Pure: tool definitions with JSON schemas, argument checking, pairing codes, and a dispatcher that enforces the
// "Allow AI building" switch and per-pairing rate limits before it calls the game.
//
// makeDispatcher({ api, allowed, now, limits }) -> async (name, args) -> { ok: true, result } | { ok: false, error }
//   api: { get_city_summary(args), get_area(args), place_road(args), ... } implemented by the game
// Coordinates are world metres: x east, z south, the same units the game reports in get_city_summary.
export const SERVER_INFO = { name: '7x7', title: '7x7: San Francisco city builder', version: '1.0.0' };
export const ZONE_IDS = { residential: [1, 2], commercial: [3, 4], office: [5, 6], industrial: [7, 8], tech: [9, 9], tourism: [10, 10], mixed: [11, 11], port: [12, 12], none: [0, 0] };
export const ROAD_KINDS = ['street', 'avenue', 'boulevard', 'oneway', 'highway'];

const n = { type: 'number' }, box = { x0: n, z0: n, x1: n, z1: n }, obj = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const ro = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, rw = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
export const TOOLS = {
  get_city_summary: {
    description: 'Population, tier, money, demand for residential, commercial, office and industrial, satisfaction, traffic, transit, the main problems, the neighborhoods, and named places with their coordinates. Call this first: it also explains the coordinate system.',
    inputSchema: obj({}), readOnly: true, annotations: ro,
  },
  get_area: {
    description: 'What is inside a box (world metres, x east, z south): roads with their points, buildings by kind, zoning, open land, residents and jobs. Boxes up to 512 m a side also return a cell map (8 m cells). Give either x0, z0, x1, z1 or a named place and a radius.',
    inputSchema: obj({ ...box, place: { type: 'string', description: 'A named place from get_city_summary, e.g. "union square"' }, radius: { type: 'number', description: 'Metres around the place, default 250' } }), readOnly: true, annotations: ro,
  },
  place_road: {
    description: 'Lay roads as one undo step. Either polylines (each a list of [x, z] points) or a grid of blocks: grid { x, z (the first corner), blocks_x, blocks_z, block_w, block_h (metres, default 96 by 176, the usual SF block), angle (degrees, 0 = blocks run east, 90 = south) }. Roads over water become bridges. Needs "Allow AI building".',
    inputSchema: obj({
      type: { type: 'string', enum: ROAD_KINDS, description: 'Default street' },
      lines: { type: 'array', items: { type: 'array', items: { type: 'array', items: n } }, description: 'Polylines: [[[x, z], [x, z], ...], ...]' },
      grid: obj({ x: n, z: n, blocks_x: n, blocks_z: n, block_w: n, block_h: n, angle: n }, ['x', 'z', 'blocks_x', 'blocks_z']),
    }), readOnly: false, annotations: rw,
  },
  zone_area: {
    description: 'Zone the open land in a box or polygon as one undo step (cells with buildings are left as they are). Buildings grow on zoned land that touches a road. zone: residential, commercial, office, industrial (each light or dark density), or mixed, tech, tourism, port, or none to clear zoning. Needs "Allow AI building".',
    inputSchema: obj({ zone: { type: 'string', enum: Object.keys(ZONE_IDS) }, density: { type: 'string', enum: ['light', 'dark'], description: 'Default light' }, ...box, polygon: { type: 'array', items: { type: 'array', items: n }, description: 'Instead of a box: corners [[x, z], ...], e.g. the four corners of a turned grid' } }, ['zone']), readOnly: false, annotations: rw,
  },
  place_structure: {
    description: 'Build one structure from the catalog (key from get_city_summary.structures: park, plaza, school, hospital, fountain, coit, ferry, ...). Single structures go at x, z and turn to face the nearest street; parks, plazas and golf courses fill the box x, z to x1, z1; landmarks with a real site can use at_real_site. Needs "Allow AI building".',
    inputSchema: obj({ key: { type: 'string' }, x: n, z: n, x1: n, z1: n, at_real_site: { type: 'boolean' } }, ['key']), readOnly: false, annotations: rw,
  },
  smart_fill: {
    description: 'Design and build a public space in a box or polygon from a plain-English prompt ("cozy plaza with a café feel"), with paths, seating, trees and lamps, as one undo step. Needs "Allow AI building".',
    inputSchema: obj({ prompt: { type: 'string' }, ...box, polygon: { type: 'array', items: { type: 'array', items: n }, description: 'Instead of a box: corners [[x, z], ...], e.g. one block of a turned grid' }, density: { type: 'number', description: '0.1 sparse to 1 packed, default 0.55' } }, ['prompt']), readOnly: false, annotations: rw,
  },
  run_time: {
    description: 'Advance the simulation by a number of game days (4 days = 1 year, at most 20 per call) and report how the city changed. Needs "Allow AI building".',
    inputSchema: obj({ days: n }, ['days']), readOnly: false, annotations: rw,
  },
  undo: {
    description: 'Undo the most recent change if an AI tool made it. The player\'s own changes are never undone. Needs "Allow AI building".',
    inputSchema: obj({}), readOnly: false, annotations: { ...rw, destructiveHint: true },
  },
};
export const toolList = () => Object.entries(TOOLS).map(([name, t]) => ({ name, title: name.replace(/_/g, ' '), description: t.description, inputSchema: t.inputSchema, annotations: t.annotations }));

// ---- argument checks: numbers in range, known names, nothing extra --------------------------------
const bad = (m) => { const e = new Error(m); e.user = true; throw e; };
const num = (v, name, lo = -1e5, hi = 1e5, d) => { if (v == null && d !== undefined) return d; const x = Number(v); if (!Number.isFinite(x)) bad(`${name} must be a number`); return Math.min(hi, Math.max(lo, x)); };
const pick = (v, list, name, d) => (v == null && d !== undefined ? d : list.includes(v) ? v : bad(`${name} must be one of ${list.join(', ')}`));
const boxOf = (a) => { const b = [num(a.x0, 'x0'), num(a.z0, 'z0'), num(a.x1, 'x1'), num(a.z1, 'z1')]; return { x0: Math.min(b[0], b[2]), z0: Math.min(b[1], b[3]), x1: Math.max(b[0], b[2]), z1: Math.max(b[1], b[3]) }; };
const ringOf = (poly) => { if (poly.length < 3) bad('polygon needs at least three corners'); const ring = poly.slice(0, 64).flatMap((p) => (Array.isArray(p) && p.length === 2 ? [num(p[0], 'x'), num(p[1], 'z')] : bad('each polygon corner is [x, z]'))), xs = ring.filter((_, k) => !(k & 1)), zs = ring.filter((_, k) => k & 1); return { polygon: ring, x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) }; };
const area = (a) => (Array.isArray(a.polygon) ? ringOf(a.polygon) : boxOf(a));
const CHECK = {
  get_city_summary: () => ({}),
  get_area: (a) => (a.place != null ? { place: String(a.place).toLowerCase().slice(0, 40), radius: num(a.radius, 'radius', 20, 1500, 250) } : boxOf(a)),
  place_road(a) {
    const type = pick(a.type, ROAD_KINDS, 'type', 'street');
    if (a.grid) { const g = a.grid; return { type, grid: { x: num(g.x, 'grid.x'), z: num(g.z, 'grid.z'), bx: Math.round(num(g.blocks_x, 'blocks_x', 1, 12)), bz: Math.round(num(g.blocks_z, 'blocks_z', 1, 12)), w: num(g.block_w, 'block_w', 48, 400, 96), h: num(g.block_h, 'block_h', 48, 400, 176), angle: num(g.angle, 'angle', -360, 360, 0) } }; }
    if (!Array.isArray(a.lines) || !a.lines.length) bad('give lines or a grid');
    const lines = a.lines.slice(0, 40).map((l, k) => { if (!Array.isArray(l) || l.length < 2) bad(`line ${k + 1} needs at least two points`); return l.slice(0, 200).flatMap((p) => (Array.isArray(p) && p.length === 2 ? [num(p[0], 'x'), num(p[1], 'z')] : bad(`line ${k + 1}: each point is [x, z]`))); });
    return { type, lines };
  },
  zone_area: (a) => ({ zone: pick(a.zone, Object.keys(ZONE_IDS), 'zone'), density: pick(a.density, ['light', 'dark'], 'density', 'light'), ...area(a) }),
  place_structure: (a) => ({ key: String(a.key || bad('key is required')).slice(0, 30), x: a.x == null ? null : num(a.x, 'x'), z: a.z == null ? null : num(a.z, 'z'), x1: a.x1 == null ? null : num(a.x1, 'x1'), z1: a.z1 == null ? null : num(a.z1, 'z1'), real: !!a.at_real_site }),
  smart_fill: (a) => ({ prompt: String(a.prompt || '').slice(0, 300), density: num(a.density, 'density', 0.1, 1, 0.55), ...area(a) }),
  run_time: (a) => ({ days: Math.round(num(a.days, 'days', 1, 20)) }),
  undo: () => ({}),
};

// ---- pairing codes: 8 characters without look-alikes, about 40 bits ------------------------------------
const ALPHA = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export function newCode(rand = (n) => crypto.getRandomValues(new Uint8Array(n))) { const b = rand(8); let s = ''; for (let k = 0; k < 8; k++) s += ALPHA[b[k] % ALPHA.length]; return `${s.slice(0, 4)}-${s.slice(4)}`; }
export const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const channelName = (code) => `sf7x7-mcp-${normCode(code)}`;

// calls in the last minute, per kind
export function makeLimiter(limits, now = Date.now) {
  const seen = {};
  return (kind) => { const t = now(), l = (seen[kind] = (seen[kind] || []).filter((x) => t - x < 60000)); if (l.length >= limits[kind]) return false; l.push(t); return true; };
}
export function makeDispatcher({ api, allowed, now = Date.now, limits = { all: 60, build: 20 } }) {
  const ok = makeLimiter(limits, now);
  return async (name, raw) => {
    const t = TOOLS[name]; if (!t) return { ok: false, error: `Unknown tool ${name}` };
    if (!ok('all') || (!t.readOnly && !ok('build'))) return { ok: false, error: `Rate limit: at most ${limits.all} calls and ${limits.build} building calls a minute. Wait a moment.` };
    if (!t.readOnly && !allowed()) return { ok: false, error: 'The player has not allowed AI building. Ask them to tick "Allow AI building" in 7x7 (Menu > Claude). Read-only tools still work.' };
    try { return { ok: true, result: await api[name](CHECK[name](raw && typeof raw === 'object' ? raw : {})) }; }
    catch (e) { return { ok: false, error: e.user || e.game ? e.message : `The game hit an error: ${e.message}` }; }
  };
}
