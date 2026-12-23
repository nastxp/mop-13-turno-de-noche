"""Mobiliario de las salas, averías y residuos. Origen en el centro de la huella, frente a -Y."""
import math
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from nave import FR, bolt, pi, tile  # noqa: F401  (registra también los materiales de la nave)
from kit import *  # noqa: F403

sin, cos = math.sin, math.cos
D = {}
KW = {}


def prop(name, **kw):
    def d(fn):
        D[name] = fn
        KW[name] = kw
        return fn
    return d


MATS.update({
    'liquido': Mat(0xffffff, 0.12, 0.0, 'acento', glow=0.42, grime=0),
    'vidrio_t': Mat(0xcfefff, 0.05, 0.1, glass=True, grime=0),
    'holo': Mat(0xffffff, 0.4, 0, 'luz', glow=0.75, grime=0),
    'plasma': Mat(0xffffff, 0.4, 0, 'luz', glow=1.0, grime=0),
    'acolchado': Mat(0x31404e, 0.72, 0.0, grain='carne', wear=0.35, grime=0.8, scale=2.0),
    'cafe': Mat(0x2a1408, 0.15, 0.0, grime=0),
    'pan': Mat(0xc98a45, 0.8, 0.0, grain='carne', grime=0.6, scale=3),
    'lechuga': Mat(0x7ac943, 0.6, 0.0, grime=0.6),
    'residuo': Mat(0xffffff, 0.62, 0.0, 'uniforme', 'carne', grime=0.8, scale=3),
    'residuo2': Mat(0xffffff, 0.62, 0.0, 'acento', 'carne', grime=0.8, scale=3),
    'charco': Mat(0xffffff, 0.08, 0.05, 'uniforme', grime=0.25),
    'charco2': Mat(0xffffff, 0.10, 0.05, 'acento', grime=0.2),
    'polvo': Mat(0xffffff, 0.95, 0.0, 'uniforme', grime=0.4),
    'papel': Mat(0xe6e2d6, 0.9, 0.0, grime=0.6),
    'hielo': Mat(0xd8f4ff, 0.06, 0.1, glass=True, grime=0),
})


def screen(m, x, y, z, w, h, tilt=0.0, seed=1, back=True):
    """Monitor con interfaz modelada: se lee sin textura."""
    q = rot(-tilt, 0, 0)
    P = lambda g, a=0, b=0, c=0: g.move((a, b, c)).move((x, y, z), q)
    if back:
        m.add(P(box(w + 0.07, 0.050, h + 0.07, 0.018, 3, 0.12), 0, 0.022, 0), 'plastico')
    m.add(P(box(w, 0.012, h, 0.008, 2, 0.12), 0, -0.006, 0), 'visor')
    rng = random.Random(seed)
    m.add(P(box(w * 0.86, 0.004, 0.006, 0, 1), 0, -0.014, h * 0.36), 'luz')
    n = max(3, int(h / 0.052))
    for i in range(n):
        l = w * rng.uniform(0.12, 0.34)
        m.add(P(box(l, 0.004, 0.012, 0, 1), -w * 0.43 + l / 2, -0.014, h * 0.26 - i * h * 0.62 / n), 'luz', None, rng.uniform(0.4, 0.95))
    k = rng.randrange(3)
    c = (w * 0.20, -0.014, -h * 0.08)
    if k == 0:
        for r in (0.30, 0.20):
            m.add(P(ring(h * r, 0.004, 22, 4, 5.2, 0.5).move((0, 0, 0), FR), *c), 'luz')
        m.add(P(box(0.02, 0.004, 0.02, 0, 1), *c), 'luz_ambar')
    elif k == 1:
        for i in range(6):
            b = h * rng.uniform(0.12, 0.52)
            m.add(P(box(w * 0.045, 0.004, b, 0, 1), w * (0.03 + i * 0.066), -0.014, -h * 0.34 + b / 2), 'luz' if i != 3 else 'luz_ambar', None, 0.85)
    else:
        pts = [Vector((w * (0.0 + 0.42 * i / 9), 0, h * 0.20 * sin(i * 1.9 + seed) - h * 0.06)) for i in range(10)]
        m.add(P(tube(pts, 0.0045, 4), 0, -0.014, 0), 'luz')


def keys(m, x, y, z, w, d, tilt=0.0, seed=2):
    q = rot(tilt, 0, 0)
    rng = random.Random(seed)
    m.add(box(w, d, 0.020, 0.008).move((x, y, z), q), 'negro')
    nx, ny = int(w / 0.050), max(2, int(d / 0.050))
    for i in range(nx):
        for j in range(ny):
            t = rng.random()
            mt = 'luz' if t < 0.18 else 'luz_ambar' if t < 0.25 else 'luz_roja' if t < 0.28 else 'plastico' if t < 0.7 else 'metal'
            m.add(box(0.034, 0.034, 0.014, 0.005, 1).move(((i - (nx - 1) / 2) * w / nx, (j - (ny - 1) / 2) * d / ny, 0.014)).move((x, y, z), q), mt)


def cabinet(m, w, d, h, body='borde_nave', y=0.0):
    m.add(box(w - 0.10, d - 0.12, 0.09, 0.012, 1, 0.2).move((0, y, 0.045)), 'negro')
    m.add(box(w, d, h - 0.08, 0.026, 3, 0.16).move((0, y, 0.08 + (h - 0.08) / 2)), body)


def flask(m, x, y, z, h, mt, kind=0):
    if kind == 0:
        m.add(lathe([(0, 0), (0.046, 0.002), (0.050, 0.012), (0.018, h * 0.62), (0.018, h), (0.023, h + 0.006), (0, h + 0.006)], 14).move((x, y, z)), 'vidrio_t')
        m.add(lathe([(0, 0.006), (0.042, 0.008), (0.045, 0.014), (0.029, h * 0.42), (0, h * 0.42)], 14).move((x, y, z)), mt)
    else:
        m.add(cyl(0.024, h, seg=12, bev=0.004).move((x, y, z + h / 2)), 'vidrio_t')
        m.add(cyl(0.020, h * 0.66, seg=12, bev=0.003).move((x, y, z + h * 0.35)), mt)
        m.add(cyl(0.027, 0.018, seg=12, bev=0.004).move((x, y, z + h)), 'plastico')


# ---------------------------------------------------------------- puente

@prop('console')
def _(m):
    cabinet(m, 1.90, 0.80, 0.60)
    m.add(box(1.94, 0.50, 0.070, 0.022, 3, 0.18).move((0, -0.16, 0.660), rot(0.20, 0, 0)), 'casco_nave')
    m.add(box(1.92, 0.34, 0.12, 0.024, 2, 0.18).move((0, 0.22, 0.70)), 'plastico')
    for s in (1, -1):
        screen(m, s * 0.47, 0.20, 0.995, 0.80, 0.47, 0.16, 3 + s)
        m.add(tube([(s * 0.47, 0.27, 0.74), (s * 0.47, 0.29, 0.92)], 0.030, 10), 'metal')
        keys(m, s * 0.50, -0.17, 0.705, 0.62, 0.22, 0.20, 5 + s)
    m.add(cyl(0.032, 0.05, seg=16).move((0, -0.19, 0.710)), 'metal')
    m.add(tube([(0, -0.19, 0.72), (0.012, -0.215, 0.81)], 0.011, 8), 'negro')
    m.add(ball(0.030, seg=12, rings=8).move((0.014, -0.220, 0.825)), 'rojo')
    for i in range(4):
        m.add(box(0.30, 0.02, 0.012, 0.004, 1).move((-0.52 + i * 0.35, -0.405, 0.22 + 0.0)), 'negro')
    m.add(box(1.70, 0.014, 0.014, 0.004, 1, 0.2).move((0, -0.402, 0.56)), 'luz')
    for s in (1, -1):
        m.add(box(0.72, 0.020, 0.27, 0.016, 2, 0.12).move((s * 0.45, -0.400, 0.36)), 'casco_nave', None, 0.92)


@prop('holoTable')
def _(m):
    cabinet(m, 3.70, 0.62, 0.60)
    m.add(box(3.90, 0.90, 0.080, 0.036, 3, 0.2).move((0, 0, 0.665)), 'casco_nave')
    m.add(box(3.66, 0.68, 0.030, 0.018, 2, 0.2).move((0, 0, 0.700)), 'visor')
    m.add(frame_plate(3.72, 0.74, 0.018, 0.012, 0.004).move((0, 0, 0), rot(pi / 2, 0, 0)).move((0, 0, 0.712)), 'luz')
    for i in range(9):
        m.add(box(0.004, 0.60, 0.003, 0, 1).move((-1.6 + i * 0.4, 0, 0.717)), 'luz', None, 0.35)
    for j in range(3):
        m.add(box(3.4, 0.004, 0.003, 0, 1).move((0, -0.2 + j * 0.2, 0.717)), 'luz', None, 0.35)
    for x in (-1.45, -0.48, 0.48, 1.45):
        m.add(box(0.86, 0.020, 0.36, 0.018, 2, 0.12).move((x, -0.312, 0.34)), 'casco_nave', None, 0.9)
        m.add(box(0.50, 0.012, 0.012, 0.003, 1).move((x, -0.325, 0.48)), 'luz')
    keys(m, -1.45, -0.27, 0.722, 0.5, 0.12)
    keys(m, 1.45, -0.27, 0.722, 0.5, 0.12, 0, 9)
    m.add(lathe([(0, 0), (0.030, 0), (0.038, 0.075), (0.040, 0.080), (0, 0.075)], 14).move((-1.02, -0.30, 0.71)), 'blanco')
    m.add(cyl(0.034, 0.003, seg=14, bev=0).move((-1.02, -0.30, 0.786)), 'cafe')


@prop('holoTable_giro')
def _(m):
    """Holograma de la nave. Gira sobre la mesa."""
    m.add(ball(0.075, 0.34, 0.055, 12, 10).move((0, 0, 0)), 'holo', None, 0.35)
    for i in range(6):
        y = -0.24 + i * 0.096
        r = 0.078 * math.sqrt(max(0.05, 1 - (y / 0.35) ** 2))
        m.add(ring(r + 0.006, 0.0028, 18, 4).move((0, 0, 0), FR).move((0, y, 0), s=(1, 1, 0.74)), 'holo')
    for s in (1, -1):
        m.add(plate([(0.05 * s, -0.02), (0.26 * s, 0.10), (0.26 * s, 0.17), (0.05 * s, 0.13)][::s], 0.006, 0).move((0, 0, 0), rot(-pi / 2, 0, 0)), 'holo', None, 0.6)
        m.add(cyl(0.026, 0.14, seg=10).move((0, 0, 0), FR).move((s * 0.13, 0.20, 0)), 'holo', None, 0.8)
    m.add(ring(0.46, 0.003, 44, 4).move((0, 0, -0.10)), 'holo', None, 0.6)
    m.add(ring(0.40, 0.002, 44, 4, 4.0).move((0, 0, -0.10)), 'holo', None, 0.8)


@prop('captainChair')
def _(m):
    m.add(lathe([(0, 0), (0.30, 0), (0.31, 0.02), (0.26, 0.05), (0.07, 0.07), (0.06, 0.34), (0, 0.34)], 26), 'metal')
    m.add(box(0.60, 0.58, 0.12, 0.045, 4, 0.12).move((0, -0.02, 0.42)), 'acolchado')
    m.add(box(0.64, 0.60, 0.05, 0.020, 2, 0.15).move((0, 0, 0.35)), 'borde_nave')
    back = box(0.60, 0.13, 0.74, 0.050, 4, 0.11).warp(lambda p: (p.x * (1 - 0.18 * max(0, p.z)), p.y + 0.25 * p.x * p.x, p.z))
    m.add(back.move((0, 0.27, 0.82), rot(-0.12, 0, 0)), 'acolchado')
    m.add(box(0.66, 0.07, 0.80, 0.030, 3, 0.14).move((0, 0.345, 0.82), rot(-0.12, 0, 0)), 'borde_nave')
    m.add(box(0.36, 0.11, 0.16, 0.040, 3).move((0, 0.225, 1.17), rot(-0.12, 0, 0)), 'cuero')
    for i in range(3):
        m.add(box(0.50, 0.012, 0.010, 0.003, 1).move((0, 0.198 + 0.02 * i, 0.62 + i * 0.16), rot(-0.12, 0, 0)), 'negro')
    for s in (1, -1):
        m.add(box(0.11, 0.46, 0.070, 0.024, 3).move((s * 0.36, -0.02, 0.64)), 'casco_nave')
        m.add(box(0.05, 0.10, 0.24, 0.014).move((s * 0.36, 0.08, 0.50)), 'metal')
        keys(m, s * 0.36, -0.12, 0.678, 0.09, 0.16, 0, 3 + s)
    m.add(ball(0.020, seg=10, rings=8).move((0.36, 0.06, 0.70)), 'luz_roja')


