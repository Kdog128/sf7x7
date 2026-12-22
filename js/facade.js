// What building walls and windows are made of. The wall's own colour picks the material, so painted Victorians get
// clapboard, brick-coloured walls get brick, and pale towers get dressed stone; courses are laid out in metres on the
// wall itself, blank side walls included. Windows hold rooms: glass that mirrors the sky pane by pane, blinds at
// different heights, and close up a parallax interior that lights up at night.
// Spliced into the building material by buildings.js makeBuildingMaterial(): FACADE_PARS with the declarations,
// SURFACE where the surface is coloured (before the light), GLASS inside the window branch. The HQ parts are High and Ultra.
export const FACADE_PARS = /* glsl */`
  uniform vec3 uZen, uHor;
  // wall-plane axes at this pixel: P is the world position, N the world normal, T runs along the wall
  struct Wall { vec3 P; vec3 N; vec3 T; vec3 V; float d; };
  Wall wallAt(vec3 n) { Wall w; w.P = cameraPosition + vAtW; w.d = length(vAtW); w.V = vAtW / max(w.d, 1e-3); w.N = normalize(n * mat3(viewMatrix)); vec3 t = vec3(-w.N.z, 0.0, w.N.x); float l = length(t); w.T = l > 1e-3 ? t / l : vec3(1.0, 0.0, 0.0); return w; }
  // the sky a pane mirrors in direction r
  vec3 skyIn(vec3 r) {
    float up = max(r.y, 0.0); vec3 s = mix(uHor, uZen, atUp(up)) + atGlow(r) * 0.5;
    #ifdef HQ
    s = mix(s, mix(uHor, vec3(1.0), 0.3) * (1.0 - 0.8 * uAtC.z), 0.45 * smoothstep(0.48, 0.72, texture2D(uAtNoise, r.xz / (abs(r.y) + 0.3) * 0.09).r) * step(0.0, r.y));
    #endif
    return mix(s, uHor * vec3(0.3, 0.29, 0.26), smoothstep(0.02, -0.16, r.y));   // below the horizon it mirrors the street
  }`;

// after the vertex colour is known: weathering on every surface, courses on near walls
export const SURFACE = /* glsl */`
  {
    Wall w = wallAt(normal); bool leafy = vWin.w > 0.99 && vWin.x < 0.004 && vWin.z < 0.004;
    if (!leafy) {
      float upness = w.N.y; vec3 c0 = diffuseColor.rgb;
      if (upness > 0.6) { // roofs and decks: tar, gravel, ponding stains
        vec4 a = texture2D(uAtNoise, w.P.xz * 0.013), b = vec4(0.5);
        #ifndef LITE
        b = texture2D(uAtNoise, w.P.xz * 0.11);
        #endif
        diffuseColor.rgb *= 0.72 + 0.42 * a.r + 0.2 * b.a; diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.62, 0.8, a.g);
      } else if (upness > -0.5) { // walls: broad staining, darker toward the ground and in vertical runs
        vec2 q = vec2(dot(w.P, w.T), w.P.y); vec4 a = texture2D(uAtNoise, q * vec2(0.031, 0.017));
        diffuseColor.rgb *= 0.86 + 0.28 * a.r;
        #ifdef HQ
        float px = max(length(dFdx(q)), length(dFdy(q))), near = 1.0 - smoothstep(0.02, 0.09, px);   // metres per pixel
        if (near > 0.0) {
          vec4 run = texture2D(uAtNoise, q * vec2(0.37, 0.021)); diffuseColor.rgb *= 1.0 - 0.16 * near * smoothstep(0.55, 0.85, run.r);
          float ratio = c0.r / max(c0.g, 1e-3); bool brick = ratio > 1.7 && ratio < 3.7 && c0.r > 0.13 && c0.b < c0.g, pale = dot(c0, vec3(0.33)) > 0.24, homey = vWin.x > 0.004 && mod(floor(vWin.z * 255.0 + 0.5), 4.0) < 0.5;
          float h = 0.0;
          if (brick) {
            vec2 u = q / vec2(0.24, 0.078); u.x += 0.5 * mod(floor(u.y), 2.0); vec2 f = fract(u), fw = fwidth(q) / vec2(0.24, 0.078); float k = 1.0 - smoothstep(0.25, 0.7, max(fw.x, fw.y));
            float joint = 1.0 - smoothstep(0.05, 0.05 + fw.x + 0.04, min(f.x, 1.0 - f.x)) * smoothstep(0.1, 0.1 + fw.y + 0.06, min(f.y, 1.0 - f.y)), id = texture2D(uAtNoise, floor(u) * 0.0417).a;
            diffuseColor.rgb *= mix(1.0, 0.72 + 0.56 * id, k * 0.8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.34, 0.31), joint * k * 0.42); h = -joint * k * 0.006;
          } else if (homey && pale) { // painted clapboard
            float v = q.y / 0.19, f = fract(v), fw = fwidth(q.y) / 0.19, k = 1.0 - smoothstep(0.25, 0.8, fw);
            float gap = clamp((min(f + fw * 0.5, 0.13) - max(f - fw * 0.5, 0.0) + max(f + fw * 0.5 - 1.0, 0.0)) / max(fw, 0.02), 0.0, 1.0);   // the shadow line under each board, box-filtered
            diffuseColor.rgb *= 1.0 - k * (0.3 * gap + 0.07 * f);
          } else if (homey || pale) { // dressed stone in big courses; the joints are thin and tight
            vec2 u = q / vec2(1.15, 0.52); u.x += 0.5 * mod(floor(u.y), 2.0); vec2 f = fract(u), fw = fwidth(q) / vec2(1.15, 0.52); float k = (1.0 - smoothstep(0.1, 0.35, max(fw.x, fw.y))) * (vWin.x > 0.004 ? 1.0 : 0.0);
            float joint = 1.0 - smoothstep(0.008, 0.008 + fw.x + 0.012, min(f.x, 1.0 - f.x)) * smoothstep(0.018, 0.018 + fw.y + 0.025, min(f.y, 1.0 - f.y));
            diffuseColor.rgb *= 1.0 - 0.24 * joint * k; diffuseColor.rgb *= mix(1.0, 0.93 + 0.14 * texture2D(uAtNoise, floor(u) * 0.0531).a, k); h = -joint * k * 0.012;
          }
          relief += h * near;
        }
        #endif
      }
    }
  }`;

