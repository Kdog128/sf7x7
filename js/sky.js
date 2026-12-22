// Sky dome, sun/moon lighting, haze, sea surface and the day/night palette.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './util.js';
import { atmos, atmosUniforms, ATMOS_PARS } from './atmos.js';
import { coastTexture, MAP } from './terrain.js';

const col = (h) => new THREE.Color(h);
// keyed on sun height (sin of elevation)
const KEYS = [
  { s: -0.30, zen: col('#070b17'), hor: col('#182236'), sun: col('#9db4e4'), si: 0.9, hemiS: col('#6779a0'), hemiG: col('#4a4038'), hi: 1.55 },
  { s: -0.08, zen: col('#1b2a4e'), hor: col('#56506c'), sun: col('#9db4e4'), si: 0.55, hemiS: col('#7482a8'), hemiG: col('#4f443a'), hi: 1.5 },
  { s: 0.02, zen: col('#456498'), hor: col('#eab48c'), sun: col('#ff9452'), si: 2.7, hemiS: col('#9aa8d2'), hemiG: col('#6a5646'), hi: 1.4 },
  { s: 0.14, zen: col('#5482bb'), hor: col('#f0d4ac'), sun: col('#ffb673'), si: 4.3, hemiS: col('#b4c6e6'), hemiG: col('#8a7560'), hi: 1.45 },
  { s: 0.40, zen: col('#4f86c6'), hor: col('#cfdde4'), sun: col('#ffe6c2'), si: 4.3, hemiS: col('#bcd2f0'), hemiG: col('#918468'), hi: 1.6 },
  { s: 1.00, zen: col('#4a84c8'), hor: col('#c3d6e2'), sun: col('#fff2e0'), si: 4.5, hemiS: col('#bcd4f2'), hemiG: col('#948a70'), hi: 1.65 },
];

