"""Arquitectura de Aurora, Fragua y Nexo. Módulos de una casilla: la cara vista mira a -Y y toca y = -0,5."""
import math
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *  # noqa: F403

FR = rot(math.pi / 2, 0, 0)
pi = math.pi
LOW, HIGH = 1.67, 2.44


def bolt(x, z, y, r=0.012):
    return cyl(r, 0.012, seg=6, bev=0.002).move((0, 0, 0), FR).move((x, y, z))


def window(m, zc, r, rim):
    """Ojo de buey con la Tierra al fondo, como en la portada."""
    m.add(lathe([(0, 0), (r, 0.0)], 32).flip().move((0, 0, 0), FR).move((0, -0.572, zc)), 'cielo')
    m.add(ball(r * 0.90, r * 0.10, r * 0.90, 28, 12).warp(lambda p: (p.x, max(p.y, -9), p.z)).move((-r * 0.42, -0.570, zc - r * 0.62)), 'tierra_azul', None, 1, lambda p: 1.0 + 0.8 * max(0, fbm(p, 16, 3)))
    m.add(ring(r * 0.93, 0.004, 40, 5, 1.7, 0.55).move((0, 0, 0), FR).move((-r * 0.42, -0.592, zc - r * 0.62)), 'atmosfera')
    rng = random.Random(5)
    for i in range(16):
        a, q = rng.uniform(0, TAU), r * math.sqrt(rng.random()) * 0.92
        if q * math.sin(a) > -0.1 * r:
            m.add(box(0.006, 0.003, 0.006, 0, 1).move((q * math.cos(a), -0.574, zc + q * math.sin(a))), 'luz_blanca', None, rng.uniform(0.3, 0.9))
    m.add(lathe([(r - 0.012, 0.0), (r - 0.004, 0.060), (r + 0.014, 0.078), (r + 0.050, 0.070), (r + 0.060, 0.050), (r + 0.060, 0.0)], 40).move((0, 0, 0), FR).move((0, -0.574, zc)), rim)
    for i in range(10):
        a = TAU * i / 10
        m.add(bolt((r + 0.034) * math.cos(a), zc + (r + 0.034) * math.sin(a), -0.640, 0.010), 'metal')


# ---------------------------------------------------------------- caras de muro

def base(m, H):
    m.add(box(1.0, 0.09, 0.155, 0.018, 2, 0.12).move((0, -0.520, 0.082)), 'oscuro')
    m.add(box(0.72, 0.014, 0.018, 0.004, 1).move((0, -0.569, 0.120)), 'luz')
    m.add(box(1.0, 0.040, H, 0, 1, 0.25).move((0, -0.470, H / 2)), 'oscuro', None, 0.6)


def aurora_wall(kind, H):
    def f(m):
        base(m, H)
        top = H - 0.10
        # panel cerámico abombado, con ranura de luz
        zc, h = (0.185 + top) / 2, top - 0.185
        g = box(0.925, 0.060, h, 0.034, 3, 0.11).warp(lambda p: (p.x, p.y - 0.030 * (1 - (p.x / 0.47) ** 2), p.z))
        m.add(g.move((0, -0.522, zc)), 'casco_nave')
        for s in (1, -1):
            m.add(box(0.050, 0.125, H - 0.03, 0.014, 2, 0.20).move((s * 0.487, -0.505, H / 2)), 'borde_nave')
        z = 0.38
        m.add(box(0.94, 0.050, 0.046, 0.010, 2, 0.2).warp(lambda p: (p.x, p.y - 0.030 * (1 - (p.x / 0.47) ** 2), p.z)).move((0, -0.541, z)), 'franja_nave')
        zz = H * 0.60
        if kind == 'a':
            m.add(box(0.80, 0.030, 0.150, 0.020, 3, 0.1).warp(lambda p: (p.x, p.y - 0.030 * (1 - (p.x / 0.47) ** 2), p.z)).move((0, -0.549, zz)), 'visor')
            m.add(box(0.76, 0.012, 0.012, 0.004, 1, 0.15).warp(lambda p: (p.x, p.y - 0.030 * (1 - (p.x / 0.47) ** 2), p.z)).move((0, -0.566, zz - 0.052)), 'luz')
            for i in range(3):
                m.add(box(0.034, 0.012, 0.018, 0.004, 1).move((-0.30 + i * 0.052, -0.580 + 0.012 * (i == 0), zz + 0.028)), 'luz_ambar' if i == 1 else 'luz')
        elif kind == 'b':
            for x in (-0.21, 0.21):
                m.add(box(0.36, 0.024, h * 0.42, 0.024, 3, 0.1).move((x, -0.563, zz)), 'casco_nave', None, 0.93)
                m.add(box(0.030, 0.030, 0.150, 0.010).move((x * 0.42, -0.584, zz)), 'oscuro')
                m.add(box(0.016, 0.020, 0.110, 0.006).move((x * 0.42, -0.600, zz)), 'metal')
            for i in range(6):
                m.add(box(0.34, 0.014, 0.012, 0.004, 1).move((0, -0.572, 0.50 + i * 0.026), rot(0.4, 0, 0)), 'oscuro')
        else:
            window(m, zz + 0.02, 0.235, 'borde_nave')
        m.add(box(1.0, 0.10, 0.055, 0.016, 2, 0.2).move((0, -0.515, H - 0.075)), 'borde_nave')
    return f


