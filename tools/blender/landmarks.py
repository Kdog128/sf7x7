# San Francisco's landmarks. Each function returns one finished model; js/landmarks.js puts them in the city.
from kit import *

HOME, OFFICE, SHOP, IND = 0, 1, 2, 3

# rectangle with stepped corners and shallow grooves down each side, counter-clockwise
def fluted(hx_, hy, notch=0.7, groove=0.28, nx=2, ny=3):
    def side(h, n):   # offsets along a side of half-length h, and how deep each sits
        w = 2 * (h - notch); s = w / (2 * n + 1); p = [(-h + notch, 0)]
        for k in range(n): a = -h + notch + s * (2 * k + 1); p += [(a, 0), (a, groove), (a + s, groove), (a + s, 0)]
        return p + [(h - notch, 0)]
    P = [(t, -hy + d) for t, d in side(hx_, nx)] + [(hx_ - notch, -hy + notch), (hx_, -hy + notch)] + [(hx_ - d, t) for t, d in side(hy, ny)][1:]
    P += [(hx_ - notch, hy - notch)] + [(-t, hy - d) for t, d in side(hx_, nx)] + [(-hx_ + notch, hy - notch)] + [(-hx_ + d, -t) for t, d in side(hy, ny)] + [(-hx_ + notch, -hy + notch)]
    return P

def ggtower():
    """Golden Gate Bridge tower, 227 m: legs that step in at each strut, fluted Art Deco faces, four portal struts over the road. X runs across the bridge."""
    red, deep, conc = mat('gate', '#b5452c'), mat('gateDeep', '#94341f'), mat('pier', '#a29e94'); parts = []
    lev = [0, 71, 121, 171, 227]; size = [(3.5, 5.7), (3.15, 5.0), (2.8, 4.3), (2.45, 3.6)]
    for s in (-1, 1):
        rings = []
        for k, (a, b) in enumerate(size):
            z1 = lev[k + 1] - (6 if k == 3 else 0); rings += [[(x + s * 16.4, y, z) for x, y in fluted(a, b)] for z in ((-10 if k == 0 else lev[k] + 2.2), z1)]
        parts.append(loft(rings, red, cap1=True))
        for a, b, z0, z1 in ((2.9, 4.2, 220, 222.2), (2.1, 3.2, 222.2, 224.6), (1.3, 2.2, 224.6, 227)): parts.append(box(s * 16.4 - a, -b, z0, s * 16.4 + a, b, z1, red, 0.25))
        parts += [box(s * 15 - 1.1, -3.4, 219, s * 15 + 1.1, 3.4, 221.4, deep)]                                     # the cable's saddle
        parts += [prism([(s * 16.4 + x, y) for x, y in circle(9, 12, a0=PI / 12)], -10, 5, conc), box(s * 16.4 - 5.2, -7.4, 5, s * 16.4 + 5.2, 7.4, 8, conc, 0.5)]
    for k, z in enumerate((70, 120, 170, 219)):
        i = min(k, 3); w = 16.4 - size[i][0] + 0.4; h = (9.5, 9, 8.5, 10)[k]; t = size[min(i + 1, 3)][1] * 0.62; z0 = z - h * 0.35 if k < 3 else z - h + 1
        parts += [box(-w, -t, z0, w, t, z0 + h, red), box(-w + 0.1, -t - 0.35, z0 + h - 1.3, w - 0.1, t + 0.35, z0 + h + 0.12, red), box(-w + 0.1, -t - 0.35, z0 - 0.12, w - 0.1, t + 0.35, z0 + 1.1, red)]
        n = 9
        for y in (-1, 1): parts += [box(-w + 2 * w * (j + 0.24) / n, min(y * t, y * (t + 0.28)), z0 + 1.1, -w + 2 * w * (j + 0.76) / n, max(y * t, y * (t + 0.28)), z0 + h - 1.3, red) for j in range(n)]
        for s in (-1, 1):   # stepped brackets under each strut
            for j, (a, d) in enumerate(((5.2, 1.6), (3.5, 3.6), (1.9, 6.4))): x0, x1 = sorted((s * w, s * (w - a))); parts.append(box(x0, -t * 0.86, z0 - d, x1, t * 0.86, z0 + 0.1, red))
    return finish('ggtower', parts, shade=16, floor=False, dark=0.55)

