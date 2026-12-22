// Contact shade: the darkening where a wall meets the street, under cornices and between buildings, worked out from the
// frame's depth buffer (scenefx.js). Three small passes at half size:
//   LINEAR   distance to each pixel, once, so nothing after it has to undo the projection
//   HORIZON  how much sky each point sees: two slices through the depth around it, turned by a different angle in each
//            pixel of a 4 x 4 tile (the visibility integral of GTAO, Jimenez et al. 2016). The normal comes from depth
//   SMOOTH   a 4-tap blur across and one down, which average exactly one tile and stop at depth edges
// It replaces three's GTAOPass, whose denoiser rebuilt a normal from nine depth reads at every one of its samples:
// about 170 texture reads for each half-size pixel, against 28 here.
import * as THREE from 'three';

export const FAR = 1e6;   // the distance LINEAR writes for the sky
export const FULL_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const LINEAR = /* glsl */`varying vec2 vUv; uniform sampler2D tDepth; uniform vec2 uNF;
  void main() { float d = texture2D(tDepth, vUv).x; gl_FragColor = vec4(d >= 1.0 ? ${FAR.toExponential()} : (uNF.x * uNF.y) / (uNF.y - (uNF.y - uNF.x) * d), 0.0, 0.0, 1.0); }`;

// uTan: half the view's width and height at one metre; uPx: one pixel; uRad: metres, metres to pixels at 1 m
const HORIZON = /* glsl */`varying vec2 vUv; uniform sampler2D tLin; uniform vec2 uTan, uPx, uRad;
  vec3 at(vec2 uv) { float z = texture2D(tLin, uv).r; return vec3((uv * 2.0 - 1.0) * uTan * z, -z); }
  float arc(float h, float n, float cn, float sn) { return 0.25 * (cn + 2.0 * h * sn - cos(2.0 * h - n)); }
  void main() {
    vec3 P = at(vUv); float z = -P.z, px = uRad.y / max(z, 0.1);   // the radius on screen, in pixels
    if (z > 2800.0 || px < 1.0) { gl_FragColor = vec4(1.0, min(z, 6e4), 0.0, 1.0); return; }
    vec3 l = at(vUv - vec2(uPx.x, 0.0)), r = at(vUv + vec2(uPx.x, 0.0)), b = at(vUv - vec2(0.0, uPx.y)), t = at(vUv + vec2(0.0, uPx.y));
    vec3 dx = abs(r.z - P.z) < abs(P.z - l.z) ? r - P : P - l, dy = abs(t.z - P.z) < abs(P.z - b.z) ? t - P : P - b, N = cross(dx, dy); float nl = length(N); N = nl > 1e-9 ? N / nl : vec3(0.0, 0.0, 1.0);
    vec3 V = normalize(-P); px = min(px, 56.0); float vis = 0.0; ivec2 q = ivec2(gl_FragCoord.xy) & 3; float turn = float((q.x * 4 + q.y * 9 + (q.x ^ q.y) * 2) & 15) / 16.0, off = float((q.y - q.x) & 3) * 0.25;
    for (int s = 0; s < 2; s++) {
      float a = (float(s) + turn) * 1.5707963; vec2 w = vec2(cos(a), sin(a)); vec3 D = vec3(w, 0.0), O = D - dot(D, V) * V, ax = normalize(cross(D, V)), pn = N - ax * dot(N, ax);
      float pl = max(length(pn), 1e-4), cn = clamp(dot(pn, V) / pl, 0.0, 1.0), n = sign(dot(O, pn)) * acos(cn), sn = sin(n); vec2 lo = vec2(cos(n + 1.5707963), cos(n - 1.5707963)), h = lo;
      for (int k = 0; k < 3; k++) {
        float f = (float(k) + 0.3 + off * 0.9) / 3.0; vec2 o = w * uPx * max(f * f * px, float(k) + 1.0);
        vec3 A = at(vUv + o) - P, B = at(vUv - o) - P; float la = length(A), lb = length(B);
        h.x = max(h.x, mix(lo.x, dot(A, V) / max(la, 1e-4), clamp(1.6 - 1.6 * la / uRad.x, 0.0, 1.0))); h.y = max(h.y, mix(lo.y, dot(B, V) / max(lb, 1e-4), clamp(1.6 - 1.6 * lb / uRad.x, 0.0, 1.0)));
      }
      vis += pl * (arc(-acos(clamp(h.y, -1.0, 1.0)), n, cn, sn) + arc(acos(clamp(h.x, -1.0, 1.0)), n, cn, sn));
    }
    vis = clamp(vis * 0.5, 0.0, 1.0); gl_FragColor = vec4(vis * vis * (1.6 - 0.6 * vis), z, 0.0, 1.0);
  }`;

const SMOOTH = /* glsl */`varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uStep;
  void main() {
    vec2 c = texture2D(tAO, vUv).rg; float s = 0.0, w = 0.0;
    for (int i = -1; i < 3; i++) { vec2 v = texture2D(tAO, vUv + (float(i)) * uStep).rg; float k = max(0.0, 1.0 - 14.0 * abs(v.g - c.g) / c.g) + 1e-4; s += v.r * k; w += k; }
    gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
  }`;

export class Occlusion {
  constructor(camera, draw) {
    this.camera = camera; this.draw = draw; this.radius = 7;
    const rt = (format, type) => new THREE.WebGLRenderTarget(2, 2, { format, type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.lin = rt(THREE.RedFormat, THREE.FloatType); this.a = rt(THREE.RGFormat, THREE.HalfFloatType); this.b = rt(THREE.RGFormat, THREE.HalfFloatType);
    const mat = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false }), v2 = () => ({ value: new THREE.Vector2() });
    this.linear = mat({ tDepth: { value: null }, uNF: v2() }, LINEAR);
    this.horizon = mat({ tLin: { value: this.lin.texture }, uTan: v2(), uPx: v2(), uRad: v2() }, HORIZON); this.smooth = mat({ tAO: { value: null }, uStep: v2() }, SMOOTH);
  }
  get texture() { return this.a.texture; }   // r: how open, 0..1; g: distance
  setSize(w, h) { for (const t of [this.lin, this.a, this.b]) t.setSize(w, h); this.w = w; this.h = h; this.horizon.uniforms.uPx.value.set(1 / w, 1 / h); }
  depth(tex) { const c = this.camera, u = this.linear.uniforms; u.tDepth.value = tex; u.uNF.value.set(c.near, c.far); this.draw(this.linear, this.lin); }
  render() {
    const e = this.camera.projectionMatrix.elements, u = this.horizon.uniforms, s = this.smooth.uniforms;
    u.uTan.value.set(1 / e[0], 1 / e[5]); u.uRad.value.set(this.radius, this.radius * e[5] * 0.5 * this.h); this.draw(this.horizon, this.a);
    s.tAO.value = this.a.texture; s.uStep.value.set(1 / this.w, 0); this.draw(this.smooth, this.b); s.tAO.value = this.b.texture; s.uStep.value.set(0, 1 / this.h); this.draw(this.smooth, this.a);
  }
}