// inside the window branch. In: mask (glass coverage), ww, wh, sill, cell, r1, r2, lit, lc, prof, front, fw. Out: glass (light the pane sends to the eye).
export const GLASS = /* glsl */`
  vec3 glass; {
    Wall w = wallAt(normal); bool curtain = ww > 0.62 && front < 0.5; float day = 1.0 - uNight;
    vec2 tilt = (vec2(r1, r2) - 0.5) * (curtain ? 0.045 : 0.03);   // no two panes hang quite true
    vec3 n = normalize(w.N + w.T * tilt.x + vec3(0.0, tilt.y, 0.0)), r = reflect(w.V, n);
    float cosv = clamp(-dot(n, w.V), 0.0, 1.0), refl = (curtain ? 0.3 : 0.1) + (curtain ? 0.7 : 0.9) * pow(1.0 - cosv, 4.0);
    vec3 sky = skyIn(r) * (curtain ? vec3(0.8, 0.93, 1.0) : vec3(1.0)) * mix(1.0, 0.55, uNight);
    vec3 inside = mix(vec3(0.035, 0.04, 0.045), vec3(0.075, 0.07, 0.062), r2) * day, lamp = lc * lc * (0.35 + 0.75 * r2) * uGlow.z * uNight;
    vec3 room = inside + lamp * lit;
    #ifdef HQ
    float nearW = 1.0 - smoothstep(0.035, 0.11, max(fw.x, fw.y));
    if (nearW > 0.0) {
      vec2 g = fract(vUv2), pane = vec2((g.x - (1.0 - ww) * 0.5) / ww, (g.y - sill) / wh); vec4 q = texture2D(uAtNoise, (cell + seed) * 0.0917);
      // the room: a box one bay wide, one storey high and 4.5 m deep, seen through the pane
      float dir = sign(dot(dFdx(vAtW), w.T) * dFdx(vUv2.x) + dot(dFdy(vAtW), w.T) * dFdy(vUv2.x)); vec3 e = vec3(dot(w.V, w.T) * dir / 3.0, w.V.y / 3.3, max(-dot(w.V, w.N), 0.02) / 4.5);
      vec3 inv = 1.0 / (abs(e) + 1e-4), t3 = vec3((e.x > 0.0 ? 1.0 - g.x : g.x) * inv.x, (e.y > 0.0 ? 1.0 - g.y : g.y) * inv.y, inv.z); float th = min(t3.x, min(t3.y, t3.z)); vec3 h = vec3(g, 0.0) + e * th;
      vec3 paint = mix(vec3(0.5, 0.45, 0.38), vec3(0.38, 0.43, 0.46), q.r); float face = th == t3.y ? (e.y > 0.0 ? 1.15 : 0.5) : th == t3.z ? 0.9 : 0.72;
      if (th == t3.y && e.y < 0.0) paint *= vec3(0.7, 0.52, 0.38);                                                              // floorboards
      if (th == t3.z) paint *= 1.0 - 0.45 * step(h.y, 0.32 + 0.2 * q.g) * step(abs(h.x - 0.25 - 0.5 * q.b), 0.26);               // something against the back wall
      float sun = 0.3 * (1.0 - h.z) * (1.0 - h.z) + 0.05, bulb = 1.6 / (1.0 + 9.0 * dot(h - vec3(0.5, 0.92, 0.5), h - vec3(0.5, 0.92, 0.5)));
      vec3 deep = paint * face * (sun * day * 1.1 + lamp * lit * bulb * 1.7);
      float drop = front > 0.5 ? 0.0 : max(0.0, q.a * 1.7 - 0.72), blind = smoothstep(0.0, 0.02, pane.y - (1.0 - drop)), folds = curtain ? 0.0 : step(0.55, q.g) * (1.0 - smoothstep(0.13, 0.15, min(pane.x, 1.0 - pane.x)));
      vec3 cloth = mix(vec3(0.62, 0.58, 0.5), vec3(0.5, 0.52, 0.54), q.b) * (0.86 + 0.14 * sin(pane.y * wh * 130.0) * blind);
      deep = mix(deep, cloth * (0.34 * day * (uHor + uZen) * 0.5 + lamp * lit * 0.8), max(blind, folds));
      deep *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.05, min(min(pane.x, 1.0 - pane.x) * ww, min(pane.y, 1.0 - pane.y) * wh)));   // shade of the reveal
      room = mix(room, deep, nearW);
    }
    #endif
    glass = mix(room, sky, clamp(refl, 0.0, 1.0));
    normal = normalize(mix(normal, mat3(viewMatrix) * n, mask));   // the sun flashes off some panes and not others
  }`;
