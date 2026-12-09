// A headless game for tests: the same wiring as js/main.js (world, roads, simulation, city, tech, culture,
// traffic, undo, saves) without the renderer, camera, sound or DOM. Tests run on the Compressed map by default
// (tests/setup.mjs), which uses every code path of the bigger maps with a quarter of the cells.
//   const game = makeGame(); place a road with game.roads.add(...); step with day(game, n)
import * as THREE from 'three';
import { MAP, HAS_AREAS, AREAS, areas, areaOpen, setEdits, ll, K } from '../js/terrain.js';
import * as W from '../js/world.js';
import { Roads } from '../js/roads.js';
import { sim, stepSim, refreshCells, resetSim } from '../js/sim.js';
import { makeUndo } from '../js/undo.js';
import { city, initCity, resetCity2, recompute, dailyEconomy, markDirty } from '../js/city.js';
import { initTech, resetTech, techDay, pulse } from '../js/tech.js';
import { initCulture, resetCulture, cultureDay, onAdded, onRemoved } from '../js/culture.js';
import { makeTraffic } from '../js/traffic.js';
import { initPermits, permitDay, resetPermits } from '../js/permits.js';
import { placePermitted } from '../js/place.js';
import { feedDay, stepFeed, resetFeed } from '../js/aifeed.js';
import '../js/structures.js';
import '../js/blocks.js';

let land = false, game = null;
export function makeGame() {
  if (game) { game.resetCity(); return game; }   // modules hold world state, so one game per test process
  if (!land) { W.initLand(); land = true; }
  const roads = new Roads(); roads.onDirty = () => {};
  const toasts = [];
  game = {
    scene: new THREE.Scene(), roads, toasts, readOnly: false, speed: 1, mode: 'play', clock: 0, overlay: 'none', camMode: 'angled', mapK: K, shake: 0,
    rig: { gTarget: { x: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, gDist: 1000, dist: 1000, gYaw: 0, gPitch: 0.8, yaw: 0, pitch: 0.8,
      set(x, z, d, yaw, pitch) { this.gTarget.x = this.target.x = x; this.gTarget.z = this.target.z = z; this.gDist = this.dist = d; this.gYaw = this.yaw = yaw; this.gPitch = this.pitch = pitch; } },
    ui: { toast: (m) => toasts.push(m), refresh() {}, showInfo() {}, menuOpen: () => false, setHud() {}, resetTier() {}, syncPops() {}, tip() {}, tipOpen: () => false },
    life: { reset() {}, onAdded() {}, rebuildTransit() {}, setCircuit() {}, setQuality() {}, counts: () => ({}), snapLoop: () => null },
    audio: { cue() {}, setOn() {}, on: false },
    setSpeed(s) { game.speed = s; }, setGfx() {}, setOverlay() {}, react() {},
    setAreas(keys, all) { if (!HAS_AREAS) return; areas.open = new Set(['sf', ...(keys || [])]); areas.all = !!all; areas.sig = AREAS.map((a, i) => (areaOpen(i) ? 1 : 0)).join(''); W.refreshAreas(); },
    afterLoad() { game.traffic.reset(); recompute(); },
    resetCity() {
      W.resetWorld(); roads.clear(); resetSim(); game.undo.clear(); setEdits([]);
      game.setAreas([], false); resetCity2(true); resetTech(); resetCulture(); resetPermits(); resetFeed(); game.traffic.reset();
      sim.day = 1; sim.time = 10; sim.year0 = 2025; sim.rand = Math.random; toasts.length = 0;
    },
  };
  game.undo = makeUndo(roads);
  game.undo.refund = (amount) => { if (city.cfg.money === 'budget') city.treasury += amount; };
  game.traffic = makeTraffic(game);
  W.state.hooks.cellsChanged = refreshCells;
  W.state.hooks.added = (b) => { onAdded(b); markDirty(); };
  W.state.hooks.removed = (b) => { onRemoved(b); markDirty(); };
  initCity(game); initTech(game); initCulture(game);
  initPermits(game, { cellsChanged: refreshCells, place: (a) => placePermitted(game, a) });
  sim.onDay = () => { let len = 0; for (const s of roads.segs.values()) len += s.len; recompute(); dailyEconomy(len); techDay(); cultureDay(); permitDay(); if (!feedDay('Test City')) pulse(); };
  game.resetCity();
  return game;
}

// Advance the simulation by n game days in 0.25 s steps, as the game does at 4x speed.
export function day(g, n = 1) { const end = sim.day + n; let k = 0; while (sim.day < end && k++ < n * 4000) { stepSim(0.25, g.clock); stepFeed(); g.clock += 0.25; } }

// A seeded Math.random-like source, so growth is the same every run.
export function seeded(seed = 1) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A point on dry, flat land well inside San Francisco (the Mission), and helpers in world metres.
export const MISSION = () => ll(-122.4194, 37.7599);
export const cellAt = (x, z) => W.toJ(z) * W.GX + W.toI(x);
export { W, MAP, sim, city, ll };
