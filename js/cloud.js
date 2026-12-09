// Cloud saves and share links on Supabase. The table has row level security with no policies, so the
// only way in is a small set of functions keyed by a private sync code that this browser keeps in a cookie.
// Calls time out, reads and same-row writes retry with backoff, and failures throw a CloudError (see below).
export const SUPABASE = { url: 'https://iaxxvgwivltgevwkkgmi.supabase.co', key: 'sb_publishable_jfhKLY8bmB19epBpiwLaTQ_xXyBa88O' };   // public: RLS and the sf7x7_ functions guard the data
const { url: URL_, key: KEY } = SUPABASE, COOKIE = 'sf7x7_sync';
let token = null, persisted = false;

function readCookie() { try { const m = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`)); return m ? decodeURIComponent(m[1]) : null; } catch { return null; } }
function writeCookie(v) { try { document.cookie = `${COOKIE}=${encodeURIComponent(v)}; max-age=${3600 * 24 * 400}; path=/; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; return readCookie() === v; } catch { return false; } }
function newToken() { const a = new Uint8Array(20); crypto.getRandomValues(a); return 'sf-' + [...a].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 32); }
export function syncCode() { if (!token) { token = readCookie(); persisted = !!token; if (!token) { token = newToken(); persisted = writeCookie(token); } } return token; }
export function setSyncCode(v) { v = (v || '').trim(); if (v.length < 24 || v.length > 128) throw new Error('That sync code is not valid'); token = v; persisted = writeCookie(v); return persisted; }
export const isPersisted = () => { syncCode(); return persisted; };

// Every failure becomes a CloudError with a kind the UI can act on:
//   offline      the browser says there is no connection
//   unreachable  no usable answer: DNS failure, refused connection, or an error page without CORS headers. A paused or
//                waking Supabase project does this, and Chrome reports it as a CORS error, so it is not the player's fault
//   timeout      no answer in time (TIMEOUT)
//   server       the server answered 5xx or 429
//   rejected     the server refused the request (4xx); the message says why
export class CloudError extends Error { constructor(kind, message, status = 0) { super(message); this.kind = kind; this.status = status; } }
// saves upload up to 9 MB and loads download a few MB, so they get longer; a hung call is not retried
const TIMEOUT = { sf7x7_save: 60000, sf7x7_load: 30000, sf7x7_get_shared: 30000 }, BACKOFF = [800, 2500];
// safe to send twice: reads, and writes that land on the same row (a save with an id updates it; without one it inserts)
const idempotent = (fn, args) => fn !== 'sf7x7_save' || !!args.p_id;
export const retryable = (e) => e.kind === 'unreachable' || e.kind === 'server';
const REJECTED = { 'save limit reached': 'All 12 cloud saves are in use. Delete one first.', 'save too large': 'This city is too large for a cloud save. Export it to a file instead.', 'storage is full': 'Cloud storage is full.', 'bad token': 'Your sync code is not valid. Set a new one under "Sync code and files".' };
async function attempt(fn, args) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIMEOUT[fn] || 12000);
  let res;
  try { res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', signal: ctl.signal, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args) }); }
  catch (x) {
    if (x && x.name === 'AbortError') throw new CloudError('timeout', 'The save server did not answer in time. Try again in a minute.');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new CloudError('offline', 'You are offline. Cloud saves need a connection.');
    throw new CloudError('unreachable', 'The save server is not answering. It may be waking up; try again in a minute.');
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    let m = ''; try { m = (await res.json()).message || ''; } catch { /* not JSON */ }
    if (res.status >= 500 || res.status === 429) throw new CloudError('server', `The save server had a problem (${res.status}). Try again in a minute.`, res.status);
    throw new CloudError('rejected', REJECTED[m] || `The save server refused the request (${res.status}).`, res.status);
  }
  return res.json();
}
async function rpc(fn, args) {
  const tries = idempotent(fn, args) ? BACKOFF.length + 1 : 1;
  for (let k = 0; ; k++) {
    try { return await attempt(fn, args); }
    catch (e) { if (k + 1 >= tries || !retryable(e)) throw e; await new Promise((r) => setTimeout(r, BACKOFF[k])); }
  }
}
async function pack(obj) {
  const json = JSON.stringify(obj);
  if (typeof CompressionStream === 'undefined') return 'j:' + json;
  const buf = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return 'g:' + btoa(s);
}
async function unpack(str) {
  if (!str) throw new Error('That save could not be found');
  if (str.startsWith('j:')) return JSON.parse(str.slice(2));
  if (!str.startsWith('g:')) throw new Error('That save is in a format this version cannot read');
  const bin = atob(str.slice(2)), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return JSON.parse(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
export const cloud = {
  async list() { return rpc('sf7x7_list', { p_token: syncCode() }); },
  async save(name, meta, data, id = null) { return rpc('sf7x7_save', { p_token: syncCode(), p_id: id, p_name: name, p_meta: meta, p_data: await pack(data) }); },
  async load(id) { return unpack(await rpc('sf7x7_load', { p_token: syncCode(), p_id: id })); },
  async remove(id) { return rpc('sf7x7_delete', { p_token: syncCode(), p_id: id }); },
  async share(id, on = true) { return rpc('sf7x7_share', { p_token: syncCode(), p_id: id, p_on: on }); },
  async shared(shareId) { const r = await rpc('sf7x7_get_shared', { p_share: shareId }); if (!r || !r.length) throw new Error('This shared city no longer exists'); return { name: r[0].name, meta: r[0].meta, data: await unpack(r[0].data) }; },
  shareUrl(shareId, map) { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('city', shareId); if (map && map !== 'region') u.searchParams.set('map', map); return u.toString(); },
};