def fragua_wall(kind, H):
    def f(m):
        base(m, H)
        # viga en I con remaches y chapas solapadas
        for s in (1, -1):
            m.add(box(0.030, 0.150, H - 0.02, 0.006, 2, 0.25).move((s * 0.485, -0.515, H / 2)), 'borde_nave')
            for i in range(int(H / 0.16)):
                m.add(bolt(s * 0.452, 0.24 + i * 0.16, -0.552, 0.011), 'cobre')
        n = 3 if H < 2 else 4
        for i in range(n):
            h = (H - 0.24) / n
            m.add(box(0.90, 0.034, h + 0.03, 0.007, 2, 0.13).move((0, -0.508 - 0.010 * (i % 2), 0.20 + h * (i + 0.5)), rot(0.02 * (-1) ** i, 0, 0)), 'casco_nave', None, 0.88 + 0.12 * (i % 2))
        if kind == 'a':
            for i, (z, r) in enumerate(((H * 0.40, 0.040), (H * 0.52, 0.066), (H * 0.63, 0.036))):
                m.add(cyl(r, 1.0, seg=18, bev=0).move((0, 0, 0), (0, pi / 2, 0)).move((0, -0.590 + 0.010 * (i == 1), z)), 'cobre' if i == 1 else 'acero')
                for x in (-0.30, 0.26):
                    m.add(cyl(r + 0.017, 0.040, seg=18, bev=0.006).move((0, 0, 0), (0, pi / 2, 0)).move((x + 0.04 * i, -0.590 + 0.010 * (i == 1), z)), 'oscuro')
                    for k in range(6):
                        a = TAU * k / 6
                        m.add(cyl(0.006, 0.050, seg=6, bev=0).move((0, 0, 0), (0, pi / 2, 0)).move((x + 0.04 * i, -0.590 + (r + 0.009) * math.cos(a), z + (r + 0.009) * math.sin(a))), 'laton')
        elif kind == 'b':
            z = H * 0.52
            m.add(tube(curve([(-0.5, -0.585, z), (-0.28, -0.585, z), (-0.16, -0.595, z - 0.10), (-0.16, -0.600, 0.20)], 16), 0.058, 16), 'cobre')
            m.add(tube(curve([(0.5, -0.585, z), (0.30, -0.585, z), (0.18, -0.595, z + 0.10), (0.18, -0.600, H - 0.12)], 16), 0.058, 16), 'cobre')
            m.add(cyl(0.070, 0.110, seg=20).move((0, 0, 0), FR).move((0.02, -0.575, z)), 'oscuro')
            m.add(ring(0.125, 0.016, 30, 8).move((0, 0, 0), FR).move((0.02, -0.650, z)), 'rojo')
            for k in range(3):
                m.add(box(0.24, 0.016, 0.020, 0.005).move((0, 0, 0), rot(0, k * pi / 3, 0)).move((0.02, -0.648, z)), 'rojo')
            m.add(cyl(0.024, 0.040, seg=12).move((0, 0, 0), FR).move((0.02, -0.650, z)), 'laton')
            m.add(cyl(0.062, 0.030, seg=22).move((0, 0, 0), FR).move((-0.26, -0.590, H * 0.74)), 'laton')
            m.add(cyl(0.050, 0.034, seg=22).move((0, 0, 0), FR).move((-0.26, -0.592, H * 0.74)), 'blanco')
            m.add(box(0.006, 0.006, 0.040, 0.001, 1).move((-0.250, -0.611, H * 0.74 + 0.014), rot(0, 0.7, 0)), 'luz_roja')
        else:
            # rejilla del horno con brasas detrás
            z, h = H * 0.52, H * 0.30
            m.add(box(0.66, 0.012, h, 0.002, 1, 0.1).move((0, -0.532, z)), 'brasa', None, 1, lambda p: 0.25 + 1.1 * max(0, 0.5 + fbm(p, 7, 3)))
            m.add(frame_plate(0.76, h + 0.10, 0.055, 0.060, 0.010).move((0, -0.555, z)), 'acero')
            for i in range(7):
                m.add(box(0.024, 0.036, h, 0.007).move((-0.28 + i * 0.0935, -0.560, z)), 'oscuro')
            for s in (1, -1):
                m.add(box(0.05, 0.05, 0.09, 0.010).move((s * 0.40, -0.560, z)), 'cobre')
        m.add(box(1.0, 0.13, 0.075, 0.010, 2, 0.2).move((0, -0.520, H - 0.065)), 'borde_nave')
        for i in range(5):
            m.add(bolt(-0.4 + i * 0.2, H - 0.065, -0.588, 0.013), 'cobre')
        for i in range(5):
            m.add(box(0.055, 0.008, 0.060, 0.001, 1).warp(lambda p: (p.x + p.z * 0.7, p.y, p.z)).move((-0.40 + i * 0.2, -0.530, 0.225)), 'ambar')
    return f


