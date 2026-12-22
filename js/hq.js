// How much the shaders do at each graphics level, switched in one place. High and Ultra: the frame pipeline's ambient
// occlusion, bay reflections and volume fog (js/scenefx.js, through post.quality), softer (wider PCF) sun shadows, the
// close-up detail behind the HQ define (js/facade.js, js/ground.js, js/roads.js) and the near detail geometry
// (js/detail.js). Low: the LITE define, which drops the fine noise layers and the cloud shadows. Medium is neither.
// Used by main.js: makeHQ(...) once; set(level) from setGfx and the automatic quality steps; post(p) when the
// post-processing chain is first built.
import { atmos } from './atmos.js';

// mats: the materials that read HQ or LITE
export function makeHQ({ scene, sky, buildings, mats }) {
  const radius0 = sky.sun.shadow.radius; let on = false, lite = false, post = null;
  const recompile = () => scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  return {
    get on() { return on; },
    post(p) { post = p; if (post) post.quality(on); },
    set(level) {
      const hi = level === 'high' || level === 'ultra', lo = level === 'low'; if (hi === on && lo === lite) return;
      on = hi; lite = lo; atmos.clouds = lo ? 0 : 1; if (post) post.quality(on);
      sky.sun.shadow.radius = on ? 2.2 : radius0;   // PCF with a wider filter (r183 has no separate soft PCF type)
      for (const m of mats) m.defines = on ? { HQ: '' } : lite ? { LITE: '' } : {};
      buildings.setDetail(on); recompile();
    },
  };
}
