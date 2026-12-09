// High and Ultra graphics extras: ambient occlusion (js/post.js ao()), softer (wider PCF), larger sun shadows, an environment map
// of the sky for the building glass, the facade detail in js/buildings.js (the HQ define: wall materials, window
// frames and depth, weathering, a shade per building) and the near detail geometry (js/detail.js). Low and Medium
// never build any of it, so they look and cost what they did before.
// Used by main.js: makeHQ(...) once; set(on) from setGfx and the automatic quality steps; update(dt) every frame;
// post(p) when the post-processing chain is first built.
import * as THREE from 'three';

export function makeHQ({ renderer, scene, sky, buildings }) {
  const buildingMat = buildings.mat, radius0 = sky.sun.shadow.radius;
  let on = false, post = null, pmrem = null, envRT = null, envScene = null, envMat = null, acc = 0;
  const seen = { zen: new THREE.Color(-1, 0, 0), hor: new THREE.Color() };
  // the sky as a small gradient sphere: zenith, horizon and ground, from the live sky colours
  function buildEnv() {
    if (!envScene) {
      envMat = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false,
        uniforms: { uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() } },
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 uZen, uHor, uGnd; varying vec3 vD; void main(){ float y = vD.y; gl_FragColor = vec4(y > 0.0 ? mix(uHor, uZen, pow(y, 0.6)) : mix(uHor, uGnd, smoothstep(0.0, 0.25, -y)), 1.0); }',
      });
      envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), envMat));
      pmrem = new THREE.PMREMGenerator(renderer);
    }
    const u = envMat.uniforms; u.uZen.value.copy(sky.zen); u.uHor.value.copy(sky.hor); u.uGnd.value.copy(sky.hemi.groundColor).multiplyScalar(0.45);
    seen.zen.copy(sky.zen); seen.hor.copy(sky.hor);
    const old = envRT; envRT = pmrem.fromScene(envScene, 0, 0.1, 1000);
    if (!buildingMat.envMap) buildingMat.needsUpdate = true;
    buildingMat.envMap = envRT.texture; if (old) old.dispose();
  }
  const recompile = () => scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  return {
    get on() { return on; },
    post(p) { post = p; if (post) post.ao(on); },
    set(v) {
      if (v === on) return; on = v;
      if (post) post.ao(on);
      sky.sun.shadow.radius = on ? 3 : radius0;   // PCF with a wider filter (r183 has no separate soft PCF type)
      buildingMat.defines = on ? { HQ: '' } : {}; buildingMat.envMapIntensity = 0.55;
      if (on) buildEnv(); else { buildingMat.envMap = null; if (envRT) { envRT.dispose(); envRT = null; } }
      buildings.setDetail(on); recompile();
    },
    // rebuild the environment map when the sky has visibly changed (dawn, dusk, weather): at most once a second for a
    // gradual change, at once for a jump
    update(dt) {
      if (!on) return; acc += dt;
      const d = Math.abs(seen.zen.r - sky.zen.r) + Math.abs(seen.zen.g - sky.zen.g) + Math.abs(seen.zen.b - sky.zen.b) + Math.abs(seen.hor.r - sky.hor.r) + Math.abs(seen.hor.g - sky.hor.g) + Math.abs(seen.hor.b - sky.hor.b);
      if (d > 0.25 || (acc >= 1 && d > 0.03)) { acc = 0; buildEnv(); }   // a jump in the clock: at once
    },
  };
}