def bbtower():
    """Bay Bridge suspension tower, 160 m: two steel legs laced with crossed bracing."""
    st, dk, conc = mat('bay', '#b9bec1'), mat('bayDeep', '#969da1'), mat('pier', '#a29e94'); parts = []; at = lambda z: 17.2 - 1.6 * z / 160
    for s in (-1, 1):
        parts.append(loft([[(x + s * at(z), y, z) for x, y in fluted(a, b, 0.45, 0.2, 1, 1)] for z, a, b in ((-10, 2.5, 3.3), (60, 2.2, 2.9), (155, 1.8, 2.3))], st)); parts += [box(s * at(157) - 2.3, -2.9, 154, s * at(157) + 2.3, 2.9, 157, st, 0.3), box(s * at(158) - 1.2, -1.9, 157, s * at(158) + 1.2, 1.9, 160, st)]
        parts.append(box(s * 17 - 6, -8, -10, s * 17 + 6, 8, 6, conc, 1))
    lv = [24, 58, 92, 124, 151]
    for k, z in enumerate(lv):
        w = at(z) - 1.4; parts += [box(-w, -1.5, z - 1.5, w, 1.5, z + 1.5, st), box(-w + 0.1, -1.8, z + 0.9, w - 0.1, 1.8, z + 1.62, st), box(-w + 0.1, -1.8, z - 1.62, w - 0.1, 1.8, z - 0.9, st)]
        if k + 1 < len(lv):
            for s in (-1, 1): parts.append(beam((s * (at(z) - 1.2), 0.55 * s, z + 1), (-s * (at(lv[k + 1]) - 1.2), 0.55 * s, lv[k + 1] - 1), 1.5, 1.5, st))
            parts.append(box(-1.7, -1.3, (z + lv[k + 1]) / 2 - 1.7, 1.7, 1.3, (z + lv[k + 1]) / 2 + 1.7, dk, 0.4))
    return finish('bbtower', parts, shade=9, floor=False, dark=0.5)

def transamerica():
    """Transamerica Pyramid, 260 m: precast quartz faces, the two wings that carry its lifts and stairs, a louvred spire, and the truss it stands on."""
    q, wn, lv, dark = mat('quartz', '#dad6cb'), panes('quartzWin', '#d8d4c8', 0.56, 0.52, OFFICE, 91), mat('spire', '#c3c8c9'), panes('lobby', '#6f7a7e', 0.9, 0.86, SHOP | 8, 12); parts = []
    half = lambda z: 23.0 * (1 - z / 263); sq = lambda h, z: [(-h, -h, z), (h, -h, z), (h, h, z), (-h, h, z)]; z0, z1, fh = 10, 211, 201 / 48
    for a in range(4):   # each face on its own so its windows line up with it
        f = obj([(-half(z0), half(z0), z0), (half(z0), half(z0), z0), (half(z1), half(z1), z1), (-half(z1), half(z1), z1)], [(3, 2, 1, 0)], wn, lambda p, i: ((( -half(z0), half(z0), half(z1), -half(z1))[i]) / 2.5 + 20, 1 + (0 if i < 2 else 48))); parts.append(place(f, turn=a * PI / 2))
        for s in (-1, 1): parts.append(place(beam((s * half(z0), half(z0), z0), (s * half(z1), half(z1), z1), 0.9, 0.9, q), turn=a * PI / 2)) if s > 0 else None
    parts += [loft([sq(half(z0) + 0.5, z0 - 1.6), sq(half(z0) + 0.4, z0 + 0.6)], q, cap0=True), loft([sq(half(z1) + 0.4, z1), sq(half(z1) + 0.3, z1 + 1.5)], q)]
    for k in range(13): a = z1 + 1.5 + k * 3.45; parts.append(loft([sq(half(a) - 0.35, a), sq(half(a) + 0.12, a + 0.5), sq(half(a + 2.6) + 0.1, a + 2.6), sq(half(a + 3.45) - 0.35, a + 3.45)], lv, cap1=k == 12))
    parts.append(loft([sq(0.55, 256), sq(0.05, 262)], lv))
    for s in (-1, 1):   # the wings
        w = half(116) + 0.2; x0, x1 = sorted((s * w, s * (half(196) - 0.5))); prof = [(116, w), (194, w), (199, half(199) - 0.3), (116, half(116) - 1)]
        parts.append(fix(obj([(s * x, y, z) for y in (-3.7, 3.7) for z, x in prof], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], q)))
        for y in (-1.85, 0, 1.85): parts.append(box(min(s * w, s * (w + 0.18)), y - 0.18, 116, max(s * w, s * (w + 0.18)), y + 0.18, 194, q))
    h0 = 25.2; n = 5   # the base: a row of tilted struts under every side
    for a in range(4):
        for k in range(n):
            x = -h0 + 2 * h0 * (k + 0.5) / n; dx = h0 / n
            for s in (-1, 1): parts.append(place(beam((x + s * dx, h0, 0), (x, half(z0) - 0.4, z0 - 1.2), 0.95, 0.95, q), turn=a * PI / 2))
            parts.append(place(beam((x, 17, 0), (x, half(z0) - 0.8, z0 - 1.2), 0.7, 0.7, q), turn=a * PI / 2))
        parts.append(place(obj([(-16, 16, 0), (16, 16, 0), (16, 16, 9), (-16, 16, 9)], [(3, 2, 1, 0)], dark, lambda p, i: (7 if i in (1, 2) else 0, 1 if i > 1 else 0.01)), turn=a * PI / 2))
    return finish('transamerica', parts, shade=5, dark=0.42)

