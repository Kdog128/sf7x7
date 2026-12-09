// The MCP pairing relay: a Supabase Realtime broadcast channel between api/mcp.js and the game tab. Phoenix protocol
// v1 over a plain WebSocket (the browser's, or Node 22's global one). Broadcast only, so nothing is stored anywhere.
// joinChannel(name, { onMessage(event, payload), onState(state), reconnect }) -> Promise<{ send(event, payload), close() }>
// resolves once the channel is joined; with reconnect (the game tab) it rejoins after drops until close() is called.
import { SUPABASE } from './cloud.js';

const WS_URL = `${SUPABASE.url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${SUPABASE.key}&vsn=1.0.0`;

export function joinChannel(name, { onMessage = () => {}, onState = () => {}, reconnect = false, WS = globalThis.WebSocket, url = WS_URL } = {}) {
  const topic = `realtime:${name}`;
  let ws = null, ref = 0, joinRef = null, beat = null, closed = false, retry = 1000, first = true;
  return new Promise((resolve, reject) => {
    if (!WS) return reject(new Error('No WebSocket in this runtime (Node 22 or later is needed)'));
    const push = (event, payload, t = topic) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref), join_ref: t === topic ? joinRef : undefined })); };
    const api = { send: (event, payload) => push('broadcast', { type: 'broadcast', event, payload }), close() { closed = true; clearInterval(beat); if (ws) ws.close(); onState('closed'); } };
    function open() {
      ws = new WS(url); onState('connecting');
      ws.onopen = () => { joinRef = String(++ref); ws.send(JSON.stringify({ topic, event: 'phx_join', payload: { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, private: false } }, ref: joinRef, join_ref: joinRef })); beat = setInterval(() => push('heartbeat', {}, 'phoenix'), 25000); };
      ws.onmessage = (m) => {
        let d; try { d = JSON.parse(m.data); } catch { return; }
        if (d.topic !== topic) return;
        if (d.event === 'phx_reply' && d.ref === joinRef) {
          if (d.payload && d.payload.status === 'ok') { retry = 1000; onState('joined'); if (first) { first = false; resolve(api); } }
          else if (first) { first = false; reject(new Error('The relay refused the channel')); api.close(); }
        } else if (d.event === 'broadcast' && d.payload) onMessage(d.payload.event, d.payload.payload);
      };
      ws.onclose = () => {
        clearInterval(beat); if (closed) return;
        if (first) { first = false; return reject(new Error('Could not reach the relay')); }
        onState('offline'); if (reconnect) { setTimeout(() => { if (!closed) open(); }, retry); retry = Math.min(retry * 2, 30000); }
      };
      ws.onerror = () => {};
    }
    open();
  });
}