def nexo_wall(kind, H):
    def f(m):
        base(m, H)
        for s in (1, -1):
            m.add(box(0.085, 0.135, H - 0.02, 0.020, 2, 0.2).warp(lambda p: (p.x, p.y + 0.10 * max(0, abs(p.z) - H * 0.36), p.z)).move((s * 0.4575, -0.512, H / 2)), 'borde_nave')
            for i in range(3):
                m.add(box(0.095, 0.145, 0.038, 0.010).move((s * 0.4575, -0.514, H * (0.28 + i * 0.24))), 'oscuro')
        # acolchado hexagonal
        r = 0.155
        rows = int((H - 0.3) / (r * 1.5))
        for j in range(rows + 1):
            for i in range(-2, 3):
                x, z = i * r * 1.732 + (j % 2) * r * 0.866, 0.30 + j * r * 1.5
                if abs(x) > 0.36 or z > H - 0.2:
                    continue
                poly = [(x + r * 0.93 * math.cos(a), z + r * 0.93 * math.sin(a)) for a in [pi / 6 + k * pi / 3 for k in range(6)]]
                m.add(plate(poly, 0.055, 0.020, 2).move((0, -0.545, 0)), 'casco_nave', None, 0.86 + 0.10 * ((i * 3 + j * 5) % 3))
        if kind == 'a':
            for k, (x, r2, mt) in enumerate(((-0.27, 0.030, 'goma'), (-0.20, 0.022, 'cobre'), (-0.145, 0.026, 'goma'), (0.24, 0.034, 'goma'))):
                pts = curve([(x, -0.585, H - 0.10), (x + 0.03, -0.600, H * 0.66), (x - 0.03, -0.596, H * 0.36), (x + 0.015, -0.580, 0.17)], 18)
                m.add(tube(pts, r2, 10), mt)
            for z in (H * 0.30, H * 0.58, H * 0.80):
                m.add(box(0.235, 0.070, 0.040, 0.010).move((-0.21, -0.590, z)), 'oscuro')
                m.add(box(0.110, 0.080, 0.040, 0.010).move((0.24, -0.590, z)), 'oscuro')
            m.add(box(0.030, 0.012, 0.17, 0.004, 1).move((0.06, -0.578, H * 0.55)), 'luz')
        elif kind == 'b':
            zc = H * 0.54
            for i in range(4):
                m.add(ring(0.285 - 0.052 * i, 0.022, 36, 8).move((0, 0, 0), FR).move((0, -0.575 - 0.014 * i, zc)), 'cobre' if i % 2 else 'oscuro')
            m.add(ring(0.205, 0.0075, 36, 6).move((0, 0, 0), FR).move((0, -0.612, zc)), 'luz')
            m.add(ball(0.078, 0.050, 0.078, 20, 12).move((0, -0.590, zc)), 'visor')
            m.add(ball(0.034, 0.030, 0.034, 14, 10).move((0, -0.620, zc)), 'luz')
            for k in range(3):
                a = pi / 2 + k * TAU / 3
                m.add(box(0.050, 0.060, 0.125, 0.012).move((0, 0, 0.26)).move((0, 0, 0), rot(0, -a + pi / 2, 0)).move((0, -0.585, zc)), 'borde_nave')
        else:
            z = H * 0.54
            m.add(box(0.58, 0.075, 0.46, 0.030, 3, 0.12).move((0, -0.555, z)), 'oscuro')
            m.add(box(0.50, 0.012, 0.36, 0.012, 2).move((0, -0.592, z + 0.012)), 'visor')
            for i in range(9):
                h = 0.05 + 0.20 * abs(math.sin(i * 1.7))
                m.add(box(0.030, 0.008, h, 0.003, 1).move((-0.20 + i * 0.05, -0.600, z - 0.13 + h / 2)), 'luz', None, 0.75)
            m.add(box(0.42, 0.008, 0.006, 0.001, 1).move((0, -0.600, z + 0.145)), 'luz')
            for i in range(4):
                m.add(cyl(0.012, 0.02, seg=10).move((0, 0, 0), FR).move((-0.18 + i * 0.05, -0.600, z - 0.198)), ('luz_verde', 'luz_ambar', 'metal', 'luz_roja')[i])
        m.add(box(1.0, 0.12, 0.065, 0.016, 2, 0.2).move((0, -0.518, H - 0.070)), 'borde_nave')
    return f


WALLS = dict(aurora=aurora_wall, fragua=fragua_wall, nexo=nexo_wall)


