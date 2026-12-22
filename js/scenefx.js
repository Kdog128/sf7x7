// The first step of the frame (post.js): draws the scene once, multisampled, and on High and Ultra keeps its depth.
// From that one depth buffer come
//   contact shade       occlusion.js, at half size
//   Karl the Fog        a real volume: a ray march through the marine layer, so it fills valleys, breaks around hills,
//                       leaves the bridge towers standing above it and glows over lit streets. Marched at a third of
//                       the size (a ninth of the pixels) and smoothed: fog has no fine detail to lose
//   bay reflections     water pixels look back into the picture for the skyline, bridges and lights above them
// and one last shader puts them together with a depth-aware upscale. Low and Medium only get the multisampled scene.
//   karl: what life.js's weather wants of the fog each frame; karl.on says this pass is drawing it, so life.js hides
//   its flat fog layers and sky.js keeps the sun on the fog's top.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { atmosUniforms, ATMOS_PARS } from './atmos.js';
import { MAP, K } from './terrain.js';
import { Occlusion, FULL_VERT } from './occlusion.js';

export const karl = { on: false, amt: 0, marine: 0, reach: 0.7, focus: 1000, field: null, lamps: null };   // field: how foggy each place gets (climate.js); lamps: how lit its streets are

// world position from depth, shared by the fog march and the final mix
const DEPTH = /* glsl */`
  uniform sampler2D tDepth; uniform mat4 uInvP, uCamW; uniform vec2 uNF; uniform vec3 uEye;   // uEye: a full-screen pass has a camera of its own, so cameraPosition is no use here
  float viewZ(float d) { return (uNF.x * uNF.y) / ((uNF.y - uNF.x) * d - uNF.y); }                       // negative, as three's
  vec3 rayOf(vec2 uv) { vec4 v = uInvP * vec4(uv * 2.0 - 1.0, 1.0, 1.0); return mat3(uCamW) * (v.xyz / -v.z); }   // world step per metre of view depth`;

