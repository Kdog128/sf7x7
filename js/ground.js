// The look of the land: San Francisco's hills, green after the winter rain and gold by late summer (uAtC.w, from the
// game's seasons), with coyote-brush scrub in the folds, bare chert on steep ground and sand along the ocean. Inside
// the city, lots read as yards, gravel and garden beds, and paved cells as concrete.
// terrain.js fills one attribute per vertex, aG: x how much of it is wild grass, y watered lawn (parks), z built shore
// (the bay side's seawall and finger piers, which the coastline data draws as thin strips of land).
// Used by terrain.js (buildTerrain): GROUND_PARS and GROUND_COLOR go into its fragment shader, GROUND_NORMAL after the
// normal is known. Needs varyings vWp (world position) and vG (aG), and atmos.js's noise.
export const GROUND_PARS = /* glsl */`
  varying vec4 vG; vec4 gMid = vec4(0.5);   // gMid: the mid-scale noise at this pixel, for whoever comes after wild()
  vec3 wild(vec3 c, vec3 wp, float slope, out float rough) {
    vec2 p = wp.xz; mat2 R = mat2(0.829, 0.559, -0.559, 0.829); vec2 q = R * p;   // turned off the street grid, so repeats don't line up with it
    vec4 a = texture2D(uAtNoise, q * 0.00031), b = a.gbra, m = texture2D(uAtNoise, q * 0.0107), f = vec4(0.5);
    #ifndef LITE
    b = texture2D(uAtNoise, p * 0.0019 + 0.3);
    f = texture2D(uAtNoise, mat2(0.31, 0.95, -0.95, 0.31) * p * 0.079);
    #endif
    #ifndef LITE
    m = mix(m, texture2D(uAtNoise, p.yx * 0.0047 + b.rg * 0.06), 0.5);   // two scales, bent by a third, so no repeat shows
    #endif
    float D = length(vAtW), c1 = 1.0 - smoothstep(250.0, 1300.0, D), c2 = 1.0 - 0.75 * smoothstep(1500.0, 7000.0, D);   // fine grain goes before its repeat would show
    f = mix(vec4(0.5), f, c1); m = mix(vec4(0.5), m, c2); gMid = m;
    float dry = uAtC.w, wet = smoothstep(0.45, 0.75, a.g * 0.6 + b.r * 0.4);                                    // low, damp ground keeps its green longer
    vec3 green = mix(vec3(0.098, 0.13, 0.046), vec3(0.158, 0.178, 0.074), b.g), gold = mix(vec3(0.37, 0.285, 0.13), vec3(0.45, 0.365, 0.19), m.r);
    float g = clamp(dry * 1.25 - wet * 0.55 + (m.g - 0.5) * 0.5, 0.0, 1.0);
    vec3 grass = mix(green, gold, g);
    grass *= 0.8 + 0.24 * m.r + 0.18 * f.a;                                                                   // tussocks
    float scrub = smoothstep(0.55, 0.78, b.g * 0.35 + a.r * 0.55 + m.b * 0.2 + slope * 0.35);
    vec3 brush = mix(vec3(0.05, 0.072, 0.032), vec3(0.095, 0.115, 0.055), f.r) * (0.7 + 0.6 * m.b);
    grass = mix(grass, brush, scrub * 0.8);
    float bare = smoothstep(0.66, 0.82, m.g * 0.55 + f.b * 0.45) * (1.0 - scrub);
    grass = mix(grass, vec3(0.36, 0.275, 0.18), bare * 0.5);                                                    // worn earth
    vec3 lawn = mix(vec3(0.085, 0.14, 0.04), vec3(0.14, 0.19, 0.06), m.r) * (0.85 + 0.3 * f.a);
    grass = mix(grass, lawn, vG.y);
    float beds = 0.5 + 0.5 * sin(wp.y * 0.19 + (q.x + q.y) * 0.013 + b.r * 9.0 + m.g * 4.0);                   // bedding, tilted across the face
    vec3 rock = mix(vec3(0.2, 0.158, 0.118), vec3(0.34, 0.3, 0.24), beds * 0.7 + m.b * 0.3) * (0.7 + 0.55 * f.g);
    float steep = smoothstep(0.5, 0.95, slope + (m.g - 0.5) * 0.5 + (beds - 0.5) * 0.3); grass = mix(grass, mix(rock, brush, 0.75 * smoothstep(0.5, 0.62, b.b * 0.5 + m.r * 0.5)), steep);   // brush holds on in the gullies
    vec3 o = mix(c * (0.84 + 0.2 * m.r + 0.12 * f.a), grass, vG.x);
    vec3 quay = vec3(0.32, 0.31, 0.29) * (0.78 + 0.3 * b.r + 0.16 * f.a);                                       // concrete aprons
    quay *= 1.0 - 0.18 * smoothstep(0.6, 0.8, m.g);
    rough = 0.97; return mix(o, quay, vG.z);
  }
  // a developed lot: patches of lawn, beds, gravel and concrete by 8 m cell and noise
  vec3 yard(vec3 c, vec3 wp) {
    vec2 cell = floor(wp.xz / 8.0); vec4 m = texture2D(uAtNoise, wp.xz * 0.021), f = texture2D(uAtNoise, wp.xz * 0.11), h = texture2D(uAtNoise, cell * 0.137);
    vec3 lawn = vec3(0.095, 0.13, 0.05) * (0.75 + 0.5 * m.r), earth = vec3(0.22, 0.175, 0.125) * (0.8 + 0.4 * f.r), slab = vec3(0.33, 0.32, 0.295) * (0.82 + 0.3 * f.a);
    float k = h.a * 0.6 + m.g * 0.4;
    return mix(mix(lawn, earth, smoothstep(0.46, 0.52, k)), slab, smoothstep(0.56, 0.6, k));
  }
  vec3 paving(vec3 wp) {
    vec4 m = texture2D(uAtNoise, wp.xz * 0.017), f = texture2D(uAtNoise, wp.xz * 0.19); vec2 j = abs(fract(wp.xz / 4.0) - 0.5), w = fwidth(wp.xz / 4.0);
    float joint = (1.0 - smoothstep(0.0, 0.012 + w.x, 0.5 - j.x) * smoothstep(0.0, 0.012 + w.y, 0.5 - j.y)) * (1.0 - smoothstep(0.1, 0.4, max(w.x, w.y)));
    return vec3(0.3, 0.292, 0.272) * (0.8 + 0.26 * m.r + 0.14 * f.a) * (1.0 - 0.3 * joint);
  }`;
// small-scale relief so grazing light catches the ground; fades with distance
export const GROUND_NORMAL = /* glsl */`
  #ifdef HQ
  { float nd = length(vViewPosition), nk = 1.0 - smoothstep(110.0, 520.0, nd), nf = 1.0 - smoothstep(60.0, 320.0, nd);
    if (nk > 0.0) { vec4 a = texture2D(uAtNoise, vWp.xz * 0.031), b = texture2D(uAtNoise, vWp.xz * 0.17 + 0.4);
      vec2 g = ((a.rg - 0.5) * 0.6 + (b.rg - 0.5) * 0.35 * nf) * nk * (1.0 - 0.8 * vG.z);
      normal = normalize(normal + mat3(viewMatrix) * vec3(g.x, 0.0, g.y)); } }
  #endif`;