def cap(ship):
    """Remate superior: es lo que más se ve desde la cámara cenital."""
    def f(kind):
        def g(m):
            m.add(box(1.0, 1.0, 0.05, 0.010, 1, 0.25).move((0, 0, -0.030)), 'oscuro')
            if ship == 'aurora':
                m.add(box(0.94, 0.86, 0.055, 0.030, 3, 0.16).move((0, 0, 0.015)), 'casco_nave', None, 0.95)
                m.add(box(0.94, 0.050, 0.010, 0.003, 1, 0.2).move((0, -0.30, 0.044)), 'franja_nave')
                if kind == 'a':
                    m.add(box(0.52, 0.34, 0.024, 0.020, 2, 0.12).move((0, 0.06, 0.050)), 'casco_nave', None, 0.85)
                    for s in (1, -1):
                        m.add(box(0.070, 0.030, 0.020, 0.006).move((s * 0.17, 0.06, 0.066)), 'metal')
                else:
                    for i in range(7):
                        m.add(box(0.46, 0.022, 0.026, 0.006, 1).move((0, -0.10 + i * 0.052, 0.048)), 'oscuro')
                    m.add(frame_plate(0.56, 0.44, 0.030, 0.030, 0.006).move((0, 0, 0), rot(pi / 2, 0, 0)).move((0, 0.056, 0.048)), 'borde_nave')
            elif ship == 'fragua':
                m.add(box(0.98, 0.90, 0.030, 0.006, 2, 0.16).move((0, 0, 0.004)), 'casco_nave', None, 0.85)
                for s in (1, -1):
                    m.add(box(1.0, 0.060, 0.070, 0.008, 2, 0.25).move((0, s * 0.43, 0.026)), 'borde_nave')
                    for i in range(5):
                        m.add(cyl(0.013, 0.014, seg=6, bev=0.003).move((-0.4 + i * 0.2, s * 0.43, 0.066)), 'cobre')
                if kind == 'a':
                    for y, r, mt in ((-0.16, 0.060, 'cobre'), (0.03, 0.044, 'acero'), (0.19, 0.050, 'cobre')):
                        m.add(cyl(r, 1.0, seg=16, bev=0).move((0, 0, 0), (0, pi / 2, 0)).move((0, y, 0.030 + r)), mt)
                        m.add(cyl(r + 0.014, 0.050, seg=16, bev=0.006).move((0, 0, 0), (0, pi / 2, 0)).move((0.25 - y, y, 0.030 + r)), 'oscuro')
                else:
                    m.add(lathe([(0, 0.02), (0.20, 0.02), (0.20, 0.075), (0.175, 0.090), (0.150, 0.075), (0, 0.070)], 28).move((0, 0, 0)), 'oscuro')
                    for i in range(3):
                        m.add(box(0.30, 0.020, 0.016, 0.004).move((0, 0, 0.082), rot(0, 0, i * pi / 3)), 'acero')
                    m.add(cyl(0.13, 0.004, seg=24, bev=0).move((0, 0, 0.072)), 'brasa', None, 0.6)
            else:
                for i in range(2):
                    for j in range(2):
                        m.add(box(0.47, 0.42, 0.050, 0.040, 3, 0.14).move((-0.245 + i * 0.49, -0.22 + j * 0.44, 0.008)), 'casco_nave', None, 0.85 + 0.12 * ((i + j) % 2))
                if kind == 'a':
                    for y, r in ((-0.05, 0.034), (0.03, 0.026), (0.10, 0.030)):
                        m.add(tube(curve([(-0.5, y, 0.055), (-0.2, y + 0.03, 0.060), (0.15, y - 0.03, 0.060), (0.5, y, 0.055)], 14), r, 9), 'goma' if r > 0.028 else 'cobre')
                    m.add(box(0.080, 0.26, 0.070, 0.014).move((-0.02, 0.03, 0.060)), 'borde_nave')
                else:
                    m.add(ring(0.20, 0.030, 32, 8).move((0, 0, 0.055)), 'oscuro')
                    m.add(ring(0.20, 0.009, 32, 6).move((0, 0, 0.088)), 'luz')
                    m.add(ball(0.11, 0.11, 0.050, 20, 10).move((0, 0, 0.040)), 'borde_nave')
        return g
    return f


def wall_lamp(m):
    """Aplique común. La altura la decide el juego."""
    m.add(box(0.80, 0.110, 0.130, 0.026, 3, 0.15).move((0, -0.590, 0)), 'oscuro')
    m.add(box(0.68, 0.060, 0.070, 0.022, 3, 0.2).move((0, -0.632, -0.012)), 'luz')
    for x in (-0.27, 0, 0.27):
        m.add(box(0.022, 0.078, 0.110, 0.008).move((x, -0.634, -0.006)), 'metal')


# ---------------------------------------------------------------- suelos

def quad(s=1.0, z=0.0, n=4):
    v = [((i / n - 0.5) * s, (j / n - 0.5) * s, z) for j in range(n + 1) for i in range(n + 1)]
    return Geo(v, [(j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i) for j in range(n) for i in range(n)])


def tile(w, d, h=0.012, r=0.010, x=0, y=0, n=0):
    """Losa sin cara inferior: bisel y tapa."""
    a, b = w / 2, d / 2
    v = [(-a, -b, -0.02), (a, -b, -0.02), (a, b, -0.02), (-a, b, -0.02), (-a, -b, -r * 0.6), (a, -b, -r * 0.6), (a, b, -r * 0.6), (-a, b, -r * 0.6),
         (-a + r, -b + r, 0), (a - r, -b + r, 0), (a - r, b - r, 0), (-a + r, b - r, 0)]
    f = [(8, 9, 10, 11)] + [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(4 + i, 4 + (i + 1) % 4, 8 + (i + 1) % 4, 8 + i) for i in range(4)]
    g = Geo(v, f, None, 40)
    if n:
        g = dice(g, n)
    return g.move((x, y, 0))


