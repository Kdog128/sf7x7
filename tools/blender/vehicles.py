# Things that move. -Y is forward. Parts in a tinted material take the paint colour the game gives each one.
from kit import *

def paint(): return mat('paint', '#ffffff', tint=True)
def ring(w, z0, z1, y, crown=0.03):   # half-width, underside, top of a body section at y: counter-clockwise seen from the front
    h = z1 - z0; p = [(0.84 * w, z0), (w, z0 + 0.22 * h), (w, z0 + 0.62 * h), (0.9 * w, z1), (0.45 * w, z1 + crown)]; return [(x, y, z) for x, z in p] + [(-x, y, z) for x, z in reversed(p)]
def rrect(w, y0, y1, r, z, n=2):
    out = []
    for cx, cy, a in ((w - r, y1 - r, 0), (-w + r, y1 - r, PI / 2), (-w + r, y0 + r, PI), (w - r, y0 + r, 3 * PI / 2)): out += [(cx + r * math.cos(a + PI / 2 * k / n), cy + r * math.sin(a + PI / 2 * k / n), z) for k in range(n + 1)]
    return out
def wheels(x, r, ys, w=0.2):
    P = []; ty, hub, well = mat('tyre', '#1a1a1a'), mat('hub', '#a9adb0'), mat('well', '#101112')
    for y in ys:
        for s in (-1, 1):
            t = lathe([(r * 0.62, 0.0), (r, 0.03), (r, w)], 9, ty, cap1=False); h = lathe([(r * 0.62, 0.01), (0.02, -0.03)], 9, hub, cap1=True); a = obj([(0, 0, 0.1)] + [((r + 0.07) * math.cos(PI * k / 6), (r + 0.07) * math.sin(PI * k / 6), 0.1) for k in range(7)], [(0, k + 2, k + 1) for k in range(6)], well)
            for o in (t, h): o.data.transform(Matrix.Rotation(-s * PI / 2, 4, 'Y')); P.append(fix(place(o, s * x, y, r)))
            a.data.transform(Matrix(((0, 0, s, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))); P.append(place(a, s * (x - 0.09), y, r))   # the dark wheel arch
            for f in a.data.polygons:
                if f.normal.x * s < 0: a.data.flip_normals(); break
    return P
def lights(w, yf, zf, yr, zr, hw=0.2): h, t = mat('headlight', '#fff6dc'), mat('taillight', '#c8281f'); return [o for s in (-1, 1) for o in (box(s * w - hw, yf - 0.02, zf - 0.06, s * w + hw, yf + 0.16, zf + 0.06, h), box(s * w - hw, yr - 0.16, zr - 0.06, s * w + hw, yr + 0.07, zr + 0.06, t))]

def car(name, body, cabin, wheel, lamp, roofz, extra=()):
    p, g, d = paint(), mat('glass', '#1c242a'), mat('trimDark', '#26282b'); P = []
    b = loft([ring(w, z0, z1, y) for y, w, z0, z1 in body], p, cap0=True, smooth=True); P.append(fix(b))
    P.append(fix(loft([rrect(w, y0, y1, 0.16, z) for w, y0, y1, z in cabin], g, cap1=False, smooth=True)))
    w, y0, y1, z = cabin[-1]; P.append(fix(loft([rrect(w + 0.012, y0 - 0.03, y1 + 0.03, 0.18, z - 0.03), rrect(w, y0 + 0.02, y1 - 0.02, 0.17, roofz - 0.02), rrect(w * 0.7, y0 + 0.25, y1 - 0.25, 0.12, roofz + 0.015)], p, smooth=True)))
    a, c = cabin[0], cabin[-1]
    for s in (-1, 1):
        for q in (0.36, 0.7): ya, yb = a[1] + (a[2] - a[1]) * q, c[1] + (c[2] - c[1]) * q; P.append(beam((s * (a[0] - 0.01), ya, a[3]), (s * (c[0] - 0.005), yb, c[3]), 0.05, 0.07, p))   # door pillars
    f, bk = body[0], body[-1]; P += [box(-f[1] * 0.8, f[0] - 0.03, f[2] + 0.02, f[1] * 0.8, f[0] + 0.1, f[2] + 0.13, d), box(-bk[1] * 0.8, bk[0] - 0.1, bk[2] + 0.02, bk[1] * 0.8, bk[0] + 0.03, bk[2] + 0.13, d)]
    return finish(name, P + wheels(*wheel) + lights(*lamp) + list(extra), shade=1.1, dark=0.75, sharp=48, rays=48)

SEDAN = [(-2.24, 0.62, 0.40, 0.60), (-2.1, 0.80, 0.30, 0.70), (-1.6, 0.88, 0.26, 0.80), (-0.95, 0.90, 0.25, 0.90), (0.2, 0.90, 0.25, 0.94), (1.5, 0.89, 0.26, 0.96), (2.08, 0.82, 0.32, 0.94), (2.24, 0.68, 0.42, 0.86)]
def sedan(): return car('sedan', SEDAN, [(0.80, -1.12, 1.78, 0.88), (0.72, -0.68, 1.42, 1.16), (0.64, -0.3, 1.02, 1.38)], (0.90, 0.33, (-1.38, 1.38)), (0.56, -2.18, 0.62, 2.2, 0.82), 1.43)
SUV = [(-2.32, 0.70, 0.46, 0.78), (-2.18, 0.86, 0.36, 0.90), (-1.6, 0.94, 0.32, 1.0), (-1.0, 0.95, 0.32, 1.06), (0.4, 0.95, 0.32, 1.08), (1.8, 0.95, 0.33, 1.1), (2.2, 0.90, 0.38, 1.08), (2.32, 0.80, 0.48, 1.0)]
SUVTOP = [(0.86, -1.18, 2.2, 1.02), (0.80, -0.78, 2.06, 1.34), (0.74, -0.42, 1.86, 1.6)]
def suv(): return car('suv', SUV, SUVTOP, (0.95, 0.38, (-1.45, 1.45)), (0.6, -2.26, 0.8, 2.31, 0.86), 1.67)
def robotaxi():
    d, c = mat('trimDark', '#26282b'), mat('chrome', '#c2c6c9'); E = [box(-0.42, -0.35, 1.66, 0.42, 0.55, 1.74, d, 0.03), lathe([(0.25, 1.74), (0.24, 1.94), (0.2, 2.02), (0.02, 2.04)], 14, d, 0, 0.05), lathe([(0.255, 1.8), (0.255, 1.84)], 14, c, 0, 0.05, cap1=False)] + [lathe([(0.09, 0.86), (0.09, 1.04), (0.02, 1.07)], 8, d, s * 0.93, y) for s in (-1, 1) for y in (-2.0, 2.05)]
    return car('robotaxi', SUV, SUVTOP, (0.95, 0.38, (-1.45, 1.45)), (0.6, -2.26, 0.8, 2.31, 0.86), 1.67, E)
def pickup():
    d = mat('trimDark', '#26282b'); B = [(-2.72, 0.74, 0.52, 0.82), (-2.58, 0.92, 0.42, 0.98), (-1.9, 0.97, 0.38, 1.06), (-1.15, 0.97, 0.38, 1.1), (0.5, 0.97, 0.38, 1.12), (2.45, 0.97, 0.4, 1.12), (2.7, 0.92, 0.5, 1.1)]
    return car('pickup', B, [(0.87, -1.35, 0.72, 1.06), (0.81, -0.95, 0.66, 1.4), (0.75, -0.6, 0.6, 1.68)], (0.97, 0.41, (-1.8, 1.65)), (0.68, -2.64, 0.86, 2.7, 0.92), 1.76, [box(-0.8, 0.82, 1.0, 0.8, 2.58, 1.165, d)])

def cablecar():
    """A Powell Street cable car: open front with benches facing out, closed saloon behind, clerestory roof with its own windows, gold lettering boards. 2.3 x 3.2 x 8.4 m."""
    p, cream, wood, dkw, brass, gl, d, head, gold, blue = paint(), mat('ccCream', '#ead9b0'), mat('ccWood', '#8a5a36'), mat('ccDark', '#5b3823'), mat('ccBrass', '#c39a45'), mat('ccGlass', '#39434a'), mat('trimDark', '#26282b'), mat('headlight', '#fff6dc'), mat('ccGold', '#d9b04c'), mat('ccBlue', '#2f4f78'); W, L = 1.12, 4.2; P = []
    P += [box(-W + 0.12, -L + 0.35, 0.28, W - 0.12, L - 0.35, 0.5, d), box(-W, -L, 0.5, W, L, 0.66, dkw), box(-W + 0.28, -2.7, 0.12, W - 0.28, -1.5, 0.3, d), box(-W + 0.28, 1.5, 0.12, W - 0.28, 2.7, 0.3, d)]
    s0, s1 = -0.2, 3.1   # the saloon
    P += [box(-W, s0, 0.66, W, s1, 1.42, p), box(-W - 0.02, s0 + 0.08, 1.1, W + 0.02, s1 - 0.08, 1.3, cream), box(-W - 0.03, s0 + 0.5, 1.13, W + 0.03, s1 - 0.5, 1.27, gold), box(-W + 0.06, s0 + 0.06, 1.42, W - 0.06, s1 - 0.06, 2.34, gl), box(-W, s0, 2.3, W, s1, 2.5, cream)]
    for s in (-1, 1): P += [box(s * W - 0.05, s0 + (s1 - s0) * k / 5 - 0.055 + (0.055 if k == 0 else -0.055 if k == 5 else 0), 1.42, s * W + 0.012 * s + 0.045, s0 + (s1 - s0) * k / 5 + 0.055 + (0.055 if k == 0 else -0.055 if k == 5 else 0), 2.32, cream) for k in range(6)]
    for y in (s0, s1): P += [box(-0.42, y - 0.03, 0.68, 0.42, y + 0.03, 2.25, dkw), box(-0.3, y - 0.045, 1.45, 0.3, y + 0.045, 2.1, gl)]
    for s in (-1, 1):   # outward benches in the open part, their backs, the posts and running boards
        P += [box(min(s * 0.38, s * 0.92), -3.55, 0.98, max(s * 0.38, s * 0.92), s0 - 0.1, 1.05, wood), box(min(s * 0.3, s * 0.38), -3.55, 0.98, max(s * 0.3, s * 0.38), s0 - 0.1, 1.62, wood), box(min(s * 0.34, s * 0.8), -3.5, 0.66, max(s * 0.34, s * 0.8), s0 - 0.12, 0.98, p), box(min(s * W, s * (W + 0.26)), -3.6, 0.34, max(s * W, s * (W + 0.26)), 3.2, 0.41, wood)]
        for y in (-3.95, -3.05, -2.1, -1.15, 3.95): P.append(tube([(s * (W - 0.06), y, 0.64), (s * (W - 0.06), y, 2.5)], 0.032, brass, 4))
        P.append(tube([(s * (W - 0.06), -3.95, 1.45), (s * (W - 0.06), -1.15, 1.45)], 0.022, brass, 4))
    P += [box(-W + 0.05, -L, 0.66, W - 0.05, -L + 0.1, 1.45, p), box(-W + 0.05, L - 0.1, 0.66, W - 0.05, L, 1.45, p), box(-0.7, -L - 0.012, 1.02, 0.7, -L + 0.02, 1.3, cream), box(-0.7, L - 0.02, 1.02, 0.7, L + 0.012, 1.3, cream), box(-0.55, -L - 0.02, 1.08, 0.55, -L, 1.24, blue), box(-0.55, L, 1.08, 0.55, L + 0.02, 1.24, blue)]
    for y, s in ((-L, -1), (L, 1)): c = lathe([(0.17, 0), (0.19, 0.12), (0.15, 0.14)], 12, brass, cap1=False); g = lathe([(0.15, 0.11), (0.05, 0.13)], 12, head); q = join([c, g]); q.data.transform(Matrix.Rotation(-s * PI / 2, 4, 'X')); P.append(place(q, 0, y, 1.62))
    sec = lambda y, k=1, dz=0: [(x * k, y, z + dz) for x, z in ((-W - 0.1, 2.5), (W + 0.1, 2.5), (W + 0.06, 2.6), (0.6, 2.74), (-0.6, 2.74), (-W - 0.06, 2.6))]
    P += [fix(loft([sec(-L - 0.16, 0.92, -0.04), sec(-L + 0.2), sec(L - 0.2), sec(L + 0.16, 0.92, -0.04)], cream, cap0=True)), box(-0.56, -L + 0.75, 2.7, 0.56, L - 0.75, 2.98, gl), box(-0.62, -L + 0.62, 2.96, 0.62, L - 0.62, 3.06, cream, 0.03)] + [box(-0.585, y - 0.05, 2.72, 0.585, y + 0.05, 2.97, cream) for y in [-L + 0.8 + k * (2 * L - 1.6) / 8 for k in range(9)]]
    P += [tube([(0, -2.6, 0.7), (0.05, -2.35, 1.75)], 0.03, d, 4), box(-0.12, -0.32, 2.56, 0.12, -0.24, 2.72, brass)]   # the grip lever and the bell
    return finish('cablecar', P, shade=1.6, dark=0.72, rays=48, sharp=50)

def sailboat():
    """An 11 m sloop heeling a little, mainsail and jib drawing."""
    h, dk, sl, m, st = mat('hull', '#f3f1ea'), mat('deck', '#b98f5f'), mat('sail', '#f7f5ee'), mat('spar', '#c9ccce'), mat('stripe', '#ffffff', tint=True); P = []
    S = [(-5.6, 0.05, 0.75, 1.15), (-4.2, 0.75, 0.1, 1.05), (-2.0, 1.45, -0.3, 0.95), (0.6, 1.7, -0.4, 0.9), (3.2, 1.45, -0.25, 0.95), (5.0, 1.1, 0.1, 1.0)]
    R = [[(0.25 * w, y, z0), (0.85 * w, y, z0 + (z1 - z0) * 0.45), (w, y, z1), (-w, y, z1), (-0.85 * w, y, z0 + (z1 - z0) * 0.45), (-0.25 * w, y, z0)] for y, w, z0, z1 in S]; P.append(fix(loft(R, h, cap0=True, smooth=True)))
    P += [fix(loft([[(s * (w + 0.015), y, z1 - 0.32), (s * (w + 0.02), y, z1 - 0.1)] for y, w, z0, z1 in S], st, closed=False, cap1=False)) for s in (-1, 1)] + [box(-0.75, -1.8, 0.9, 0.75, 1.6, 1.42, h, 0.15), box(-0.9, 1.9, 0.72, 0.9, 4.4, 1.02, dk)]
    P += [tube([(0, -1.0, 0.9), (0, -0.9, 14.6)], 0.09, m, 6), tube([(0, -0.95, 2.1), (0.55, 4.2, 2.0)], 0.07, m, 4)]
    def sail(tack, clew, head, belly, n=5):
        V = [Vector(tack).lerp(Vector(head), i / n).lerp(Vector(clew).lerp(Vector(head), i / n), j / 3) + Vector((belly * math.sin(PI * j / 3 * 0.9 + 0.15) * (1 - i / n) ** 0.6, 0, 0)) for i in range(n + 1) for j in range(4)]; F = [(i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4) for i in range(n) for j in range(3)]
        return [obj(V, F, sl, smooth=True), obj([v + Vector((-0.02, 0, 0)) for v in V], [f[::-1] for f in F], sl, smooth=True)]
    P += sail((0.05, -0.85, 2.25), (0.6, 4.1, 2.15), (0.05, -0.75, 14.3), 0.55) + sail((0, -5.3, 1.3), (0.5, 0.2, 1.7), (0, -1.05, 12.6), 0.5)
    m_ = finish('sailboat', P, shade=1.5, dark=0.4, rays=40, sharp=60, floor=False); return m_

ALL = [sedan, suv, robotaxi, pickup, cablecar, sailboat]
