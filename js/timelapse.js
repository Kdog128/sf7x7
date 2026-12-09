// Timelapse. Every few game days (EVERY, 2 at first), around midday, the game takes a small snapshot of the city from a
// locked camera that circles the built-up area at a steady rate, so playing the snapshots back shows the city growing
// while the camera orbits it. Snapshots are W x H WebP images kept in memory, not saved: a loaded city starts a new
// timelapse. At most CAP are kept; at the cap every other one is dropped and the interval doubles, so the record stays
// evenly spaced. The Timelapse dialog plays them with a title card (the city's name and final population) in 15, 30 or
// 60 seconds and exports that as a .webm (canvas.captureStream + MediaRecorder), or as numbered images where the browser
// can't record video.
// Used by main.js (makeTimelapse: onDay, the frame hook, reset) and ui.js (bindDialog: the Timelapse button and dialog).
//   keep(tl, shot), plan(n, seconds), at(p, n, t) are pure and tested in tests/timelapse.test.mjs.
import { buildings, stats } from './world.js';
import { sim } from './sim.js';
import { city, bpos, dateLabel } from './city.js';
import { clamp, smoothstep } from './util.js';

export const W = 854, H = 480, CAP = 240, EVERY = 2, LENGTHS = [15, 30, 60];
const PITCH = 0.62, TURN = 0.03, YAW0 = 0.6;   // the orbit: elevation, radians per game day, and where it starts

// ---- the record ---------------------------------------------------------------------------------------
export const newRecord = () => ({ shots: [], every: EVERY, last: -1e9 });
export const isDue = (tl, day) => day - tl.last >= tl.every;
export function keep(tl, shot) {
  tl.shots.push(shot); tl.last = shot.day;
  if (tl.shots.length > CAP) { tl.shots = tl.shots.filter((_, k) => k % 2 === 0); tl.every *= 2; }   // CAP is even, so the newest stays
}

// ---- playback timing: a title card, one slot per snapshot (the last part of each fades into the next), a short hold --
export function plan(n, seconds) {
  const title = Math.max(1.5, seconds * 0.1), hold = Math.min(1.5, seconds * 0.05), slot = n ? (seconds - title - hold) / n : 0;
  return { seconds, title, hold, slot, fade: Math.min(0.5, slot * 0.45) };
}
export function at(p, n, t) {
  if (t < p.title || !n) return { title: true, k: n - 1, mix: 0 };
  const u = (t - p.title) / p.slot, k = Math.min(n - 1, Math.floor(u)), f = u - k;
  return { title: false, k, mix: k < n - 1 && p.slot > 0 ? smoothstep(1 - p.fade / p.slot, 1, f) : 0 };
}
export const fileName = (name) => `${String(name || 'city').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'city'}-timelapse`;
export const titleLines = (name, shots) => (shots.length ? [name || 'San Francisco', `${shots[0].when} to ${shots.at(-1).when}`, `${shots.at(-1).pop.toLocaleString('en-US')} residents`] : [name || 'San Francisco', 'No snapshots yet', '']);

