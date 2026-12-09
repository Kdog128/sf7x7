// Vercel serverless function for Smart-fill 2.0: turns a prompt and a site map into a layout plan.
// POST { prompt, site: encodeSite(...) from js/plan.js, variant, segment, session } -> { plan, source, cached }
// Claude returns the plan through structured outputs in the fixed PLAN_SCHEMA; the game validates and places it.
//
// Without a key or past a limit it answers 200 { plan: null, error: 'not configured' | 'limit' }, so the browser falls back
// to the built-in planner without a failed request in the console.
// Environment: ANTHROPIC_API_KEY, ANTHROPIC_MODEL
// (default claude-haiku-5-5), DESIGN_DAILY_CAP (Claude calls per instance per day, default 300),
// DESIGN_MOCK=1 (answer with the built-in planner, labelled "mock", for tests and previews without a key).
// Limits and the cache live in memory, so they hold per warm instance, not across every instance.
import { PLAN_SCHEMA, validatePlan, decodeSite, localPlan, hashText } from '../js/plan.js';

export const SYSTEM = `You design small public spaces for 7x7, a San Francisco city-building game. The player describes a place in plain English; you return a layout plan as JSON in the given schema. The game checks and places every item itself, so plan the intent of the space, not individual objects.

The site is a grid of 8-metre cells. x runs east (columns) and y runs south (rows), both from 0 at the top-left. Map legend:
. open land to design    = road    # existing building    ~ water    ^ too steep    (space) outside the area
Heights come as a second grid of digits from 0 (lowest open cell) to 9 (highest); - marks cells without a height.

Plan fields:
- concept: one short sentence a player would read, describing the idea.
- zones: rectangles (x, y, w, h in cells) giving each part a use. plaza (paved), lawn, garden (planters and flowers), grove (dense trees), cafe (café tables and a kiosk that opens onto the space), play (a playground), market (stalls), lookout (a paved viewing terrace). Where zones overlap the earlier one wins, so list small special zones before the big ones. Cover most of the open land.
- paths: walking routes between two cells. The game already adds a path from every street entrance to the focal point, so add only the routes that give the space its shape: across it, along the water, up to a lookout.
- focal: what the space centres on: fountain (2x2 cells), stage (a 3x3 bandstand), kiosk (2x2), or none. x, y is its top-left cell, on open and fairly flat land.
- seating: what benches face, focal (the fountain or stage), view (open water or downhill), path or street, and how many: none, few, some or many.
- edgeTrees: the sides (n, e, s, w) that get a row of trees, and the spacing in cells (2 to 6).
- trees: how much shade is scattered through lawns and groves: none, few, some or many.
- lampSpacing: cells between lamps along paths (3 to 10), or 0 for no lamps.
- style: mission (palms, murals), marina (lawns), northbeach (café tables, paving), chinatown (lanterns), sunset (hardy trees, lawns), downtown (paving, palms), or auto for the neighbourhood the game reports.
- density: 0.1 sparse to 1 packed. The player's density slider has the final say, so treat it as a suggestion.

Design like a good urban designer: paths connect the entrances and lead somewhere; seating faces activity or a view; the cells next to roads stay clear except for street trees and lamps; quiet requests get fewer, smaller things and busy ones more seating and open lawn; follow the neighbourhood's character; and respect anything the player rules out ("no benches" means seating amount none, "no trees" means no edge rows and trees none).`;