const FOG = /* glsl */`
  varying vec2 vUv; ${DEPTH} ${ATMOS_PARS}
  uniform sampler2D tLin, uField, uLamps; uniform vec2 uMin, uSize; uniform vec3 uK, uZen, uHor, uSunCol; uniform float uTop, uFocus;   // uFocus: distance to what the player is looking at; uK: weather fog, marine layer, how far inland it reaches
  float cover(vec2 p) {
    vec2 c = (p - uMin) / uSize; float f = mix(smoothstep(0.25, -0.05, c.x), texture2D(uField, clamp(c, 0.0, 1.0)).r, smoothstep(0.0, 0.03, min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y))));   // off the map the ocean side is foggy
    float west = clamp(1.0 - c.x, 0.0, 1.0), wx = uK.x * mix(0.62 + 0.5 * west, 1.0, uK.x);
    return max(wx, uK.y * smoothstep(uK.z, uK.z + 0.18, f));
  }
  // density at p, 0..1, for cover cv; near: how much fine detail is worth adding
  float dens(vec3 p, float near, float cv) {
    if (cv < 0.02) return 0.0;
    vec2 w = vec2(uAtP.z * 0.0011, -uAtP.z * 0.0003), q = p.xz * 0.00019 - w; float h = p.y / uTop;
    float n = texture2D(uAtNoise, q).r * 0.55 + texture2D(uAtNoise, q * 3.7 - w * 2.0 + h * 0.05).b * 0.31;
    n += near > 0.0 ? (texture2D(uAtNoise, q * 13.0 - w * 5.0 + h * 0.17).g - 0.5) * 0.24 * near + 0.07 : 0.07;
    float top = 0.3 + 0.9 * n * (0.45 + 0.55 * cv);                                                        // the deck billows; thicker fog stands taller
    return smoothstep(0.0, 0.34, cv * 1.05 + n - 0.98) * smoothstep(top, top - 0.16, h) * mix(0.45, 1.0, smoothstep(0.05, 0.4, h)) * (0.5 + 0.5 * cv);   // thickest under its top, thinner at street level
  }
  void main() {
    vec3 rd = rayOf(vUv); float far = min(texture2D(tLin, vUv).r, 60000.0), len = length(rd); vec3 dir = rd / len, ro = uEye; far *= len;
    float T = uTop * 1.3, a = 0.0, b = far;
    if (abs(dir.y) < 1e-4) { if (ro.y > T) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } }
    else { float t0 = (0.0 - ro.y) / dir.y, t1 = (T - ro.y) / dir.y; a = max(0.0, min(t0, t1)); b = min(far, max(t0, t1)); }
    b = min(b, a + 11000.0); if (b <= a) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), L = b - a, trans = 1.0, night = uAtC.z; vec3 sum = vec3(0.0);
    float mu = max(dot(dir, uAtSun), 0.0), phase = 0.5 + 0.9 * pow(mu, 5.0), prev = 0.0;
    vec3 sky = mix(uHor, uZen, 0.35);
    for (int i = 0; i < STEPS; i++) {
      float s = pow((float(i) + j) / float(STEPS), L > 1500.0 ? 1.7 : 1.15), t = L * s, dt = max(t - prev, 0.0); prev = t; vec3 p = ro + dir * (a + t);
      float cv = cover(p.xz), e = dens(p, 1.0 - smoothstep(1500.0, 6000.0, a + t), cv); e *= smoothstep(15.0, 420.0, a + t);          // thins out next to the eye, so close views stay playable
      if (e > 0.004) {
        float over = dens(p + uAtSun * 62.0, 0.0, cv), lit = exp(-over * 2.2), h = clamp(p.y / uTop, 0.0, 1.0);
        vec3 c = sky * (0.4 + 0.45 * h) + uSunCol * lit * phase;
        if (night > 0.02) { vec2 z = (p.xz - uMin) / uSize; float lamps = z.x > 0.0 && z.x < 1.0 && z.y > 0.0 && z.y < 1.0 ? texture2D(uLamps, z).r : 0.0; c += vec3(1.0, 0.55, 0.25) * night * lamps * 0.8 * exp(-max(p.y - 40.0, 0.0) / 70.0); }   // streets light it from below
        float x = exp(-e * dt * 0.0085); sum += trans * (1.0 - x) * c; trans *= x; if (trans < 0.015) break;
      }
    }
    // never hide what the player is working on: at the point looked at the fog stops at about half, and closes in behind it
    float keep = 0.5 * (1.0 - smoothstep(1.4, 3.4, far / uFocus)); if (trans < keep) { sum *= (1.0 - keep) / (1.0 - trans); trans = keep; }
    sum = mix(uHor * (1.0 - trans), sum, exp(-a * 0.00002)); gl_FragColor = vec4(sum, trans);
  }`;

