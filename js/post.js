// From the scene to the screen: the scene with its shade, fog and reflections (scenefx.js), a glow around bright lights,
// then one last pass that sharpens, adds the glow, grades the colour and tone-maps straight onto the page.
// Each full-size pass a frame goes through costs a laptop memory traffic, and so heat, whatever its shader does. There
// are two on High (the scene's mix and the last one) and one on Low and Medium; there used to be five and three.
import * as THREE from 'three';
import { ScenePass } from './scenefx.js';
import { FULL_VERT } from './occlusion.js';

const GLOW = 5;   // sizes the glow is built from: a quarter of the frame, an eighth, and so on
// 13 reads in overlapping boxes: small lights don't flicker as they cross pixels (Jimenez 2014)
const DOWN = /* glsl */`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uThr;
  vec3 g(float x, float y) {
    vec3 c = texture2D(tMap, vUv + vec2(x, y) * uPx).rgb;
    #ifdef FIRST
    if (any(isnan(c)) || any(isinf(c))) return vec3(0.0);   // one bad pixel would be blurred over the whole frame
    c = clamp(c, 0.0, 48.0); c *= smoothstep(uThr, uThr + 0.01, dot(c, vec3(0.2126, 0.7152, 0.0722)));
    #endif
    return c;
  }
  void main() {
    #ifdef FIRST
    gl_FragColor = vec4((g(-1.0, -1.0) + g(1.0, -1.0) + g(-1.0, 1.0) + g(1.0, 1.0)) * 0.25, 1.0);
    #else
    vec3 a = g(0.0, 0.0) * 0.125 + (g(-1.0, -1.0) + g(1.0, -1.0) + g(-1.0, 1.0) + g(1.0, 1.0)) * 0.125;
    a += (g(-2.0, 0.0) + g(2.0, 0.0) + g(0.0, -2.0) + g(0.0, 2.0)) * 0.0625 + (g(-2.0, -2.0) + g(2.0, -2.0) + g(-2.0, 2.0) + g(2.0, 2.0)) * 0.03125; gl_FragColor = vec4(a, 1.0);
    #endif
  }`;
const UP = /* glsl */`varying vec2 vUv; uniform sampler2D tMap, tWide; uniform vec2 uPx; uniform float uMix;
  void main() {
    vec4 o = vec4(uPx, -uPx.x, 0.0); vec3 w = texture2D(tWide, vUv).rgb * 4.0 + (texture2D(tWide, vUv + o.xw).rgb + texture2D(tWide, vUv + o.zw).rgb + texture2D(tWide, vUv + o.wy).rgb + texture2D(tWide, vUv - o.wy).rgb) * 2.0
      + texture2D(tWide, vUv + o.xy).rgb + texture2D(tWide, vUv - o.xy).rgb + texture2D(tWide, vUv + o.zy).rgb + texture2D(tWide, vUv - o.zy).rgb;
    gl_FragColor = vec4(texture2D(tMap, vUv).rgb * uMix + w / 16.0, 1.0);
  }`;
const LAST = /* glsl */`varying vec2 vUv; uniform sampler2D tMap, tGlow; uniform vec2 uPx; uniform vec3 uTint, uLift; uniform float uSat, uVig, uGlow, uSharp;
  vec3 safe(vec3 c) { return any(isnan(c)) || any(isinf(c)) ? vec3(0.0) : max(c, 0.0); }
  vec3 tap(vec2 o) { vec3 c = safe(texture2D(tMap, vUv + o * uPx).rgb); return c / (1.0 + max(c.r, max(c.g, c.b))); }   // squeezed into 0..1 so a lamp doesn't ring
  void main() {
    vec3 c = safe(texture2D(tMap, vUv).rgb);
    if (uSharp > 0.0) { // the picture is drawn a little under the screen's own resolution: put the edge back (after AMD's RCAS)
      vec3 e = c / (1.0 + max(c.r, max(c.g, c.b))), b = tap(vec2(0.0, -1.0)), d = tap(vec2(-1.0, 0.0)), f = tap(vec2(1.0, 0.0)), h = tap(vec2(0.0, 1.0)), lo = min(min(b, d), min(f, h)), hi = max(max(b, d), max(f, h));
      vec3 k = max(-lo / (4.0 * hi + 1e-4), (1.0 - hi) / (4.0 * lo - 4.0 - 1e-4)); float m = clamp(max(k.r, max(k.g, k.b)), -0.1875, 0.0) * uSharp;
      e = clamp((m * (b + d + f + h) + e) / (4.0 * m + 1.0), 0.0, 0.985); c = e / (1.0 - max(e.r, max(e.g, e.b)));
    }
    c += texture2D(tGlow, vUv).rgb * uGlow;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, uSat) * mix(0.93, 1.05, smoothstep(0.0, 0.7, l)) * uTint + uLift * (1.0 - smoothstep(0.0, 0.5, l));   // tint, and a colour cast in the shadows only
    vec2 v = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.25, 0.95, dot(v, v) * 2.0); gl_FragColor = vec4(max(c, 0.0), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;   // half a step of noise, so skies don't band
  }`;

