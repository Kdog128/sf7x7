// Dev-only performance readout, shown with ?perf=1. Frame rate, frame time, the renderer's draw calls,
// triangles, geometries and textures, how long the simulation and the render submit take, and, where the browser has
// a GPU timer (Chrome does), how long the GPU works on a frame and what share of the time that keeps it busy.
// main.js brackets the simulation (growth, city, culture, traffic model) and the render with mark() and
// sim()/render(). Scripts use window.perfSample() in main.js instead. Off, every call is a no-op.
export function makePerf(renderer, on) {
  const s = { fps: 0, frameMs: 0, worstMs: 0, simMs: 0, renderMs: 0, calls: 0, tris: 0, points: 0, lines: 0, geometries: 0, textures: 0, programs: 0, gpuMs: 0 };
  if (!on) return { on: false, stats: s, mark() { return 0; }, sim() {}, render() {}, frame() {}, gpu() {} };
  const el = document.createElement('pre'); el.className = 'perf-hud'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el);
  let n = 0, acc = 0, worst = 0, sim = 0, rend = 0, shown = 0;
  const gl = renderer.getContext(), T = gl.getExtension('EXT_disjoint_timer_query_webgl2'), waiting = []; let open = null, gSum = 0, gN = 0;
  const k = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `${Math.round(v / 1000)}k` : String(v));
  return {
    on: true, stats: s,
    mark: () => performance.now(),
    sim(since) { sim += performance.now() - since; },
    render(since) { rend += performance.now() - since; },
    // brackets the render; a query's answer arrives a few frames later
    gpu(start) {
      if (!T) return;
      if (start) { if (waiting.length < 6 && (open = gl.createQuery())) gl.beginQuery(T.TIME_ELAPSED_EXT, open); return; }
      if (open) { gl.endQuery(T.TIME_ELAPSED_EXT); waiting.push(open); open = null; }
      while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) { const q = waiting.shift(); if (!gl.getParameter(T.GPU_DISJOINT_EXT)) { gSum += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gN++; } gl.deleteQuery(q); }
    },
    // once per real frame, after the render: dt in seconds; pr: device pixels per page pixel
    frame(dt, pr = 1) {
      const ms = dt * 1000; n++; acc += ms; if (ms > worst) worst = ms;
      const r = renderer.info; s.calls = r.render.calls; s.tris = r.render.triangles; s.points = r.render.points; s.lines = r.render.lines;
      s.geometries = r.memory.geometries; s.textures = r.memory.textures; s.programs = r.programs ? r.programs.length : 0;
      if (acc < 500) return;
      s.fps = (n * 1000) / acc; s.frameMs = acc / n; s.worstMs = worst; s.simMs = sim / n; s.renderMs = rend / n;
      s.gpuMs = gN ? gSum / gN : 0; gSum = gN = 0;
      n = 0; acc = 0; worst = 0; sim = 0; rend = 0;
      const now = performance.now(); if (now - shown < 450) return; shown = now;
      el.textContent = `${s.fps.toFixed(0)} fps  ${s.frameMs.toFixed(1)} ms (worst ${s.worstMs.toFixed(0)})  ${pr.toFixed(2)}x\n${T ? `GPU ${s.gpuMs.toFixed(1)} ms, busy ${Math.min(100, s.gpuMs * s.fps / 10).toFixed(0)}%` : 'no GPU timer in this browser'}\nsim ${s.simMs.toFixed(2)} ms  render ${s.renderMs.toFixed(1)} ms\n${s.calls} draws  ${k(s.tris)} tris\n${s.geometries} geometries  ${s.textures} textures  ${s.programs} shaders`;
    },
  };
}