def salesforce():
    """Salesforce Tower, 326 m: a rounded square that draws in as it rises, finned glass, and an open crown lit from inside."""
    gl, fin, crown, lit = panes('sfGlass', '#8fa3b0', 0.88, 0.8, OFFICE, 61), mat('sfFin', '#87969f'), mat('sfCrown', '#dfe5e8'), mat('sfLight', '#7fa6c0', GLOW); parts = []; N, H = 44, 326
    def half(z): t = max(0, z / H - 0.22) / 0.78; return 25 * (1 - 0.36 * t ** 2)
    def ring(z, g=0, n=N):
        h = half(z) + g; out = []
        for i in range(n):
            a = 2 * PI * i / n + PI / 4; c, s = math.cos(a), math.sin(a); r = h / (abs(c) ** 4.6 + abs(s) ** 4.6) ** (1 / 4.6); out.append((c * r, s * r, z))
        return out
    zs = [13, 60, 100, 140, 175, 205, 232, 256, 277, 294]; parts.append(loft([ring(z) for z in zs], gl, smooth=True, cap1=False, uv=lambda r, c: (c * 92 / N, (zs[r] - 13) / 4.6 + 1)))
    for i in range(0, N, 2):   # fins, from the ground to the tip
        for z0, z1 in ((13, 140), (140, 232), (232, 294), (294, 326)):
            a, b = ring(z0, 0.3)[i], ring(z1, 0.3)[i]; parts.append(beam(a, b, 0.5, 0.5, fin if z1 < 300 else crown))
    for z in (294, 300, 306, 312, 318, 324): parts.append(loft([ring(z, 0.05), ring(z, 0.5), ring(z + 1.1, 0.5), ring(z + 1.1, 0.05)], crown, cap1=False))
    parts.append(loft([ring(296, -1.4), ring(323, -1.4)], lit, smooth=True, cap1=False)); parts.append(loft([ring(293.8, -0.2), ring(294, -0.2)], fin))
    return finish('salesforce', parts, shade=5, floor=False, dark=0.4, sharp=30)

def coit():
    """Coit Tower, 64 m: a fluted concrete column with an open arched gallery at the top, on a two-step rotunda."""
    c, dk, dr = mat('coit', '#ddd6c6'), mat('coitIn', '#8f897c'), panes('coitDoor', '#4a4640', 0.8, 0.8, SHOP | 8, 9); parts = []; n = 24
    def flute(r, z): return [(rr * math.cos(a), rr * math.sin(a), z) for k in range(n) for rr, a in ((r, 2 * PI * (k + 0.02) / n), (r, 2 * PI * (k + 0.3) / n), (r - 0.3, 2 * PI * (k + 0.44) / n), (r - 0.3, 2 * PI * (k + 0.88) / n))]
    parts.append(loft([flute(5.75, 7), flute(5.4, 50.5)], c, cap1=False)); parts.append(lathe([(5.4, 50.2), (5.95, 51.2), (5.95, 52.4), (5.5, 52.7)], 48, c, smooth=False))
    wall = loft([circle(5.55, 48, 52.6), circle(5.55, 48, 60.6), circle(4.7, 48, 60.6), circle(4.7, 48, 52.6)], c, cap1=False); b = bmesh.new(); b.from_mesh(wall.data); b.verts.ensure_lookup_table()
    for i in range(48): j = (i + 1) % 48; b.faces.new([b.verts[k] for k in (i, 144 + i, 144 + j, j)])
    b.to_mesh(wall.data); b.free(); fix(wall)
    parts.append(cut(wall, *[place(arch(2.3, 57.0, 53.4, 8, c, 6), turn=k * PI / 4 + PI / 8) for k in range(4)]))
    parts += [lathe([(3.4, 52.7), (3.4, 60.4)], 16, dk), lathe([(5.55, 60.4), (6.0, 60.9), (6.0, 61.6), (5.3, 61.8), (5.3, 63.1), (4.9, 63.4), (4.9, 62.6), (0.1, 62.6)], 48, c, smooth=False)]
    for k in range(24): a = 2 * PI * (k + 0.5) / 24; parts.append(place(box(-0.32, 5.27, 62.05, 0.32, 5.36, 62.8, dk), turn=a))
    parts += [prism(circle(12.4, 8, a0=PI / 8), -0.5, 1.0, c, 0.2), prism(circle(10.8, 8, a0=PI / 8), 1.0, 6.0, c, 0.25), prism(circle(11.2, 8, a0=PI / 8), 5.2, 6.2, c, 0.15), prism(circle(7.4, 24), 6.0, 8.2, c, 0.3)]
    for k in range(8):
        a = k * PI / 4
        if k == 2: continue
        for x in (-2.4, 0, 2.4): parts.append(place(window(x, 2.0, 0.8, 2.6, c, dr, 0.16, 0.12, 9.98), turn=a - PI / 2 + PI / 2 * 0))
    parts += [box(-3.0, 9.6, -0.5, 3.0, 11.7, 6.6, c, 0.2), window(0, 1.0, 1.9, 3.5, c, dr, 0.3, 0.2, 11.7)] + [box(-2.4 - k * 0.5, 11.6, -0.5, 2.4 + k * 0.5, 12.2 + k * 0.45, 0.85 - k * 0.27, c) for k in range(3)]
    return finish('coit', parts, shade=5, dark=0.7)