// ---- capture (browser) -----------------------------------------------------------------------------------
// env: { rig, camera, canvas, prepare(), render() }: prepare() brings LOD, terrain and sky up to the camera
export function makeTimelapse(game, env) {
  const tl = newRecord(), orbit = { x: 0, z: 0, r: 0 };
  const snap = typeof document !== 'undefined' ? document.createElement('canvas') : null; if (snap) { snap.width = W; snap.height = H; }
  let pending = false, since = 0;
  function cityBox() {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const b of buildings.values()) { const [x, z] = bpos(b); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (x0 > x1) return { x: env.rig.target.x, z: env.rig.target.z, r: 500 };
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.max(400, 0.45 * Math.hypot(x1 - x0, z1 - z0)) };
  }
  function capture() {
    const { rig, camera, canvas } = env, box = cityBox();
    // a steady orbit: the centre eases toward the city's, the radius never shrinks
    if (!orbit.r) Object.assign(orbit, box); else { orbit.x += (box.x - orbit.x) * 0.5; orbit.z += (box.z - orbit.z) * 0.5; orbit.r = Math.max(orbit.r, box.r); }
    const aspect = canvas.width / canvas.height, half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.min(aspect, 16 / 9));
    const saved = { t: rig.target.clone(), g: rig.gTarget.clone(), d: rig.dist, gd: rig.gDist, y: rig.yaw, gy: rig.gYaw, p: rig.pitch, gp: rig.gPitch };
    rig.set(orbit.x, orbit.z, clamp(orbit.r / Math.tan(half), 300, 26000), YAW0 + sim.day * TURN, PITCH, true);
    env.prepare(); env.render();
    const cw = canvas.width, ch = canvas.height, w = Math.min(cw, (ch * 16) / 9), h = (w * 9) / 16;   // the middle 16:9 of the frame
    snap.getContext('2d').drawImage(canvas, (cw - w) / 2, (ch - h) / 2, w, h, 0, 0, W, H);
    rig.target.copy(saved.t); rig.gTarget.copy(saved.g); rig.dist = saved.d; rig.gDist = saved.gd; rig.yaw = saved.y; rig.gYaw = saved.gy; rig.pitch = saved.p; rig.gPitch = saved.gp; rig.apply(); env.prepare();
    const shot = { day: sim.day, when: dateLabel(), pop: stats.pop, blob: null };
    keep(tl, shot); snap.toBlob((b) => { shot.blob = b; }, 'image/webp', 0.82);
  }
  return {
    tl,
    // once a game day (main.js sim.onDay)
    day() { if (!game.readOnly && !pending && isDue(tl, sim.day)) { pending = true; since = sim.day; } },
    // every frame, after the updates and before the frame is drawn: take a due snapshot at midday, waiting up to two
    // days for the fog or rain to clear
    frame() {
      if (!pending || !snap || game.mode !== 'play' || sim.time < 12 || sim.time >= 15 || game.overlay !== 'none') return;
      if ((city.wx.fog > 0.3 || city.wx.rain > 0.3) && sim.day - since < 2) return;
      pending = false; capture();
    },
    capture() { if (snap) capture(); },
    reset() { Object.assign(tl, newRecord()); orbit.r = 0; pending = true; since = sim.day; },   // a new city's first snapshot is its first midday
  };
}

// ---- playback and export (browser) --------------------------------------------------------------------------
// Draws the timelapse on `out` (W x H) in real time. Snapshots are decoded a few at a time, so a long record never
// sits in memory as full images.
export function makePlayer(out, shots, name) {
  const ctx = out.getContext('2d'), bitmaps = new Map();
  const get = (k) => { const s = shots[k]; if (!s || !s.blob) return null; let b = bitmaps.get(k); if (!b) { b = { img: null }; bitmaps.set(k, b); createImageBitmap(s.blob).then((i) => { b.img = i; }); } return b.img; };
  const prune = (k) => { for (const [j, b] of bitmaps) if ((j < k - 1 || j > k + 3) && j !== shots.length - 1) { if (b.img) b.img.close(); bitmaps.delete(j); } };
  const label = (s) => { ctx.font = '600 18px system-ui, sans-serif'; const t = `${s.when}  ·  ${s.pop.toLocaleString('en-US')} residents`, w = ctx.measureText(t).width; ctx.fillStyle = 'rgba(20,18,16,0.66)'; ctx.fillRect(20, H - 54, w + 28, 34); ctx.fillStyle = '#f4efe6'; ctx.fillText(t, 34, H - 31); };
  function title() {
    const last = get(shots.length - 1), [a, b, c] = titleLines(name, shots);
    ctx.fillStyle = '#14120f'; ctx.fillRect(0, 0, W, H); if (last) { ctx.globalAlpha = 0.35; ctx.drawImage(last, 0, 0, W, H); ctx.globalAlpha = 1; }
    ctx.textAlign = 'center'; ctx.fillStyle = '#f4efe6'; ctx.font = '700 46px system-ui, sans-serif'; ctx.fillText(a, W / 2, H / 2 - 10);
    ctx.font = '500 20px system-ui, sans-serif'; ctx.fillStyle = '#d9cfbf'; ctx.fillText(b, W / 2, H / 2 + 30); ctx.fillStyle = '#e8b04a'; ctx.fillText(c, W / 2, H / 2 + 60); ctx.textAlign = 'left';
  }
  function draw(p, t) {
    const f = at(p, shots.length, t);
    if (f.title) return title();
    const a = get(f.k) || get(f.k - 1), b = f.mix > 0 ? get(f.k + 1) : null; get(f.k + 1); get(f.k + 2); prune(f.k);
    if (a) ctx.drawImage(a, 0, 0, W, H);
    if (b) { ctx.globalAlpha = f.mix; ctx.drawImage(b, 0, 0, W, H); ctx.globalAlpha = 1; }
    label(shots[f.mix > 0.5 && b ? f.k + 1 : f.k]);
  }
  let stop = false;
  return {
    // plays once over `seconds`; resolves when it ends or is stopped
    play(seconds) {
      stop = false; const p = plan(shots.length, seconds);
      return this.ready().then(() => new Promise((done) => {
        const t0 = performance.now();
        const step = () => { const t = (performance.now() - t0) / 1000; draw(p, Math.min(t, seconds)); if (t >= seconds || stop) done(); else requestAnimationFrame(step); };
        step();
      }));
    },
    // decodes the last snapshot, the title card's background
    ready() { const k = shots.length - 1; return k < 0 || bitmaps.get(k)?.img ? Promise.resolve() : createImageBitmap(shots[k].blob).then((i) => { bitmaps.set(k, { img: i }); }); },
    stop() { stop = true; },
    still() { title(); },
    // the title card, then one image per snapshot with its label, for browsers that can't record video; decoded one at a time
    async frames() {
      const blob = () => new Promise((r) => out.toBlob(r, 'image/webp', 0.9)), list = [];
      title(); list.push(await blob());
      for (const s of shots) { if (!s.blob) continue; const i = await createImageBitmap(s.blob); ctx.drawImage(i, 0, 0, W, H); i.close(); label(s); list.push(await blob()); }
      return list;
    },
  };
}
export const canRecord = (c) => typeof MediaRecorder !== 'undefined' && !!c.captureStream && ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].some((t) => MediaRecorder.isTypeSupported(t));
// records one playback of `seconds` to a .webm Blob
export async function record(out, player, seconds) {
  const type = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(out.captureStream(30), { mimeType: type, videoBitsPerSecond: 4e6 }), parts = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const stopped = new Promise((r) => { rec.onstop = r; });
  rec.start(250); await player.play(seconds); rec.stop(); await stopped;
  return new Blob(parts, { type: 'video/webm' });
}

