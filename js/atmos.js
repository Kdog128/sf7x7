// The air every material shares: haze that thins with altitude, turns blue with distance and glows toward the sun, and
// the shadows of passing clouds. It is patched into three.js's fog and light shader chunks before any material
// compiles, so terrain, buildings, roads, cars and people all pick it up without their own code; the sky dome, the sea
// (sky.js), the ground (ground.js), trees (foliage.js) and the fog volume (scenefx.js) include ATMOS_PARS themselves.
//   atmos.*: plain {x, y, z, w} objects, shared by reference with every material; sky.js writes them once a frame.
//   noiseTex: one 256 px tiling noise texture (R, G: two cloudy noises, B: cells, A: fine grain) in place of
//   per-pixel hash noise, which is several fetches' worth of arithmetic on a laptop GPU.
import * as THREE from 'three';

const N = 256;
const hash = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// gradient noise that repeats every p cells (value noise shows its square lattice as a plaid on open ground)
function vnoise(x, y, p, s) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * a * (a * (a * 6 - 15) + 10), v = b * b * b * (b * (b * 6 - 15) + 10), i0 = i % p, i1 = (i + 1) % p, j0 = j % p, j1 = (j + 1) % p;
  const g = (ci, cj, dx, dy) => { const t = hash(ci, cj, s) * 6.2831853; return Math.cos(t) * dx + Math.sin(t) * dy; };
  const h00 = g(i0, j0, a, b), h10 = g(i1, j0, a - 1, b), h01 = g(i0, j1, a, b - 1), h11 = g(i1, j1, a - 1, b - 1);
  return h00 + (h10 - h00) * u + (h01 - h00) * v + (h00 - h10 - h01 + h11) * u * v;
}
function fbm(x, y, p, s, oct) { let sum = 0, a = 0.5; for (let o = 0; o < oct; o++) { sum += a * vnoise((x * p) / N, (y * p) / N, p, s + o); p *= 2; a *= 0.5; } return sum; }
function cells(x, y, p, s) { // distance to the nearest of one jittered point per cell
  const fx = (x * p) / N, fy = (y * p) / N, i = Math.floor(fx), j = Math.floor(fy); let best = 9;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const ci = (i + di + p) % p, cj = (j + dj + p) % p, d = Math.hypot(i + di + hash(ci, cj, s) - fx, j + dj + hash(ci, cj, s + 1) - fy); if (d < best) best = d;
  }
  return best;
}
function makeNoise() {
  const data = new Uint8Array(N * N * 4), ch = [new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N), new Float32Array(N * N)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = y * N + x; ch[0][o] = fbm(x, y, 4, 11, 6); ch[1][o] = fbm(x, y, 8, 37, 5); ch[2][o] = 1 - 0.7 * cells(x, y, 12, 71) - 0.3 * cells(x, y, 28, 83); ch[3][o] = 0.5 * vnoise(x / 2, y / 2, 128, 91) + 0.5 * hash(x, y, 97);
  }
  for (let c = 0; c < 4; c++) { // centred on a half, two and a half standard deviations to each end
    const v = ch[c]; let m = 0, d = 0; for (const q of v) m += q; m /= v.length; for (const q of v) d += (q - m) ** 2; const k = 0.2 / (Math.sqrt(d / v.length) || 1);
    for (let o = 0; o < v.length; o++) data[o * 4 + c] = Math.round(255 * Math.max(0, Math.min(1, 0.5 + (v[o] - m) * k)));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
export const noiseTex = makeNoise();

export const atmos = {
  clouds: 1,                          // 0: no cloud shadows (Low graphics, js/hq.js)
  sun: { x: 0, y: 1, z: 0 },          // toward the sun or moon
  glow: { x: 0, y: 0, z: 0 },         // colour the haze takes looking toward it
  zen: { x: 0.4, y: 0.55, z: 0.75 },  // colour of thin, near haze (the sky overhead)
  p: { x: 1 / 900, y: 0, z: 0, w: 0 },// x: 1 / the height the haze thins over, y: cloud shadow strength, z: seconds, w: wet streets 0..1
  c: { x: 0, y: 0, z: 0, w: 0 },      // xy: cloud drift, z: night 0..1, w: how golden the hills are 0..1
};
export const atmosUniforms = { uAtNoise: { value: noiseTex }, uAtSun: { value: atmos.sun }, uAtGlow: { value: atmos.glow }, uAtZen: { value: atmos.zen }, uAtP: { value: atmos.p }, uAtC: { value: atmos.c } };

export const ATMOS_PARS = /* glsl */`
  uniform sampler2D uAtNoise; uniform vec3 uAtSun, uAtGlow, uAtZen; uniform vec4 uAtP, uAtC;
  // share of the direct light that reaches world point w past the clouds
  float atCloud(vec3 w) {
    if (uAtP.y <= 0.0) return 1.0;
    vec2 p = (w.xz - uAtSun.xz * (w.y / max(uAtSun.y, 0.25))) * 0.000085 + uAtC.xy;
    vec4 n4 = texture2D(uAtNoise, p); float n = n4.r * 0.68 + n4.g * 0.32;
    return 1.0 - uAtP.y * smoothstep(0.52, 0.72, n);
  }
  // the horizon-to-zenith blend, and the glow around a low sun: the dome, the sea's mirror and far haze all use these, so they meet at the horizon
  float atUp(float up) { return 1.0 - exp(-4.6 * max(up, 0.0)); }
  vec3 atGlow(vec3 dir) { float s = max(dot(dir, uAtSun), 0.0); return uAtGlow * (0.35 * s * s + 0.65 * pow(s, 9.0)); }
  // colour c seen from ro across the offset off: dens is the haze per metre at sea level, hor the horizon colour
  vec3 atHaze(vec3 c, vec3 ro, vec3 off, float dens, vec3 hor) {
    float D = length(off), dy = off.y * uAtP.x;
    float m = exp(-max(ro.y, 0.0) * uAtP.x) * (abs(dy) > 1e-3 ? (1.0 - exp(-dy)) / dy : 1.0);   // mean density along the ray
    float t = dens * D * clamp(m, 0.0, 1.0);
    vec3 air = mix(mix(hor, uAtZen, 0.45), hor, smoothstep(0.1, 1.1, t)) + atGlow(off / max(D, 1.0));
    return mix(c, air, 1.0 - exp(-t * vec3(0.84, 1.0, 1.2)));   // blue scatters first
  }`;

// ---- the patch ------------------------------------------------------------------------------------
const S = THREE.ShaderChunk;
S.fog_pars_vertex = '#ifdef USE_FOG\n\tvarying vec3 vAtW;\n#endif';
S.fog_vertex = '#ifdef USE_FOG\n\tvAtW = mvPosition.xyz * mat3(viewMatrix);\n#endif';   // world-space offset from the eye
S.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying vec3 vAtW; uniform float fogDensity;
  ${ATMOS_PARS}
#endif`;
S.fog_fragment = '#ifdef USE_FOG\n\tgl_FragColor.rgb = atHaze(gl_FragColor.rgb, cameraPosition, vAtW, fogDensity, fogColor);\n#endif';
S.lights_fragment_begin = S.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\t#ifdef USE_FOG\n\t\tdirectLight.color *= atCloud(cameraPosition + vAtW);\n\t\t#endif');
for (const lib of Object.values(THREE.ShaderLib)) if (lib.uniforms && lib.uniforms.fogDensity) Object.assign(lib.uniforms, atmosUniforms);
