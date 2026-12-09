// Remote MCP server for 7x7 (Streamable HTTP, JSON responses). Claude or any MCP client connects to
//   POST /api/mcp?pair=<code shown in the game>   with   Authorization: Bearer <MCP_TOKEN>  (or ?token=)
// tools/list comes from js/mcp-tools.js; tools/call is relayed to the paired game tab over a Supabase Realtime
// broadcast channel (js/relay.js) and the game's answer is returned. Nothing is stored: the channel only carries messages.
//
// Environment: MCP_TOKEN (required; without it the endpoint answers 503). Limits live in memory per warm instance.
import { timingSafeEqual } from 'node:crypto';
import { TOOLS, SERVER_INFO, toolList, normCode, channelName, makeLimiter } from '../js/mcp-tools.js';
import { joinChannel } from '../js/relay.js';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const INSTRUCTIONS = 'You are connected to a running game of 7x7, a San Francisco city builder. Start with get_city_summary: it explains the coordinates (world metres, x east, z south) and lists named places. Read-only tools always work; building tools need the player to tick "Allow AI building" in the game. Every change you make is one undo step, marked AI in the game\'s feed.';

// one round trip to the game: join its channel, send the command, wait for the answer with the same id
export function realRelay(code, { timeout = 15000, join = joinChannel } = {}) {
  return {
    async call(tool, args) {
      const id = Math.random().toString(36).slice(2, 12);
      let answer; const got = new Promise((r) => { answer = r; });
      const ch = await join(channelName(code), { onMessage: (event, p) => { if (event === 'res' && p && p.id === id) answer(p); } });
      try {
        ch.send('cmd', { id, tool, args });
        const t = new Promise((r) => setTimeout(() => r(null), tool === 'run_time' ? Math.max(timeout, 55000) : timeout));
        return (await Promise.race([got, t])) || { ok: false, error: 'The game did not answer. Is 7x7 open with Menu > Claude connected, showing this pairing code?' };
      } finally { ch.close(); }
    },
  };
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') { try { return Promise.resolve(JSON.parse(req.body)); } catch { return Promise.resolve(null); } }
  return new Promise((resolve) => {
    let raw = ''; req.on('data', (c) => { raw += c; if (raw.length > 100000) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || 'null')); } catch { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export function makeHandler({ env = process.env, relay = realRelay, now = Date.now } = {}) {
  const limiters = new Map();   // per pairing code
  const send = (res, code, obj) => { res.statusCode = code; if (obj === undefined) return res.end(); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
  const rpc = (id, result) => ({ jsonrpc: '2.0', id, result }), fail = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
  return async function handler(req, res) {
    const url = new URL(req.url || '/', 'http://x');
    res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, mcp-protocol-version, mcp-session-id, x-7x7-pair'); res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS'); res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return send(res, 204);
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST, OPTIONS'); return send(res, 405, fail(null, -32000, 'POST JSON-RPC messages to this endpoint; there is no event stream')); }
    if (!env.MCP_TOKEN) return send(res, 503, fail(null, -32000, 'MCP is not configured on this deployment (MCP_TOKEN is unset)'));
    const auth = String(req.headers.authorization || ''), token = auth.startsWith('Bearer ') ? auth.slice(7) : url.searchParams.get('token') || '';
    if (!same(token, env.MCP_TOKEN)) { res.setHeader('WWW-Authenticate', 'Bearer realm="7x7"'); return send(res, 401, fail(null, -32001, 'Missing or wrong token')); }
    const msg = await readBody(req);
    if (!msg || Array.isArray(msg) || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return send(res, 400, fail(msg && msg.id, -32600, 'Expected one JSON-RPC 2.0 request'));
    const { id, method, params = {} } = msg;
    if (id === undefined) return send(res, 202);   // notifications need no answer
    if (method === 'initialize') return send(res, 200, rpc(id, { protocolVersion: VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : VERSIONS[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS }));
    if (method === 'ping') return send(res, 200, rpc(id, {}));
    if (method === 'tools/list') return send(res, 200, rpc(id, { tools: toolList() }));
    if (method !== 'tools/call') return send(res, 200, fail(id, -32601, `Unknown method ${method}`));
    const name = params.name, text = (s, isError = false) => send(res, 200, rpc(id, { content: [{ type: 'text', text: typeof s === 'string' ? s : JSON.stringify(s, null, 1) }], isError }));
    if (!TOOLS[name]) return send(res, 200, fail(id, -32602, `Unknown tool ${name}`));
    const code = normCode(url.searchParams.get('pair') || req.headers['x-7x7-pair']);
    if (code.length !== 8) return text('No pairing code. Open 7x7, go to Menu > Claude > Connect, and add ?pair=CODE to this server\'s URL.', true);
    if (!limiters.has(code)) limiters.set(code, makeLimiter({ all: 120 }, now));
    if (!limiters.get(code)('all')) return text('Rate limit: at most 120 calls a minute for one game.', true);
    try {
      const r = await relay(code).call(name, params.arguments || {});
      return r && r.ok ? text(r.result) : text((r && r.error) || 'The game could not do that', true);
    } catch (e) { return text(`Could not reach the game: ${e.message}`, true); }
  };
}
export default makeHandler();
