// Vercel serverless function for the citizen feed: turns a compact city snapshot into 5–10 short posts in SF voice.
// POST { snapshot: see js/feedkit.js checkSnapshot, session } -> { posts: [{ who, text, kind }], source, cached }
// The game calls it at most once per game season (js/aifeed.js) and falls back to its template posts on any error.
// Expected failures (no key, a limit, a model error) still answer 200, with no posts and an error reason, so a game
// without a key never logs a failed request in the console; 400 and 405 are only for malformed requests.
//
// Environment: ANTHROPIC_API_KEY (without it the game keeps its template posts), FEED_MODEL (default
// claude-opus-5-5), FEED_DAILY_CAP (Claude calls per instance per day, default 2000), FEED_MOCK=1 (canned posts
// chosen by the snapshot, labelled "mock", for tests and previews without a key).
// Limits and the cache live in memory, so they hold per warm instance, not across every instance.
import { SYSTEM, FEED_SCHEMA, checkSnapshot, userMessage, cleanPosts, mockPosts } from '../js/feedkit.js';
import { hashText } from '../js/plan.js';

export const MODEL = 'claude-opus-5-5';

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') { try { return Promise.resolve(JSON.parse(req.body)); } catch { return Promise.resolve({}); } }
  return new Promise((resolve) => {
    let raw = ''; req.on('data', (c) => { raw += c; if (raw.length > 20000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

export function makeHandler({ fetch: fetchFn = globalThis.fetch, env = process.env, now = () => Date.now() } = {}) {
  const cache = new Map(), byIp = new Map(), bySession = new Map();
  let day = '', today = 0;
  const send = (res, code, obj) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  const none = (res, error) => send(res, 200, { posts: [], error });
  const remember = (k, v) => { cache.set(k, v); if (cache.size > 200) cache.delete(cache.keys().next().value); };
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
    const body = await readBody(req), snap = checkSnapshot(body.snapshot);
    if (!snap) return send(res, 400, { error: 'bad snapshot' });
    if (env.FEED_MOCK === '1') return send(res, 200, { posts: mockPosts(snap), source: 'mock' });
    const key = env.ANTHROPIC_API_KEY; if (!key) return none(res, 'not configured');
    const text = userMessage(snap), ck = hashText(text);
    if (cache.has(ck)) return send(res, 200, { posts: cache.get(ck), source: 'claude', cached: true });
    // guardrails: per address per hour, per game session, per instance per day (a season is 45 s at 4x speed)
    const t = now(), ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim(), hour = (byIp.get(ip) || []).filter((x) => t - x < 3600e3);
    const sid = String(body.session || '').slice(0, 16), d = new Date(t).toISOString().slice(0, 10); if (d !== day) { day = d; today = 0; }
    if (hour.length >= 60 || (bySession.get(sid) || 0) >= 200 || today >= (+env.FEED_DAILY_CAP || 2000)) return none(res, 'limit');
    hour.push(t); byIp.set(ip, hour); bySession.set(sid, (bySession.get(sid) || 0) + 1); today++;
    const model = env.FEED_MODEL || MODEL, fallback = model === MODEL;   // a refused request is re-run on the server's default fallback model
    try {
      const r = await fetchFn('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: AbortSignal.timeout(25000),
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', ...(fallback ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}) },
        body: JSON.stringify({
          model, max_tokens: 16000, ...(fallback ? { fallbacks: 'default' } : {}),
          system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
          messages: [{ role: 'user', content: text }],
          output_config: { effort: 'low', format: { type: 'json_schema', schema: FEED_SCHEMA } },
        }),
      });
      if (!r.ok) return none(res, `model answered ${r.status}`);
      const j = await r.json();
      if (j.stop_reason === 'refusal' || j.stop_reason === 'max_tokens') return none(res, `model stopped: ${j.stop_reason}`);
      const posts = cleanPosts(JSON.parse((j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('')).posts);
      if (posts.length < 3) return none(res, 'too few posts');
      remember(ck, posts);
      return send(res, 200, { posts, source: 'claude' });
    } catch {
      return none(res, 'request failed');
    }
  };
}
export default makeHandler();
