// Treasury-over-time chart for the Phase 4 balance runs: before and after tuning, three play patterns each, as two
// small multiples on one shared scale. Writes qa/balance/treasury.html (self-contained: SVG, hover crosshair and
// tooltip, data table) and, with --png, a screenshot of it for the PR.
//   node qa/balance-chart.mjs [--png qa/screenshots/phase-4/02-treasury-chart.png]
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const PATTERNS = [['downtown', 'Dense downtown'], ['sprawl', 'Sprawl'], ['transit', 'Transit-heavy']];
const COLORS = ['#2a78d6', '#eb6834', '#1baf7a'];   // categorical slots 1-3 (validated all-pairs, light surface)
const load = (w, p) => { const f = `qa/balance/${w}-${p}.json`; return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).series : []; };
const data = { before: PATTERNS.map(([p]) => load('before', p)), after: PATTERNS.map(([p]) => load('after', p)) };
const all = [...data.before, ...data.after].flat();
const years = [...new Set(all.map((s) => s.year))].sort((a, b) => a - b), y0 = years[0], y1 = years.at(-1);
const STEP = 20000, top = Math.ceil(Math.max(...all.map((s) => s.treasury)) / STEP) * STEP;   // clean $20M ticks
const money = (v) => (v ? `$${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}M` : '$0');   // the treasury counts thousands of dollars
const ticks = Array.from({ length: top / STEP + 1 }, (_, k) => k * STEP);

const W = 520, H = 300, L = 56, R = 108, T = 16, B = 34, pw = W - L - R, ph = H - T - B;
const X = (y) => L + ((y - y0) / (y1 - y0)) * pw, Y = (v) => T + ph - (v / top) * ph;
function panel(key, title) {
  const series = data[key];
  let g = `<g class="grid">${ticks.map((v) => `<line x1="${L}" x2="${L + pw}" y1="${Y(v)}" y2="${Y(v)}"/><text class="tick" x="${L - 8}" y="${Y(v) + 4}" text-anchor="end">${money(v)}</text>`).join('')}`;
  g += years.filter((y) => (y - y0) % 5 === 0 || y === y1).map((y) => `<text class="tick" x="${X(y)}" y="${T + ph + 20}" text-anchor="middle">${y}</text>`).join('') + '</g>';
  // end labels, nudged apart so they never overlap
  const ends = series.map((s, k) => ({ k, y: Y(s.at(-1).treasury), v: s.at(-1).treasury })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 15) ends[k].y = ends[k - 1].y + 15;
  series.forEach((s, k) => {
    g += `<path class="line" d="${s.map((p, q) => `${q ? 'L' : 'M'}${X(p.year).toFixed(1)},${Y(p.treasury).toFixed(1)}`).join('')}" stroke="${COLORS[k]}"/>`;
    const e = s.at(-1); g += `<circle class="dot" cx="${X(e.year)}" cy="${Y(e.treasury)}" r="4" fill="${COLORS[k]}"/>`;
  });
  for (const e of ends) g += `<text class="end" x="${L + pw + 10}" y="${e.y + 4}">${PATTERNS[e.k][1]} <tspan class="val">${money(e.v)}</tspan></text>`;
  return `<figure><figcaption>${title}</figcaption><svg viewBox="0 0 ${W} ${H}" data-key="${key}" role="img" aria-label="${title}: treasury by year">${g}<line class="cross" x1="0" x2="0" y1="${T}" y2="${T + ph}" visibility="hidden"/><rect class="hit" x="${L}" y="${T}" width="${pw}" height="${ph}"/></svg></figure>`;
}
const rows = years.map((y) => `<tr><td>${y}</td>${['before', 'after'].flatMap((w) => data[w].map((s) => { const p = s.find((q) => q.year === y); return `<td>${p ? money(p.treasury) : ''}</td>`; })).join('')}</tr>`).join('');
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>7x7 Budget mode: treasury over 20 years</title><style>
.viz-root { color-scheme: light; --surface-1: #fcfcfb; --text-primary: #0b0b0b; --text-secondary: #52514e; --text-muted: #77756f; --grid: #e6e5e1;
  font: 13px/1.4 system-ui, -apple-system, sans-serif; color: var(--text-primary); background: var(--surface-1); padding: 20px 24px; max-width: 1120px; }