@prop('gravityGen', reach=0.5)
def _(m):
    m.add(lathe([(0, 0), (0.90, 0), (0.94, 0.03), (0.94, 0.12), (0.86, 0.17), (0.66, 0.20), (0.60, 0.27), (0.30, 0.30), (0, 0.30)], 44), 'borde_nave')
    m.add(ring(0.90, 0.014, 60, 6).move((0, 0, 0.135)), 'luz')
    for i in range(12):
        a = TAU * i / 12
        m.add(box(0.13, 0.06, 0.05, 0.012).move((0.77, 0, 0.185)).move((0, 0, 0), rot(0, 0, a)), 'ambar' if i % 3 == 0 else 'oscuro')
    for i in range(3):
        a = TAU * i / 3 + 0.5
        pts = curve([(0.80 * cos(a), 0.80 * sin(a), 0.15), (0.92 * cos(a), 0.92 * sin(a), 0.62), (0.74 * cos(a), 0.74 * sin(a), 1.18), (0.44 * cos(a), 0.44 * sin(a), 1.44)], 14)
        m.add(tube(pts, lambda t: 0.066 * (1 - 0.35 * t), 10), 'casco_nave')
        m.add(tube([p + Vector((-0.055 * cos(a), -0.055 * sin(a), 0)) for p in pts[2:12]], 0.010, 6), 'luz')
    m.add(lathe([(0, 1.42), (0.40, 1.42), (0.47, 1.46), (0.47, 1.51), (0.36, 1.56), (0.14, 1.58), (0, 1.58)], 34), 'borde_nave')
    m.add(cyl(0.09, 0.06, seg=20).move((0, 0, 1.60)), 'luz')


@prop('gravityGen_giro', reach=0.5)
def _(m):
    m.add(ball(0.20, seg=26, rings=16), 'plasma')
    for r, t, mt in ((0.34, 0.030, 'laton'), (0.46, 0.034, 'metal'), (0.58, 0.026, 'cobre')):
        q = rot(r * 5, r * 3.1, 0)
        m.add(ring(r, t, 44, 8).move((0, 0, 0), q), mt)
        for i in range(6):
            a = TAU * i / 6
            m.add(box(0.05, 0.08, 0.09, 0.012).move((r * cos(a), r * sin(a), 0), rot(0, 0, a)).move((0, 0, 0), q), 'oscuro')


# ---------------------------------------------------------------- plantas

def leaf(a, l, w, base, rise, droop):
    def f(u, v):
        x = (u - 0.5) * 2 * w * sin(pi * min(1, v * 0.96 + 0.04)) ** 0.7
        r = v * l
        z = rise * v - droop * v * v + 0.18 * abs(x)
        p = Vector((r * cos(a) - x * sin(a), r * sin(a) + x * cos(a), z))
        return p + Vector(base)
    return sheet(f, 4, 7)


@prop('plant')
def _(m):
    m.add(lathe([(0, 0), (0.25, 0), (0.27, 0.02), (0.33, 0.33), (0.35, 0.34), (0.35, 0.40), (0.30, 0.40), (0.29, 0.34), (0, 0.34)], 28), 'casco_nave')
    m.add(lathe([(0.296, 0.16), (0.310, 0.165), (0.318, 0.215), (0.304, 0.22)], 28), 'franja_nave')
    m.add(cyl(0.295, 0.02, seg=24, bev=0).move((0, 0, 0.345)), 'tierra')
    rng = random.Random(3)
    for i in range(19):
        a = i * 2.4
        u = i / 18
        l = lerp(0.46, 0.24, u)
        m.add(leaf(a, l, 0.075, (0.03 * cos(a), 0.03 * sin(a), 0.36 + 0.30 * u), lerp(0.34, 0.52, u), lerp(0.34, 0.12, u)), 'hoja' if i % 3 else 'hoja2', None, rng.uniform(0.7, 1.15), lambda p: 0.75 + 0.5 * smooth(0.02, 0.4, math.hypot(p.x, p.y)))
    for i in range(3):
        a = 1 + i * 2.1
        m.add(tube(curve([(0, 0, 0.36), (0.04 * cos(a), 0.04 * sin(a), 0.70), (0.13 * cos(a), 0.13 * sin(a), 0.96)], 8), 0.012, 6), 'hoja', None, 0.6)
        m.add(ball(0.045, 0.045, 0.060, 12, 8).move((0.13 * cos(a), 0.13 * sin(a), 0.99)), 'tomate', None, 1.1)


@prop('plantBed')
def _(m):
    m.add(box(2.86, 0.80, 0.10, 0.02, 1, 0.25).move((0, 0, 0.05)), 'negro')
    m.add(box(2.90, 0.84, 0.36, 0.034, 3, 0.2).move((0, 0, 0.27)), 'casco_nave')
    m.add(box(2.90, 0.86, 0.05, 0.014, 2, 0.25).move((0, 0, 0.43)), 'borde_nave')
    m.add(box(2.74, 0.68, 0.03, 0.008, 1, 0.15).move((0, 0, 0.452)), 'tierra')
    m.add(box(2.5, 0.014, 0.016, 0.004, 1, 0.3).move((0, -0.427, 0.17)), 'luz')
    for x in (-0.95, 0, 0.95):
        m.add(box(0.30, 0.018, 0.11, 0.010).move((x, -0.427, 0.30)), 'visor')
        m.add(box(0.20, 0.008, 0.012, 0.002, 1).move((x, -0.438, 0.30)), 'luz_verde')
    rng = random.Random(8)
    for i in range(7):
        x = -1.17 + i * 0.39
        for y in (-0.17, 0.17):
            if i in (0, 1, 2, 3):
                for k in range(9):
                    a = k * 2.4 + i
                    l = 0.155 - 0.010 * k
                    m.add(leaf(a, l, 0.055, (x, y, 0.462 + 0.010 * k), 0.10 + 0.02 * k, 0.05), 'lechuga' if (i + (y > 0)) % 2 else 'hoja2', None, rng.uniform(0.75, 1.1), lambda p: 0.8 + 0.4 * smooth(0.46, 0.6, p.z))
            else:
                h = rng.uniform(0.40, 0.52)
                m.add(cyl(0.007, h, seg=6, bev=0).move((x, y, 0.46 + h / 2)), 'metal')
                for k in range(8):
                    a = k * 2.4
                    m.add(leaf(a, 0.150, 0.045, (x, y, 0.52 + k * h / 10), 0.06, 0.09), 'hoja', None, rng.uniform(0.75, 1.1))
                for k in range(4):
                    a = k * 1.9 + i
                    m.add(ball(0.034, seg=12, rings=8).move((x + 0.075 * cos(a), y + 0.075 * sin(a), 0.57 + k * 0.095)), 'tomate', None, 1 if k % 2 else 0.8, (lambda p: (1, 1, 1)) if k % 3 else (lambda p: (0.9, 3.2, 1.0)))
    for s in (1, -1):
        m.add(tube(curve([(s * 1.38, 0.34, 0.44), (s * 1.38, 0.34, 1.02), (s * 1.30, 0.12, 1.12), (s * 1.2, 0, 1.12)], 12), 0.018, 8), 'metal')
    m.add(box(2.5, 0.13, 0.045, 0.014, 2, 0.25).move((0, 0, 1.135)), 'borde_nave')
    m.add(box(2.36, 0.070, 0.014, 0.004, 1, 0.3).move((0, 0, 1.108)), 'luz')
    m.add(cyl(0.018, 2.7, seg=8, bev=0).move((0, 0, 0), (0, pi / 2, 0)).move((0, 0.375, 0.475)), 'azul')


@prop('hydroTank', reach=0.4)
def _(m):
    tank_shell(m, 'casco_nave')
    m.add(cyl(0.335, 0.93, seg=28, bev=0.01).move((0, 0, 0.80)), 'liquido', None, 1, lambda p: 0.7 + 0.5 * smooth(0.3, 1.25, p.z))
    rng = random.Random(4)
    for i in range(12):
        a, z = rng.uniform(0, TAU), rng.uniform(0.40, 1.15)
        m.add(tube(curve([(0.30 * cos(a), 0.30 * sin(a), 0.34), (0.345 * cos(a + 0.2), 0.345 * sin(a + 0.2), z * 0.7), (0.345 * cos(a - 0.1), 0.345 * sin(a - 0.1), z)], 8), lambda t: 0.020 * (1 - 0.7 * t), 5), 'hoja', None, 0.9)
    for i in range(16):
        a = rng.uniform(0, TAU)
        m.add(ball(rng.uniform(0.010, 0.022), seg=8, rings=6).move((0.345 * cos(a), 0.345 * sin(a), rng.uniform(0.4, 1.2))), 'luz_blanca', None, 0.6)


def tank_shell(m, body):
    m.add(lathe([(0, 0), (0.43, 0), (0.45, 0.02), (0.45, 0.20), (0.41, 0.27), (0.385, 0.32), (0, 0.32)], 34), body)
    m.add(lathe([(0, 1.28), (0.385, 1.28), (0.41, 1.32), (0.45, 1.38), (0.45, 1.46), (0.36, 1.53), (0.14, 1.55), (0, 1.55)], 34), body)
    for z in (0.285, 1.315):
        m.add(ring(0.404, 0.012, 40, 6).move((0, 0, z)), 'luz')
    for i in range(4):
        a = TAU * i / 4 + pi / 4
        m.add(box(0.045, 0.045, 1.02, 0.012, 2, 0.25).move((0.405 * cos(a), 0.405 * sin(a), 0.80), rot(0, 0, a)), 'metal')
    m.add(cyl(0.12, 0.05, seg=18).move((0, 0, 1.57)), 'oscuro')
    m.add(tube(curve([(0.05, 0.05, 1.57), (0.20, 0.18, 1.66), (0.36, 0.30, 1.50), (0.38, 0.32, 1.20)], 12), 0.026, 8), 'goma')
    m.add(box(0.26, 0.030, 0.13, 0.012).move((0, -0.448, 0.12)), 'visor')
    for i in range(3):
        m.add(box(0.15 - i * 0.04, 0.006, 0.012, 0.002, 1).move((-0.02 - i * 0.02, -0.466, 0.155 - i * 0.032)), 'luz')
    m.add(lathe([(0.388, 0.32), (0.392, 0.33), (0.392, 1.27), (0.388, 1.28)], 34), 'vidrio_t')


@prop('tank', reach=0.4)
def _(m):
    """Tanque de especímenes: un Glorp a medio hacer duerme dentro."""
    tank_shell(m, 'casco_nave')
    m.add(cyl(0.33, 0.012, seg=26, bev=0).move((0, 0, 0.335)), 'liquido')
    g = fuse([ball(0.15, 0.15, 0.17).move((0, 0, 0.78)), ball(0.10, 0.10, 0.10).move((0, -0.02, 0.96)), tube(curve([(0, 0, 0.64), (0.03, 0.03, 0.52), (-0.03, 0, 0.42)], 5), [0.07, 0.05, 0.035, 0.022, 0.014, 0.006], 10)]
             + [tube(curve([(s * 0.10, -0.03, 0.80), (s * 0.20, -0.08, 0.72), (s * 0.17, -0.12, 0.60)], 5), [0.045, 0.036, 0.030, 0.024, 0.018, 0.010], 8) for s in (1, -1)], 0.016, 4, 1500)
    m.add(g, 'liquido', None, 1, lambda p: 0.8 + 0.5 * fbm(p, 9, 2))
    for s in (1, -1):
        m.add(ball(0.045, seg=14, rings=10).move((s * 0.062, -0.075, 1.02)), 'ojo')
        m.add(ball(0.018, 0.010, 0.022, 10, 7).move((s * 0.062, -0.116, 1.015)), 'pupila')
    rng = random.Random(6)
    for i in range(14):
        a, r = rng.uniform(0, TAU), rng.uniform(0.18, 0.32)
        m.add(ball(rng.uniform(0.008, 0.020), seg=8, rings=6).move((r * cos(a), r * sin(a), rng.uniform(0.4, 1.22))), 'luz', None, 0.7)