def floors():
    F = {}

    def reg(name):
        def d(fn):
            F[name] = fn
            return fn
        return d

    @reg('suelo_aurora')
    def _(m):
        m.add(quad(1, -0.012, 2), 'negro')
        c = 0.13
        poly = [(-0.488 + c, -0.488), (0.488 - c, -0.488), (0.488, -0.488 + c), (0.488, 0.488 - c), (0.488 - c, 0.488), (-0.488 + c, 0.488), (-0.488, 0.488 - c), (-0.488, -0.488 + c)]
        m.add(dice(plate(poly, 0.02, 0.012, 2).move((0, 0, 0), rot(-pi / 2, 0, 0)), 0.2), 'loseta')
        for sx in (1, -1):
            for sy in (1, -1):
                m.add(tile(0.125, 0.125, r=0.008).move((0, 0, 0), rot(0, 0, pi / 4)).move((sx * 0.5, sy * 0.5, -0.002)), 'borde_nave')

    @reg('suelo_fragua')
    def _(m):
        m.add(quad(1, -0.010, 4), 'loseta')
        for i in range(6):
            for j in range(6):
                s = 1 if (i + j) % 2 else -1
                m.add(box(0.105, 0.022, 0.012, 0.005, 1).move((-0.4167 + i / 6, -0.4167 + j / 6, -0.006), rot(0, 0, s * pi / 4)), 'loseta', None, 1.16)
        for sx in (1, -1):
            m.add(box(0.030, 1.0, 0.012, 0.004, 1, 0.25).move((sx * 0.485, 0, -0.004)), 'borde_nave', None, 0.8)
            for sy in (0.42, -0.42):
                m.add(cyl(0.015, 0.010, seg=6, bev=0.003).move((sx * 0.45, sy, -0.002)), 'cobre')

    @reg('suelo_nexo')
    def _(m):
        m.add(quad(1, -0.014, 2), 'negro')
        m.add(tile(0.975, 0.60, r=0.016, n=0.2), 'loseta')
        for s in (1, -1):
            for i in range(4):
                m.add(tile(0.222, 0.165, r=0.012, x=-0.366 + i * 0.244, y=s * 0.405), 'loseta', None, 0.86 + 0.08 * (i % 2))
        for i in range(9):
            m.add(box(0.045, 0.40, 0.008, 0.003, 1).move((-0.36 + i * 0.09, 0, -0.001)), 'goma', None, 1.5)

    @reg('suelo_puente')
    def _(m):
        m.add(quad(1, -0.012, 2), 'negro')
        m.add(tile(0.984, 0.984, r=0.012, n=0.25), 'loseta', None, 0.55)
        for s in (1, -1):
            m.add(box(0.30, 0.010, 0.004, 0.001, 1).move((-0.31, s * 0.463, 0.000)), 'luz', None, 0.55)
        m.add(ring(0.055, 0.004, 24, 5).move((0.38, -0.38, 0)), 'metal')

    @reg('suelo_comedor')
    def _(m):
        m.add(quad(1, -0.012, 2), 'negro')
        for i in range(2):
            for j in range(2):
                m.add(tile(0.49, 0.49, r=0.010, x=-0.25 + i * 0.5, y=-0.25 + j * 0.5, n=0.17), 'crema' if (i + j) % 2 else 'granate')

    @reg('suelo_banos')
    def _(m):
        m.add(quad(1, -0.010, 4), 'junta')
        for i in range(5):
            for j in range(5):
                k = (i * 7 + j * 3) % 11
                m.add(tile(0.188, 0.188, r=0.009, x=-0.4 + i * 0.2, y=-0.4 + j * 0.2), 'azulejo', None, 0.80 if k == 4 else 0.94 + 0.05 * math.sin(i * 3 + j * 5))

    @reg('suelo_laboratorio')
    def _(m):
        m.add(quad(1, -0.012, 2), 'negro')
        m.add(tile(0.99, 0.99, r=0.007, n=0.2), 'epoxi')
        for a in range(4):
            m.add(box(0.10, 0.014, 0.004, 0.001, 1).move((0.42, 0.463, 0.0)).move((0, 0, 0), rot(0, 0, a * pi / 2)), 'verde', None, 0.9)
            m.add(box(0.014, 0.10, 0.004, 0.001, 1).move((0.463, 0.42, 0.0)).move((0, 0, 0), rot(0, 0, a * pi / 2)), 'verde', None, 0.9)

    @reg('suelo_ingenieria')
    def _(m):
        m.add(quad(1, -0.070, 4), 'negro')
        m.add(cyl(0.040, 1.0, seg=10, bev=0).move((0, 0, 0), (0, pi / 2, 0)).move((0, 0.18, -0.055)), 'cobre')
        m.add(cyl(0.028, 1.0, seg=10, bev=0).move((0, 0, 0), (0, pi / 2, 0)).move((0, -0.20, -0.060)), 'acero')
        for i in range(12):
            m.add(box(0.016, 0.96, 0.030, 0.003, 1, 0.3).move((-0.4583 + i / 12, 0, -0.014)), 'acero')
        for j in range(6):
            m.add(box(0.96, 0.012, 0.020, 0.002, 1, 0.3).move((0, -0.40 + j * 0.16, -0.012)), 'acero')
        for s in (1, -1):
            m.add(box(1.0, 0.036, 0.034, 0.006, 1, 0.3).move((0, s * 0.483, -0.013)), 'oscuro')
            m.add(box(0.036, 1.0, 0.034, 0.006, 1, 0.3).move((s * 0.483, 0, -0.013)), 'oscuro')

    @reg('suelo_dormitorios')
    def _(m):
        g = quad(1, 0, 12)
        g.v = [Vector((p.x, p.y, 0.006 * fbm(p, 9, 3))) for p in g.v]
        m.add(g, 'moqueta', None, 1, lambda p: 0.82 + 0.30 * (0.5 + 0.5 * fbm(p, 5, 3)) + (0.22 if abs((abs(p.x) + abs(p.y)) - 0.32) < 0.035 else 0))

    @reg('suelo_enfermeria')
    def _(m):
        m.add(quad(1, -0.012, 2), 'junta')
        for i in range(2):
            m.add(tile(0.494, 0.99, r=0.008, x=-0.25 + i * 0.5, n=0.2), 'clinica')
        for a in (0, pi / 2):
            m.add(box(0.074, 0.022, 0.003, 0.001, 1).move((-0.25, 0.25, 0.0005), rot(0, 0, a)), 'rojo', None, 0.8)

    @reg('suelo_hidroponico')
    def _(m):
        g = quad(1, -0.012, 12)
        g.v = [Vector((p.x, p.y, -0.006 + 0.014 * fbm(p, 12, 3))) for p in g.v]
        m.add(g, 'musgo', None, 1, lambda p: 0.7 + 0.6 * (0.5 + 0.5 * fbm(p, 7, 3)))
        rng = random.Random(2)
        for i, (x, y, w, d) in enumerate(((-0.25, 0.26, 0.42, 0.38), (0.24, 0.24, 0.40, 0.44), (-0.22, -0.23, 0.46, 0.44), (0.27, -0.25, 0.38, 0.40))):
            m.add(tile(w, d, r=0.022, n=0.15).move((x, y, 0.004), rot(0, 0, rng.uniform(-0.05, 0.05))), 'losa', None, rng.uniform(0.85, 1.05))
        for i in range(26):
            x, y = rng.uniform(-0.48, 0.48), rng.choice((-0.485, 0.0, 0.485)) + rng.uniform(-0.015, 0.015)
            if i % 2:
                x, y = y, x
            m.add(spike((x, y, -0.005), (x + rng.uniform(-0.03, 0.03), y + rng.uniform(-0.03, 0.03), rng.uniform(0.03, 0.06)), 0.007, 4, n=2), 'hoja' if i % 3 else 'hoja2')
    return F


