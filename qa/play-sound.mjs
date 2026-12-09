// Sound check:
//   1. the audio engine is off until the first input and running after one click;
//   2. real actions (UI clicks, a road, zoning, undo, redo, a build, a transit line, a bulldoze, a refused action, a
//      landmark) each ask for their sound;
//   3. each sound is measured on its own: the audio thread (a ScriptProcessor tapped into everything that reaches the
//      speakers) records RMS and the energy at the sound's pitches (Goertzel), before and after the cue. A tone that
//      sits under the city's noise in RMS can still stand out by 10 dB or more at its own pitch;
//   4. mute goes silent and unmute comes back.
//   node qa/play-sound.mjs
import { launch, openPage, startCity, setTime, saveConsole, problems } from './capture.mjs';

const F = [220, 440, 587, 660, 784, 880, 988, 1175, 1320];
const TAP = `(() => { const orig = AudioNode.prototype.connect, F = ${JSON.stringify(F)};
  AudioNode.prototype.connect = function (dst, ...rest) {
    if (dst instanceof AudioDestinationNode) { const c = this.context; if (!c.__sp) { const sp = c.createScriptProcessor(512, 1, 1); c.__sp = sp; window.__buf = [];
      sp.onaudioprocess = (e) => { const d = e.inputBuffer.getChannelData(0), N = d.length, sr = c.sampleRate; let s = 0; for (const v of d) s += v * v;
        const g = F.map((f) => { const w = 2 * Math.cos((2 * Math.PI * f) / sr); let a = 0, b = 0; for (let i = 0; i < N; i++) { const x = d[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))), t = x + w * a - b; b = a; a = t; } return Math.sqrt(Math.max(0, a * a + b * b - w * a * b)) / N; });
        window.__buf.push([Math.sqrt(s / N), g]); };
      orig.call(sp, c.destination); } orig.call(this, c.__sp); }
    return orig.call(this, dst, ...rest);
  }; })();`;
const browser = await launch(), logs = [], { page, context } = await openPage(browser, { logs });
await context.addInitScript(TAP);
await startCity(page, { city: 'market' }); await setTime(page, 13, 'real');
const res = { beforeInput: await page.evaluate(() => window.game.audio.state) };
await page.mouse.click(700, 500);
res.afterFirstClick = await page.evaluate(() => window.game.audio.state);
await page.evaluate(() => window.resumeRealtime()); await page.waitForTimeout(2500);   // let the ambience settle
await page.evaluate(() => window.advanceTime(16));                                     // then stop rendering: SwiftShader frames hog the main thread

// 2. real actions ask for their sounds
await page.evaluate(() => { window.__cues = []; const a = window.game.audio, c = a.cue; a.cue = (k) => { window.__cues.push(k); return c(k); }; });
const scr = (x, z) => page.evaluate(([x, z]) => window.game.worldToScreen(x, z), [x, z]);
const free = await page.evaluate(async () => { const W = await import('/js/world.js'), g = window.game, t = g.rig.target;
  for (let r = 200; r < 900; r += 40) for (let a = 0; a < 16; a++) { const x = t.x + Math.cos(a * 0.39) * r, z = t.z + Math.sin(a * 0.39) * r; let ok = true; for (let d = -70; d <= 70 && ok; d += 8) for (let e = -50; e <= 10 && ok; e += 8) { const q = W.toJ(z + e) * W.GX + W.toI(x + d); if (!W.land[q] || W.road[q] || W.bid[q]) ok = false; } const s = g.worldToScreen(x, z); if (ok && s[2] && s[0] > 100 && s[0] < 1300 && s[1] > 150 && s[1] < 650) return [x, z]; } return null; });