# ---------------------------------------------------------------- comedor

@prop('table')
def _(m):
    m.add(box(1.72, 0.72, 0.055, 0.026, 3, 0.18).move((0, 0, 0.700)), 'madera')
    m.add(box(1.76, 0.76, 0.030, 0.014, 2, 0.25).move((0, 0, 0.678)), 'metal')
    for x in (-0.55, 0.55):
        m.add(lathe([(0, 0), (0.21, 0), (0.22, 0.015), (0.05, 0.05), (0.045, 0.62), (0.12, 0.665), (0, 0.67)], 20).move((x, 0, 0)), 'acero')
        t = (x, -0.02, 0.729)
        m.add(box(0.42, 0.30, 0.018, 0.020, 2).move((t[0], t[1], t[2] + 0.008)), 'plastico', None, 1.5)
        m.add(lathe([(0, 0.004), (0.075, 0.004), (0.115, 0.020), (0.118, 0.024), (0.076, 0.012), (0, 0.012)], 24).move((x - 0.06, -0.02, t[2] + 0.016)), 'loza')
        if x < 0:
            m.add(ball(0.066, 0.066, 0.046, 16, 10).warp(lambda p: (p.x, p.y, max(p.z, -0.012))).move((x - 0.06, -0.02, t[2] + 0.044)), 'pan')
            m.add(leaf(0.4, 0.085, 0.05, (x - 0.09, -0.02, t[2] + 0.036), 0.01, 0.0), 'lechuga')
        else:
            m.add(ball(0.078, 0.078, 0.022, 16, 8).move((x - 0.06, -0.02, t[2] + 0.030)), 'tomate', None, 0.9)
            for k in range(5):
                m.add(ball(0.016, seg=8, rings=6).move((x - 0.06 + 0.045 * cos(k * 1.3), -0.02 + 0.045 * sin(k * 1.3), t[2] + 0.050)), 'lechuga')
        m.add(lathe([(0, 0), (0.034, 0), (0.038, 0.085), (0.032, 0.085), (0.030, 0.07), (0, 0.07)], 16).move((x + 0.14, 0.05, t[2] + 0.016)), 'rojo' if x < 0 else 'azul')
        m.add(cyl(0.031, 0.003, seg=14, bev=0).move((x + 0.14, 0.05, t[2] + 0.088)), 'cafe')
        m.add(box(0.012, 0.16, 0.006, 0.002, 1).move((x + 0.10, -0.08, t[2] + 0.021)), 'metal')
    for i, mt in enumerate(('rojo', 'ambar', 'blanco')):
        m.add(lathe([(0, 0), (0.022, 0), (0.024, 0.09), (0.010, 0.12), (0.006, 0.145), (0, 0.145)], 12).move((-0.05 + i * 0.055, 0.18, 0.729)), mt)
    for sx in (-0.55, 0.55):
        for sy in (0.0,):
            m.add(box(0.05, 0.05, 0.02, 0.005).move((sx * 1.55, sy, 0.70)), 'metal')


@prop('counter')
def _(m):
    cabinet(m, 3.88, 0.84, 0.66)
    m.add(box(3.92, 0.88, 0.050, 0.014, 2, 0.2).move((0, 0, 0.685)), 'metal')
    for i in range(4):
        x = i - 1.5
        m.add(box(0.86, 0.030, 0.46, 0.018, 2, 0.14).move((x, -0.425, 0.36)), 'casco_nave', None, 0.95)
        if i in (1, 2):
            m.add(box(0.58, 0.022, 0.22, 0.020, 3).move((x, -0.440, 0.35)), 'visor')
            m.add(box(0.44, 0.008, 0.030, 0.003, 1).move((x, -0.452, 0.27)), 'brasa', None, 0.8)
        m.add(tube([(x - 0.30, -0.445, 0.52), (x - 0.30, -0.480, 0.52), (x + 0.30, -0.480, 0.52), (x + 0.30, -0.445, 0.52)], 0.011, 8), 'metal')
        for k in range(3):
            m.add(cyl(0.022, 0.024, seg=14).move((0, 0, 0), FR).move((x - 0.16 + k * 0.16, -0.444, 0.625)), 'negro')
        # fuegos con parrilla
        m.add(cyl(0.200, 0.014, seg=28).move((x, 0.02, 0.714)), 'negro')
        m.add(ring(0.120, 0.008, 28, 6).move((x, 0.02, 0.724)), 'brasa', None, 0.8 if i != 3 else 0.12)
        for k in range(3):
            m.add(box(0.36, 0.014, 0.014, 0.004, 1).move((x, 0.02, 0.732), rot(0, 0, k * pi / 3)), 'oscuro')
    # olla, sartén, tabla y campana de utensilios
    m.add(lathe([(0, 0), (0.150, 0), (0.158, 0.01), (0.158, 0.17), (0.166, 0.176), (0.150, 0.176), (0.148, 0.12), (0, 0.12)], 26).move((-1.5, 0.02, 0.740)), 'acero')
    m.add(cyl(0.146, 0.004, seg=22, bev=0).move((-1.5, 0.02, 0.865)), 'tomate', None, 0.8)
    for s in (1, -1):
        m.add(ring(0.032, 0.009, 14, 6, pi, -pi / 2 if s > 0 else pi / 2).move((-1.5 + s * 0.160, 0.02, 0.88)), 'negro')
    m.add(lathe([(0, 0), (0.125, 0), (0.165, 0.040), (0.155, 0.040), (0.120, 0.010), (0, 0.010)], 26).move((0.5, 0.02, 0.740)), 'negro')
    m.add(tube([(0.62, -0.06, 0.775), (0.83, -0.20, 0.80)], 0.014, 8), 'negro')
    m.add(ball(0.062, 0.055, 0.010, 14, 6).move((0.48, 0.03, 0.756)), 'loza')
    m.add(ball(0.024, 0.024, 0.016, 10, 6).move((0.48, 0.03, 0.764)), 'ambar')
    m.add(box(0.42, 0.26, 0.022, 0.010).move((1.5, -0.10, 0.740)), 'madera')
    for k in range(5):
        m.add(cyl(0.032 - 0.002 * k, 0.012, seg=14).move((1.38 + k * 0.045, -0.10, 0.757)), 'ambar', None, 1 if k % 2 else 0.8)
    m.add(box(0.030, 0.20, 0.004, 0.001, 1).move((1.66, -0.08, 0.756), rot(0, 0, 0.3)), 'metal')
    m.add(tube([(-1.85, 0.40, 1.05), (1.85, 0.40, 1.05)], 0.012, 8), 'metal')
    for x in (-1.8, 0, 1.8):
        m.add(cyl(0.012, 0.36, seg=8, bev=0).move((x, 0.40, 0.88)), 'metal')
    for i in range(6):
        x = -0.9 + i * 0.36
        m.add(cyl(0.006, 0.17, seg=6, bev=0).move((x, 0.385, 0.96)), 'metal')
        m.add(ball(0.040, 0.010, 0.050, 12, 8).move((x, 0.385, 0.855)), 'acero')


@prop('coffee')
def _(m):
    cabinet(m, 0.86, 0.74, 0.70)
    m.add(box(0.90, 0.78, 0.045, 0.014, 2, 0.2).move((0, 0, 0.72)), 'madera')
    m.add(box(0.60, 0.46, 0.13, 0.030, 3, 0.14).move((0, 0.08, 0.81)), 'negro')
    m.add(box(0.60, 0.24, 0.44, 0.030, 3, 0.14).move((0, 0.19, 1.06)), 'rojo')
    m.add(box(0.62, 0.46, 0.16, 0.040, 3, 0.14).move((0, 0.08, 1.30)), 'rojo')
    m.add(box(0.50, 0.020, 0.090, 0.010).move((0, -0.150, 1.30)), 'visor')
    m.add(text('CAFÉ', 0.070, 0.005).move((0, -0.163, 1.297)), 'luz_ambar')
    for s in (1, -1):
        m.add(cyl(0.036, 0.055, seg=16).move((s * 0.13, -0.04, 1.195)), 'metal')
        m.add(tube([(s * 0.13, -0.07, 1.20), (s * 0.13, -0.20, 1.185)], 0.014, 8), 'negro')
    m.add(lathe([(0, 0), (0.090, 0), (0.100, 0.02), (0.100, 0.09), (0.066, 0.155), (0.070, 0.165), (0, 0.16)], 22).move((0.13, -0.04, 0.88)), 'visor')
    m.add(ring(0.044, 0.010, 14, 6, pi, -pi / 2).move((0, 0, 0), rot(pi / 2, 0, 0)).move((0.235, -0.04, 0.95)), 'negro')
    for i in range(4):
        m.add(lathe([(0, 0), (0.030, 0), (0.037, 0.070), (0, 0.070)], 14).move((-0.28 + 0.0 * i, -0.24, 0.745 + i * 0.018)), 'blanco')
    m.add(lathe([(0, 0), (0.030, 0), (0.037, 0.070), (0.033, 0.070), (0.031, 0.055), (0, 0.055)], 14).move((-0.13, -0.05, 0.876)), 'blanco')
    m.add(cyl(0.030, 0.003, seg=12, bev=0).move((-0.13, -0.05, 0.935)), 'cafe')
    m.add(lathe([(0, 0), (0.07, 0), (0.12, 0.10), (0.115, 0.17), (0, 0.17)], 18).move((0.0, 0.16, 1.38)), 'visor', None, 3.0)
    m.add(box(0.70, 0.018, 0.40, 0.016, 2, 0.14).move((0, -0.375, 0.38)), 'casco_nave', None, 0.92)
    m.add(box(0.030, 0.026, 0.16, 0.008).move((0.26, -0.390, 0.42)), 'metal')


