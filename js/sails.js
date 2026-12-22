// Sailboats on the bay between the Golden Gate, Alcatraz and the Embarcadero, on fine days. One instanced draw. Each holds
// a course and bears away when the shore, or the edge of its patch, comes up ahead. Scenery only: nothing is saved.
//   makeSails(scene): { update(dt, time, { night, rain, fog, on }), count }
import * as THREE from 'three';
import { MAP, K, coastDist, ll } from './terrain.js';
import { tintMaterial } from './models.js';
import { onModels, toGeometry } from './assets.js';

const N = 34, STRIPE = [0x2f4f78, 0xb5452c, 0x2f6f5f, 0xd9b04c, 0x26282b], SIZE = 1.5;
export function makeSails(scene) {
  const boats = [], q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), s = new THREE.Vector3(), M = new THREE.Matrix4(); let mesh = null, out = 0, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, [x0, z1] = ll(-122.478, 37.806), [x1, z0] = ll(-122.372, 37.842);
  const wet = (x, z) => x > MAP.minX + 60 && x < MAP.maxX - 60 && z > MAP.minZ + 60 && z < MAP.maxZ - 60 && x > x0 && x < x1 && z > z0 && z < z1 && coastDist(x, z) < -70;
  onModels(() => {
    const g = toGeometry('sailboat'); if (!g || mesh) return;
    for (let t = 0; t < 4000 && boats.length < N; t++) { const x = x0 + (x1 - x0) * rnd(), z = z0 + (z1 - z0) * rnd(); if (wet(x, z)) boats.push({ x, z, a: rnd() * 6.283, v: 2.2 + 2.2 * rnd(), t: rnd() * 9, side: rnd() < 0.5 ? -1 : 1, go: 0.15 + 0.85 * rnd() }); }
    if (!boats.length) return;
    mesh = new THREE.InstancedMesh(g, tintMaterial(), boats.length); mesh.frustumCulled = false; mesh.castShadow = false; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const c = new THREE.Color(); for (let i = 0; i < boats.length; i++) mesh.setColorAt(i, c.setHex(STRIPE[i % STRIPE.length])); scene.add(mesh);
  });
  return {
    get count() { return mesh && mesh.visible ? mesh.count : 0; },
    update(dt, time, w) {
      if (!mesh) return; const want = w.on ? Math.max(0, 1 - w.night * 1.6) * (1 - w.rain) * (1 - 0.7 * w.fog) : 0; out += (want - out) * (1 - Math.exp(-dt * 0.5));
      mesh.visible = out > 0.02; if (!mesh.visible) return; let n = 0;
      for (let i = 0; i < boats.length; i++) {
        const b = boats[i], k = Math.min(1, Math.max(0, (out - (b.go - 0.15)) * 7)), fx = Math.sin(b.a), fz = Math.cos(b.a);   // they come out, and go in, one after another
        if (!wet(b.x + fx * 190, b.z + fz * 190)) b.a += b.side * dt * 0.16; else b.a += Math.sin(time * 0.05 + b.t) * dt * 0.012;
        const nx = b.x + fx * b.v * dt, nz = b.z + fz * b.v * dt; if (wet(nx, nz)) { b.x = nx; b.z = nz; } else b.a += b.side * dt * 0.3;
        if (k <= 0) continue; const z = SIZE * k * Math.max(0.8, K ** 0.3);
        e.set(Math.sin(time * 0.9 + b.t) * 0.025, b.a, 0.13 + Math.sin(time * 0.6 + b.t * 2) * 0.035); p.set(b.x, Math.sin(time * 0.8 + b.t) * 0.12 - 0.1, b.z); mesh.setMatrixAt(n++, M.compose(p, q.setFromEuler(e), s.set(z, z, z)));
      }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