def column(r, z0, z1, m, n=8, x=0, y=0):  # shaft with a swelling, a flared leafy capital and square block, on a round base
    h = z1 - z0; o = lathe([(r * 1.35, z0), (r * 1.3, z0 + 0.4 * r), (r, z0 + 0.7 * r), (r * 0.86, z1 - 2.6 * r), (r * 0.98, z1 - 2.3 * r), (r * 1.42, z1 - 0.5 * r)], n, m, x, y, cap1=False); q = r * 1.5
    return [o, box(x - q, y - q, z1 - 0.5 * r, x + q, y + q, z1, m)]

def palace():
    """Palace of Fine Arts: an octagon of eight arches between paired columns, a ribbed dome, and the curved colonnade around it. 49 m."""
    c, lt, dm, rib, dk = mat('ochre', '#c6a27c'), mat('ochreLight', '#d3b592'), mat('dome', '#bb6040'), mat('domeRib', '#a8522f'), mat('ochreDark', '#9a7a5c'); parts = []; a8 = PI / 8
    oct_ = lambda r, z: circle(r / math.cos(a8), 8, z, a0=a8)
    drum = loft([oct_(13.2, 0), oct_(13.2, 23)], c, cap0=True); parts.append(cut(drum, loft([oct_(10.6, -1), oct_(10.6, 21.5)], dk, cap0=True), *[place(arch(7.4, 13.2, 0.01, 30, c, 10), turn=k * PI / 4) for k in range(4)]))
    for k in range(8):
        a = k * PI / 4; rim = [(r * math.cos(PI * j / 10), 13.2 + r * math.sin(PI * j / 10)) for r, js in ((4.3, range(11)), (3.7, range(10, -1, -1))) for j in js]
        parts.append(place(fix(obj([(x, 13.22 + t, z) for t in (0, 0.35) for x, z in rim], [tuple(range(22, 44))] + [(i, i + 22, (i + 1) % 22 + 22, (i + 1) % 22) for i in range(22)], lt)), turn=a))   # moulding round each arch
        b = a + a8
        for s in (-1, 1):
            for o in column(1.12, 1.6, 22.4, lt, 8, s * 1.75, 15.9): parts.append(place(o, turn=-b))
        parts += [place(box(-3.4, 13.4, -1, 3.4, 17.7, 1.6, c, 0.15), turn=-b), place(box(-3.5, 13.0, 22.4, 3.5, 17.6, 25.4, lt, 0.2), turn=-b), place(box(-3.9, 13.0, 25.4, 3.9, 18.1, 26.3, lt, 0.2), turn=-b), place(box(-1.1, 15.0, 26.3, 1.1, 16.8, 29.6, lt, 0.3), turn=-b)]
    parts += [loft([oct_(13.3, 22.6), oct_(14.3, 23.2), oct_(14.3, 25.2), oct_(15.2, 25.8), oct_(15.2, 26.6), oct_(13.4, 26.9), oct_(13.4, 32.2), oct_(14.3, 32.8), oct_(14.3, 33.6), oct_(13.0, 34.0)], lt)]
    for k in range(8): parts += [place(box(-4.2, 13.35, 27.6, 4.2, 13.75, 31.6, dk), turn=k * PI / 4)] + [place(box(-3.7 + j * 1.35, 13.7, 27.9, -2.75 + j * 1.35, 14.05, 31.0, lt, 0.12), turn=k * PI / 4) for j in range(6)]   # figures in the frieze
    prof = [(12.8 * math.cos(t * PI / 2 * 0.93), 34 + 11.6 * math.sin(t * PI / 2 * 0.93)) for t in [k / 7 for k in range(8)]]; parts.append(lathe(prof, 32, dm))
    for k in range(16): a = 2 * PI * k / 16; parts.append(tube([((r + 0.05) * math.cos(a), (r + 0.05) * math.sin(a), z) for r, z in prof], 0.24, rib, 4))
    parts.append(lathe([(2.6, 45.1), (2.6, 46.1), (1.7, 46.4), (1.5, 47.4), (0.5, 48.2), (0.1, 49.4)], 14, lt))
    P = lambda t, d: (-math.cos(t) * (30 + d), -4 + math.sin(t) * (26 + d)); T = [PI * (0.08 + 0.84 * k / 16) for k in range(17)]   # the colonnade, sweeping round the front
    for t in T:
        for d in (-1.5, 1.5):
            for o in column(0.72, 1.0, 13.85, lt, 6, *P(t, d)): parts.append(o)
        x, y = P(t, 0); parts.append(place(box(-1.3, -2.7, -1, 1.3, 2.7, 1.0, c), x, y, turn=PI / 2 - t))
    fine = [PI * (0.065 + 0.87 * k / 32) for k in range(33)]
    for d0, d1, z0, z1, m in ((-2.5, 2.5, 13.8, 15.4, lt), (-2.9, 2.9, 15.35, 16.1, lt)): parts.append(fix(loft([[(*P(t, d0), z0), (*P(t, d1), z0), (*P(t, d1), z1), (*P(t, d0), z1)] for t in fine], m, cap0=True)))
    for k in range(1, 16, 3): x, y = P((T[k] + T[k + 1]) / 2, 0); parts += [place(box(-2.0, -2.2, 16.1, 2.0, 2.2, 19.4, c, 0.3), x, y, turn=PI / 2 - (T[k] + T[k + 1]) / 2), place(box(-2.3, -2.5, 19.4, 2.3, 2.5, 20.0, lt, 0.2), x, y, turn=PI / 2 - (T[k] + T[k + 1]) / 2)]
    return finish('palace', parts, shade=6, dark=0.6, rays=56, sharp=62)