@prop('vending')
def _(m):
    m.add(box(0.90, 0.78, 1.60, 0.045, 3, 0.2).move((0, 0.02, 0.84)), 'rojo')
    m.add(box(0.80, 0.70, 0.06, 0.010, 1, 0.2).move((0, 0, 0.03)), 'negro')
    m.add(box(0.60, 0.020, 1.02, 0.012, 2, 0.15).move((-0.10, -0.372, 1.02)), 'luz_blanca', None, 0.35)
    rng = random.Random(3)
    for r in range(5):
        z = 0.56 + r * 0.205
        m.add(box(0.60, 0.050, 0.014, 0.003, 1).move((-0.10, -0.400, z)), 'metal')
        for c in range(5):
            x = -0.34 + c * 0.12
            mt = ('ambar', 'azul', 'verde', 'blanco', 'cobre', 'rojo')[rng.randrange(6)]
            if r % 2:
                m.add(cyl(0.036, 0.115, seg=12, bev=0.008).move((x, -0.402, z + 0.066)), mt)
            else:
                m.add(box(0.084, 0.040, 0.13, 0.014, 2).move((x, -0.402, z + 0.074)), mt)
    m.add(frame_plate(0.70, 1.12, 0.045, 0.080, 0.012).move((-0.10, -0.400, 1.02)), 'negro')
    m.add(box(0.13, 0.024, 0.26, 0.010).move((0.355, -0.378, 1.12)), 'negro')
    m.add(box(0.10, 0.010, 0.05, 0.003, 1).move((0.355, -0.392, 1.20)), 'luz')
    for i in range(9):
        m.add(box(0.022, 0.012, 0.022, 0.004, 1).move((0.325 + (i % 3) * 0.030, -0.392, 1.13 - (i // 3) * 0.030)), 'metal')
    m.add(box(0.56, 0.030, 0.17, 0.014).move((-0.10, -0.380, 0.28)), 'negro')
    m.add(box(0.84, 0.04, 0.14, 0.014).move((0, -0.370, 1.575)), 'negro')
    m.add(text('SNACK 13', 0.10, 0.006).move((0, -0.394, 1.572)), 'luz')


# ---------------------------------------------------------------- baños

@prop('toilet', reach=0.35)
def _(m):
    m.add(box(0.66, 0.20, 0.62, 0.035, 3, 0.16).move((0, 0.32, 0.66)), 'loza')
    m.add(box(0.70, 0.24, 0.045, 0.016, 2, 0.2).move((0, 0.32, 0.985)), 'loza', None, 0.96)
    for s in (1, -1):
        m.add(cyl(0.032, 0.020, seg=18).move((s * 0.040, 0.32, 1.012)), 'metal')
    rows = []
    for z, w, d, y in ((0.0, 0.17, 0.22, 0.06), (0.04, 0.165, 0.215, 0.06), (0.16, 0.135, 0.19, 0.06), (0.28, 0.19, 0.25, 0.0), (0.37, 0.245, 0.305, -0.03), (0.41, 0.255, 0.315, -0.03)):
        rows.append(superellipse(0, y, z, w, d, 2.2, 30))
    m.add(skin(rows, caps=True, sharp=100), 'loza')
    # asiento, hueco y agua
    v = []
    rim = lambda k, z: superellipse(0, -0.03, z, 0.262 * k, 0.322 * k, 2.2, 34)
    m.add(skin([rim(1.0, 0.405), rim(1.03, 0.425), rim(1.0, 0.445), rim(0.72, 0.445), rim(0.68, 0.425), rim(0.70, 0.405)], caps=False, sharp=70), 'blanco')
    m.add(skin([rim(0.70, 0.43), rim(0.58, 0.36), rim(0.40, 0.31)], caps=False, sharp=180).flip(), 'loza', None, 0.8)
    m.add(skin([rim(0.55, 0.352), rim(0.01, 0.352)], caps=False).flip(), 'charco', None, 1.0, lambda p: (0.30, 0.62, 0.78))
    lid = plate([(-0.24, 0), (0.24, 0), (0.255, 0.12), (0.235, 0.40), (0.15, 0.52), (-0.15, 0.52), (-0.235, 0.40), (-0.255, 0.12)], 0.035, 0.014, 3)
    m.add(lid.move((0, 0.165, 0.455), rot(-0.10, 0, 0)), 'blanco')
    m.add(cyl(0.055, 0.10, seg=20).move((0, 0, 0), (0, pi / 2, 0)).move((0.40, -0.05, 0.62)), 'papel')
    m.add(sheet(lambda u, v: (0.355 + 0.09 * u, -0.105 - 0.006 * sin(v * 5), 0.62 - 0.20 * v), 2, 5), 'papel')
    m.add(box(0.022, 0.040, 0.62, 0.008).move((0.445, -0.05, 0.31)), 'metal')
    m.add(cyl(0.05, 0.012, seg=16).move((0.445, -0.05, 0.006)), 'metal')
    m.add(tube(curve([(-0.33, 0.36, 0.12), (-0.38, 0.30, 0.28), (-0.30, 0.34, 0.42)], 8), 0.013, 8), 'cobre')


@prop('sink')
def _(m):
    m.add(lathe([(0, 0), (0.19, 0), (0.20, 0.02), (0.10, 0.10), (0.09, 0.50), (0.14, 0.58), (0, 0.58)], 24).move((0, 0.10, 0)), 'loza')
    r = lambda k, z, y=0.0: superellipse(0, 0.03 + y, z, 0.42 * k, 0.33 * k, 3.4, 40)
    m.add(skin([r(0.55, 0.52), r(0.92, 0.62), r(1.0, 0.70), r(1.0, 0.76), r(0.97, 0.775), r(0.84, 0.775)], caps=False, sharp=70), 'loza')
    m.add(skin([r(0.84, 0.775), r(0.76, 0.70), r(0.42, 0.655), r(0.01, 0.65)], caps=False).flip(), 'loza', None, 0.85)
    m.add(cyl(0.030, 0.006, seg=14).move((0, 0.03, 0.655)), 'metal')
    m.add(tube(curve([(0, 0.29, 0.775), (0, 0.29, 0.98), (0, 0.18, 1.02), (0, 0.10, 0.93)], 14), 0.018, 10), 'metal')
    for s in (1, -1):
        m.add(cyl(0.020, 0.05, seg=12).move((s * 0.13, 0.29, 0.80)), 'metal')
        m.add(box(0.075, 0.018, 0.016, 0.006).move((s * 0.13, 0.29, 0.832), rot(0, 0, s * 0.5)), 'metal')
    m.add(lathe([(0, 0), (0.030, 0), (0.032, 0.09), (0.010, 0.11), (0.010, 0.13), (0, 0.13)], 14).move((-0.30, 0.20, 0.775)), 'verde')
    m.add(box(0.70, 0.045, 0.54, 0.030, 3, 0.2).move((0, 0.40, 1.28)), 'borde_nave')
    m.add(box(0.60, 0.014, 0.44, 0.018, 2).move((0, 0.374, 1.28)), 'metal', None, 1.7)
    m.add(box(0.60, 0.030, 0.030, 0.010).move((0, 0.365, 1.575)), 'luz')
    m.add(tube([(0.22, 0.40, 0.9), (0.22, 0.40, 1.05)], 0.02, 8), 'metal')


@prop('vent')
def _(m):
    m.add(box(0.90, 0.90, 0.010, 0, 1, 0.2).move((0, 0, 0.004)), 'negro', None, 0.4)
    m.add(frame_plate(0.94, 0.94, 0.075, 0.034, 0.010).move((0, 0, 0), rot(pi / 2, 0, 0)).move((0, 0, 0.016)), 'metal')
    for i in range(11):
        m.add(box(0.80, 0.040, 0.010, 0.003, 1, 0.25).move((0, -0.375 + i * 0.075, 0.020), rot(0.55, 0, 0)), 'acero')
    m.add(box(0.024, 0.80, 0.024, 0.006).move((0, 0, 0.022)), 'acero')
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(cyl(0.022, 0.012, seg=6, bev=0.003).move((sx * 0.43, sy * 0.43, 0.036)), 'oscuro')


@prop('bin')
def _(m):
    m.add(lathe([(0, 0), (0.24, 0), (0.25, 0.02), (0.29, 0.58), (0.31, 0.60), (0.31, 0.65), (0.27, 0.65), (0.26, 0.58), (0.22, 0.10), (0, 0.10)], 30), 'casco_nave')
    for i in range(14):
        a = TAU * i / 14
        m.add(box(0.022, 0.012, 0.42, 0.005, 1).move((0.272 * cos(a), 0.272 * sin(a), 0.32), rot(0, 0.062, 0) if False else rot(0, 0, a + pi / 2)), 'borde_nave')
    m.add(ring(0.304, 0.010, 40, 6).move((0, 0, 0.595)), 'luz')
    m.add(lathe([(0.258, 0.60), (0.300, 0.655), (0.318, 0.662), (0.290, 0.675), (0.250, 0.63)], 26), 'negro')
    for a in (0, 2.1, 4.2):
        m.add(box(0.050, 0.004, 0.030, 0.001, 1).move((0, -0.283, 0.36)).move((0, 0, 0), rot(0, a, 0) if False else None), 'verde') if False else None
    m.add(box(0.13, 0.010, 0.13, 0.010).move((0, -0.268, 0.33), rot(-0.07, 0, 0)), 'negro')
    for a in range(3):
        m.add(box(0.060, 0.006, 0.014, 0.003, 1).move((0, -0.004, 0.030)).move((0, 0, 0), rot(0, a * TAU / 3, 0)).move((0, -0.273, 0.33), rot(-0.07, 0, 0)), 'luz_verde')
    m.add(cyl(0.21, 0.01, seg=22, bev=0).move((0, 0, 0.30)), 'negro')


@prop('bin_lleno')
def _(m):
    g = fuse([ball(0.20, 0.20, 0.15).move((0, 0, 0.66)), ball(0.13, 0.12, 0.13).move((0.09, 0.04, 0.78)), ball(0.11, 0.12, 0.10).move((-0.10, -0.03, 0.76))], 0.02, 2, 1400)
    bumpy(g, lambda p, n: 0.022 * fbm(p, 13, 3))
    m.add(g, 'negro')
    m.add(box(0.16, 0.11, 0.10, 0.004).move((-0.10, -0.15, 0.76), rot(0.4, 0.5, 0.3)), 'madera')
    m.add(cyl(0.040, 0.12, seg=14).move((0.13, -0.16, 0.75), rot(0.9, 0.3, 0.2)), 'rojo')
    m.add(tube(curve([(0.02, -0.18, 0.74), (0.05, -0.27, 0.70), (0.03, -0.30, 0.58), (0.06, -0.31, 0.50)], 8), lambda t: 0.030 * (1 - 0.4 * t), 8, flat=0.35), 'ambar')
    m.add(ball(0.05, seg=10, rings=8).move((-0.02, -0.02, 0.89)), 'papel')
    m.add(spike((0.10, 0.12, 0.80), (0.16, 0.18, 1.0), 0.03, 8), 'papel')


# ---------------------------------------------------------------- laboratorio e ingeniería

@prop('bench')
def _(m):
    cabinet(m, 2.82, 0.76, 0.62)
    m.add(box(2.90, 0.86, 0.055, 0.022, 3, 0.2).move((0, 0, 0.665)), 'blanco')
    for i in range(4):
        m.add(box(0.62, 0.022, 0.20, 0.014, 2, 0.14).move((-1.02 + i * 0.68, -0.385, 0.45)), 'casco_nave', None, 0.95)
        m.add(box(0.62, 0.022, 0.20, 0.014, 2, 0.14).move((-1.02 + i * 0.68, -0.385, 0.22)), 'casco_nave', None, 0.9)
        for z in (0.51, 0.28):
            m.add(box(0.18, 0.020, 0.016, 0.005).move((-1.02 + i * 0.68, -0.405, z)), 'metal')
    z = 0.693
    for i in range(6):
        flask(m, -1.22 + i * 0.115, 0.08 + 0.09 * (i % 2), z, 0.16 + 0.05 * ((i * 7) % 3), ('luz_verde', 'liquido', 'luz_ambar', 'cian')[i % 4], i % 2)
    m.add(box(0.44, 0.10, 0.030, 0.008).move((-0.98, -0.16, z + 0.10)), 'metal')
    for i in range(6):
        flask(m, -1.15 + i * 0.068, -0.16, z + 0.01, 0.15, ('luz_verde', 'luz_roja', 'liquido')[i % 3], 1)
    # microscopio
    x = -0.18
    m.add(box(0.20, 0.27, 0.030, 0.012).move((x, 0.0, z + 0.015)), 'negro')
    m.add(tube(curve([(x, 0.10, z + 0.03), (x, 0.13, z + 0.17), (x, 0.06, z + 0.30)], 10), 0.028, 10), 'blanco')
    m.add(cyl(0.028, 0.20, seg=16).move((x, 0.0, z + 0.27), rot(0.42, 0, 0)), 'blanco')
    m.add(cyl(0.020, 0.05, seg=12).move((x, -0.050, z + 0.155), rot(0.42, 0, 0) if False else None), 'metal')
    m.add(cyl(0.034, 0.05, seg=16).move((x, 0.045, z + 0.375), rot(0.42, 0, 0)), 'negro')
    m.add(box(0.14, 0.14, 0.012, 0.004).move((x, -0.03, z + 0.105)), 'metal')
    m.add(cyl(0.022, 0.006, seg=12).move((x, -0.03, z + 0.114)), 'luz_blanca')
    # centrifugadora
    m.add(lathe([(0, 0), (0.17, 0), (0.18, 0.02), (0.18, 0.12), (0.13, 0.18), (0, 0.19)], 28).move((0.24, 0.06, z)), 'casco_nave')
    m.add(ring(0.12, 0.008, 28, 6).move((0.24, 0.06, z + 0.172)), 'luz')
    screen(m, 0.98, 0.16, 1.02, 0.60, 0.40, 0.14, 7)
    m.add(tube([(0.98, 0.22, z), (0.98, 0.24, 0.92)], 0.026, 10), 'metal')
    keys(m, 0.98, -0.18, z + 0.016, 0.44, 0.16, 0, 4)
    m.add(ball(0.052, 0.052, 0.035, 14, 8).move((0.60, -0.20, z + 0.022)), 'pellejo_demo')


MATS['pellejo_demo'] = Mat(0x63c25c, 0.3, 0, grain='carne', grime=0.6, scale=3)


@prop('reactor', reach=0.55)
def _(m):
    m.add(lathe([(0, 0), (0.93, 0), (0.96, 0.03), (0.96, 0.16), (0.88, 0.21), (0.72, 0.24), (0.66, 0.34), (0.44, 0.38), (0, 0.38)], 48), 'borde_nave')
    for i in range(16):
        a = TAU * i / 16
        m.add(box(0.012, 0.20, 0.10, 0.004, 1).move((0, 0, 0)).move((0.958, 0, 0.095)).move((0, 0, 0), rot(0, 0, a)), 'ambar' if i % 2 else 'negro')
    m.add(ring(0.80, 0.014, 60, 6).move((0, 0, 0.232)), 'luz')
    for i in range(6):
        a = TAU * i / 6 + pi / 6
        q = rot(0, 0, a)
        P = lambda g: g.move((0, 0, 0), q)
        m.add(P(box(0.13, 0.17, 1.12, 0.026, 2, 0.2).move((0.56, 0, 0.86))), 'casco_nave')
        m.add(P(box(0.020, 0.075, 0.86, 0.006, 1, 0.25).move((0.487, 0, 0.86))), 'luz')
        for z in (0.48, 0.86, 1.24):
            m.add(P(box(0.17, 0.21, 0.060, 0.012).move((0.56, 0, z))), 'oscuro')
        m.add(P(tube(curve([(0.62, 0.10, 0.30), (0.80, 0.16, 0.42), (0.82, 0.16, 0.90), (0.66, 0.10, 1.20)], 14), 0.030, 9)), 'cobre' if i % 2 else 'goma')
    m.add(lathe([(0, 1.40), (0.62, 1.40), (0.68, 1.44), (0.68, 1.52), (0.58, 1.58), (0.34, 1.62), (0.30, 1.70), (0, 1.70)], 44), 'borde_nave')
    for i in range(8):
        a = TAU * i / 8
        m.add(cyl(0.040, 0.060, seg=12).move((0.50 * cos(a), 0.50 * sin(a), 1.60)), 'laton')
    m.add(cyl(0.20, 0.030, seg=26).move((0, 0, 1.71)), 'luz')
    m.add(cyl(0.165, 1.02, seg=26, bev=0).move((0, 0, 0.89)), 'plasma', None, 1, lambda p: 0.75 + 0.45 * fbm(p, 6, 3))
    m.add(lathe([(0.40, 0.38), (0.404, 0.39), (0.404, 1.39), (0.40, 1.40)], 40), 'vidrio_t')


@prop('reactor_giro')
def _(m):
    for z, r in ((-0.30, 0.27), (0.0, 0.31), (0.30, 0.27)):
        m.add(ring(r, 0.020, 40, 8).move((0, 0, z)), 'laton')
        for i in range(5):
            a = TAU * i / 5 + z * 4
            m.add(box(0.060, 0.050, 0.10, 0.012).move((r * cos(a), r * sin(a), z), rot(0, 0, a)), 'oscuro')
            m.add(box(0.012, 0.030, 0.060, 0.004, 1).move(((r - 0.032) * cos(a), (r - 0.032) * sin(a), z), rot(0, 0, a)), 'luz')


@prop('reactorConsole')
def _(m):
    cabinet(m, 0.86, 0.66, 0.62)
    m.add(box(0.90, 0.48, 0.060, 0.020, 2, 0.2).move((0, -0.10, 0.68), rot(0.24, 0, 0)), 'casco_nave')
    keys(m, 0, -0.12, 0.722, 0.70, 0.24, 0.24, 11)
    screen(m, 0, 0.18, 1.00, 0.66, 0.42, 0.12, 5)
    m.add(tube([(0, 0.24, 0.66), (0, 0.26, 0.92)], 0.034, 10), 'metal')
    m.add(cyl(0.050, 0.030, seg=18).move((0.30, -0.27, 0.700), rot(0.24, 0, 0)), 'ambar')
    m.add(cyl(0.036, 0.050, seg=18).move((0.30, -0.275, 0.716), rot(0.24, 0, 0)), 'rojo')
    m.add(box(0.66, 0.02, 0.34, 0.016, 2, 0.14).move((0, -0.335, 0.36)), 'casco_nave', None, 0.9)
    m.add(box(0.48, 0.010, 0.012, 0.003, 1).move((0, -0.348, 0.48)), 'luz')


@prop('pipes', reach=0.4)
def _(m):
    m.add(box(1.86, 0.78, 0.14, 0.018, 2, 0.2).move((0, 0, 0.07)), 'oscuro')
    m.add(box(1.10, 0.56, 0.62, 0.040, 3, 0.16).move((-0.30, 0.04, 0.45)), 'casco_nave')
    for i in range(4):
        x = -0.70 + i * 0.27
        m.add(lathe([(0, 0.74), (0.105, 0.74), (0.110, 0.75), (0.110, 0.79), (0.090, 0.80), (0.090, 0.95), (0.105, 0.96), (0.105, 0.99), (0.05, 1.02), (0, 1.02)], 20).move((x, 0.04, 0)), 'acero')
        for k in range(4):
            m.add(ring(0.094, 0.009, 20, 5).move((x, 0.04, 0.825 + k * 0.032)), 'oscuro')
        m.add(tube(curve([(x, 0.04, 1.0), (x, 0.10, 1.16), (x, 0.24, 1.24), (x, 0.34, 1.24)], 10), 0.040, 10), 'cobre')
        m.add(tube(curve([(x, -0.24, 0.55), (x, -0.36, 0.50), (x, -0.36, 0.30), (x, -0.30, 0.16)], 10), 0.034, 10), 'cobre' if i % 2 else 'acero')
        m.add(cyl(0.048, 0.030, seg=14).move((x, -0.36, 0.40)), 'oscuro')
    m.add(cyl(0.085, 1.80, seg=20).move((0, 0, 0), (0, pi / 2, 0)).move((0, 0.34, 1.24)), 'acero')
    for x in (-0.85, 0.0, 0.85):
        m.add(cyl(0.105, 0.050, seg=20).move((0, 0, 0), (0, pi / 2, 0)).move((x, 0.34, 1.24)), 'oscuro')
        m.add(tube([(x, 0.34, 0.14), (x, 0.34, 1.18)], 0.026, 8), 'metal')
    m.add(cyl(0.27, 0.16, seg=34, bev=0.014).move((0, 0, 0), (0, pi / 2, 0)).move((0.42, 0.04, 0.50)), 'oscuro')
    m.add(ring(0.22, 0.030, 34, 8).move((0, 0, 0), (0, pi / 2, 0)).move((0.505, 0.04, 0.50)), 'laton')
    for k in range(5):
        m.add(box(0.030, 0.045, 0.21, 0.010).move((0, 0, 0.11)).move((0, 0, 0), rot(k * TAU / 5, 0, 0)).move((0.505, 0.04, 0.50)), 'metal')
    m.add(box(0.40, 0.50, 0.50, 0.030, 3, 0.16).move((0.72, 0.04, 0.39)), 'borde_nave')
    for i in range(2):
        m.add(cyl(0.070, 0.030, seg=22).move((0, 0, 0), FR).move((0.63 + i * 0.18, -0.225, 0.50)), 'laton')
        m.add(cyl(0.058, 0.036, seg=22).move((0, 0, 0), FR).move((0.63 + i * 0.18, -0.225, 0.50)), 'blanco')
        m.add(box(0.007, 0.006, 0.050, 0.001, 1).move((0.63 + i * 0.18, -0.246, 0.512), rot(0, 0.8 - i * 1.4, 0)), 'luz_roja')
    m.add(box(0.30, 0.012, 0.014, 0.003, 1).move((0.72, -0.216, 0.34)), 'luz')
    for i in range(6):
        m.add(box(0.80, 0.014, 0.018, 0.004, 1).move((-0.30, -0.246, 0.24 + i * 0.030), rot(0.4, 0, 0)), 'negro')


@prop('barrel')
def _(m):
    m.add(box(0.86, 0.86, 0.06, 0.014, 2, 0.2).move((0, 0, 0.03)), 'negro')
    m.add(lathe([(0, 0.06), (0.31, 0.06), (0.325, 0.075), (0.315, 0.095), (0.315, 0.27), (0.332, 0.285), (0.332, 0.30), (0.315, 0.315), (0.315, 0.50), (0.332, 0.515), (0.332, 0.53), (0.315, 0.545), (0.315, 0.73), (0.325, 0.75), (0.31, 0.765), (0.295, 0.745), (0, 0.745)], 36), 'cobre', None, 1, lambda p: (1.1, 0.62, 0.42))
    m.add(cyl(0.035, 0.025, seg=14).move((0.16, 0.10, 0.758)), 'metal')
    m.add(cyl(0.020, 0.025, seg=12).move((-0.17, -0.08, 0.755)), 'metal')
    m.add(plate([(0, 0.115), (0.115, 0), (0, -0.115), (-0.115, 0)], 0.008, 0.002).warp(lambda p: (p.x, p.y + 1.5 * p.x * p.x, p.z)).move((0, -0.326, 0.41)), 'ambar')
    m.add(tube(curve([(0, -0.333, 0.365), (-0.030, -0.333, 0.395), (-0.006, -0.334, 0.430), (0.004, -0.334, 0.468), (0.030, -0.333, 0.415), (0.022, -0.333, 0.375), (0, -0.333, 0.365)], 12), 0.009, 5), 'negro')
    g = ball(0.13, 0.09, 0.010, 20, 6).move((0.24, -0.27, 0.064))
    m.add(g, 'cafe', None, 0.3)
    m.add(tube(curve([(0.16, 0.10, 0.76), (0.18, -0.05, 0.78), (0.27, -0.21, 0.70), (0.29, -0.26, 0.40), (0.27, -0.28, 0.08)], 14), lambda t: 0.014 * (1 - 0.4 * t), 6, flat=0.5), 'cafe', None, 0.3)


@prop('toolrack')
def _(m):
    m.add(box(1.88, 0.66, 0.60, 0.026, 3, 0.2).move((0, 0.05, 0.36)), 'rojo')
    m.add(box(1.80, 0.60, 0.07, 0.01, 1, 0.2).move((0, 0.05, 0.035)), 'negro')
    m.add(box(1.92, 0.74, 0.045, 0.014, 2, 0.2).move((0, 0.03, 0.685)), 'madera')
    for i in range(3):
        for j in range(3):
            m.add(box(0.56, 0.020, 0.150, 0.010, 2, 0.14).move((-0.61 + i * 0.61, -0.285, 0.175 + j * 0.17)), 'rojo', None, 0.9)
            m.add(box(0.26, 0.022, 0.018, 0.006).move((-0.61 + i * 0.61, -0.303, 0.215 + j * 0.17)), 'metal')
    m.add(box(1.88, 0.05, 0.84, 0.014, 2, 0.16).move((0, 0.36, 1.13)), 'acero')
    m.add(box(1.92, 0.08, 0.05, 0.012, 2, 0.25).move((0, 0.35, 1.56)), 'ambar')
    y = 0.315
    for k in range(5):     # llaves de menor a mayor
        x, l = -0.82 + k * 0.095, 0.20 + k * 0.045
        m.add(box(0.020 + 0.003 * k, 0.012, l, 0.005).move((x, y, 1.20)), 'metal')
        for e in (1, -1):
            m.add(ring(0.022 + 0.003 * k, 0.008, 14, 5, 4.7 if e > 0 else TAU, 2.4).move((0, 0, 0), rot(pi / 2, 0, 0)).move((x, y, 1.20 + e * (l / 2 + 0.014))), 'metal')
    m.add(cyl(0.018, 0.34, seg=10).move((-0.24, y - 0.01, 1.16)), 'madera')
    m.add(box(0.17, 0.050, 0.060, 0.014).move((-0.24, y - 0.01, 1.35)), 'acero')
    m.add(box(0.11, 0.070, 0.20, 0.030, 3).move((0.05, y - 0.02, 1.26), rot(0, 1.57, 0)), 'ambar')
    m.add(box(0.060, 0.056, 0.16, 0.018, 2).move((0.10, y - 0.02, 1.15), rot(0, -0.2, 0)), 'negro')
    m.add(cyl(0.010, 0.11, seg=8).move((0, 0, 0), (0, pi / 2, 0)).move((-0.09, y - 0.02, 1.26)), 'metal')
    for k in range(4):
        x = 0.30 + k * 0.080
        m.add(cyl(0.013, 0.095, seg=10).move((x, y, 1.30)), ('rojo', 'azul', 'verde', 'ambar')[k])
        m.add(cyl(0.005, 0.14, seg=6, bev=0).move((x, y, 1.19)), 'metal')
    saw = plate([(-0.16, -0.05), (0.17, -0.012), (0.17, 0.03), (-0.16, 0.05)], 0.006, 0.001).move((0.74, y - 0.004, 1.30))
    m.add(saw, 'metal')
    m.add(box(0.10, 0.030, 0.12, 0.020, 2).move((0.55, y - 0.006, 1.30)), 'madera')
    m.add(ring(0.095, 0.017, 26, 7).move((0, 0, 0), FR).move((0.72, y - 0.01, 0.98)), 'goma')
    m.add(ring(0.070, 0.016, 26, 7).move((0, 0, 0), FR).move((0.72, y - 0.03, 0.98)), 'cobre')
    m.add(box(0.30, 0.20, 0.14, 0.014).move((-0.58, 0.02, 0.78)), 'azul')
    m.add(tube(curve([(-0.68, 0.02, 0.85), (-0.66, 0.02, 0.92), (-0.50, 0.02, 0.92), (-0.48, 0.02, 0.85)], 8), 0.012, 8), 'metal')
    m.add(cyl(0.05, 0.13, seg=16).move((0.35, -0.05, 0.775)), 'ambar')
    m.add(box(0.13, 0.10, 0.10, 0.012).move((0.72, -0.02, 0.76)), 'acero')
    m.add(tube([(0.60, -0.08, 0.77), (0.60, -0.20, 0.77)], 0.010, 6), 'metal')


# ---------------------------------------------------------------- dormitorios y enfermería

def cot(m, surf, med):
    """Cabecero en +Y. La superficie coincide con cotLayout de src/core/posture.ts."""
    w, d = 0.90, 1.90
    for sx in (1, -1):
        for sy in (1, -1):
            m.add(box(0.07, 0.07, surf - 0.18, 0.014).move((sx * 0.39, sy * 0.87, (surf - 0.18) / 2)), 'metal')
    m.add(box(w, d, 0.10, 0.026, 3, 0.2).move((0, 0, surf - 0.19)), 'casco_nave')
    m.add(box(w - 0.24, d - 0.10, surf - 0.30, 0.020, 2, 0.2).move((0, 0, (surf - 0.30) / 2 + 0.02)), 'plastico' if not med else 'borde_nave')
    g = box(w - 0.05, d - 0.07, 0.15, 0.050, 4, 0.09)
    m.add(g.move((0, 0, surf - 0.075)), 'sabana')
    p = box(0.62, 0.36, 0.13, 0.060, 4, 0.05).warp(lambda q: (q.x, q.y, q.z + 0.10 * abs(q.x) ** 1.5 - 0.02 * math.exp(-(q.x ** 2 + q.y ** 2) / 0.02)))
    m.add(p.move((0, 0.614, surf + 0.045)), 'sabana', None, 1.08)
    m.add(box(0.96, 0.075, 0.48, 0.030, 3, 0.16).move((0, 0.945, surf + 0.02)), 'casco_nave')
    m.add(box(0.50, 0.018, 0.024, 0.006, 1).move((0, 0.900, surf + 0.19)), 'luz')


@prop('bed')
def _(m):
    s = 0.526
    cot(m, s, False)

    def blanket(u, v):
        x = (u - 0.5) * 1.04
        y = lerp(0.24, -0.93, v)
        ed = max(0, abs(x) - 0.41) / 0.11
        z = s + 0.030 + 0.012 * sin(x * 17 + y * 6) + 0.014 * fbm((x, y, 1), 5, 2) - 0.22 * ed ** 1.4 - 0.10 * max(0, v - 0.93) / 0.07
        return (max(-0.475, min(0.475, x)), y, z)
    m.add(sheet(blanket, 26, 26, double=False), 'tela_cama')
    m.add(tube([(-0.44, 0.24, s + 0.045), (0, 0.245, s + 0.055), (0.44, 0.24, s + 0.045)], 0.034, 10, flat=0.6), 'sabana')
    m.add(box(0.30, 0.014, 0.13, 0.010).move((0, -0.958, 0.30)), 'negro')
    for x in (-0.2, 0.2):
        m.add(box(0.34, 0.016, 0.16, 0.012, 2, 0.14).move((x, -0.952, 0.18)), 'casco_nave', None, 0.9)
    m.add(box(0.18, 0.13, 0.012, 0.004).move((0.30, 0.86, s + 0.262)), 'madera')
    m.add(box(0.09, 0.065, 0.022, 0.004).move((0.30, 0.86, s + 0.280), rot(0, 0, 0.4)), 'azul')


@prop('edredon')
def _(m):
    """Manta con alguien debajo. Origen en la superficie del colchón y centro de la cama."""
    def blanket(u, v):
        x = (u - 0.5) * 1.06
        y = lerp(0.20, -0.95, v)
        ed = max(0, abs(x) - 0.42) / 0.11
        body = math.exp(-(x / 0.235) ** 4) * (0.255 * smooth(1.0, 0.82, v) + 0.0)
        leg = 0.045 * math.exp(-((abs(x) - 0.11) / 0.075) ** 2) * smooth(0.35, 0.6, v) * smooth(1.0, 0.9, v)
        feet = 0.10 * math.exp(-((v - 0.86) / 0.05) ** 2) * math.exp(-(x / 0.20) ** 4)
        z = 0.030 + body * lerp(1.0, 0.62, smooth(0.0, 0.7, v)) + leg + feet + 0.012 * sin(x * 21 + y * 9) + 0.018 * fbm((x, y, 4), 5, 2) - 0.24 * ed ** 1.4
        return (max(-0.48, min(0.48, x)), y, z)
    m.add(sheet(blanket, 34, 34, double=False), 'tela_cama')
    m.add(tube(curve([(-0.44, 0.20, 0.05), (-0.25, 0.205, 0.17), (0, 0.21, 0.305), (0.25, 0.205, 0.17), (0.44, 0.20, 0.05)], 14), 0.036, 10, flat=0.6), 'sabana')


@prop('medBed')
def _(m):
    s = 0.621
    cot(m, s, True)
    m.add(box(0.84, 0.95, 0.026, 0.012, 3, 0.1).move((0, -0.42, s + 0.010)), 'tela_cama')
    for sx in (1, -1):
        m.add(tube(curve([(sx * 0.455, 0.30, s - 0.12), (sx * 0.465, 0.30, s + 0.13), (sx * 0.465, 0.20, s + 0.17), (sx * 0.465, -0.50, s + 0.17), (sx * 0.465, -0.60, s + 0.13), (sx * 0.455, -0.60, s - 0.12)], 26), 0.014, 8), 'metal')
    m.add(cyl(0.014, 1.0, seg=8, bev=0).move((-0.40, 0.90, 1.18)), 'metal')
    m.add(tube([(-0.40, 0.90, 1.68), (-0.30, 0.86, 1.68)], 0.010, 6), 'metal')
    m.add(ball(0.055, 0.028, 0.085, 14, 10).move((-0.30, 0.86, 1.56)), 'liquido')
    m.add(tube(curve([(-0.30, 0.86, 1.48), (-0.28, 0.76, 1.1), (-0.30, 0.55, s + 0.08)], 12), 0.005, 5), 'vidrio_t')
    screen(m, 0.28, 0.86, 1.22, 0.32, 0.25, 0.1, 2)
    m.add(tube([(0.28, 0.93, s), (0.28, 0.92, 1.12)], 0.016, 8), 'metal')


@prop('medPod', reach=0.35)
def _(m):
    s = 0.621
    cot(m, s, True)
    for sx in (1, -1):
        m.add(box(0.11, 1.86, 0.34, 0.034, 3, 0.2).move((sx * 0.445, 0, s - 0.03)), 'casco_nave')
        m.add(box(0.040, 1.40, 0.014, 0.005, 1, 0.25).move((sx * 0.445, -0.02, s + 0.145)), 'luz')
    n, k = 16, 12
    rows = []
    for j in range(k + 1):
        y = lerp(0.88, 0.10, j / k)
        rows.append([Vector((0.43 * cos(pi * i / n), y, s + 0.13 + 0.42 * sin(pi * i / n))) for i in range(n + 1)])
    m.add(skin(rows, closed=False, caps=False), 'vidrio_t')
    for y in (0.88, 0.49, 0.10):
        m.add(tube([(0.44 * cos(pi * i / n), y, s + 0.13 + 0.43 * sin(pi * i / n)) for i in range(n + 1)], 0.022, 8), 'metal')
    m.add(box(0.26, 0.014, 0.10, 0.01).move((0, -0.962, s + 0.02)), 'luz')


@prop('medScanner', reach=0.4)
def _(m):
    cabinet(m, 1.86, 0.62, 0.50)
    m.add(box(1.80, 0.52, 0.09, 0.034, 3, 0.16).move((0, 0, 0.55)), 'acolchado')
    rows = [[Vector((x, 0, 0.72)) + rot(0, 0, 0) @ Vector((0, r * cos(a), r * sin(a))) for a in [TAU * i / 44 for i in range(44)]] for x, r in ((-0.17, 0.42), (-0.19, 0.50), (-0.13, 0.57), (0.13, 0.57), (0.19, 0.50), (0.17, 0.42), (-0.17, 0.42))]
    m.add(skin(rows, caps=False, sharp=60).flip(), 'casco_nave')
    for x in (-0.182, 0.182):
        m.add(ring(0.455, 0.011, 48, 6).move((0, 0, 0), (0, pi / 2, 0)).move((x * 1.06, 0, 0.72)), 'luz')
    screen(m, 0.66, 0.22, 0.98, 0.40, 0.32, 0.12, 4)
    m.add(tube([(0.66, 0.26, 0.55), (0.66, 0.27, 0.9)], 0.02, 8), 'metal')
    for a in (0, pi / 2):
        m.add(box(0.13, 0.012, 0.038, 0.005).move((0, 0, 0), rot(0, a, 0)).move((-0.60, -0.318, 0.32)), 'rojo')
    m.add(box(0.60, 0.012, 0.012, 0.003, 1).move((0.45, -0.316, 0.40)), 'luz')


def locker(m, body, badge):
    m.add(box(0.80, 0.68, 0.07, 0.01, 1, 0.2).move((0, 0.03, 0.035)), 'negro')
    m.add(box(0.88, 0.76, 1.42, 0.030, 3, 0.2).move((0, 0.03, 0.78)), body)
    m.add(box(0.90, 0.78, 0.060, 0.020, 2, 0.2).move((0, 0.03, 1.50)), 'borde_nave')
    for s in (1, -1):
        m.add(box(0.395, 0.030, 1.30, 0.014, 2, 0.15).move((s * 0.208, -0.362, 0.78)), body, None, 0.94)
        for z in (1.20, 0.30):
            for i in range(4):
                m.add(box(0.22, 0.012, 0.012, 0.003, 1).move((s * 0.208, -0.380, z + i * 0.034), rot(0.5, 0, 0)), 'negro')
        m.add(box(0.024, 0.036, 0.13, 0.008).move((s * 0.050, -0.392, 0.80)), 'metal')
        m.add(box(0.13, 0.006, 0.040, 0.003, 1).move((s * 0.208, -0.380, 1.09)), 'papel')
    badge(m)


@prop('locker')
def _(m):
    def b(m):
        m.add(box(0.34, 0.012, 0.016, 0.004, 1).move((0.208, -0.384, 1.385)), 'luz')
        m.add(box(0.10, 0.004, 0.12, 0.002, 1).move((-0.20, -0.381, 0.68), rot(0, 0.12, 0)), 'ambar')
        m.add(ball(0.018, 0.006, 0.018, 8, 6).move((-0.21, -0.385, 0.70)), 'negro')
        m.add(box(0.06, 0.004, 0.08, 0.002, 1).move((0.23, -0.381, 0.60), rot(0, -0.2, 0)), 'azul')
        g = box(0.30, 0.24, 0.13, 0.03, 2, 0.08)
        m.add(g.move((-0.15, 0.06, 1.595), rot(0, 0, 0.2)), 'cuero')
    locker(m, 'casco_nave', b)


@prop('secretLocker')
def _(m):
    def b(m):
        m.add(box(0.12, 0.010, 0.18, 0.010).move((0, -0.386, 1.30)), 'negro')
        m.add(text('1', 0.17, 0.008).move((0, -0.396, 1.30)), 'luz_ambar')
        m.add(box(0.30, 0.012, 0.016, 0.004, 1).move((0, -0.384, 1.42)), 'luz_ambar')
        rng = random.Random(2)
        for i in range(6):
            a = i * 0.30
            m.add(tube([(-0.43, -0.385, 1.46), (-0.43 + 0.30 * cos(a), -0.384, 1.46 - 0.30 * sin(a))], 0.0018, 3), 'papel')
        for k in (0.10, 0.17, 0.24):
            m.add(tube([(-0.43 + k * cos(i * 0.30), -0.385, 1.46 - k * sin(i * 0.30)) for i in range(6)], 0.0015, 3), 'papel')
        m.add(cyl(0.034, 0.045, seg=14).move((0, 0, 0), FR).move((0, -0.40, 0.70)), 'laton')
        m.add(ring(0.024, 0.007, 14, 6, pi, 0).move((0, 0, 0), rot(pi / 2, 0, 0)).move((0, -0.40, 0.73)), 'metal')
    locker(m, 'laton', b)


@prop('medkit')
def _(m):
    m.add(cyl(0.040, 0.62, seg=16).move((0, 0.05, 0.34)), 'metal')
    m.add(lathe([(0, 0), (0.26, 0), (0.27, 0.02), (0.06, 0.06), (0, 0.06)], 24).move((0, 0.05, 0)), 'metal')
    m.add(box(0.66, 0.30, 0.58, 0.040, 3, 0.15).move((0, 0.05, 0.90)), 'blanco')
    m.add(box(0.60, 0.030, 0.52, 0.026, 3, 0.15).move((0, -0.110, 0.90)), 'blanco', None, 0.96)
    for a in (0, pi / 2):
        m.add(box(0.28, 0.018, 0.090, 0.010).move((0, 0, 0), rot(0, a, 0)).move((0, -0.128, 0.92)), 'rojo')
    m.add(box(0.12, 0.030, 0.026, 0.008).move((0.0, -0.130, 0.680)), 'metal')
    m.add(box(0.40, 0.050, 0.030, 0.010).move((0, -0.08, 1.215)), 'luz')
    m.add(tube(curve([(-0.13, 0.05, 1.19), (-0.12, 0.05, 1.27), (0.12, 0.05, 1.27), (0.13, 0.05, 1.19)], 10), 0.015, 8), 'negro')


@prop('medCabinet')
def _(m):
    m.add(box(0.80, 0.66, 0.07, 0.01, 1, 0.2).move((0, 0.03, 0.035)), 'negro')
    m.add(box(0.88, 0.70, 0.56, 0.030, 3, 0.2).move((0, 0.05, 0.35)), 'blanco')
    m.add(box(0.88, 0.05, 0.84, 0.014, 2, 0.2).move((0, 0.375, 1.05)), 'blanco')
    for s in (1, -1):
        m.add(box(0.045, 0.70, 0.84, 0.014, 2, 0.2).move((s * 0.418, 0.05, 1.05)), 'blanco')
    m.add(box(0.90, 0.72, 0.050, 0.018, 2, 0.2).move((0, 0.05, 1.485)), 'borde_nave')
    rng = random.Random(12)
    for r in range(3):
        z = 0.66 + r * 0.265
        m.add(box(0.80, 0.60, 0.018, 0.005, 1, 0.2).move((0, 0.07, z)), 'metal')
        for c in range(6):
            x = -0.32 + c * 0.128
            mt = ('ambar', 'azul', 'verde', 'rojo', 'blanco')[rng.randrange(5)]
            if rng.random() < 0.6:
                h = rng.uniform(0.09, 0.15)
                m.add(lathe([(0, 0), (0.038, 0), (0.040, h * 0.8), (0.022, h), (0.022, h + 0.018), (0, h + 0.018)], 12).move((x, -0.10 + 0.05 * rng.random(), z + 0.010)), mt)
            else:
                m.add(box(0.09, 0.08, rng.uniform(0.07, 0.13), 0.005).move((x, -0.08, z + 0.06)), mt)
    m.add(box(0.79, 0.008, 0.80, 0.002, 1, 0.3).move((0, -0.285, 1.05)), 'vidrio_t')
    m.add(box(0.030, 0.026, 0.80, 0.008, 1, 0.3).move((0, -0.290, 1.05)), 'metal')
    m.add(box(0.60, 0.030, 0.026, 0.008).move((0, -0.20, 1.450)), 'luz')
    for a in (0, pi / 2):
        m.add(box(0.17, 0.014, 0.052, 0.006).move((0, 0, 0), rot(0, a, 0)).move((0, -0.306, 0.36)), 'rojo')


@prop('chute')
def _(m):
    m.add(box(0.90, 0.80, 0.08, 0.012, 1, 0.2).move((0, 0.02, 0.04)), 'negro')
    m.add(box(0.90, 0.74, 1.18, 0.040, 3, 0.2).move((0, 0.05, 0.66)), 'borde_nave')
    m.add(box(0.94, 0.78, 0.09, 0.024, 2, 0.2).move((0, 0.05, 1.27)), 'oscuro')
    m.add(box(0.66, 0.040, 0.46, 0.020, 3).move((0, -0.315, 0.86)), 'negro', None, 0.5)
    m.add(frame_plate(0.80, 0.60, 0.075, 0.075, 0.014).move((0, -0.330, 0.86)), 'ambar')
    for i in range(6):
        m.add(box(0.060, 0.010, 0.070, 0.001, 1).warp(lambda p: (p.x + p.z * 0.8, p.y, p.z)).move((-0.31 + i * 0.124, -0.369, 1.123)), 'negro')
        m.add(box(0.060, 0.010, 0.070, 0.001, 1).warp(lambda p: (p.x + p.z * 0.8, p.y, p.z)).move((-0.31 + i * 0.124, -0.369, 0.597)), 'negro')
    m.add(plate([(-0.31, 0), (0.31, 0), (0.31, 0.30), (-0.31, 0.30)], 0.026, 0.008).move((0, -0.40, 0.64), rot(0.75, 0, 0)), 'acero')
    m.add(tube(curve([(-0.13, -0.60, 0.80), (-0.13, -0.64, 0.83), (0.13, -0.64, 0.83), (0.13, -0.60, 0.80)], 10), 0.014, 8), 'metal')
    m.add(box(0.44, 0.016, 0.10, 0.010).move((0, -0.325, 0.30)), 'visor')
    m.add(text('RESIDUOS', 0.066, 0.005).move((0, -0.336, 0.298)), 'luz_ambar')
    for s in (1, -1):
        m.add(ball(0.030, 0.030, 0.030, 12, 8).move((s * 0.34, -0.10, 1.335)), 'luz')
        m.add(cyl(0.040, 0.03, seg=14).move((s * 0.34, -0.10, 1.32)), 'negro')


@prop('station', reach=0.35)
def _(m):
    """Estación del conserje: el rincón de MOP-13."""
    m.add(box(1.84, 0.78, 0.09, 0.014, 1, 0.25).move((0, 0.03, 0.045)), 'negro')
    m.add(box(1.90, 0.10, 1.52, 0.030, 3, 0.2).move((0, 0.38, 0.82)), 'borde_nave')
    for s in (1, -1):
        m.add(box(0.075, 0.76, 1.52, 0.026, 2, 0.22).move((s * 0.915, 0.05, 0.82)), 'ambar')
        m.add(box(0.016, 0.020, 0.90, 0.006, 1, 0.25).move((s * 0.915, -0.338, 0.85)), 'luz')
    m.add(box(1.92, 0.80, 0.10, 0.030, 3, 0.2).move((0, 0.05, 1.61)), 'ambar')
    for i in range(12):
        m.add(box(0.085, 0.006, 0.055, 0.001, 1).warp(lambda p: (p.x + p.z * 0.8, p.y, p.z)).move((-0.85 + i * 0.155, -0.356, 1.61)), 'negro')
    # techo visto desde la cubierta
    m.add(box(1.20, 0.46, 0.030, 0.016, 2, 0.2).move((-0.16, 0.06, 1.672)), 'plastico')
    m.add(text('MOP 13', 0.27, 0.014).move((0, 0, 0), rot(-pi / 2, 0, 0)).move((-0.16, 0.06, 1.692)), 'luz_ambar')
    m.add(cyl(0.085, 0.05, seg=20).move((0.68, 0.06, 1.68)), 'negro')
    m.add(ball(0.070, 0.070, 0.075, 18, 12).move((0.68, 0.06, 1.72)), 'luz')
    # encimera con pila y grifo
    m.add(box(1.00, 0.64, 0.58, 0.026, 3, 0.2).move((-0.40, 0.04, 0.38)), 'casco_nave')
    m.add(box(1.04, 0.70, 0.045, 0.014, 2, 0.2).move((-0.40, 0.02, 0.69)), 'metal')
    m.add(box(0.44, 0.36, 0.030, 0.014, 2).move((-0.58, 0.0, 0.704)), 'oscuro')
    m.add(box(0.38, 0.30, 0.014, 0.006, 1).move((-0.58, 0.0, 0.715)), 'charco', None, 1, lambda p: (0.30, 0.66, 0.85))
    m.add(tube(curve([(-0.58, 0.26, 0.71), (-0.58, 0.26, 0.98), (-0.58, 0.12, 1.02), (-0.58, 0.04, 0.92)], 14), 0.020, 10), 'metal')
    for s in (1, -1):
        m.add(box(0.44, 0.020, 0.40, 0.016, 2, 0.14).move((-0.40 + s * 0.24, -0.290, 0.38)), 'casco_nave', None, 0.94)
        m.add(box(0.020, 0.026, 0.13, 0.007).move((-0.40 + s * 0.055, -0.308, 0.42)), 'metal')
    # estante con botes y guantes
    m.add(box(0.98, 0.22, 0.026, 0.008, 2, 0.2).move((-0.40, 0.24, 1.14)), 'metal')
    for i, mt in enumerate(('verde', 'azul', 'rojo', 'blanco', 'ambar', 'verde')):
        x = -0.80 + i * 0.155
        m.add(lathe([(0, 0), (0.044, 0), (0.046, 0.12), (0.018, 0.16), (0.018, 0.18), (0, 0.18)], 14).move((x, 0.22, 1.153)), mt)
        m.add(box(0.030, 0.060, 0.030, 0.008).move((x, 0.20, 1.345)), 'blanco' if mt != 'blanco' else 'rojo')
        m.add(lathe([(0.0465, 0.03), (0.048, 0.031), (0.048, 0.085), (0.0465, 0.086)], 14).move((x, 0.22, 1.153)), 'papel')
    screen(m, -0.18, 0.28, 0.93, 0.36, 0.24, 0.05, 6)
    # cubo con escurridor y ruedas
    c = Vector((0.36, -0.08, 0.10))
    m.add(lathe([(0, 0.05), (0.165, 0.05), (0.215, 0.40), (0.230, 0.41), (0.230, 0.44), (0.205, 0.44), (0.195, 0.36), (0, 0.36)], 28).move(c), 'ambar')
    m.add(cyl(0.192, 0.005, seg=24, bev=0).move(c + Vector((0, 0, 0.375))), 'charco', None, 1, lambda p: (0.34, 0.40, 0.36))
    m.add(box(0.36, 0.20, 0.10, 0.018, 2).move(c + Vector((0, 0.10, 0.48))), 'negro')
    m.add(tube([c + Vector((0.16, 0.12, 0.50)), c + Vector((0.27, 0.02, 0.74))], 0.016, 8), 'metal')
    m.add(cyl(0.024, 0.09, seg=12).move(c + Vector((0.285, 0.008, 0.78)), rot(0.4, 0.42, 0)), 'negro')
    for a in (0.6, 2.5, 3.8, 5.6):
        m.add(ball(0.034, 0.018, 0.034, 12, 8).move(c + Vector((0.17 * cos(a), 0.17 * sin(a), 0.030))), 'goma')
    # fregonas y escoba colgadas
    m.add(box(0.66, 0.050, 0.045, 0.012).move((0.52, 0.32, 1.42)), 'metal')
    for i, (x, col) in enumerate(((0.34, 'ambar'), (0.55, 'azul'), (0.76, 'rojo'))):
        m.add(cyl(0.013, 1.05, seg=10, bev=0).move((x, 0.27, 0.93)), 'madera' if i == 1 else 'metal')
        m.add(cyl(0.022, 0.20, seg=12).move((x, 0.27, 1.40)), col)
        if i == 1:
            m.add(box(0.19, 0.055, 0.045, 0.012).move((x, 0.27, 0.40)), 'azul')
            for k in range(9):
                m.add(spike((x - 0.08 + k * 0.02, 0.27, 0.39), (x - 0.10 + k * 0.025, 0.26, 0.24), 0.011, 5, n=2), 'pan')
        else:
            m.add(cyl(0.034, 0.05, seg=12).move((x, 0.27, 0.42)), col)
            for k in range(12):
                a = TAU * k / 12
                m.add(tube(curve([(x + 0.02 * cos(a), 0.27 + 0.02 * sin(a), 0.41), (x + 0.060 * cos(a), 0.26 + 0.045 * sin(a), 0.34), (x + 0.055 * cos(a), 0.25 + 0.05 * sin(a), 0.17)], 5), 0.012, 5), 'fleco')
    for s in (1, -1):
        g = fuse([ball(0.035, 0.018, 0.055).move((0, 0, 0))] + [tube([((k - 1.5) * 0.017, 0, 0.04), ((k - 1.5) * 0.021, 0, 0.10)], 0.010, 7) for k in range(4)], 0.008, 1, 260)
        m.add(g.move((-0.90 + 0.045, -0.20 - s * 0.09, 1.20), rot(pi, 0, pi / 2)), 'ambar')


# ---------------------------------------------------------------- averías

@prop('averia_panel', reach=0.25)
def _(m):
    """Cuadro eléctrico empotrado; la cara toca y = 0."""
    m.add(box(0.70, 0.16, 0.78, 0.026, 3, 0.16).move((0, 0.05, 0)), 'plastico')
    m.add(frame_plate(0.74, 0.82, 0.045, 0.060, 0.012).move((0, -0.040, 0)), 'metal')
    screen(m, 0, -0.042, 0.15, 0.48, 0.30, 0, 3, False)
    for i in range(5):
        m.add(box(0.050, 0.040, 0.085, 0.010).move((-0.20 + i * 0.10, -0.055, -0.13)), 'negro')
        m.add(box(0.026, 0.050, 0.036, 0.006).move((-0.20 + i * 0.10, -0.066, -0.115 if i % 2 else -0.145)), 'ambar' if i % 2 else 'metal')
    m.add(box(0.46, 0.012, 0.020, 0.004, 1).move((0, -0.045, -0.235)), 'luz')
    m.add(plate([(0, 0.055), (0.050, -0.032), (-0.050, -0.032)], 0.006, 0.001).move((0.24, -0.050, -0.30)), 'ambar')


@prop('averia_tubo', reach=0.25)
def _(m):
    m.add(box(0.62, 0.05, 0.80, 0.020, 2, 0.2).move((0, 0.08, 0)), 'oscuro')
    m.add(tube(curve([(0, 0.02, -0.46), (0, -0.05, -0.30), (0, -0.05, 0.30), (0, 0.02, 0.46)], 16), 0.075, 16), 'cobre')
    for z in (-0.24, 0.24):
        m.add(cyl(0.105, 0.045, seg=20).move((0, -0.05, z)), 'oscuro')
        for k in range(6):
            a = TAU * k / 6
            m.add(cyl(0.010, 0.056, seg=6, bev=0).move((0.088 * cos(a), -0.05 + 0.088 * sin(a), z)), 'laton')
    m.add(cyl(0.034, 0.10, seg=14).move((0, 0, 0), FR).move((0, -0.14, 0)), 'metal')
    m.add(ring(0.150, 0.018, 34, 8).move((0, 0, 0), FR).move((0, -0.19, 0)), 'rojo')
    for k in range(3):
        m.add(box(0.28, 0.018, 0.024, 0.006).move((0, 0, 0), rot(0, k * pi / 3, 0)).move((0, -0.19, 0)), 'rojo')
    m.add(cyl(0.030, 0.030, seg=14).move((0, 0, 0), FR).move((0, -0.19, 0)), 'laton')
    m.add(cyl(0.062, 0.030, seg=20).move((0, 0, 0), FR).move((0.23, 0.03, 0.26)), 'laton')
    m.add(cyl(0.050, 0.036, seg=20).move((0, 0, 0), FR).move((0.23, 0.03, 0.26)), 'luz', None, 0.8)


@prop('brecha', reach=0.25)
def _(m):
    """Desgarro en el casco con el vacío detrás."""
    rng = random.Random(4)
    n = 15
    R = [0.21 + 0.10 * rng.random() for _ in range(n)]
    poly = [(R[i] * cos(TAU * i / n), 1.15 * R[i] * sin(TAU * i / n)) for i in range(n)]
    m.add(plate(poly, 0.01, 0).move((0, -0.012, 0)), 'negro', None, 0.05)
    for i in range(22):
        a, r = rng.uniform(0, TAU), rng.uniform(0.02, 0.19)
        m.add(box(0.007, 0.004, 0.007, 0, 1).move((r * cos(a), -0.018, r * sin(a))), 'luz_blanca', None, rng.uniform(0.4, 1))
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        c = Vector(((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2))
        t = c.normalized()
        tip = c * rng.uniform(1.0, 1.22) + Vector((0, -rng.uniform(0.10, 0.22), 0))
        v = [Vector((a[0], 0, a[1])) * 1.05, Vector((b[0], 0, b[1])) * 1.05, tip, c * 1.32]
        g = Geo([v[0], v[1], v[2], v[3] + Vector((0, 0.012, 0))], [(0, 1, 2), (1, 3, 2), (3, 0, 2)], None, 20)
        m.add(g, 'acero', None, 0.9)
    m.add(ring(0.33, 0.012, 40, 6).move((0, 0, 0), FR).move((0, -0.02, 0), s=(1, 1, 1.14)), 'luz_roja')


@prop('parche', reach=0.25)
def _(m):
    m.add(box(0.72, 0.034, 0.80, 0.020, 2, 0.14).move((0, -0.02, 0), rot(0, 0.05, 0)), 'acero')
    g = box(0.56, 0.05, 0.62, 0.04, 3, 0.06)
    bumpy(g, lambda p, n: 0.014 * fbm(p, 14, 3))
    m.add(g.move((0, -0.035, 0)), 'papel', None, 1.1)
    for x in (-0.31, 0.31):
        for z in (-0.35, 0, 0.35):
            m.add(bolt(x, z, -0.045, 0.022), 'metal')
    m.add(box(0.60, 0.012, 0.055, 0.003, 1).move((0, -0.068, 0), rot(0, 0.75, 0)), 'ambar')
    m.add(box(0.60, 0.012, 0.055, 0.003, 1).move((0, -0.066, 0), rot(0, -0.75, 0)), 'ambar')


# ---------------------------------------------------------------- objetos sueltos

@prop('bolsa_cuerpo')
def _(m):
    g = fuse([ball(0.20, 0.26, 0.13).move((0, 0.25, 0.13)), ball(0.16, 0.18, 0.13).move((0, 0.52, 0.13)), ball(0.18, 0.30, 0.12).move((0, -0.10, 0.12)), ball(0.15, 0.24, 0.10).move((0, -0.42, 0.11)), ball(0.13, 0.10, 0.13).move((0, -0.60, 0.13))], 0.022, 5, 2200)
    g.warp(lambda p: (p.x, p.y, max(p.z, 0.006)))
    bumpy(g, lambda p, n: 0.014 * fbm(p, 12, 3))
    m.add(g, 'azul', None, 0.45)
    top = curve([(0, 0.66, 0.20), (0, 0.45, 0.268), (0, 0.20, 0.265), (0, -0.15, 0.245), (0, -0.45, 0.218), (0, -0.66, 0.225)], 30)
    m.add(tube(top, 0.010, 6), 'laton')
    for y in (0.25, -0.30):
        m.add(tube(curve([(-0.215, y, 0.05), (-0.17, y, 0.20), (0, y, 0.275), (0.17, y, 0.20), (0.215, y, 0.05)], 12), 0.020, 6, flat=0.4), 'negro')
    m.add(box(0.10, 0.07, 0.006, 0.003, 1).move((0.06, 0.02, 0.268), rot(0.1, 0.1, 0.3)), 'papel')


@prop('bloque_hielo', reach=0.3)
def _(m):
    g = box(0.70, 0.70, 0.80, 0.05, 1, 0.22)
    g.v = [p * (1 + 0.16 * noise.noise(p * 3.1)) for p in g.v]
    g.sharp = 20
    m.add(g.move((0, 0, 0.40)), 'hielo')
    rng = random.Random(7)
    for i in range(12):
        a = TAU * i / 12
        m.add(spike((0.33 * cos(a), 0.33 * sin(a), 0.0), (0.46 * cos(a), 0.46 * sin(a), rng.uniform(0.12, 0.34)), 0.07, 5, n=2), 'blanco', None, 1.0, lambda p: (0.75, 0.95, 1.05))


@prop('espuma_bulto')
def _(m):
    rng = random.Random(3)
    blobs = [ball(rng.uniform(0.13, 0.24), seg=14, rings=10).move((rng.uniform(-0.24, 0.24), rng.uniform(-0.24, 0.24), rng.uniform(0.10, 0.52))) for _ in range(14)]
    g = fuse(blobs, 0.030, 3, 2200)
    bumpy(g, lambda p, n: 0.014 * fbm(p, 18, 2))
    m.add(g, 'papel', None, 1.15, lambda p: (0.95, 1.0, 1.08))


@prop('calcetin')
def _(m):
    g = fuse([tube(curve([(0, 0.10, 0.30), (0, 0.08, 0.17), (0, 0.02, 0.08), (0, -0.12, 0.055), (0, -0.20, 0.05)], 10), lambda t: 0.052 + 0.006 * sin(t * 5), 12)], 0.012, 2, 700)
    m.add(g, 'rojo', None, 1.1, lambda p: 1 if int((p.z + p.y * 0.0) * 28) % 2 else (0.95, 2.6, 2.6))
    m.add(ball(0.056, 0.05, 0.045, 12, 8).move((0, -0.185, 0.052)), 'papel')
    m.add(ring(0.055, 0.012, 18, 6).move((0, 0.102, 0.30)), 'papel')


@prop('caja_negra')
def _(m):
    m.add(box(0.30, 0.24, 0.20, 0.030, 3, 0.1).move((0, 0, 0.11)), 'ambar')
    m.add(box(0.31, 0.10, 0.21, 0.014, 2, 0.1).move((0, 0, 0.11)), 'negro')
    m.add(ball(0.03, seg=12, rings=8).move((0, 0, 0.23)), 'luz_verde')


def catalogue():
    return {n: (f, KW[n]) for n, f in D.items()}


def build(names=None):
    coll = collection('Muebles')
    out = []
    for n, (fn, kw) in catalogue().items():
        if names and n not in names:
            continue
        m = Model(n)
        fn(m)
        k = {'reach': 0.35, 'rays': 28, **kw}
        for glass in (False, True):
            ob = m.build(coll, glass=glass, ground=not n.endswith('_giro') and not n.startswith(('averia', 'brecha', 'parche')), **k)
            if ob:
                ob.name = ob.data.name = n + ('_vidrio' if glass else '')
                out.append(ob)
    return out


if __name__ == '__main__':
    reset()
    SAMPLE[1], SAMPLE[2], SAMPLE[8], SAMPLE[9] = 0xcfd8d6, 0x5df0a0, 0x7f93a3, 0x375c86
    if 'export' in sys.argv:
        made = build()
        export(made, 'muebles')
        for i, o in enumerate(made):
            o.location = ((i % 9) * 4.2, (i // 9) * 3, 0)
        save_blend('muebles')
    if 'ver' in sys.argv:
        A = [n for n in D if not n.endswith('_giro')]
        for tag, names, cols, sx, sy, cam, tgt in (('muebles1', A[:16], 5, 2.6, 2.3, (0, -10.5, 8.2), (0, 2.6, 0.2)), ('muebles2', A[16:], 6, 1.75, 2.3, (0, -9.5, 7.6), (0, 2.4, 0.2))):
            made = build(names)
            by = {}
            for o in made:
                by.setdefault(o.name.replace('_vidrio', ''), []).append(o)
            x = y = 0.0
            row, i, w = [], 0, 0
            W = {'holoTable': 4, 'counter': 4, 'bench': 3, 'plantBed': 3, 'console': 2, 'gravityGen': 2, 'reactor': 2, 'pipes': 2, 'toolrack': 2, 'station': 2, 'medScanner': 2, 'table': 2}
            lim = {'muebles1': 12.5, 'muebles2': 11.5}[tag]
            rows = [[]]
            tot = 0
            for n in by:
                ww = W.get(n, 1) + 0.35
                if tot + ww > lim:
                    rows.append([])
                    tot = 0
                rows[-1].append((n, ww))
                tot += ww
            for r, rw in enumerate(rows):
                x = -sum(q for _, q in rw) / 2
                for n, ww in rw:
                    for o in by[n]:
                        o.location = (x + ww / 2, r * sy, 0.6 if n.startswith(('averia', 'brecha', 'parche')) else 0)
                    x += ww
            studio(cam, tgt, f'/home/claude/work/m_{tag}.png', (1700, 1000), 20, 42, sun=16, bg=(0.10, 0.13, 0.16))
            for o in made:
                bpy.data.objects.remove(o)