// world: { sky } for the fog and the reflections
export function makePost(renderer, scene, camera, world) {
  const first = new ScenePass(renderer, scene, camera, world), v2 = () => ({ value: new THREE.Vector2(1, 1) });
  const mat = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: FULL_VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...o });
  const rt = () => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false }), downs = Array.from({ length: GLOW }, rt), ups = Array.from({ length: GLOW - 1 }, rt);
  const dn0 = mat({ tMap: { value: null }, uPx: v2(), uThr: { value: 1 } }, DOWN, { defines: { FIRST: '' } }), dn = mat({ tMap: { value: null }, uPx: v2(), uThr: { value: 1 } }, DOWN), up = mat({ tMap: { value: null }, tWide: { value: null }, uPx: v2(), uMix: { value: 1 } }, UP);
  const G = { tMap: { value: null }, tGlow: { value: ups[0].texture }, uPx: v2(), uTint: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3(0, 0, 0) }, uSat: { value: 1 }, uVig: { value: 0.2 }, uGlow: { value: 0 }, uSharp: { value: 0 } }, last = mat(G, LAST, { toneMapped: true });
  const DAY = new THREE.Vector3(1.035, 1.0, 0.95), NIGHT_REAL = new THREE.Vector3(0.98, 1.0, 1.05), NIGHT_NEON = new THREE.Vector3(0.96, 0.98, 1.1), ZERO = new THREE.Vector3(0, 0, 0), LIFT_NEON = new THREE.Vector3(0.012, 0.0, 0.028), LIFT_REAL = new THREE.Vector3(0.004, 0.003, 0.008);
  let strength = 0.1, W = 2, H = 2, glow = true;
  const sized = (m, src, w, h, target) => { m.uniforms.tMap.value = src; m.uniforms.uPx.value.set(1 / w, 1 / h); first.draw(m, target); };
  return {
    enabled: true,
    quality(on) { first.quality(on); },   // High and Ultra: contact shade, volume fog, bay reflections
    lite(on) { glow = !on; },             // Low: no glow around lights
    // pr: device pixels drawn per page pixel; dpr: how many the screen has
    setSize(w, h, pr, dpr = pr) {
      W = Math.max(2, Math.floor(w * pr)); H = Math.max(2, Math.floor(h * pr)); first.setSize(W, H); G.uPx.value.set(1 / W, 1 / H); G.uSharp.value = pr < dpr - 0.05 && pr > 1 ? Math.min(1, 0.45 + 0.6 * (dpr - pr)) : 0;
      for (let k = 0; k < GLOW; k++) { const a = Math.max(2, W >> (k + 2)), b = Math.max(2, H >> (k + 2)); downs[k].setSize(a, b); if (k < GLOW - 1) ups[k].setSize(a, b); }
    },
    // night: 0..1, golden: 0..1 (low sun), neon: stylized night mode
    update(night, golden, neon) {
      strength = neon ? 0.12 + 0.62 * night : 0.1 + 0.3 * night; dn0.uniforms.uThr.value = neon ? 0.95 - 0.13 * night : 0.95 - 0.1 * night;
      G.uTint.value.copy(DAY).lerp(neon ? NIGHT_NEON : NIGHT_REAL, night); G.uTint.value.x += 0.03 * golden; G.uTint.value.z -= 0.03 * golden;
      G.uLift.value.copy(ZERO).lerp(neon ? LIFT_NEON : LIFT_REAL, night); G.uSat.value = 1.13 + 0.05 * golden + (neon ? 0.16 : 0.02) * night; G.uVig.value = 0.16 + 0.14 * night;
    },
    render() {
      const auto = renderer.autoClear, src = first.render(); renderer.autoClear = false; G.tMap.value = src; G.uGlow.value = glow ? strength * 0.6 : 0;
      if (glow) {
        sized(dn0, src, W, H, downs[0]); for (let k = 1; k < GLOW; k++) sized(dn, downs[k - 1].texture, downs[k - 1].width, downs[k - 1].height, downs[k]);
        for (let k = GLOW - 2; k >= 0; k--) { const wide = k === GLOW - 2 ? downs[k + 1] : ups[k + 1]; up.uniforms.tMap.value = downs[k].texture; up.uniforms.tWide.value = wide.texture; up.uniforms.uPx.value.set(1 / wide.width, 1 / wide.height); first.draw(up, ups[k]); }
      }
      first.draw(last, null); renderer.autoClear = auto;
    },
  };
}