def paintedlady():
    """One of Alamo Square's Painted Ladies: a steep shingled gable, slanted bay, turned porch posts, and trim picked out in cream. Body colour comes from the game."""
    body, trim, acc, roof, stone, dr = mat('body', '#ffffff', tint=True), mat('trim', '#efe8d8'), mat('accent', '#7d3f38'), mat('ladyRoof', '#5a534d'), mat('steps', '#a79c8c'), mat('door', '#4b3327'); W = 3.65; D = 12; E = 9.2
    gl = panes('ladyPane', '#33383c', 1, 1, HOME, 77); side = panes('ladySide', '#ffffff', 0.34, 0.5, HOME, 77); MATS['ladySide'] = ((255, 255, 255), (87, 128, 0, 77), True); P = []; cell = [0]
    def win(x, z, w, h, y=0, turn=0, at=(0, 0)): cell[0] += 1; return place(window(x, z, w, h, trim, gl, 0.13, 0.1, y, (cell[0] * 2 + 3, 3 + cell[0] % 3)), *at, turn=turn)
    P += [box(-W, -D, -16, W, 0, 0, stone), obj([(-W, 0, 0), (W, 0, 0), (W, 0, E), (-W, 0, E)], [(3, 2, 1, 0)], body), obj([(-W, -D, 0), (W, -D, 0), (W, -D, E), (-W, -D, E)], [(0, 1, 2, 3)], side, lambda p, i: (3 if i in (1, 2) else 0, 1 + (3 if i > 1 else 0)))]
    for s in (-1, 1): P.append(obj([(s * W, -D, 0), (s * W, 0, 0), (s * W, 0, E), (s * W, -D, E)], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], side, lambda p, i: (4 if i in (1, 2) else 0, 1 + (3 if i > 1 else 0))))
    ph = 4.5   # roof: gable to the street, with deep eaves
    for s in (-1, 1): P.append(fix(obj([(s * (W + 0.45), 0.55, E - 0.45), (0, 0.55, E + ph), (0, -D, E + ph), (s * (W + 0.45), -D, E - 0.45), (s * (W + 0.45), 0.55, E - 0.7), (0, 0.55, E + ph - 0.25), (0, -D, E + ph - 0.25), (s * (W + 0.45), -D, E - 0.7)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (2, 6, 7, 3), (3, 7, 4, 0)], roof)))
    P += [obj([(-W, 0.02, E), (W, 0.02, E), (0, 0.02, E + ph * 0.98)], [(2, 1, 0)], body), obj([(-W, -D, E), (W, -D, E), (0, -D, E + ph * 0.98)], [(0, 1, 2)], body)]
    for s in (-1, 1): P.append(beam((s * (W + 0.42), 0.5, E - 0.62), (0, 0.5, E + ph - 0.12), 0.16, 0.42, trim))                                                      # bargeboards
    for k in range(6): z = E + 0.55 + k * 0.42; w = W * (1 - (z - E) / ph) - 0.25; P.append(box(-w, 0.02, z, w, 0.1, z + 0.06, trim)) if w > 1.15 and k < 3 else None      # shingle courses
    P.append(box(-0.13, 0.3, E + ph - 0.45, 0.13, 0.72, E + ph + 0.55, trim))   # finial
    P += [win(0, E + 1.0, 0.85, 1.35, 0.06), prism([(-1.0, 0.02), (1.0, 0.02), (1.0, 0.36), (-1.0, 0.36)], E + 0.62, E + 0.86, trim)]
    for k in range(7): a = PI * (k + 0.5) / 7; P.append(beam((0.18 * math.cos(a), 0.09, E + 2.75 + 0.18 * math.sin(a)), (0.72 * math.cos(a), 0.09, E + 2.75 + 0.72 * math.sin(a)), 0.09, 0.1, acc))   # sunburst
    P += [box(-W - 0.12, -0.05, E - 0.5, W + 0.12, 0.42, E - 0.05, trim), box(-W - 0.05, 0, E - 0.85, W + 0.05, 0.16, E - 0.5, acc)] + [box(-W + 0.14 + k * 0.49, 0.1, E - 0.82, -W + 0.32 + k * 0.49, 0.36, E - 0.5, trim) for k in range(15)]   # cornice, frieze, brackets
    P += [box(s * W - 0.16 * (s > 0), -0.02, 0, s * W + 0.16 * (s < 0), 0.09, E - 0.5, trim) for s in (-1, 1)]
    bx, bw = -1.45, 1.55; plan = [(bx - bw - 0.0, 0), (bx - 0.95, 1.15), (bx + 0.95, 1.15), (bx + bw, 0)]   # the bay
    P += [loft([[(x, y, z) for x, y in plan][::-1] for z in (-9, 8.1)], body, closed=False, cap1=False)]
    for z0, z1, g in ((3.95, 4.35, 0.12), (0.35, 0.6, 0.1), (7.55, 7.75, 0.1), (8.0, 8.35, 0.28)): q = [(bx - bw - g, 0), (bx - 0.95 - g * 0.6, 1.15 + g), (bx + 0.95 + g * 0.6, 1.15 + g), (bx + bw + g, 0)]; P.append(loft([[(x, y, z) for x, y in q[::-1]] for z in (z0, z1)], trim, cap0=True))
    P.append(loft([[(x, y, 8.35) for x, y in [(bx - bw - 0.2, 0), (bx - 1.05, 1.35), (bx + 1.05, 1.35), (bx + bw + 0.2, 0)][::-1]], [(x, 0.02 + y, 8.7) for x, y in [(bx - bw + 0.3, 0), (bx - 0.8, 0.5), (bx + 0.8, 0.5), (bx + bw - 0.3, 0)][::-1]]], roof))
    t = math.atan2(1.15, bw - 0.95)
    for z in (1.05, 4.75):
        P += [win(bx, z, 1.15, 2.35, 1.15)] + [win(0, z, 0.72, 2.35, 0, turn=-s * t, at=(bx + s * (0.95 + bw) / 2, 0.575)) for s in (-1, 1)]
        P += [box(bx - 0.62, 1.15, z - 0.62, bx + 0.62, 1.24, z - 0.2, acc)]
    px = 1.95   # porch and stairs, on the right
    P += [box(px - 1.45, 0, -9, px + 1.5, 1.7, 0.0, stone), box(px - 1.5, 0, 3.0, px + 1.55, 1.75, 3.35, trim, 0.05), box(px - 1.42, 0, 3.35, px + 1.47, 1.6, 3.6, roof), box(px - 0.62, 0.0, 0, px + 0.62, 0.07, 2.6, dr), box(px - 0.8, 0.0, 0, px - 0.62, 0.13, 2.75, trim), box(px + 0.62, 0.0, 0, px + 0.8, 0.13, 2.75, trim), box(px - 0.8, 0, 2.6, px + 0.8, 0.13, 2.8, trim)]
    for x in (px - 1.3, px + 1.35): P += [lathe([(0.12, 0), (0.12, 0.8), (0.07, 0.95), (0.1, 1.6), (0.07, 2.5), (0.13, 2.7), (0.13, 3.0)], 8, trim, x, 1.52)]
    P += [box(px - 0.95, 1.7 + k * 0.3, -9, px + 1.0, 2.0 + k * 0.3, -0.2 * (k + 1), stone) for k in range(6)] + [beam((x, 1.55, 0.85), (x, 3.45, -0.35), 0.1, 0.12, trim) for x in (px - 1.02, px + 1.07)] + [box(x - 0.05, 1.5 + k * 0.48, -1.2, x + 0.05, 1.6 + k * 0.48, 0.82 - k * 0.3, trim) for x in (px - 1.02, px + 1.07) for k in range(5)]
    P += [win(px - 0.46, 4.75, 0.72, 2.3), win(px + 0.52, 4.75, 0.72, 2.3), box(px - 1.15, 0, 7.25, px + 1.2, 0.3, 7.5, trim), box(px - 1.0, 0.0, 4.05, px + 1.05, 0.12, 4.5, acc)]
    P += [box(1.6, -7.2, E + 1.5, 2.3, -6.3, E + 4.6, acc)]                                                                                                          # chimney
    return finish('paintedlady', P, shade=2.4, split=4.5, dark=0.75, rays=56)