const SUNSET_HOR = col('#ff8a4e'), SUNSET_ZEN = col('#7a64ac'), SUNSET_SUN = col('#ff8442'), GREY = new THREE.Color();
const DOWN = new THREE.Vector3(0, -1, 0);
const CITY_GLOW = col('#5a4030'), NEON_ZEN = col('#1b1340'), NEON_HOR = col('#5c3266');

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.sunDir = new THREE.Vector3(0, 1, 0); this.lightDir = new THREE.Vector3(0, 1, 0);
    this.zen = new THREE.Color(); this.hor = new THREE.Color(); this.night = 0; this.sunH = 1; this.golden = 0; this.neon = false; this.deck = 0;   // 1 when the fog is drawn as a volume (scenefx.js): the sun stays on its top and the general haze stays thin
    this.wx = { fog: 0, rain: 0, sunset: 0.5 }; // weather: fog and rain grey the light, sunset tints the low sun
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x777777, 1); scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xc6d1d8, 0.00004);

    this.skyU = { uZen: { value: this.zen }, uHor: { value: this.hor }, uSun: { value: this.sunDir }, uSunCol: { value: new THREE.Color() }, uNight: { value: 0 }, uGold: { value: 0 }, uCloud: { value: new THREE.Vector3(0.4, 1, 0) }, uCloudCol: { value: new THREE.Color() }, uMoon: { value: new THREE.Vector3(0, 1, 0) }, ...atmosUniforms };
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,   // drawn after everything solid, at the far plane: only where there is sky to see
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uZen, uHor, uSun, uSunCol, uCloud, uCloudCol, uMoon; uniform float uNight, uGold; ${ATMOS_PARS}
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float cl(vec2 p){ return texture2D(uAtNoise, p).r * 0.56 + texture2D(uAtNoise, p * 2.7 + 0.21).g * 0.27 + texture2D(uAtNoise, p * 6.3 - 0.13).b * 0.17; }
        void main(){
          vec3 d = normalize(vD); float up = max(d.y, 0.0);
          vec3 c = mix(uHor, uZen, atUp(up)) + atGlow(d) * exp(-3.0 * up);
          float sd = max(dot(d, uSun), 0.0), vis = step(-0.02, uSun.y + 0.06);
          c += uSunCol * (pow(sd, 6.0) * 0.1 * uGold + pow(sd, 40.0) * 0.16) * vis * smoothstep(-0.02, 0.12, d.y);          // the bright air around a low sun
          vec2 sp = vec2(atan(d.z, d.x) * 180.0, asin(clamp(d.y, -1.0, 1.0)) * 180.0);
          vec2 sc = fract(sp) - 0.5; float st = step(0.9982, h(floor(sp))) * smoothstep(0.32, 0.05, length(sc * vec2(sqrt(max(1.0 - d.y * d.y, 0.0)), 1.0))) * smoothstep(0.02, 0.2, d.y) * (0.5 + 0.5 * h(floor(sp) + 3.0));
          vec3 disc = uSunCol * (smoothstep(0.99962, 0.99985, sd) * 9.0 + pow(sd, 900.0) * 1.2) * vis + vec3(0.9, 0.95, 1.0) * st * uNight * 1.4;
          float md = max(dot(d, uMoon), 0.0); disc += vec3(0.85, 0.9, 1.0) * (smoothstep(0.99985, 0.99992, md) * 1.6 + pow(md, 300.0) * 0.1) * uNight;
          // clouds: a high, broken deck lit from the sun's side; uCloud.x is the cover, .y the light, .z the drift
          float a = 0.0;
          if (d.y > 0.012) {
            vec2 p = d.xz / (d.y + 0.14) * 0.085 + uAtC.xy * 1.4; float n = cl(p), lo = mix(0.7, 0.28, uCloud.x);
            a = smoothstep(lo, lo + 0.2, n);
            float n2 = cl(p + normalize(uSun.xz + 1e-4) * 0.012), lit = clamp(0.62 + (n - n2) * 5.0 - 0.45 * smoothstep(lo + 0.1, lo + 0.34, n), 0.12, 1.0);
            vec3 cc = mix(mix(uZen, uHor, 0.55) * 0.82, uCloudCol, lit) + uSunCol * pow(sd, 10.0) * 0.25 * (1.0 - a) * vis;   // silver lining
            a *= smoothstep(0.012, 0.13, d.y) * uCloud.y; c = mix(c, cc, a);
          }
          c += disc * (1.0 - a);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    dome.frustumCulled = false; dome.renderOrder = 1000; scene.add(dome);

    this.waterU = { uZen: { value: this.zen }, uHor: { value: this.hor }, uSunCol: { value: new THREE.Color() }, uFogD: { value: 0.00004 }, uCoast: { value: coastTexture() },
      uMin: { value: new THREE.Vector2(MAP.minX, MAP.minZ) }, uSize: { value: new THREE.Vector2(MAP.maxX - MAP.minX, MAP.maxZ - MAP.minZ) }, ...atmosUniforms };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(160000, 160000), new THREE.ShaderMaterial({
      uniforms: this.waterU, transparent: true, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec3 vW; uniform float uFogD; uniform vec3 uZen, uHor, uSunCol; uniform sampler2D uCoast; uniform vec2 uMin, uSize; ${ATMOS_PARS}
        void main(){
          vec3 off = vW - cameraPosition; float dist = length(off); vec3 V = -off / dist;
          float t = uAtP.z, night = uAtC.z, far = smoothstep(300.0, 7000.0, dist);
          vec2 uv = (vW.xz - uMin) / uSize, p = vW.xz;
          float d = uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 ? texture2D(uCoast, uv).r * 255.0 : 255.0;   // metres to the shore, up to 255
          // surface slope from four drifting layers, each turned a different way and gone before its repeat would show
          vec4 n1 = texture2D(uAtNoise, mat2(0.92, 0.39, -0.39, 0.92) * p * 0.00093 + t * vec2(0.0011, 0.0004)), n2 = texture2D(uAtNoise, mat2(0.71, -0.7, 0.7, 0.71) * p * 0.0041 - t * vec2(0.0024, -0.0031));
          vec4 n3 = texture2D(uAtNoise, mat2(0.33, 0.94, -0.94, 0.33) * p * 0.0163 + t * vec2(0.0071, 0.0052)), n4 = vec4(0.5);
          #ifndef LITE
          n4 = texture2D(uAtNoise, p * 0.067 - t * vec2(0.019, 0.013));
          #endif
          float f1 = 1.0 - 0.85 * smoothstep(3500.0, 11000.0, dist), f2 = 1.0 - smoothstep(900.0, 5000.0, dist), f3 = 1.0 - smoothstep(250.0, 1500.0, dist), f4 = 1.0 - smoothstep(60.0, 420.0, dist);
          vec2 g = (n1.rg - 0.5) * 0.05 * (1.0 - 0.6 * far) * f1 + (n2.rg - 0.5) * 0.12 * f2 + (n3.rg - 0.5) * 0.17 * f3 + (n4.rg - 0.5) * 0.19 * f4;
          vec3 N = normalize(vec3(g.x, 1.0, g.y));
          float nv = max(dot(N, V), 0.02), fres = 0.02 + 0.98 * pow(1.0 - nv, 3.9) / 1.75;     // a rough sea never turns into a mirror at the horizon
          vec3 R = reflect(-V, N); R.y = abs(R.y);
          vec3 sky = mix(uHor, uZen, atUp(R.y + 0.04)) + atGlow(R) * 0.6;
          float day = 1.0 - night, shade = atCloud(vW), wide = 0.5 + (n1.b - 0.5) * f1, surf = 1.0 - smoothstep(0.28, 0.4, uv.x);   // surf on the ocean side, a lapping edge in the bay
          vec3 body = mix(vec3(0.02, 0.05, 0.062), vec3(0.03, 0.068, 0.07), wide) * (1.0 + 0.3 * (n1.b - 0.5) * f1);
          body = mix(body, vec3(0.085, 0.145, 0.125), exp(-d / 42.0) * 0.75);                          // the shallows are paler and greener
          body *= (0.16 + 0.84 * day) * mix(0.72, 1.0, shade);
          vec3 c = mix(body, sky, clamp(fres, 0.0, 1.0) * 0.92);
          // glitter: the share of wave facets tilted to reflect the sun or moon at the eye
          vec3 H = normalize(V + uAtSun); vec2 sl = H.xz / max(H.y, 0.05) - g * 1.6; float s2 = mix(0.003, 0.016, smoothstep(100.0, 5000.0, dist));
          c += uSunCol * (exp(-dot(sl, sl) / (2.0 * s2)) * mix(0.55, 0.32, far) * (0.12 + 0.88 * pow(1.0 - max(dot(V, H), 0.0), 3.0) + 0.1) * shade);
          // foam: a ragged line that washes in and out along the shore, and the odd whitecap offshore
          float reach = mix(6.0, 30.0, surf), wash = sin(d * mix(0.7, 0.3, surf) + t * 0.55 + n3.r * 7.0 + n2.g * 6.0) * 0.5 + 0.5, lace = smoothstep(0.4, 0.75, mix(0.6, n4.b * 0.6 + n3.g * 0.45, max(f4, 0.25)));
          wash = mix(0.42, wash, 0.2 + 0.8 * f3);   // from far off the breakers blur into one pale edge
          float foam = (1.0 - smoothstep(reach * 0.25, reach, d)) * wash * lace * mix(0.45, 1.0, surf) + (1.0 - smoothstep(0.0, 4.0, d)) * mix(0.2, 0.5, surf);
          foam += smoothstep(0.8, 1.06, n3.r * 0.5 + n4.g * 0.32 + n2.g * 0.4) * 0.42 * f3 * smoothstep(60.0, 200.0, d) * smoothstep(0.5, 0.75, n1.r);   // whitecaps, in the windy patches only
          c = mix(c, vec3(0.74, 0.78, 0.78) * (0.06 + 0.94 * day) * mix(0.7, 1.0, shade), clamp(foam, 0.0, 1.0) * 0.62);
          c = atHaze(c, cameraPosition, off, uFogD, uHor);
          gl_FragColor = vec4(c, mix(0.62, 1.0, smoothstep(0.0, 16.0, d)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    water.rotation.x = -Math.PI / 2; water.renderOrder = 5; scene.add(water);
    this.water = water;
  }

  // hour: 0..24
  setTime(hour) {
    const a = ((hour - 6) / 12) * Math.PI, lat = 0.66;
    this.sunDir.set(Math.cos(a), Math.sin(a) * Math.cos(lat), Math.sin(a) * Math.sin(lat)).normalize();
    const s = this.sunDir.y; this.sunH = s;
    let k = 0; while (k < KEYS.length - 2 && s > KEYS[k + 1].s) k++;
    const A = KEYS[k], B = KEYS[k + 1], t = clamp((s - A.s) / (B.s - A.s), 0, 1);
    this.zen.lerpColors(A.zen, B.zen, t); this.hor.lerpColors(A.hor, B.hor, t);
    this.sun.color.lerpColors(A.sun, B.sun, t); this.sun.intensity = lerp(A.si, B.si, t);
    this.hemi.color.lerpColors(A.hemiS, B.hemiS, t); this.hemi.groundColor.lerpColors(A.hemiG, B.hemiG, t); this.hemi.intensity = lerp(A.hi, B.hi, t);
    {
      const w = this.wx, glow = w.sunset * smoothstep(-0.1, 0.03, s) * (1 - smoothstep(0.1, 0.34, s)) * (1 - w.fog * 0.8) * (1 - w.rain);
      if (glow > 0) { this.hor.lerp(SUNSET_HOR, glow * 0.42); this.zen.lerp(SUNSET_ZEN, glow * 0.28); this.sun.color.lerp(SUNSET_SUN, glow * 0.4); }
      const wf = w.fog * (1 - 0.7 * this.deck), grey = Math.min(1, wf * 0.75 + w.rain * 0.7);
      if (grey > 0) {
        const l = 0.3 * this.hor.r + 0.5 * this.hor.g + 0.2 * this.hor.b; GREY.setRGB(l * 0.93, l * 0.96, l);
        this.hor.lerp(GREY, grey * 0.85); const lz = 0.3 * this.zen.r + 0.5 * this.zen.g + 0.2 * this.zen.b; GREY.setRGB(lz * 0.95 + 0.04 * (1 - this.night), lz * 0.97 + 0.04 * (1 - this.night), lz + 0.04 * (1 - this.night)); this.zen.lerp(GREY, grey * 0.9);
        this.sun.intensity *= 1 - 0.62 * wf - 0.55 * w.rain * (1 - wf); this.hemi.intensity *= 1 + 0.12 * wf - 0.22 * w.rain; this.hemi.color.lerp(GREY, grey * 0.6);
      }
    }
    this.night = 1 - smoothstep(-0.12, 0.1, s);
    this.golden = smoothstep(-0.05, 0.08, s) * (1 - smoothstep(0.18, 0.42, s));
    { // the city lights the haze above it: a warm horizon at night, or violet in the stylized night
      const k = this.night * (1 - Math.min(1, this.wx.fog * 0.6 + this.wx.rain * 0.5));
      if (this.neon) { this.zen.lerp(NEON_ZEN, 0.55 * k); this.hor.lerp(NEON_HOR, 0.42 * k); } else this.hor.lerp(CITY_GLOW, 0.3 * k);
    }
    // below the horizon the moon takes over as the key light
    if (s > -0.03) this.lightDir.copy(this.sunDir); else this.lightDir.set(-this.sunDir.x * 0.6, 0.55 + 0.3 * -s, -this.sunDir.z * 0.6 - 0.3).normalize();
    if (this.lightDir.y < 0.09) { this.lightDir.y = 0.09; this.lightDir.normalize(); }
    this.scene.fog.color.copy(this.hor);
    const up = s > -0.03, w = this.wx, S = this.sun.color, SI = this.sun.intensity;
    this.skyU.uSunCol.value.copy(S).multiplyScalar(up ? 1 - Math.min(1, w.fog * 0.9 + w.rain) : 0);
    this.skyU.uNight.value = this.night; this.skyU.uGold.value = 0.4 + 2.2 * this.golden; this.skyU.uMoon.value.copy(up ? DOWN : this.lightDir);
    this.skyU.uCloud.value.set(clamp(0.3 + 0.25 * w.fog + 0.7 * w.rain, 0, 1), 1 - 0.35 * this.night, 0);
    this.skyU.uCloudCol.value.copy(S).multiplyScalar(lerp(0.42, 1.0, clamp(s * 6, 0, 1)) * (1 - 0.85 * this.night) * (1 - 0.4 * w.rain)).lerp(this.hor, 0.25);
    this.waterU.uSunCol.value.copy(S).multiplyScalar(SI * (up ? 0.8 : 0.5));
    // the shared air (atmos.js): glow toward a low sun, blue haze near, cloud shadows that fade at dusk and in grey weather
    const Q = atmos, gl = (up ? 0.1 + 0.42 * this.golden : 0.02) * (1 - 0.8 * Math.min(1, w.fog + w.rain));
    Q.sun.x = this.lightDir.x; Q.sun.y = this.lightDir.y; Q.sun.z = this.lightDir.z;
    Q.glow.x = S.r * gl; Q.glow.y = S.g * gl; Q.glow.z = S.b * gl;
    Q.zen.x = this.zen.r; Q.zen.y = this.zen.g; Q.zen.z = this.zen.b;
    Q.p.y = 0.5 * Q.clouds * smoothstep(0.12, 0.4, s) * (1 - Math.min(1, w.fog * 1.4 + w.rain)); Q.c.z = this.night;
  }

  // Keep the shadow frustum centred on what the camera looks at.
  update(camera, target, dist, time) {
    // haze per metre at sea level: about a fifth of the view at the point looked at, less when zoomed far out
    const fogD = Math.min(0.00005, 0.16 / Math.max(dist, 1)) * (1 + 0.35 * (this.golden || 0)) + this.wx.fog * Math.min(0.0022, 0.7 / Math.max(dist, 100)) * (1 - 0.85 * this.deck) + this.wx.rain * Math.min(0.0003, 0.5 / Math.max(dist, 100));
    this.scene.fog.density = fogD; this.waterU.uFogD.value = fogD;
    atmos.p.z = time % 3600; atmos.c.x = (time * 0.00042) % 1; atmos.c.y = (time * 0.00013) % 1;
    const S = clamp(dist * 0.85, 220, 4200), cam = this.sun.shadow.camera;
    if (cam.right !== S) { cam.left = -S; cam.right = S; cam.top = S; cam.bottom = -S; cam.near = 10; cam.far = S * 8 + 2500; cam.updateProjectionMatrix(); }
    const texel = (2 * S) / this.sun.shadow.mapSize.x;
    const tx = Math.round(target.x / texel) * texel, tz = Math.round(target.z / texel) * texel;
    this.sun.target.position.set(tx, target.y, tz);
    this.sun.position.set(tx, target.y, tz).addScaledVector(this.lightDir, S * 4 + 1200);
    this.sun.target.updateMatrixWorld();
  }
}