def edge_strip(ship):
    """Canaleta luminosa junto al muro del pasillo (lado -Y)."""
    def f(m):
        if ship == 'aurora':
            m.add(box(1.0, 0.13, 0.026, 0.008, 2, 0.25).move((0, -0.42, 0.006)), 'casco_nave')
            m.add(box(1.0, 0.030, 0.006, 0.001, 1, 0.3).move((0, -0.335, 0.004)), 'franja_nave')
            m.add(box(0.92, 0.024, 0.008, 0.002, 1, 0.3).move((0, -0.425, 0.018)), 'luz')
        elif ship == 'fragua':
            for i in range(9):
                m.add(box(0.070, 0.24, 0.020, 0.005, 1).move((-0.4444 + i / 9, -0.38, 0.008)), 'acero')
            m.add(box(1.0, 0.030, 0.026, 0.006, 1, 0.3).move((0, -0.245, 0.008)), 'borde_nave')
            m.add(box(0.80, 0.18, 0.004, 0, 1).move((0, -0.38, 0.001)), 'brasa', None, 0.35)
            m.add(box(0.20, 0.022, 0.012, 0.003, 1).move((0, -0.210, 0.006)), 'luz')
        else:
            for y, r, mt in ((-0.44, 0.030, 'goma'), (-0.375, 0.022, 'cobre'), (-0.325, 0.026, 'goma')):
                m.add(tube(curve([(-0.5, y, r * 0.8), (-0.18, y + 0.012, r * 0.8), (0.2, y - 0.012, r * 0.8), (0.5, y, r * 0.8)], 12), r, 8), mt)
            m.add(box(0.070, 0.22, 0.062, 0.012).move((-0.30, -0.385, 0.020)), 'borde_nave')
            for i in range(3):
                m.add(box(0.15, 0.018, 0.008, 0.002, 1).move((-0.05 + i * 0.2, -0.265, 0.004)), 'luz')
    return f


# ---------------------------------------------------------------- techo y puertas

def ceiling(ship):
    def f(m):
        m.add(quad(1, 0.10, 2).flip(), 'oscuro', None, 0.7)
        if ship == 'aurora':
            m.add(box(0.96, 0.96, 0.05, 0.030, 3, 0.2).move((0, 0, 0.045)), 'casco_nave', None, 0.9)
        elif ship == 'fragua':
            for i in range(3):
                m.add(box(0.98, 0.31, 0.03, 0.006, 1, 0.2).move((0, -0.33 + i * 0.33, 0.055)), 'casco_nave', None, 0.7)
            for y, r in ((-0.25, 0.060), (0.12, 0.042), (0.26, 0.052)):
                m.add(cyl(r, 1.0, seg=14, bev=0).move((0, 0, 0), (0, pi / 2, 0)).move((0, y, -0.01)), 'cobre' if r > 0.05 else 'acero')
        else:
            for i in range(2):
                m.add(box(0.47, 0.96, 0.05, 0.035, 2, 0.2).move((-0.245 + i * 0.49, 0, 0.05)), 'casco_nave', None, 0.8)
            for y, r in ((-0.10, 0.034), (0.0, 0.026), (0.08, 0.032)):
                m.add(tube(curve([(-0.5, y, 0.0), (-0.15, y, -0.03), (0.2, y, -0.02), (0.5, y, 0.0)], 10), r, 8), 'goma')
    return f


def ceiling_lamp(m):
    m.add(box(0.88, 0.40, 0.09, 0.030, 3, 0.15).move((0, 0, 0.0)), 'oscuro')
    for s in (1, -1):
        m.add(box(0.76, 0.080, 0.030, 0.012, 2, 0.2).move((0, s * 0.095, -0.040)), 'luz')
    for x in (-0.3, 0, 0.3):
        m.add(box(0.024, 0.38, 0.020, 0.006).move((x, 0, -0.050)), 'metal')


