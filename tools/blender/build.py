# Builds the game's models in Blender and packs them into assets/models.bin.
#   python3 tools/blender/build.py            everything
#   python3 tools/blender/build.py coit --look out.png    one model, not packed, with a test render
# Needs Blender's Python package: pip install bpy (5.3 was used). Nothing here runs in the game or ships with it.
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, kit, landmarks, vehicles

def look(model, path, size=700):   # a quick Cycles picture of a finished model
    import math
    v, idx = model['v'], model['i']; me = bpy.data.meshes.new('look'); me.from_pydata([(p[0], -p[2], p[1]) for p in v], [], [tuple(idx[i:i + 3]) for i in range(0, len(idx), 3)]); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, p in enumerate(v): a.data[i].color = [*((c / 255) ** 2.2 for c in p[6:9]), 1]
    me.normals_split_custom_set_from_vertices([(p[3] / 126, -p[5] / 126, p[4] / 126) for p in v]); m = bpy.data.materials.new('look'); m.use_nodes = True; n = m.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name = 'Col'; m.node_tree.links.new(n.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs[0]); me.materials.append(m)
    o = bpy.data.objects.new('look', me); S = bpy.context.scene; S.collection.objects.link(o); lo = [min(p[i] for p in v) for i in range(3)]; hi = [max(p[i] for p in v) for i in range(3)]; c = kit.Vector(((lo[0] + hi[0]) / 2, -(lo[2] + hi[2]) / 2, (max(lo[1], 0) + hi[1]) / 2)); r = max(hi[i] - max(lo[i], 0 if i == 1 else -1e9) for i in range(3))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); d = kit.Vector((0.62, 1, 0.36)).normalized(); cam.location = c + d * r * 1.75; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = 50; cam.data.clip_end = 5000; S.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.4; sun.rotation_euler = (math.radians(52), 0, math.radians(195)); S.collection.objects.link(sun); W = S.world or bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.68, 0.85, 1); W.node_tree.nodes['Background'].inputs[1].default_value = 0.9
    bpy.ops.preferences.addon_enable(module='cycles'); S.render.engine = 'CYCLES'; S.cycles.samples = 16; S.cycles.use_denoising = False; S.render.resolution_x = S.render.resolution_y = size; S.view_settings.view_transform = 'Standard'; S.render.filepath = os.path.abspath(path); bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('-') and not a.endswith('.png')]; show = '--look' in sys.argv; out = []
    for f in landmarks.ALL + vehicles.ALL:
        if args and f.__name__ not in args: continue
        kit.clear(); m = f(); out.append(m)
        if show: kit.clear(); look(m, next((a for a in sys.argv if a.endswith('.png')), f'/tmp/look_{m["name"]}.png') if len(args) == 1 else f'/tmp/look_{m["name"]}.png')
    if not args: kit.pack(out, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'models.bin'))
