// Phase 9: baseline vs final contact sheets for qa/COMPARE.md. Every shot of the capture matrix and the UI set appears
// once, baseline on the left and final on the right, labelled with its number and name. Sheets: one per starter city
// and viewport (the 9 time × camera shots), then the UI surfaces 10 at a time, then the phone UI.
//   node qa/compare-sheets.mjs [--before qa/screenshots/phase-9-baseline] [--after qa/screenshots/phase-9-final] [--out qa/screenshots/phase-9]
import { readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { CITIES } from './capture.mjs';

const o = Object.fromEntries(process.argv.slice(2).reduce((a, v, k, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[k + 1]]] : a), []));
const before = o.before || 'qa/screenshots/phase-9-baseline', after = o.after || 'qa/screenshots/phase-9-final', out = o.out || 'qa/screenshots/phase-9';
mkdirSync(out, { recursive: true });
// pairs match by shot number: a shot can be named differently on the two builds (the cloud example loads on one and
// fails on the other), and each side keeps its own file
const shotsIn = (dir) => new Map(readdirSync(dir).filter((f) => /^\d+-.*\.png$/.test(f)).map((f) => [parseInt(f), f])), afterBy = shotsIn(after);
const shots = [...shotsIn(before)].filter(([n]) => afterBy.has(n)).sort((x, y) => x[0] - y[0]).map(([, f]) => f), afterOf = (f) => afterBy.get(parseInt(f));
const lab = (t) => String(t).replace(/[:'\\,%]/g, ' ');
const text = (s, size) => `drawtext=text='${lab(s)}':x=10:y=10:fontsize=${size}:fontcolor=white:box=1:boxcolor=0x000000B0:boxborderw=6`;
// pairs laid out `per` to a row; each image scaled to width w
function sheet(files, file, w, per = 1) {
  const inputs = files.flatMap((f) => ['-i', join(before, f), '-i', join(after, afterOf(f))]), parts = [], rows = [], size = Math.round(w / 26);
  files.forEach((f, i) => { const n = f.replace(/\.png$/, ''); parts.push(`[${2 * i}]scale=${w}:-2,${text(`Baseline  ${n}`, size)}[a${i}]`, `[${2 * i + 1}]scale=${w}:-2,${text(afterOf(f) === f ? 'Final' : `Final  ${afterOf(f).replace(/\.png$/, '')}`, size)}[b${i}]`, `[a${i}][b${i}]hstack,pad=iw+12:ih+12:6:6:color=0x14120f[p${i}]`); });
  for (let r = 0; r * per < files.length; r++) { const ids = files.slice(r * per, r * per + per).map((_, k) => `[p${r * per + k}]`); parts.push(ids.length > 1 ? `${ids.join('')}hstack=inputs=${ids.length}[r${r}]` : `${ids[0]}null[r${r}]`); rows.push(`[r${r}]`); }
  // a short last row gets padded to the full width so the rows can stack
  const fg = `${parts.join(';')};${rows.length > 1 ? `${rows.map((r, k) => (k === rows.length - 1 && files.length % per ? `${r}pad=${(2 * w + 12) * per}:ih:0:0:color=0x14120f[last];` : '')).join('')}${rows.map((r, k) => (k === rows.length - 1 && files.length % per ? '[last]' : r)).join('')}vstack=inputs=${rows.length}` : `${rows[0]}null`}`;
  const res = spawnSync('ffmpeg', ['-loglevel', 'error', '-y', ...inputs, '-filter_complex', fg, '-q:v', '3', join(out, file)], { encoding: 'utf8' });
  if (res.error || res.status !== 0) throw new Error(res.error?.message || res.stderr || `ffmpeg stopped (${res.signal})`); console.log(join(out, file), files.length);   // a signal leaves status null
}
let n = 0;
const pad = () => String(++n).padStart(2, '0');
for (const vp of ['desktop', 'mobile']) for (const c of CITIES) {
  const files = shots.filter((f) => new RegExp(`^\\d+-${c}-.*-${vp}\\.png$`).test(f));
  if (files.length) sheet(files, `${pad()}-matrix-${c}-${vp}.jpg`, vp === 'desktop' ? 640 : 240, vp === 'desktop' ? 1 : 3);
}
const ui = shots.filter((f) => parseInt(f) > 72), desk = ui.filter((f) => !/-mobile-/.test(f)), phone = ui.filter((f) => /-mobile-/.test(f));
// 10 to a sheet; a short remainder joins the sheet before it
const chunks = []; for (let k = 0; k < desk.length; k += 10) chunks.push(desk.slice(k, k + 10));
if (chunks.length > 1 && chunks.at(-1).length < 4) chunks.at(-2).push(...chunks.pop());
for (const c of chunks) sheet(c, `${pad()}-ui-${parseInt(c[0])}-${parseInt(c.at(-1))}.jpg`, 560, 1);
if (phone.length) sheet(phone, `${pad()}-ui-phone.jpg`, 240, 4);