def arch(ship):
    """Cuaderna del pasillo en primera persona, sobre una casilla y pegada al muro (-Y)."""
    def f(m):
        mt = {'aurora': 'casco_nave', 'fragua': 'borde_nave', 'nexo': 'borde_nave'}[ship]
        pts = [(0, -0.43, 0), (0, -0.43, 1.55), (0, -0.36, 2.02), (0, -0.05, 2.32), (0, 0.5, 2.36)]
        m.add(tube(curve(pts, 22), 0.085, 4, flat=0.9), mt)
        m.add(tube(curve([(0, -0.34, 0.6), (0, -0.34, 1.5), (0, -0.285, 1.9)], 10), 0.014, 6), 'luz')
        m.add(box(0.22, 0.17, 0.24, 0.026, 2).move((0, -0.42, 0.12)), 'oscuro')
        if ship == 'fragua':
            for z in (0.4, 0.8, 1.2, 1.55):
                m.add(cyl(0.014, 0.19, seg=6, bev=0.002).move((0, -0.40, z), (0, pi / 2, 0)), 'cobre')
    return f


def door_leaf(ship, H):
    """Hoja izquierda: ocupa x de 0 a 1, z de 0 a H, centrada en y."""
    def f(m):
        W = 0.98
        poly = [(0.0, 0.0), (W - 0.03, 0.0), (W - 0.03, H * 0.40), (W + 0.02, H * 0.48), (W + 0.02, H * 0.62), (W - 0.03, H * 0.70), (W - 0.03, H), (0.0, H)]
        m.add(plate(poly, 0.20, 0.016, 2, dice_=0.2).move((0, -0.10, 0)), 'borde_nave')
        for side in (1, -1):
            q = rot(0, 0, 0) if side > 0 else rot(0, 0, pi)
            fx = lambda g: g.move((-W / 2, 0, 0)).move((0, 0, 0), q).move((W / 2, 0, 0)) if side < 0 else g
            m.add(fx(box(0.74, 0.050, H * 0.42, 0.030, 3, 0.14).move((0.47, -0.115, H * 0.72))), 'casco_nave')
            m.add(fx(box(0.74, 0.050, H * 0.34, 0.030, 3, 0.14).move((0.47, -0.115, H * 0.25))), 'casco_nave', None, 0.92)
            m.add(fx(box(0.42, 0.030, H * 0.13, 0.026, 3).move((0.47, -0.138, H * 0.77))), 'visor')
            m.add(fx(box(0.34, 0.014, 0.012, 0.003, 1).move((0.47, -0.152, H * 0.725))), 'luz')
            for i in range(7):
                g = box(0.060, 0.012, 0.085, 0.002, 1).warp(lambda p: (p.x + p.z * 0.8, p.y, p.z)).move((0.17 + i * 0.10, -0.112, H * 0.455))
                m.add(fx(g), 'ambar' if i % 2 == 0 else 'negro')
            m.add(fx(box(0.026, 0.016, H * 0.62, 0.006, 1, 0.3).move((W - 0.075, -0.106, H * 0.5))), 'luz')
            for x in (0.14, 0.80):
                for z in (0.10, 0.40, 0.55, 0.90):
                    m.add(fx(bolt(x, H * z, -0.142 if z not in (0.40, 0.55) else -0.108, 0.013)), 'metal')
    return f


def door_frame(H):
    """Marco para un hueco de dos casillas."""
    def f(m):
        for s in (1, -1):
            m.add(box(0.17, 0.86, H, 0.026, 2, 0.2).move((s * 1.0, 0, H / 2)), 'borde_nave')
            for side in (1, -1):
                m.add(box(0.050, 0.020, H * 0.50, 0.008, 1, 0.25).move((s * 1.0, side * 0.436, H * 0.60)), 'luz')
                m.add(box(0.130, 0.030, 0.20, 0.012).move((s * 1.0, side * 0.436, 0.14)), 'oscuro')
        m.add(box(2.17, 0.86, 0.10, 0.024, 2, 0.25).move((0, 0, H + 0.02)), 'borde_nave')
        for side in (1, -1):
            m.add(box(1.75, 0.10, 0.012, 0.003, 1, 0.3).move((0, side * 0.43, 0.004)), 'oscuro')
            for i in range(9):
                m.add(box(0.11, 0.085, 0.004, 0.0005, 1).warp(lambda p: (p.x + p.y * 0.8, p.y, p.z)).move((-0.80 + i * 0.2, side * 0.43, 0.0115)), 'ambar')
        m.add(box(1.80, 0.060, 0.010, 0.002, 1, 0.3).move((0, 0, 0.003)), 'metal')
    return f


def sign(m):
    m.add(box(1.0, 0.055, 0.30, 0.018, 2, 0.2), 'oscuro')


