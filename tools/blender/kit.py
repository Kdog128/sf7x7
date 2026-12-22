# Modelling kit for 7x7's Blender-built models (see build.py). Blender does the geometry (booleans, bevels, curves,
# normals); this file adds the game's own needs: a colour and window code for every face, baked contact shade, and a small
# binary pack that js/assets.js reads. Units are metres, Z up; +Y faces the street (for vehicles, -Y is forward).
import bpy, bmesh, gzip, json, math, os, struct
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

PI = math.pi
MATS = {}          # name -> (colour 0..255, window code, tinted)
GLOW = (0, 0, 32, 0)

def hx(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def mat(name, colour, win=(0, 0, 0, 0), tint=False):
    MATS[name] = (hx(colour), win, tint)
    if name not in bpy.data.materials:
        m = bpy.data.materials.new(name); m.diffuse_color = [*((c / 255) ** 2.2 for c in hx(colour)), 1]
    return name
def panes(name, colour, ww, wh, style, seed=40): return mat(name, colour, (round(ww * 255), round(wh * 255), style, seed))   # a wall the game's facade shader puts windows in

def clear():
    for c in (bpy.data.objects, bpy.data.meshes, bpy.data.curves):
        for o in list(c): c.remove(o)

# ---- making things --------------------------------------------------------------------------------
def obj(verts, faces, m, uv=None, smooth=False, name='part'):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.materials.append(bpy.data.materials[m])
    L = me.uv_layers.new(name='cells')
    if uv:
        for p in me.polygons:
            for li, vi in zip(p.loop_indices, p.vertices): L.data[li].uv = uv(p.index, vi)
    me.shade_smooth() if smooth else me.shade_flat()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

def box(x0, y0, z0, x1, y1, z1, m, bevel=0):
    v = [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    o = obj(v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m); return bevelled(o, bevel) if bevel else o

# rings: lists of points, counter-clockwise from above, joined bottom to top
def loft(rings, m, cap0=False, cap1=True, smooth=False, uv=None, closed=True):
    n = len(rings[0]); v = [p for r in rings for p in r]; f = []; at = []
    for k in range(len(rings) - 1):
        for i in range(n if closed else n - 1): f.append((k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i)); at.append((k, i))
    nf = len(f)
    if cap0: f.append(tuple(reversed(range(n))))
    if cap1: f.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    def cell(p, vi):
        if p >= nf or not uv: return (0, 0)
        k, i = at[p]; r, c = divmod(vi, n); return uv(r, c + n if c < i else c)
    o = obj(v, f, m, cell if uv else None, smooth)
    if smooth:
        for p in o.data.polygons:
            if p.index >= nf: p.use_smooth = False
    return o
def prism(pts, z0, z1, m, bevel=0, **k): o = loft([[(x, y, z0) for x, y in pts], [(x, y, z1) for x, y in pts]], m, **k); return bevelled(o, bevel) if bevel else o
def circle(r, n, z=None, cx=0, cy=0, a0=0): return [(cx + r * math.cos(a0 + 2 * PI * i / n), cy + r * math.sin(a0 + 2 * PI * i / n), *(() if z is None else (z,))) for i in range(n)]
def lathe(prof, n, m, cx=0, cy=0, smooth=True, a0=0, cap1=True): return loft([circle(max(r, 1e-3), n, z, cx, cy, a0) for r, z in prof], m, smooth=smooth, cap1=cap1 and prof[-1][0] > 0.01)
# side profile [(y, z)...] pushed out from x0 to x1
def slab(prof, x0, x1, m):
    n = len(prof); a = sum(prof[i][0] * prof[(i + 1) % n][1] - prof[(i + 1) % n][0] * prof[i][1] for i in range(n)); prof = prof if a > 0 else prof[::-1]
    return obj([(x0, y, z) for y, z in prof] + [(x1, y, z) for y, z in prof], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m)
def beam(a, b, w, h, m):  # square bar from a to b, h measured across the vertical
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.cross(Vector((0, 0, 1))); s = Vector((1, 0, 0)) if s.length < 1e-4 else s.normalized(); t = s.cross(d).normalized()
    c = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; v = [e + s * i * w / 2 + t * j * h / 2 for e in (a, b) for i, j in c]
    o = obj(v, [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], m); fix(o); return o
def tube(path, r, m, n=6):
    c = bpy.data.curves.new('tube', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = max(0, n // 2 - 2); c.use_fill_caps = True; s = c.splines.new('POLY'); s.points.add(len(path) - 1)
    for p, q in zip(s.points, path): p.co = (*q, 1)
    o = bpy.data.objects.new('tube', c); bpy.context.collection.objects.link(o); c.materials.append(bpy.data.materials[m]); return real(o, smooth=True)

# ---- Blender's modifiers, applied on the spot ------------------------------------------------------
def real(o, smooth=None):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); old = o
    o = bpy.data.objects.new(old.name, me); o.matrix_world = old.matrix_world; bpy.context.collection.objects.link(o); bpy.data.objects.remove(old)
    if smooth: me.shade_smooth()
    return o
def fix(o):
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o
def bevelled(o, w, seg=1, angle=35):
    d = o.modifiers.new('b', 'BEVEL'); d.width = w; d.segments = seg; d.limit_method = 'ANGLE'; d.angle_limit = math.radians(angle); return real(o)
def cut(o, *cutters):
    for c in cutters:
        d = o.modifiers.new('c', 'BOOLEAN'); d.operation = 'DIFFERENCE'; d.solver = 'EXACT'; d.object = c; o = real(o); bpy.data.objects.remove(c)
    return o
def arch(w, spring, z0, depth, m, seg=8, y=0):  # a door-shaped solid to cut with, open along Y
    p = [(-w / 2, z0), (w / 2, z0)] + [(w / 2 * math.cos(PI * k / seg), spring + w / 2 * math.sin(PI * k / seg)) for k in range(seg + 1)]
    n = len(p); return fix(obj([(x, y - depth, z) for x, z in p] + [(x, y + depth, z) for x, z in p], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], m))
def place(o, x=0, y=0, z=0, turn=0, scale=(1, 1, 1)): o.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Diagonal((*scale, 1))); return o
def copy(o, **k): c = bpy.data.objects.new(o.name, o.data.copy()); bpy.context.collection.objects.link(c); return place(c, **k)
def join(parts, name='joined'):
    b = bmesh.new(); L = b.loops.layers.uv.new('cells'); mats = []
    me = bpy.data.meshes.new(name)
    for o in parts:
        base = {}
        for i, m in enumerate(o.data.materials):
            if m.name not in mats: mats.append(m.name)
            base[i] = mats.index(m.name)
        t = o.data.copy(); n0 = len(b.faces); b.from_mesh(t); b.faces.ensure_lookup_table()
        for f in b.faces[n0:]: f.material_index = base.get(f.material_index, 0)
        bpy.data.meshes.remove(t); bpy.data.objects.remove(o)
    b.to_mesh(me); b.free()
    for m in mats: me.materials.append(bpy.data.materials[m])
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def around(o, n, a0=0): return [o if k == 0 and a0 == 0 else copy(o, turn=a0 + 2 * PI * k / n) for k in range(n)]
# a framed pane on a wall facing +Y: centre x, sill z. Turned and moved with the result's place()
def window(x, z, w, h, frame, glass, t=0.13, out=0.09, y=0, cell=(3, 3)):
    a = [(x - w / 2 - t, z - t), (x + w / 2 + t, z - t), (x + w / 2 + t, z + h + t), (x - w / 2 - t, z + h + t)]; b = [(x - w / 2, z), (x + w / 2, z), (x + w / 2, z + h), (x - w / 2, z + h)]
    v = [(p, y, q) for p, q in a] + [(p, y + out, q) for p, q in a] + [(p, y + out, q) for p, q in b] + [(p, y + 0.01, q) for p, q in b]; f = []
    for i in range(4): j = (i + 1) % 4; f += [(4 + i, i, j, 4 + j)[::-1], (4 + i, 8 + i, 8 + j, 4 + j), (8 + i, 12 + i, 12 + j, 8 + j)]
    g = obj([(p, y + 0.012, q) for p, q in b], [(3, 2, 1, 0)], glass, lambda p, i: (cell[0] + (0 if i in (1, 2) else 1), cell[1] + (1 if i > 1 else 0)))
    return join([obj(v, [q[::-1] for q in f], frame), g], 'window')

# ---- finishing: triangles, normals, baked shade ----------------------------------------------------
def dirs(n):  # directions over the hemisphere, thicker toward the pole (cosine-weighted)
    g = PI * (3 - math.sqrt(5)); return [(math.sqrt(u) * math.cos(i * g), math.sqrt(u) * math.sin(i * g), math.sqrt(1 - u)) for i in range(n) for u in [(i + 0.5) / n]]
def finish(name, parts, shade=6.0, floor=True, split=0, sharp=40, dark=0.62, rays=72):
    """parts joined into one model. shade: how far (m) a surface can be from another and still be darkened by it;
    split: longest edge (m) before a face is divided so the shade has somewhere to live; dark: how deep the shade goes"""
    o = join(parts, name); me = o.data; b = bmesh.new(); b.from_mesh(me)
    bmesh.ops.triangulate(b, faces=b.faces)
    for _ in range(5 if split else 0):
        e = [e for e in b.edges if e.calc_length() > split]
        if not e: break
        bmesh.ops.subdivide_edges(b, edges=e, cuts=1); bmesh.ops.triangulate(b, faces=b.faces)
    bmesh.ops.dissolve_degenerate(b, dist=1e-4, edges=b.edges); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(me); b.free(); me.set_sharp_from_angle(angle=math.radians(sharp))
    V = [v.co.copy() for v in me.vertices]; T = [tuple(p.vertices) for p in me.polygons]; gv, gt = [], []
    if floor: z = min(v.z for v in V); z = max(z, 0); s = 400; gv = [Vector((-s, -s, z)), Vector((s, -s, z)), Vector((s, s, z)), Vector((-s, s, z))]; gt = [(len(V), len(V) + 1, len(V) + 2), (len(V), len(V) + 2, len(V) + 3)]
    tree = BVHTree.FromPolygons(V + gv, T + gt); D = dirs(rays); memo = {}
    def lit(p, n):
        k = (round(p.x, 2), round(p.y, 2), round(p.z, 2), round(n.x, 1), round(n.y, 1), round(n.z, 1))
        if k in memo: return memo[k]
        a = Vector((1, 0, 0)) if abs(n.x) < 0.8 else Vector((0, 1, 0)); u = n.cross(a).normalized(); w = n.cross(u); hit = 0; q = p + n * 0.03
        for x, y, z in D:
            h = tree.ray_cast(q, u * x + w * y + n * z, shade)[3]
            if h is not None: hit += (1 - h / shade) ** 0.7
        memo[k] = 1 - dark * hit / len(D); return memo[k]
    uv = me.uv_layers['cells'].data; cn = me.corner_normals; out, look, idx = [], {}, []
    for p in me.polygons:
        c, win, tint = MATS[me.materials[p.material_index].name]; fn = p.normal
        mid = (V[p.vertices[0]] + V[p.vertices[1]] + V[p.vertices[2]]) / 3
        for li, vi in zip(p.loop_indices, p.vertices):
            n = cn[li].vector; co = V[vi]; k = 1.0 if win[2] & 32 else round(lit(co + (mid - co) * 0.06, fn if n.dot(fn) < 0.7 else n) * 16) / 16; t = uv[li].uv
            col = tuple(min(255, max(0, round(x * k))) for x in c); key = (round(co.x, 3), round(co.z, 3), round(-co.y, 3), *(round(x * 126) for x in (n.x, n.z, -n.y)), *col, round(t.x * 64), round(t.y * 64), *win, 1 if tint else 0)
            if key not in look: look[key] = len(out); out.append(key)
            idx.append(look[key])
    for m in list(bpy.data.objects): 
        if m is not o: bpy.data.objects.remove(m)
    print(f'{name:14s} {len(idx) // 3:5d} triangles {len(out):5d} vertices'); return {'name': name, 'v': out, 'i': idx}

# pack: 'M7X1', length of the JSON header, header, then for each model: positions int16 x3 (in the model's own bounds),
# uv int16 x2 (1/64 cell), indices uint16, normals int8 x3, colour uint8 x3, window uint8 x4, tint uint8; each block on
# 4 bytes. The whole file is gzipped
def pack(models, path):
    blob, head = b'', {}
    for m in models:
        v = m['v']; lo = [min(p[i] for p in v) for i in range(3)]; hi = [max(p[i] for p in v) for i in range(3)]; size = [max(h - l, 1e-3) for l, h in zip(lo, hi)]; at = len(blob); assert len(v) < 65536
        def put(fmt, vals):
            nonlocal blob
            blob += struct.pack('<%d%s' % (len(vals), fmt), *vals); blob += b'\0' * (-len(blob) % 4)
        put('H', [round((p[i] - lo[i]) / size[i] * 65535) for p in v for i in range(3)]); put('h', [p[i] for p in v for i in (9, 10)]); put('H', m['i'])
        put('b', [p[i] for p in v for i in (3, 4, 5)]); put('B', [p[i] for p in v for i in (6, 7, 8)]); put('B', [p[i] for p in v for i in (11, 12, 13, 14)]); put('B', [p[15] for p in v])
        head[m['name']] = {'at': at, 'n': len(v), 'ni': len(m['i']), 'lo': [round(x, 4) for x in lo], 'size': [round(x, 4) for x in size]}
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    raw = b'M7X1' + struct.pack('<I', len(h)) + h + blob; z = gzip.compress(raw, 9, mtime=0)
    with open(path, 'wb') as f: f.write(z)
    print(f'{os.path.relpath(path)}: {len(z) / 1024:.0f} KB ({len(raw) / 1024:.0f} KB unpacked), {sum(len(m["i"]) for m in models) // 3} triangles')