export function userMessage(prompt, s, variant, segment) {
  return [
    `Request: "${prompt}"`,
    `Neighbourhood: ${s.name || 'unknown'} (style ${s.style}).${s.view ? ` Best view: ${s.view}.` : ''}${s.water ? ` Open water: ${s.water}.` : ''} Ground rises ${s.rise} m across the open land.`,
    `Site: ${s.w} x ${s.h} cells (${s.w * 8} x ${s.h * 8} m).`,
    'Map:', ...s.rows, 'Heights:', ...s.heights,
    segment ? `This is segment ${segment} of a longer design: carry the same idea through it and keep the main path running end to end.` : '',
    variant ? `Variation ${variant}: try a clearly different arrangement from the obvious one.` : '',
  ].filter(Boolean).join('\n');
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') { try { return Promise.resolve(JSON.parse(req.body)); } catch { return Promise.resolve({}); } }
  return new Promise((resolve) => {
    let raw = ''; req.on('data', (c) => { raw += c; if (raw.length > 40000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}
// the site must be a well-formed map no larger than 64 x 64 cells
export function checkSite(s) {
  if (!s || typeof s !== 'object') return null;
  const w = s.w | 0, h = s.h | 0, ok = (rows) => Array.isArray(rows) && rows.length === h && rows.every((r) => typeof r === 'string' && r.length === w);
  if (w < 3 || h < 3 || w > 64 || h > 64 || !ok(s.rows) || !ok(s.heights) || !s.rows.join('').includes('.')) return null;
  const word = (v) => (typeof v === 'string' && /^[a-z -]{0,12}$/.test(v) ? v : null);
  return { w, h, rows: s.rows.map((r) => r.replace(/[^.=#~^ ]/g, ' ')), heights: s.heights.map((r) => r.replace(/[^0-9-]/g, '-')), rise: Math.max(0, Math.min(400, Math.round(+s.rise || 0))), style: word(s.style) || 'auto', name: String(s.name || '').replace(/[^\w ./'-]/g, '').slice(0, 40), view: word(s.view), water: word(s.water) };
}

export function makeHandler({ fetch: fetchFn = globalThis.fetch, env = process.env, now = () => Date.now() } = {}) {
  const cache = new Map(), byIp = new Map(), bySession = new Map();
  let day = '', today = 0;
  const send = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  const remember = (k, v) => { cache.set(k, v); if (cache.size > 200) cache.delete(cache.keys().next().value); };
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    const body = await readBody(req), site = checkSite(body.site);
    if (!site) return send(res, 400, { error: 'bad site' });
    const prompt = String(body.prompt || '').replace(/\s+/g, ' ').trim().slice(0, 300) || 'a pleasant public space for the neighborhood';
    const variant = Math.max(0, Math.min(20, body.variant | 0)), segment = /^\d{1,2} of \d{1,2}$/.test(body.segment || '') ? body.segment : '';
    if (env.DESIGN_MOCK === '1') return send(res, 200, { plan: validatePlan(localPlan(prompt, decodeSite(site), { seed: variant + 1 }), site).plan, source: 'mock' });
    const key = env.ANTHROPIC_API_KEY; if (!key) return send(res, 200, { plan: null, error: 'not configured' });
    const ck = hashText(JSON.stringify([prompt, site, variant, segment]));
    if (cache.has(ck)) return send(res, 200, { plan: cache.get(ck), source: 'claude', cached: true });
    // guardrails: per address per hour, per game session, per instance per day
    const t = now(), ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim(), hour = (byIp.get(ip) || []).filter((x) => t - x < 3600e3);
    const sid = String(body.session || '').slice(0, 16), d = new Date(t).toISOString().slice(0, 10); if (d !== day) { day = d; today = 0; }
    if (hour.length >= 30 || (bySession.get(sid) || 0) >= 20 || today >= (+env.DESIGN_DAILY_CAP || 300)) return send(res, 200, { plan: null, error: 'limit' });
    hour.push(t); byIp.set(ip, hour); bySession.set(sid, (bySession.get(sid) || 0) + 1); today++;
    try {
      const r = await fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: AbortSignal.timeout(25000),
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: env.ANTHROPIC_MODEL || 'claude-haiku-5-5', max_tokens: 4000,
          system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content: userMessage(prompt, site, variant, segment) }],
          output_config: { effort: 'low', format: { type: 'json_schema', schema: PLAN_SCHEMA } },
        }),
      });
      if (!r.ok) return send(res, 502, { error: `model answered ${r.status}` });
      const j = await r.json();
      if (j.stop_reason === 'refusal' || j.stop_reason === 'max_tokens') return send(res, 502, { error: `model stopped: ${j.stop_reason}` });
      const text = (j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
      const plan = validatePlan(JSON.parse(text), site).plan;
      remember(ck, plan);
      return send(res, 200, { plan, source: 'claude' });
    } catch {
      return send(res, 502, { error: 'request failed' });
    }
  };
}
export default makeHandler();