const MIX = /* glsl */`
  varying vec2 vUv; ${DEPTH} ${ATMOS_PARS}
  uniform sampler2D tScene, tAO, tFog, tLin; uniform vec2 uLow, uFogPx; uniform vec3 uZen, uHor; uniform float uFogOn, uFogD; uniform mat4 uVP;
  void main() {
    vec4 base = texture2D(tScene, vUv); vec3 c = base.rgb;
    float d = texture2D(tDepth, vUv).x, z = d >= 1.0 ? 1e6 : -viewZ(d); vec3 ray = rayOf(vUv), ro = uEye;
    // the sea doesn't write depth: a ray that crosses y = 0 before what depth holds is looking at water
    float tw = ray.y < -1e-5 ? -ro.y / ray.y : -1.0; bool water = tw > 0.0 && tw < z - 0.02;
    // half-size shade, four neighbours weighted by how close their distance is, so nothing bleeds over an edge
    if (!water && z < 2600.0) {
      vec2 g = vUv * uLow - 0.5, f = fract(g), o = (floor(g) + 0.5) / uLow, px = 1.0 / uLow; float ws = 0.0, ao = 0.0;
      for (int i = 0; i < 4; i++) { vec2 k = vec2(float(i & 1), float(i >> 1)), v = texture2D(tAO, o + k * px).rg; float w = (mix(1.0 - f.x, f.x, k.x) * mix(1.0 - f.y, f.y, k.y) + 1e-3) / (0.02 + abs(v.g - z) / z); ws += w; ao += v.r * w; }
      c *= mix(1.0, ao / ws, 0.85 * (1.0 - smoothstep(700.0, 2600.0, z)));
    }
    if (water && tw < 9000.0) { // march the mirrored ray through the depth buffer
      vec3 W = ro + ray * tw, V = normalize(ray); float t = uAtP.z;
      vec4 n2 = texture2D(uAtNoise, W.xz * 0.0163 + t * vec2(0.0071, 0.0052)), n3 = texture2D(uAtNoise, W.xz * 0.067 - t * vec2(0.019, 0.013)); float calm = 1.0 - smoothstep(300.0, 4000.0, tw);
      vec2 s = ((n2.rg - 0.5) * 0.05 + (n3.rg - 0.5) * 0.045) * calm; vec3 N = normalize(vec3(s.x, 1.0, s.y)), R = reflect(V, N); R.y = max(R.y, 0.01);
      float fres = 0.02 + 0.98 * pow(1.0 - max(-V.y, 0.0), 3.9) / 1.75, hit = 0.0; vec3 seen = vec3(0.0);
      if (fres > 0.045) {
        float len = min(2600.0, 260.0 + tw * 1.3), pt = 0.0, jt = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        for (int i = 0; i < 18; i++) {
          float st = len * pow((float(i) + 0.35 + 0.65 * jt) / 18.0, 1.8); vec4 q = uVP * vec4(W + R * st, 1.0); if (q.w <= 0.0) break; vec2 uv = q.xy / q.w * 0.5 + 0.5; if (uv.x < 0.0 || uv.x > 1.0 || uv.y > 1.0 || uv.y < 0.0) break;
          float zs = texture2D(tLin, uv).r; if (zs < 9e4) { float over = q.w - zs; vec3 at = ro + rayOf(uv) * zs;
            if (over > 0.0 && over < (st - pt) * 1.6 + 6.0 && at.y > 0.3) { vec2 e = smoothstep(vec2(0.0), vec2(0.08), uv) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - uv); seen = min(texture2D(tScene, uv).rgb, vec3(12.0)); hit = e.x * e.y; break; } }
          pt = st;
        }
        if (hit > 0.0) c = mix(c, seen, hit * clamp(fres * 1.25, 0.0, 0.75) * exp(-uFogD * tw * 0.8));
      }
    }
    if (uFogOn > 0.0) {
      vec2 g = vUv * uFogPx - 0.5, f = fract(g), o = (floor(g) + 0.5) / uFogPx, px = 1.0 / uFogPx; float ws = 0.0; vec4 fog = vec4(0.0);
      for (int i = 0; i < 4; i++) { vec2 k = vec2(float(i & 1), float(i >> 1)), uv = o + k * px; float w = (mix(1.0 - f.x, f.x, k.x) * mix(1.0 - f.y, f.y, k.y) + 1e-3) / (0.02 + abs(texture2D(tLin, uv).r - z) / z); ws += w; fog += texture2D(tFog, uv) * w; }
      fog /= ws; c = c * fog.a + fog.rgb;
    }
    gl_FragColor = vec4(c, 1.0);
  }`;

// the march's per-pixel jitter, averaged over a 3 x 3 tile of neighbours at about the same distance
const SOFTEN = /* glsl */`
  varying vec2 vUv; uniform sampler2D tFog, tLin; uniform vec2 uFogPx;
  void main() {
    float z = texture2D(tLin, vUv).r, ws = 0.0; vec4 c = vec4(0.0);
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 uv = vUv + vec2(float(x), float(y)) / uFogPx; float w = 1.0 / (0.04 + abs(texture2D(tLin, uv).r - z) / z); ws += w; c += texture2D(tFog, uv) * w; }
    gl_FragColor = c / ws;
  }`;