const pause = () => page.waitForTimeout(250);
await page.click('.toolbar [data-tool="road"]'); await pause();
{ const a = await scr(free[0] - 60, free[1]), b = await scr(free[0] + 60, free[1]); await page.mouse.click(a[0], a[1]); await pause(); await page.mouse.click(b[0], b[1]); await page.keyboard.press('Escape'); await pause(); }
await page.click('.toolbar [data-tool="zone"]'); await page.click('#options [data-act="zoneMode"][data-v="rect"]'); await pause();
{ const a = await scr(free[0] - 50, free[1] - 40), b = await scr(free[0] + 50, free[1] - 10); await page.mouse.move(a[0], a[1]); await page.mouse.down(); await page.mouse.move(b[0], b[1], { steps: 5 }); await page.mouse.up(); await pause(); }
await page.keyboard.press('Control+z'); await pause(); await page.keyboard.press('Control+Shift+z'); await pause();
await page.click('.toolbar [data-tool="build"]'); await page.click('#options [data-act="buildKey"][data-v="fountain"]').catch(() => {}); await pause();
{ const a = await scr(free[0] + 40, free[1] + 30); await page.keyboard.down('Shift'); await page.mouse.click(a[0], a[1]); await page.keyboard.up('Shift'); await pause(); }
await page.click('.toolbar [data-tool="transit"]'); await pause();
{ const pts = await page.evaluate(() => [...window.game.roads.segs.values()].filter((s) => s.type === 'street').slice(0, 40).filter((_, k) => k % 13 === 0).map((s) => [(s.pts[0] + s.pts[2]) / 2, (s.pts[1] + s.pts[3]) / 2])); for (const p of pts) { const s = await scr(...p); await page.mouse.click(s[0], s[1]); } await page.keyboard.press('Enter'); await pause(); }
await page.click('.toolbar [data-tool="bulldoze"]'); await pause();
{ const b = await page.evaluate(async () => { const W = await import('/js/world.js'), g = window.game; for (const q of W.buildings.values()) { if (q.sp || q.locked) continue; const s = g.worldToScreen(W.cellX(q.i) + q.w * 4, W.cellZ(q.j) + q.d * 4, q.baseY + q.height * 0.5); if (s[2] && s[0] > 200 && s[0] < 1200 && s[1] > 200 && s[1] < 650) return s; } return null; }); if (b) await page.mouse.click(b[0], b[1]); await pause(); }
await page.click('.toolbar [data-tool="zone"]'); await page.click('#options [data-act="zoneMode"][data-v="fill"]'); await pause();
{ const r = await page.evaluate(() => { const s = [...window.game.roads.segs.values()][0]; return window.game.worldToScreen((s.pts[0] + s.pts[2]) / 2, (s.pts[1] + s.pts[3]) / 2); }); await page.mouse.click(r[0], r[1]); await pause(); }   // block fill on a road: refused with a warning
await page.click('.toolbar [data-tool="build"]'); await page.click('#options [data-act="buildCat"][data-v="landmark"]'); await page.click('#options [data-act="buildKey"][data-v="transamerica"]'); await page.click('#options [data-act="site"]'); await pause();
res.requested = await page.evaluate(() => window.__cues);
res.allRequested = ['ui', 'road', 'zone', 'undo', 'redo', 'build', 'line', 'bulldoze', 'warn', 'tier'].every((k) => res.requested.includes(k));

// 3. each sound on its own, measured on the audio thread
res.measured = {};
for (const k of ['ui', 'road', 'zone', 'build', 'bulldoze', 'line', 'undo', 'redo', 'tier', 'warn']) {
  await page.waitForTimeout(900);
  res.measured[k] = await page.evaluate(async ([k, F]) => {
    const B = window.__buf; B.length = 0; await new Promise((r) => setTimeout(r, 300)); const base = B.slice(); B.length = 0;
    window.game.audio.cue(k); await new Promise((r) => setTimeout(r, 700)); const after = B.slice();
    const rms = (a) => a.reduce((m, p) => Math.max(m, p[0]), 0), band = (a) => F.map((_, q) => a.reduce((m, p) => Math.max(m, p[1][q]), 0)), bb = band(base), ba = band(after);
    const db = ba.map((v, q) => 20 * Math.log10((v + 1e-9) / (bb[q] + 1e-9))), best = db.indexOf(Math.max(...db));
    return { rms: `${rms(base).toFixed(4)} -> ${rms(after).toFixed(4)} (x${(rms(after) / rms(base)).toFixed(2)})`, atPitch: `${F[best]} Hz +${db[best].toFixed(1)} dB` };
  }, [k, F]);
}
// 4. mute and unmute
await page.click('#soundBtn'); await page.waitForTimeout(800);
res.muted = await page.evaluate(async () => { const B = window.__buf; B.length = 0; await new Promise((r) => setTimeout(r, 400)); return +B.reduce((m, p) => Math.max(m, p[0]), 0).toFixed(4); });
await page.click('#soundBtn'); await page.waitForTimeout(1200);
res.unmuted = await page.evaluate(async () => { const B = window.__buf; B.length = 0; await new Promise((r) => setTimeout(r, 400)); return +B.reduce((m, p) => Math.max(m, p[0]), 0).toFixed(4); });
await browser.close();
saveConsole('qa/screenshots/sound', logs, 'play-sound.mjs');
res.problems = problems(logs);
console.log(JSON.stringify(res, null, 1));
