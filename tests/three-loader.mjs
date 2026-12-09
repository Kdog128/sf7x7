// Resolve hook for tests/setup.mjs: the same mapping as the import map in index.html.
const VENDOR = new URL('../vendor/three/', import.meta.url);
export async function resolve(spec, ctx, next) {
  if (spec === 'three') return { url: new URL('three.module.min.js', VENDOR).href, shortCircuit: true };
  if (spec.startsWith('three/addons/')) return { url: new URL(spec.slice('three/addons/'.length), VENDOR).href, shortCircuit: true };
  return next(spec, ctx);
}