export class ScenePass {
  // u: { sky }
  constructor(renderer, scene, camera, u) {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.sky = u.sky; this.hq = false; this.w = this.h = 2; this.ao = null; this.fogRT = this.fogRT2 = this.out = null;
    this.rt = this.target(false); this.quad = new FullScreenQuad(null); const v2 = () => ({ value: new THREE.Vector2(1, 1) });
    const shared = { tDepth: { value: null }, tLin: { value: null }, uInvP: { value: camera.projectionMatrixInverse }, uCamW: { value: camera.matrixWorld }, uEye: { value: new THREE.Vector3() }, uNF: v2(), uFogPx: v2(), uZen: { value: u.sky.zen }, uHor: { value: u.sky.hor }, ...atmosUniforms };
    this.mixU = { ...shared, tScene: { value: null }, tAO: { value: null }, tFog: { value: null }, uLow: v2(), uFogOn: { value: 0 }, uFogD: { value: 0 }, uVP: { value: new THREE.Matrix4() } };
    this.fogU = { ...shared, uField: { value: null }, uLamps: { value: null }, uMin: { value: new THREE.Vector2(MAP.minX, MAP.minZ) }, uSize: { value: new THREE.Vector2(MAP.maxX - MAP.minX, MAP.maxZ - MAP.minZ) }, uK: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uTop: { value: 330 * Math.max(K, 0.6) ** 0.5 }, uFocus: { value: 1000 } };
    const mat = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: FULL_VERT, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false });
    this.mix = mat(this.mixU, MIX); this.fogMat = mat(this.fogU, FOG, { STEPS: 20 }); this.softMat = mat({ tFog: { value: null }, tLin: shared.tLin, uFogPx: shared.uFogPx }, SOFTEN);
    this.draw = (m, target) => { this.quad.material = m; renderer.setRenderTarget(target); this.quad.render(renderer); };
  }
  target(depth) { return new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, samples: 4, ...(depth ? { depthTexture: new THREE.DepthTexture(this.w, this.h, THREE.UnsignedIntType) } : {}) }); }
  // High and Ultra: keep the depth and build what needs it, the first time it's switched on
  quality(on) {
    if (on === this.hq) return; this.hq = on; this.rt.dispose(); if (this.rt.depthTexture) this.rt.depthTexture.dispose(); this.rt = this.target(on);
    if (!on) return;
    if (!this.ao) {
      const flat = (o = {}) => new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, ...o }), near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      this.ao = new Occlusion(this.camera, this.draw); this.fogRT = flat(near); this.fogRT2 = flat(near); this.out = flat();
      this.mixU.tLin.value = this.ao.lin.texture; this.mixU.tAO.value = this.ao.texture; this.softMat.uniforms.tFog.value = this.fogRT.texture; this.mixU.tFog.value = this.fogRT2.texture;
    }
    this.mixU.tDepth.value = this.rt.depthTexture; this.setSize(this.w, this.h);
  }
  setSize(w, h) {
    this.w = w = Math.max(2, Math.floor(w)); this.h = h = Math.max(2, Math.floor(h)); this.rt.setSize(w, h); if (!this.ao) return;
    const lw = Math.ceil(w / 2), lh = Math.ceil(h / 2), fw = Math.ceil(w / 3), fh = Math.ceil(h / 3);
    this.out.setSize(w, h); this.ao.setSize(lw, lh); this.mixU.uLow.value.set(lw, lh); this.fogRT.setSize(fw, fh); this.fogRT2.setSize(fw, fh); this.mixU.uFogPx.value.set(fw, fh);
  }
  // draws the scene and returns the texture holding it, in linear light
  render() {
    const R = this.renderer, cam = this.camera, u = this.mixU, f = this.fogU; R.autoClear = true;
    R.setRenderTarget(this.rt); R.render(this.scene, cam); R.autoClear = false; if (!this.hq) return this.rt.texture;
    u.tScene.value = this.rt.texture; u.uNF.value.set(cam.near, cam.far); u.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    this.ao.depth(this.rt.depthTexture); this.ao.render();
    const foggy = karl.on && karl.field && karl.lamps && (karl.amt > 0.01 || karl.marine > 0.02); u.uFogOn.value = foggy ? 1 : 0; u.uFogD.value = this.scene.fog.density; u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (foggy) {
      const S = this.sky, k = S.sun.intensity * (S.night > 0.5 ? 0.1 : 0.2); f.uField.value = karl.field; f.uLamps.value = karl.lamps; f.uK.value.set(karl.amt, karl.marine, karl.reach); f.uFocus.value = Math.max(150, karl.focus); f.uSunCol.value.copy(S.sun.color).multiplyScalar(k);
      this.draw(this.fogMat, this.fogRT); this.draw(this.softMat, this.fogRT2);
    }
    this.draw(this.mix, this.out); return this.out.texture;
  }
}