h1 { font-size: 17px; margin: 0 0 2px; } .sub { color: var(--text-secondary); margin: 0 0 14px; }
.legend { display: flex; gap: 18px; margin: 0 0 6px; color: var(--text-secondary); } .legend i { display: inline-block; width: 14px; height: 3px; border-radius: 2px; vertical-align: middle; margin-right: 6px; }
.panels { display: flex; gap: 16px; flex-wrap: wrap; } figure { margin: 0; flex: 1 1 500px; } figcaption { font-weight: 600; margin: 0 0 2px; }
svg { width: 100%; height: auto; overflow: visible; } .grid line { stroke: var(--grid); stroke-width: 1; } .tick { fill: var(--text-muted); font-size: 11px; }
.line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; } .dot { stroke: var(--surface-1); stroke-width: 2; }
.end { fill: var(--text-secondary); font-size: 11.5px; } .end .val { fill: var(--text-primary); font-weight: 600; }
.cross { stroke: var(--text-muted); stroke-width: 1; } .hit { fill: transparent; }
#tip { position: fixed; pointer-events: none; background: #fff; border: 1px solid var(--grid); border-radius: 6px; padding: 6px 8px; font-size: 12px; box-shadow: 0 2px 8px #0002; display: none; }
details { margin-top: 14px; color: var(--text-secondary); } table { border-collapse: collapse; margin-top: 6px; font-variant-numeric: tabular-nums; } td, th { padding: 2px 10px; text-align: right; border-bottom: 1px solid var(--grid); }
.note { color: var(--text-muted); font-size: 12px; margin-top: 10px; }
</style></head><body class="viz-root">
<h1>Budget mode: treasury over 20 game years</h1>
<p class="sub">Market Street starter plus a scripted district, 2025 to 2045. Before: roads free, windfalls uncapped. After: roads cost money, operations cost per resident, windfalls capped.</p>
<div class="legend">${PATTERNS.map(([, n], k) => `<span><i style="background:${COLORS[k]}"></i>${n}</span>`).join('')}</div>
<div class="panels">${panel('before', 'Before tuning')}${panel('after', 'After tuning')}</div>
<details><summary>Data table</summary><table><tr><th>Year</th>${['Before', 'After'].flatMap((w) => PATTERNS.map(([, n]) => `<th>${w}: ${n}</th>`)).join('')}</tr>${rows}</table></details>
<p class="note">Treasury at the end of each game year (4 game days). Same scale in both panels. Source: qa/balance/*.json from qa/fastforward.mjs --pattern.</p>
<div id="tip"></div>
<script>
const D = ${JSON.stringify({ data, years, names: PATTERNS.map((p) => p[1]), colors: COLORS })}, tip = document.getElementById('tip');
const m = (v) => '$' + (v / 1000).toFixed(v >= 10000 ? 0 : 1) + 'M';
for (const svg of document.querySelectorAll('svg[data-key]')) {
  const hit = svg.querySelector('.hit'), cross = svg.querySelector('.cross'), key = svg.dataset.key, x0 = +hit.getAttribute('x'), w = +hit.getAttribute('width');
  hit.addEventListener('mousemove', (e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse());
    const k = Math.round(((q.x - x0) / w) * (D.years.length - 1)), y = D.years[Math.max(0, Math.min(D.years.length - 1, k))], cx = x0 + (D.years.indexOf(y) / (D.years.length - 1)) * w;
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
    tip.innerHTML = '<b>' + y + '</b>' + D.data[key].map((s, i) => { const r = s.find((z) => z.year === y); return '<div><span style="display:inline-block;width:10px;height:3px;background:' + D.colors[i] + ';margin-right:6px;vertical-align:middle"></span>' + D.names[i] + ': ' + (r ? m(r.treasury) : '') + '</div>'; }).join('');
    tip.style.display = 'block'; tip.style.left = (e.clientX + 14) + 'px'; tip.style.top = (e.clientY + 10) + 'px'; });
  hit.addEventListener('mouseleave', () => { tip.style.display = 'none'; cross.setAttribute('visibility', 'hidden'); });
}
</script></body></html>`;
writeFileSync('qa/balance/treasury.html', html);
const png = process.argv.indexOf('--png');
if (png > 0) {
  const { chromium } = await import('playwright'), b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1180, height: 520 }, deviceScaleFactor: 2 });
  await p.goto('file://' + process.cwd() + '/qa/balance/treasury.html'); await p.screenshot({ path: process.argv[png + 1], fullPage: true }); await b.close();
}
console.log('wrote qa/balance/treasury.html');
