// Microclimates: how often Karl the fog reaches each part of the map, from geography alone. From every 64 m cell the
// field marches west (toward the Pacific) and west-northwest (toward the Golden Gate) until it meets the ocean; fog
// fades with that distance and with the highest ground crossed on the way, so the Sunset, Richmond and Marina are
// foggy and Twin Peaks keeps the Mission, Potrero and Dogpatch sunny.
// fogAt(x, z) is 0 (sunny) to 1 (foggiest). marine(hour, season) and marineCover() drive the daily fog bank, which
// rolls in from the coast in the afternoon and burns off inland first in the morning.
// Used by city.js (land value, satisfaction, the Microclimate overlay), culture.js (venue crowds, event weather) and
// life.js (the fog bank and the haze at the camera).
import * as THREE from 'three';
import { MAP, K, HS, ll, heightAt } from './terrain.js';
import { GX, GZ, CELL } from './world.js';
import { clamp, smoothstep, hash2 } from './util.js';

export const FW = Math.ceil(GX / 8), FH = Math.ceil(GZ / 8), FS = 8 * CELL;   // the city grid: 64 m cells
export const fog = new Float32Array(FW * FH);
let built = false;

// ocean water the fog comes from: the Pacific and the Golden Gate west of the bridge
const GATE_X = ll(-122.468, 37.81)[0];
const isSource = (x, z) => x < GATE_X && heightAt(x, z) < 0;
const DIRS = [[-1, 0], [-Math.cos(0.33), -Math.sin(0.33)]];   // west, and west-northwest (z grows southward)

function sampleCell(x, z) {
  const h0 = Math.max(heightAt(x, z), 0), step = 120 * K, far = 11000 * K; let best = 0;
  for (const [dx, dz] of DIRS) {
    let peak = h0;
    for (let d = step; d <= far; d += step) {
      const px = x + dx * d, pz = z + dz * d;
      if (px < MAP.minX - 4000 || pz < MAP.minZ - 4000) { best = Math.max(best, Math.exp(-d / (3600 * K)) * shelter(peak - h0)); break; }   // off the map to the west: the ocean
      if (isSource(px, pz)) { best = Math.max(best, Math.exp(-d / (3600 * K)) * shelter(peak - h0)); break; }
      const h = heightAt(px, pz); if (h > peak) peak = h;
    }
  }
  return best;
}
// how much a ridge of this height above the cell holds the marine layer back (heights shrink with the map, HS)
const shelter = (rise) => 1 - smoothstep(35 * HS, 230 * HS, rise);

export function buildFog() {
  // every other cell, then fill in: the field is smooth and this keeps boot fast on the big maps
  for (let j = 0; j < FH; j += 2) for (let i = 0; i < FW; i += 2) {
    const x = MAP.minX + (i + 0.5) * FS, z = MAP.minZ + (j + 0.5) * FS;
    fog[j * FW + i] = heightAt(x, z) < 0 && x < GATE_X ? 1 : sampleCell(x, z);
  }
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
    if (!(i & 1) && !(j & 1)) continue;
    const i0 = i - (i & 1), j0 = j - (j & 1), i1 = i & 1 && i + 1 < FW ? i + 1 : i0, j1 = j & 1 && j + 1 < FH ? j + 1 : j0, tx = i1 > i0 ? 0.5 : 0, tz = j1 > j0 ? 0.5 : 0;
    const a = fog[j0 * FW + i0], b = fog[j0 * FW + i1], c = fog[j1 * FW + i0], d = fog[j1 * FW + i1];
    fog[j * FW + i] = a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }
  for (let c = 0; c < fog.length; c++) fog[c] = clamp(fog[c] * (0.94 + 0.12 * hash2(c, 91)), 0, 1);   // a little texture
  built = true; if (tex) { fill(); tex.needsUpdate = true; }
}
export function fogAt(x, z) {
  if (!built) buildFog();
  const fx = clamp((x - MAP.minX) / FS - 0.5, 0, FW - 1.001), fz = clamp((z - MAP.minZ) / FS - 0.5, 0, FH - 1.001), i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j;
  const a = fog[j * FW + i], b = fog[j * FW + i + 1], c = fog[(j + 1) * FW + i], d = fog[(j + 1) * FW + i + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}
export const fogCell = (c) => { if (!built) buildFog(); return fog[c]; };   // by city-grid cell index

// ---- the daily marine layer --------------------------------------------------------------------------
// strength by season (summer is foggiest, as in SF) and the field level the fog reaches inland at a given hour:
// low at night (everywhere with any fog), high around midday (only the coast), coming back in the afternoon
export const marine = (season) => [0.3, 0.55, 0.9, 0.6][season] ?? 0.5;
export function reach(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h < 8) return 0.08;
  if (h < 11.5) return 0.08 + 0.62 * smoothstep(8, 11.5, h);   // burns off from the east, the coast last
  if (h < 15) return 0.7;
  if (h < 20) return 0.7 - 0.62 * smoothstep(15, 20, h);       // rolls in from the west
  return 0.08;
}
// how foggy it is right now at a point, 0 to 1, from the field, the hour and the season
export const marineCover = (x, z, hour, season) => marine(season) * smoothstep(reach(hour), reach(hour) + 0.18, fogAt(x, z));
// chance that an outdoor event at (x, z) gets fogged or rained out
export const badWeatherOdds = (x, z, season) => clamp(0.06 + 0.5 * fogAt(x, z) * (0.5 + marine(season)), 0.04, 0.7);

// the field as a texture for the fog-bank shader
let tex = null; const texData = new Uint8Array(FW * FH);
function fill() { for (let c = 0; c < fog.length; c++) texData[c] = Math.round(fog[c] * 255); }
export function fogTexture() {
  if (tex) return tex;
  if (!built) buildFog(); fill();
  tex = new THREE.DataTexture(texData, FW, FH, THREE.RedFormat, THREE.UnsignedByteType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}