def ferry():
    """Ferry Building, 1898: a long arcaded hall with a glazed nave, and the 75 m clock tower. 112 m along the Embarcadero."""
    st, lt, rf, dk, gl, up, sky, face, hand, cop = mat('stone', '#cbc3b1'), mat('stoneLight', '#dcd5c5'), mat('ferryRoof', '#6b6f6c'), mat('stoneDark', '#8d8678'), panes('ferryShop', '#46505a', 0.9, 0.94, SHOP | 8, 23), panes('ferryUp', '#cbc3b1', 0.44, 0.6, OFFICE, 23), panes('ferrySky', '#8fa0a6', 0.86, 0.86, SHOP, 23), mat('dial', '#fbf3dc', GLOW), mat('hand', '#2b2a28'), mat('copper', '#7fa394'); P = []
    n, x0, bw = 19, -55, 110 / 19; bay = cut(box(-bw / 2, -0.9, 0, bw / 2, 0, 9.6, st), arch(4.0, 5.6, -0.5, 3, st, 6)); arched = join([bay, box(-bw / 2, 0, 9.0, bw / 2, 0.35, 9.6, lt), box(-0.35 - bw / 2, 0, 0, 0.35 - bw / 2, 0.4, 9.0, lt), box(-0.5 - bw / 2, 0, 0, 0.5 - bw / 2, 0.55, 1.1, lt), box(-0.5 - bw / 2, 0, 8.3, 0.5 - bw / 2, 0.55, 9.0, lt)] + [window(x, 10.7, 1.25, 2.9, lt, gl, 0.18, 0.14, 0, (5, 2)) for x in (-1.45, 1.45)] + [box(-bw / 2, -0.9, 9.6, bw / 2, 0, 14.4, st), box(-0.3 - bw / 2, 0, 9.6, 0.3 - bw / 2, 0.25, 14.2, lt)])
    for k in range(n):
        x = x0 + bw * (k + 0.5)
        for s in (0, PI): P.append(copy(arched, x=x, y=9.5 if not s else -9.5, turn=s))
    bpy.data.objects.remove(arched)
    for s in (1, -1): P += [obj([(-55, s * 8.6, 0), (55, s * 8.6, 0), (55, s * 8.6, 8.6), (-55, s * 8.6, 8.6)], [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], gl, lambda p, i: (38 if i in (1, 2) else 0, 1.2 if i > 1 else 0.02)), box(-55.7, s * 9.4 - 0.9, 14.2, 55.7, s * 9.4 + 0.9, 15.0, lt, 0.2), box(-55.3, s * 9.3 - 0.35, 15.0, 55.3, s * 9.3 + 0.35, 16.0, st)]
    for s in (-1, 1): P += [box(min(s * 54.2, s * 55), -9.5, -2, max(s * 54.2, s * 55), 9.5, 15, st)] + [place(window(y, 3, 2.6, 5.4, lt, gl, 0.25, 0.2, 55, (9, 4)), turn=-s * PI / 2) for y in (-5.5, 0, 5.5)]
    P += [box(-54.9, -9.4, -4, 54.9, 9.4, 0.02, st), box(-55, -9.2, 14.6, 55, 9.2, 15.05, rf)]
    for s in (1, -1): P += [obj([(-52, s * 7.4, 15), (52, s * 7.4, 15), (52, s * 3.0, 18.4), (-52, s * 3.0, 18.4)], [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], rf), obj([(-52, s * 3.0, 18.4), (52, s * 3.0, 18.4), (52, s * 3.0, 20.0), (-52, s * 3.0, 20.0)], [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], sky, lambda p, i: (52 if i in (1, 2) else 0, 1 + (1 if i > 1 else 0))), obj([(-52, s * 3.4, 19.9), (52, s * 3.4, 19.9), (52, 0, 22.0), (-52, 0, 22.0)], [(3, 2, 1, 0) if s > 0 else (0, 1, 2, 3)], rf)]
    P += [fix(obj([(s * 52, -7.4, 15), (s * 52, 7.4, 15), (s * 52, 3, 18.4), (s * 52, 3, 20), (s * 52, 0, 22), (s * 52, -3, 20), (s * 52, -3, 18.4)], [tuple(range(7)) if s > 0 else tuple(range(6, -1, -1))], st)) for s in (-1, 1)]
    mid = cut(box(-10.5, 7.5, -2, 10.5, 11.0, 17.2, st), *[place(arch(4.4, 7.4, 0.02, 9, st, 10), x=x, y=12) for x in (-6.3, 0, 6.3)]); P += [mid, box(-11.0, 7.4, 16.4, 11.0, 11.6, 17.4, lt, 0.2), box(-10.8, 10.9, 12.0, 10.8, 11.35, 12.7, lt)] + [o for x in (-9.5, -3.15, 3.15, 9.5) for o in (box(x - 0.55, 11, -1, x + 0.55, 11.5, 12, lt),)]   # entrance
    ty = 2.2; T = lambda *a: P.extend(place(o, y=ty) for o in a)   # the tower
    sq = lambda h, z: [(-h, -h, z), (h, -h, z), (h, h, z), (-h, h, z)]
    T(loft([sq(5.0, 14), sq(4.9, 43)], up, cap1=False, uv=lambda r, c: (c * 3, 1 + r * 6)))
    for a in range(4):
        for x in (-4.55, -1.6, 1.6, 4.55): T(place(box(x - 0.42, 4.85, 15, x + 0.42, 5.3, 42.4, lt), turn=a * PI / 2))
        T(place(box(-4.9, 4.9, 41.0, 4.9, 5.24, 42.3, lt), turn=a * PI / 2))
        dial = lathe([(3.15, 0), (3.15, 0.5), (2.8, 0.55)], 28, lt, smooth=False, cap1=False); disc = lathe([(2.82, 0.42), (2.8, 0.44)], 28, face, smooth=False); marks = [place(box(-0.09, 2.15, 0.44, 0.09, 2.62, 0.52, hand), turn=k * PI / 6) for k in range(12)]; hands = [place(box(-0.13, -0.3, 0.46, 0.13, 2.1, 0.56, hand), turn=-PI / 3), place(box(-0.16, -0.3, 0.46, 0.16, 1.5, 0.56, hand), turn=PI / 3 * 1.17)]
        c = join([dial, disc, *marks, *hands]); c.data.transform(Matrix.Rotation(-PI / 2, 4, 'X')); T(place(place(c, y=4.62, z=49.2), turn=a * PI / 2))
    T(box(-5.9, -5.9, 43, 5.9, 5.9, 44.2, lt, 0.25), loft([sq(4.6, 44.2), sq(4.5, 54)], st), box(-5.3, -5.3, 54, 5.3, 5.3, 55, lt, 0.25))
    for h, z0, z1, k in ((3.7, 55, 60.4, 4), (2.7, 61.2, 65.2, 3)):
        T(loft([sq(h * 0.62, z0), sq(h * 0.62, z1)], dk), box(-h - 0.4, -h - 0.4, z1, h + 0.4, h + 0.4, z1 + 0.8, lt, 0.15))
        for a in range(4):
            for j in range(k): x = -h + 0.35 + (2 * h - 0.7) * j / k; T(*[place(o, turn=a * PI / 2) for o in (lathe([(0.34, z0), (0.3, z1)], 8, lt, x, h - 0.35, cap1=False),)])
    T(lathe([(2.0, 66), (2.0, 67.6), (2.25, 67.8), (2.1, 68.4), (1.5, 69.6), (0.5, 70.5), (0.18, 71.2)], 16, cop), tube([(0, 0, 71), (0, 0, 78)], 0.09, dk, 4))
    return finish('ferry', P, shade=5, split=0, dark=0.7, rays=48, sharp=50)