EXTRA = {
    'cielo': Mat(0x0a1626, 0.4, 0, glow=0.35, grime=0),
    'tierra_azul': Mat(0x2f74c4, 0.6, 0, glow=0.45, grime=0),
    'atmosfera': Mat(0x9fdcff, 0.5, 0, glow=0.9, grime=0),
    'brasa': Mat(0xff6a18, 0.6, 0, glow=0.8, grime=0),
    'loseta': Mat(0xffffff, 0.40, 0.22, 'uniforme', 'metal', wear=0.6, grime=1.1, scale=0.8),
    'crema': Mat(0xd8c49a, 0.24, 0.0, grain='pintura', wear=0.3, grime=1.2, scale=0.8),
    'granate': Mat(0x7c2530, 0.24, 0.0, grain='pintura', wear=0.3, grime=1.0, scale=0.8),
    'azulejo': Mat(0x9ec9c6, 0.14, 0.0, grime=1.3),
    'junta': Mat(0x39474a, 0.9, 0.0, grime=0.8),
    'epoxi': Mat(0x86a9ad, 0.20, 0.05, grain='pintura', wear=0.4, grime=1.2, scale=0.7),
    'moqueta': Mat(0x4c3a6e, 0.98, 0.0, grain='pelaje', grime=0.8, scale=1.0),
    'clinica': Mat(0xd6e3e2, 0.20, 0.0, grain='pintura', wear=0.2, grime=1.3, scale=0.7),
    'musgo': Mat(0x3c5a2c, 0.98, 0.0, grain='carne', grime=0.8, scale=1.6),
    'losa': Mat(0x8d978c, 0.78, 0.0, grain='carne', wear=0.0, grime=1.2, scale=0.8),
}
MATS.update(EXTRA)


def catalogue():
    out = {}
    for s, w in WALLS.items():
        for k in 'abc':
            out[f'muro_{s}_{k}'] = (w(k, LOW), {})
            out[f'muroalto_{s}_{k}'] = (w(k, HIGH), {})
        for k in 'ab':
            out[f'tapa_{s}_{k}'] = (cap(s)(k), {})
        out[f'canal_{s}'] = (edge_strip(s), dict(reach=0.25))
        out[f'techo_{s}'] = (ceiling(s), dict(reach=0.25))
        out[f'cuaderna_{s}'] = (arch(s), {})
        out[f'hoja_{s}'] = (door_leaf(s, 1.55), {})
        out[f'hojaalta_{s}'] = (door_leaf(s, 2.19), {})
    for n, f in floors().items():
        out[n] = (f, dict(reach=0.12, ao_floor=0.45))
    out['aplique'] = (wall_lamp, {})
    out['plafon'] = (ceiling_lamp, {})
    out['marco'] = (door_frame(1.55), {})
    out['marcoalto'] = (door_frame(2.19), {})
    out['placa'] = (sign, {})
    return out


def build(names=None):
    coll = collection('Nave')
    made = []
    for n, (fn, kw) in catalogue().items():
        if names and n not in names:
            continue
        m = Model(n)
        fn(m)
        ob = m.build(coll, rays=28, **{'reach': 0.35, **kw})
        ob.name = ob.data.name = n
        made.append(ob)
    return made


if __name__ == '__main__':
    reset()
    if 'export' in sys.argv:
        made = build()
        for s in WALLS:
            export([o for o in made if f'_{s}' in o.name], 'nave_' + s)
        export([o for o in made if not any(f'_{s}' in o.name for s in WALLS)], 'nave_comun')
        for i, o in enumerate(made):
            o.location = ((i % 10) * 2.4, (i // 10) * 3, 0)
        save_blend('nave')
    if 'ver' in sys.argv:
        ship = next((a for a in sys.argv if a in WALLS), 'aurora')
        S = dict(aurora=(0xe7ebdf, 0xbfcfdd, 0x375c86, 0xd5e1e3, 0x85eaff), fragua=(0xa18467, 0x865036, 0xe18332, 0x9e8676, 0xffb358), nexo=(0x486766, 0x6a9690, 0x368471, 0x618885, 0x78ffc2))[ship]
        SAMPLE[1], SAMPLE[8], SAMPLE[9], SAMPLE[6] = S[0], S[1], S[2], S[4]
        made = {o.name: o for o in build([f'muro_{ship}_{k}' for k in 'abc'] + [f'tapa_{ship}_{k}' for k in 'ab'] + [f'canal_{ship}', f'suelo_{ship}', 'aplique', f'hoja_{ship}', 'marco'] + [f'suelo_{r}' for r in ('puente', 'comedor', 'banos', 'laboratorio', 'ingenieria', 'dormitorios', 'enfermeria', 'hidroponico')])}

        def put(n, x, y, z=0, r=0):
            o = made[n].copy()
            bpy.context.scene.collection.objects.link(o)
            o.location = (x, y, z)
            o.rotation_euler.z = r
        for i in range(8):
            if i in (5, 6):
                continue
            put(f'muro_{ship}_{"abcabcab"[i]}', i - 4, 2.0)
            put(f'tapa_{ship}_{"ab"[i % 2]}', i - 4, 2.0, LOW)
            if i % 3 == 0:
                put('aplique', i - 4, 2.0, 1.40)
        put('marco', 1.5, 2.0)
        put(f'hoja_{ship}', 0.5, 2.0)
        o = made[f'hoja_{ship}'].copy()
        bpy.context.scene.collection.objects.link(o)
        o.location = (2.5, 2.0, 0)
        o.rotation_euler.z = pi
        for i in range(8):
            put(f'suelo_{ship}', i - 4, 1.0)
            put(f'canal_{ship}', i - 4, 1.0, 0, pi)
            for j, r in enumerate((('puente', 'comedor', 'banos', 'laboratorio'), ('ingenieria', 'dormitorios', 'enfermeria', 'hidroponico'))):
                put(f'suelo_{r[i // 2]}', i - 4, -0.05 - j * 1.05)
        for o in made.values():
            o.hide_render = True
        studio((0.2, -4.3, 4.3), (-0.2, 0.75, 0.35), f'/home/claude/work/n_{ship}.png', (1500, 860), 20, 34, sun=7, floor=False, bg=(0.06, 0.08, 0.10))