// ---- the dialog (index.html #tlDialog) -----------------------------------------------------------------------
const save = (blob, file) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
export function bindDialog(game) {
  const $ = (id) => document.getElementById(id), out = $('tlCanvas'), name = () => $('cityName').textContent;
  let seconds = 30, player = null, busy = false, list = [], back = null;
  const status = (t) => { $('tlStatus').textContent = t; };
  function sync() {
    const n = list.length, tl = game.timelapse.tl;
    $('tlNote').textContent = n ? `${n} snapshot${n === 1 ? '' : 's'}, ${list[0].when} to ${list.at(-1).when}: one every ${tl.every} game days, at midday. A city you load starts a new timelapse.` : `A snapshot is taken every ${EVERY} game days, at midday, while you play. Come back in a few seasons.`;
    for (const b of $('tlLen').children) b.setAttribute('aria-pressed', String(+b.dataset.v === seconds));
    $('tlPlay').disabled = $('tlExport').disabled = busy || n < 2; $('tlExport').textContent = canRecord(out) ? 'Export .webm' : 'Save frames';
  }
  function open(on) {
    if (!on) { if (player) player.stop(); $('tlDialog').hidden = true; if (back && back.offsetParent) back.focus(); return; }
    back = document.activeElement;
    list = game.timelapse.tl.shots.filter((s) => s.blob); player = makePlayer(out, list, name());
    $('tlDialog').hidden = false; $('tlFrames').hidden = true; status(''); sync(); player.ready().then(() => player.still()); $('tlClose').focus();
  }
  async function run(fn) { busy = true; sync(); try { await fn(); } catch (e) { status(`That didn't work: ${e.message}`); } busy = false; sync(); }
  $('tlBtn').addEventListener('click', () => open(true)); $('tlClose').addEventListener('click', () => open(false));
  $('tlMenuBtn').addEventListener('click', () => { $('menuClose').click(); open(true); });
  $('tlDialog').addEventListener('keydown', (e) => { if (e.key === 'Escape') open(false); });
  $('tlLen').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !busy) { seconds = +b.dataset.v; sync(); } });
  $('tlPlay').addEventListener('click', () => run(async () => { status('Playing…'); await player.play(seconds); player.still(); status(''); }));
  $('tlExport').addEventListener('click', () => run(async () => {
    const file = fileName(name());
    if (canRecord(out)) { status(`Recording ${seconds} seconds…`); const blob = await record(out, player, seconds); save(blob, `${file}.webm`); player.still(); status(`Saved ${file}.webm (${(blob.size / 1e6).toFixed(1)} MB).`); return; }
    status('Making frames…'); const frames = await player.frames(), box = $('tlFrames');
    box.innerHTML = ''; frames.forEach((b, k) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${file}-${String(k).padStart(3, '0')}.webp`; a.textContent = String(k).padStart(3, '0'); box.append(a); });
    box.hidden = false; status(`This browser can't record video, so here are ${frames.length} frames to save (the title card first).`);
  }));
}