def sutro():
    """Sutro Tower, 298 m: three legs drawn in at the waist, tied by trusses, with the antenna masts above, in aviation orange and white."""
    OR, WH, dk = mat('avOrange', '#c8482c'), mat('avWhite', '#e6e2d8'), mat('mast', '#8a8f92'); P = []; prof = [(0, 27), (38, 23.5), (76, 19.5), (112, 16), (146, 13.6), (178, 12.6), (206, 13.6), (232, 15.4)]
    leg = lambda k, r, z: (r * math.sin(k * 2 * PI / 3), r * math.cos(k * 2 * PI / 3), z); rad = lambda z: next(r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(prof, prof[1:]) if z0 <= z <= z1); band = lambda z: OR if int(z // 33.2) % 2 == 0 else WH
    cuts = sorted({z for z, _ in prof} | {33.2 * k for k in range(1, 7)})
    for k in range(3):
        for z0, z1 in zip(cuts, cuts[1:]): P.append(loft([[(p[0] + dx, p[1] + dy, z) for dx, dy in circle(3.3 - 0.9 * z / 232, 6, a0=k * 2 * PI / 3)] for z in (z0, z1) for p in (leg(k, rad(z), z),)], band((z0 + z1) / 2), cap1=z1 == 232))
        for r, z0, z1, m in ((1.5, 232, 252, WH), (1.0, 252, 274, OR), (0.55, 274, 298, WH)): x, y, _ = leg(k, 15.4, 0); P.append(lathe([(r, z0), (r, z1)], 6, m, x, y, smooth=False))
        P.append(prism([(leg(k, 27, 0)[0] + dx, leg(k, 27, 0)[1] + dy) for dx, dy in circle(5.5, 8)], -30, 1.5, mat('pier', '#a29e94')))
    for z in (38, 76, 112, 146, 178, 206, 230):
        d = 7 if z < 200 else 5
        for k in range(3):
            a, b = Vector(leg(k, rad(z), z)), Vector(leg(k + 1, rad(z), z)); m = band(z - 1); lo = Vector((0, 0, -d)); P += [beam(a, b, 1.5, 1.5, m), beam(a + lo, b + lo, 1.3, 1.3, m)]; q = 4
            for j in range(q): u, v = a.lerp(b, j / q), a.lerp(b, (j + 1) / q); P.append(beam(u + (lo if j % 2 else Vector()), v + (Vector() if j % 2 else lo), 0.7, 0.7, m))
    for (z0, z1) in ((0, 38), (38, 76), (76, 112), (112, 146), (146, 178), (178, 206)):   # crossed stays between the trusses
        for k in range(3): a, b, c, d = leg(k, rad(z0), z0 + 1), leg(k + 1, rad(z1), z1 - 7), leg(k + 1, rad(z0), z0 + 1), leg(k, rad(z1), z1 - 7); P += [beam(a, b, 0.32, 0.32, dk), beam(c, d, 0.32, 0.32, dk)]
    return finish('sutro', P, shade=7, split=0, dark=0.45, sharp=28)

ALL = [ggtower, bbtower, transamerica, salesforce, coit, palace, paintedlady, ferry, sutro]
