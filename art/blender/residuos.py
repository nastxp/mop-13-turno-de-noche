"""Un modelo por residuo, con los colores de src/data/residues.ts y silueta, espesor y restos propios."""
import math
import os
import re
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import muebles  # noqa: F401  (materiales comunes)
from kit import *  # noqa: F403

sin, cos, pi = math.sin, math.cos, math.pi
SRC = os.path.join(ROOT, '..', '..', 'src', 'data', 'residues.ts')
DATA = {m[0]: m[1:4] for m in re.findall(r"id: '(\w+)', name: '[^']*', colors: \['(#\w+)', '(#\w+)', '(#\w+)'\]", open(SRC, encoding='utf8').read())}
MAKE = {}


def res(n, rough=0.1, metal=0.0, glow=0.0, grain='liso', scale=3.0, grime=0.3):
    """Registra los tres tonos del residuo como materiales: a = base, b = sombra, c = brillo."""
    for k, c in zip('abc', DATA[n]):
        MATS[f'{n}_{k}'] = Mat(c, rough if k != 'c' else rough * 0.8, metal, grain=grain, glow=glow * (1.0 if k != 'b' else 0.4), grime=grime, scale=scale)

    def d(fn):
        MAKE[n] = fn
        return fn
    return d


def blot(lobes, r, squash=0.86):
    """Contorno del charco: suma de armónicos (n, amplitud, fase)."""
    return lambda a: r * (1 + sum(k * sin(n * a + f) for n, k, f in lobes))


def pool(m, edge, mt, thick=0.018, squash=0.86, dome=0.8, shade=None, seg=64):
    rows = []
    for k, z in ((1.0, 0.001), (0.985, thick * 0.62), (0.94, thick * 0.95), (0.80, thick), (0.55, thick * (dome + 1) / 2), (0.28, thick * dome), (0.0, thick * dome)):
        rows.append([Vector((edge(a) * k * cos(a), edge(a) * k * sin(a) * squash, z)) for a in [TAU * i / seg for i in range(seg)]])
    m.add(skin(rows, caps=False, sharp=180), mt, None, 1, shade)


def drops(m, edge, mt, n, seed, lo=0.012, hi=0.045, far=1.5, thick=0.014, squash=0.86):
    rng = random.Random(seed)
    for _ in range(n):
        a = rng.uniform(0, TAU)
        d = edge(a) * rng.uniform(1.12, far)
        s = rng.uniform(lo, hi)
        m.add(ball(s * rng.uniform(1, 1.7), s * 0.85, thick, 12, 6).move((d * cos(a), d * sin(a) * squash, 0.002), rot(0, 0, a)), mt)


def scatter(m, n, r, fn, seed=1):
    rng = random.Random(seed)
    for i in range(n):
        a, q = rng.uniform(0, TAU), r * math.sqrt(rng.random())
        fn(i, q * cos(a), q * sin(a), rng)


def bubbles(m, mt, n, r, seed, lo=0.014, hi=0.050, z=0.018):
    def f(i, x, y, rng):
        s = rng.uniform(lo, hi)
        m.add(ball(s, s, s * 0.8, 12, 8).move((x, y, z + s * 0.25)), mt)
    scatter(m, n, r, f, seed)


def cup_on_side(m, x, y, a):
    P = lambda g: g.move((0, 0, 0), rot(0, 1.50, a)).move((x, y, 0.048))
    m.add(P(lathe([(0, 0), (0.034, 0), (0.046, 0.105), (0.049, 0.110), (0.043, 0.110), (0.040, 0.08), (0.030, 0.008), (0, 0.008)], 18)), 'papel')
    m.add(P(lathe([(0.0395, 0.034), (0.0432, 0.034), (0.0462, 0.074), (0.0425, 0.074)], 18)), 'rojo')


# ---------------------------------------------------------------- líquidos

@res('agua', 0.05)
def _(m):
    """Lámina fina y ancha con ondas concéntricas."""
    e = blot(((2, 0.16, 0.4), (3, 0.10, 2.0), (5, 0.05, 1.0)), 0.44)
    pool(m, e, 'agua_a', 0.009, 0.80, 0.9, lambda p: lerp(1.15, 0.62, smooth(0.38, 0.05, math.hypot(p.x, p.y))))
    for r, c in ((0.10, (0.06, 0.04)), (0.17, (0.06, 0.04)), (0.07, (-0.20, -0.08))):
        m.add(ring(r, 0.0035, 40, 5).move((c[0], c[1], 0.0085), None, (1, 0.8, 1)), 'agua_c')
    drops(m, e, 'agua_a', 12, 3, 0.010, 0.035, 1.35, 0.008, 0.80)


@res('cafe', 0.10, grime=0.1)
def _(m):
    """Derrame alargado con el cerco seco y el vaso volcado."""
    e = lambda a: 0.30 * (1 + 0.62 * max(0, cos(a - 0.3)) ** 2 + 0.10 * sin(a * 5) + 0.05 * sin(a * 9 + 1))
    pool(m, lambda a: e(a) * 1.10, 'cafe_c', 0.0035, 0.80, 1.0, lambda p: 0.55)
    pool(m, e, 'cafe_a', 0.013, 0.80, 0.8, lambda p: lerp(1.2, 0.5, smooth(0.32, 0.05, math.hypot(p.x, p.y))))
    drops(m, e, 'cafe_a', 13, 9, 0.010, 0.032, 1.7, 0.010, 0.80)
    cup_on_side(m, -0.20, -0.05, pi)
    m.add(ring(0.052, 0.0045, 24, 5).move((-0.32, 0.17, 0.004)), 'cafe_a')
    for i in range(3):
        m.add(ball(0.030 - 0.007 * i, 0.012, 0.004, 12, 5).move((0.04 + i * 0.09, 0.02 + 0.03 * i, 0.013), rot(0, 0, 0.5)), 'cafe_c')


@res('baba', 0.05, glow=0.10)
def _(m):
    """Moco grueso con burbujas y estalactitas al revés."""
    e = blot(((4, 0.20, 0.2), (7, 0.10, 1.4), (3, 0.08, 0)), 0.36)
    pool(m, e, 'baba_a', 0.052, 0.9, 1.05, lambda p: lerp(0.65, 1.15, smooth(0.0, 0.05, p.z)))
    drops(m, e, 'baba_a', 8, 2, 0.025, 0.060, 1.35, 0.034, 0.9)
    bubbles(m, 'baba_c', 13, 0.26, 5, 0.014, 0.046, 0.046)
    for a, h in ((0.5, 0.17), (2.3, 0.12), (4.0, 0.20), (5.3, 0.10)):
        x, y = 0.17 * cos(a), 0.15 * sin(a)
        m.add(lathe([(0.055, 0), (0.026, h * 0.35), (0.010, h * 0.8), (0.016, h * 0.93), (0, h)], 12, sharp=180).move((x, y, 0.040)), 'baba_a')


@res('aceite', 0.03, metal=0.35, grime=0)
def _(m):
    """Negro espejo con irisaciones."""
    e = blot(((2, 0.10, 1.0), (3, 0.09, 0.2), (6, 0.03, 0)), 0.42)
    pal = ((0.35, 0.10, 0.75), (0.05, 0.45, 0.85), (0.10, 0.75, 0.45), (0.85, 0.65, 0.12), (0.80, 0.18, 0.45))

    def sheen(p):
        r = math.hypot(p.x, p.y / 0.86) / 0.42 + 0.10 * fbm(p, 6, 2)
        t = (r * 7.5) % len(pal)
        a, b = pal[int(t)], pal[(int(t) + 1) % len(pal)]
        k = smooth(0.38, 0.62, r) * (1 - smooth(0.92, 1.05, r))
        return tuple(1 + k * 9 * lerp(a[i], b[i], t % 1) for i in range(3))
    rows = [[Vector((e(a) * k * cos(a), e(a) * k * sin(a) * 0.86, z)) for a in [TAU * i / 72 for i in range(72)]] for k, z in [(1.0, 0.001), (0.985, 0.009)] + [(0.97 - 0.97 * i / 22, 0.0125) for i in range(23)]]
    m.add(skin(rows, caps=False, sharp=180), 'aceite_a', None, 1, sheen)
    drops(m, e, 'aceite_a', 7, 6, 0.014, 0.036, 1.3, 0.010)
    m.add(cyl(0.030, 0.018, seg=6, bev=0.004).move((0.20, -0.16, 0.018), rot(0.2, 0.1, 0)), 'metal')


@res('aguas', 0.22, grime=1.0)
def _(m):
    """Agua fecal: grumos, papel empapado y burbujas."""
    e = blot(((3, 0.13, 1.7), (5, 0.10, 0.6), (8, 0.05, 2)), 0.43)
    pool(m, e, 'aguas_a', 0.016, 0.88, 0.9, lambda p: 0.7 + 0.8 * (0.5 + 0.5 * fbm(p, 8, 3)))
    drops(m, e, 'aguas_b', 11, 4, 0.014, 0.045, 1.4, 0.012)

    def f(i, x, y, rng):
        s = rng.uniform(0.022, 0.050)
        g = ball(s * 1.5, s, s * 0.6, 10, 7)
        bumpy(g, lambda p, n: 0.3 * s * fbm(p, 1 / s, 2))
        m.add(g.move((x, y, 0.016), rot(0, 0, rng.uniform(0, 6))), 'aguas_b')
    scatter(m, 8, 0.30, f, 7)
    for k in range(3):
        a = k * 2.1 + 0.4
        m.add(sheet(lambda u, v, a=a: ((0.10 + 0.13 * v) * cos(a) - (u - 0.5) * 0.09 * sin(a), (0.10 + 0.13 * v) * sin(a) + (u - 0.5) * 0.09 * cos(a), 0.022 + 0.014 * sin(v * 9 + k)), 3, 8), 'papel', None, 0.8)
    bubbles(m, 'aguas_c', 10, 0.32, 3, 0.008, 0.022, 0.014)


@res('quimico', 0.05, glow=0.14)
def _(m):
    """Matraz roto y espuma de reacción."""
    e = blot(((5, 0.14, 0.3), (3, 0.08, 1), (9, 0.05, 0)), 0.38)
    pool(m, e, 'quimico_a', 0.018, 0.9, 0.85, lambda p: lerp(1.25, 0.7, smooth(0.36, 0.05, math.hypot(p.x, p.y))))
    drops(m, e, 'quimico_a', 9, 8, 0.012, 0.040, 1.5)
    bubbles(m, 'quimico_c', 22, 0.17, 4, 0.010, 0.038, 0.016)
    m.add(lathe([(0.075, 0.0), (0.030, 0.10), (0.022, 0.135), (0.022, 0.19), (0.030, 0.195), (0.030, 0.205), (0.018, 0.205), (0.018, 0.13), (0.070, 0.0)], 18).move((0.16, 0.10, 0.045), rot(0.2, 1.35, 0.7)), 'hielo')
    for i in range(6):
        a = i * 1.1
        m.add(plate([(0, 0), (0.05, 0.012), (0.018, 0.055)], 0.004, 0).move((0.06 + 0.10 * cos(a), 0.10 + 0.09 * sin(a), 0.020), rot(-1.2 + 0.2 * i, 0.4 * i, a)), 'hielo')


@res('mucosidad', 0.04, glow=0.10)
def _(m):
    """Cuerdas viscosas entre goterones."""
    blobs = [(0, 0, 0.21), (0.27, 0.11, 0.115), (-0.25, 0.15, 0.13), (-0.16, -0.23, 0.10), (0.20, -0.22, 0.12), (0.02, 0.29, 0.085)]
    for i, (x, y, r) in enumerate(blobs):
        g = lathe([(r, 0), (r * 0.97, 0.016), (r * 0.7, 0.040), (0, 0.052)][::-1], 28, sharp=180).flip()
        g.warp(lambda p, i=i: (p.x * (1 + 0.10 * sin(3 * math.atan2(p.y, p.x) + i)), p.y, p.z))
        m.add(g.move((x, y, 0.001)), 'mucosidad_a', None, 1, lambda p: lerp(0.7, 1.15, smooth(0, 0.05, p.z)))
    for i, j in ((0, 1), (0, 2), (0, 3), (0, 4), (2, 5), (1, 5), (3, 4)):
        a, b = blobs[i], blobs[j]
        mid = Vector(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.028))
        m.add(tube(curve([(a[0], a[1], 0.036), mid, (b[0], b[1], 0.034)], 8), lambda t: 0.013 + 0.018 * abs(2 * t - 1) ** 2, 8), 'mucosidad_a')
    bubbles(m, 'mucosidad_c', 9, 0.16, 2, 0.012, 0.034, 0.042)


@res('acido', 0.05, glow=0.24)
def _(m):
    """Charco que hierve dentro de un cráter corroído."""
    e = blot(((7, 0.13, 0), (4, 0.09, 1), (11, 0.05, 2)), 0.36)
    rng = random.Random(3)
    pool(m, lambda a: e(a) * (1.20 + 0.10 * sin(a * 17)), 'negro', 0.010, 0.9, 1.0, lambda p: 0.6)
    pool(m, e, 'acido_a', 0.014, 0.9, 0.8, lambda p: lerp(0.75, 1.3, smooth(0.36, 0.05, math.hypot(p.x, p.y))))
    bubbles(m, 'acido_c', 20, 0.28, 8, 0.010, 0.042, 0.010)
    for i in range(9):
        a = TAU * i / 9 + rng.uniform(-0.2, 0.2)
        d = e(a) * 1.18
        m.add(spike((d * cos(a), d * sin(a) * 0.9, 0), (d * 1.05 * cos(a), d * 1.05 * sin(a) * 0.9, rng.uniform(0.03, 0.075)), 0.034, 5, n=2), 'oscuro', None, 0.7)
    drops(m, lambda a: e(a) * 1.15, 'acido_a', 7, 5, 0.010, 0.026, 1.4)


@res('sangre', 0.10, grime=0)
def _(m):
    """Salpicadura direccional con arrastre."""
    e = blot(((3, 0.12, 0.5), (5, 0.09, 1.2)), 0.25)
    pool(m, e, 'sangre_a', 0.014, 0.9, 0.85, lambda p: lerp(1.15, 0.6, smooth(0.24, 0.03, math.hypot(p.x, p.y))))
    rng = random.Random(6)
    for i in range(17):
        a = rng.gauss(0.5, 0.75)
        l, d = rng.uniform(0.05, 0.22), rng.uniform(0.22, 0.34)
        x, y = d * cos(a), d * sin(a) * 0.9
        m.add(tube([(x, y, 0.003), (x + l * 0.6 * cos(a), y + l * 0.6 * sin(a), 0.003), (x + l * cos(a), y + l * sin(a), 0.003)], [0.013, 0.008, 0.015], 7, flat=0.5), 'sangre_a')
    m.add(ball(0.26, 0.050, 0.004, 20, 6).move((-0.22, -0.12, 0.002), rot(0, 0, 0.45)), 'sangre_b')
    m.add(ball(0.20, 0.026, 0.004, 20, 6).move((-0.26, -0.03, 0.002), rot(0, 0, 0.45)), 'sangre_b')


@res('combustible', 0.05, metal=0.1, glow=0.10)
def _(m):
    """Reguero dorado con vetas y el tapón de la garrafa."""
    e = lambda a: 0.29 * (1 + 0.70 * abs(cos(a - 0.6)) ** 3 + 0.08 * sin(a * 5 + 1))
    pool(m, e, 'combustible_a', 0.013, 0.82, 0.85, lambda p: 0.8 + 0.55 * (0.5 + 0.5 * sin(18 * p.x + 24 * p.y + 5 * fbm(p, 5, 2))))
    drops(m, e, 'combustible_a', 8, 11, 0.012, 0.030, 1.5)
    m.add(cyl(0.050, 0.040, seg=10, bev=0.008).move((0.02, -0.25, 0.026), rot(0.15, 0.1, 0)), 'rojo')
    m.add(cyl(0.030, 0.050, seg=14).move((0.02, -0.25, 0.034), rot(0.15, 0.1, 0)), 'negro')


@res('eterna', 0.08, glow=0.10, grime=0)
def _(m):
    """La Mancha Eterna te mira."""
    e = blot(((6, 0.16, 0.3), (4, 0.07, 1), (9, 0.05, 0)), 0.43)
    pool(m, e, 'eterna_b', 0.026, 0.88, 0.9)
    for k in range(4):
        pts = [Vector(((0.05 + 0.33 * t) * cos(t * 6 + k * pi / 2), (0.05 + 0.33 * t) * 0.88 * sin(t * 6 + k * pi / 2), 0.025)) for t in [i / 28 for i in range(29)]]
        m.add(tube(pts, lambda t: 0.022 * sin(pi * min(1, t + 0.08)) + 0.002, 7), 'eterna_c' if k % 2 else 'eterna_a')
    for s in (1, -1):
        m.add(ball(0.062, 0.050, 0.034, 16, 10).move((s * 0.105, -0.07, 0.030)), 'ojo')
        m.add(ball(0.026, 0.026, 0.012, 12, 8).move((s * 0.095, -0.085, 0.060)), 'pupila')
    for i in range(7):
        a = i * 0.9
        d = e(a)
        m.add(tube(curve([(d * 0.95 * cos(a), d * 0.84 * sin(a), 0.01), (d * 1.18 * cos(a + 0.15), d * 1.04 * sin(a + 0.15), 0.05), (d * 1.32 * cos(a + 0.05), d * 1.16 * sin(a + 0.05), 0.012)], 8), lambda t: 0.032 * (1 - 0.8 * t), 8), 'eterna_b')


@res('vomito', 0.16, grime=0.6)
def _(m):
    e = blot(((3, 0.16, 2.0), (5, 0.12, 0.2), (7, 0.07, 1.1)), 0.35)
    pool(m, e, 'vomito_a', 0.022, 0.92, 0.95, lambda p: 0.75 + 0.6 * (0.5 + 0.5 * fbm(p, 9, 3)))
    drops(m, e, 'vomito_a', 14, 3, 0.014, 0.050, 1.6, 0.018)

    def f(i, x, y, rng):
        s = rng.uniform(0.016, 0.034)
        mt = ('cobre', 'verde', 'vomito_c', 'ambar', 'vomito_b')[i % 5]
        g = box(s * 1.6, s * 1.2, s, s * 0.3, 2) if i % 2 else ball(s, s * 0.8, s * 0.7, 9, 7)
        m.add(g.move((x, y, 0.026), rot(rng.uniform(-0.4, 0.4), 0, rng.uniform(0, 6))), mt)
    scatter(m, 19, 0.27, f, 12)


# ---------------------------------------------------------------- sólidos

@res('comida', 0.7, grain='carne')
def _(m):
    """Media hamburguesa, patatas y un hueso."""
    P = lambda g: g.move((0, 0, 0), rot(0.25, 0.1, 0)).move((-0.10, 0.08, 0.02))
    m.add(P(ball(0.105, 0.105, 0.030, 20, 8).move((0, 0, 0.028))), 'comida_a')
    m.add(P(cyl(0.108, 0.030, seg=18, bev=0.010).move((0, 0, 0.062))), 'comida_b', None, 0.7)
    m.add(P(box(0.18, 0.18, 0.008, 0.003, 1).move((0, 0, 0.080), rot(0, 0, 0.5))), 'ambar')
    m.add(P(ball(0.105, 0.105, 0.070, 20, 10).warp(lambda p: (p.x, p.y, max(p.z, 0)) if p.x < 0.05 else (0.05 + 0.02 * sin(p.y * 60), p.y, max(0, p.z) * 0.9)).move((0.012, 0, 0.086))), 'comida_a', None, 1.1)
    rng = random.Random(4)
    for i in range(12):
        a, q = rng.uniform(-1.2, 1.2), rng.uniform(0.10, 0.36)
        m.add(box(0.105, 0.017, 0.017, 0.004, 1).move((0.06 + q * cos(a), q * sin(a), 0.012 + 0.012 * (i % 3)), rot(0, 0, rng.uniform(0, 6))), 'comida_c')
    pool(m, blot(((3, 0.2, 0), (5, 0.1, 1)), 0.115), 'tomate', 0.012)
    m.add(tube([(-0.30, -0.20, 0.03), (-0.16, -0.27, 0.035)], 0.016, 8), 'hueso')
    for e in ((-0.31, -0.185), (-0.315, -0.215), (-0.145, -0.262), (-0.152, -0.292)):
        m.add(ball(0.022, seg=10, rings=8).move((e[0], e[1], 0.028)), 'hueso')
    m.add(ball(0.13, 0.13, 0.008, 22, 6).move((0.20, -0.20, 0.012), rot(0.1, 0, 0)), 'loza')


@res('restos', 0.14, grain='carne')
def _(m):
    """Vísceras alienígenas, un tentáculo y un ojo suelto."""
    e = blot(((4, 0.15, 1), (7, 0.08, 0)), 0.30)
    pool(m, e, 'restos_b', 0.014, 0.9)
    pts = curve([(-0.28, 0.16, 0.05), (-0.10, 0.22, 0.09), (0.06, 0.10, 0.07), (-0.06, -0.03, 0.09), (0.12, -0.09, 0.06), (0.26, 0.03, 0.05)], 30)
    m.add(tube(pts, lambda t: 0.044 + 0.009 * sin(t * 44), 10), 'restos_a')
    ten = curve([(0.10, -0.22, 0.045), (-0.10, -0.26, 0.05), (-0.28, -0.18, 0.045), (-0.33, -0.05, 0.08)], 18)
    m.add(tube(ten, lambda t: 0.050 * (1 - 0.8 * t), 10), 'restos_c')
    for i in range(6):
        p = ten[2 + i * 2]
        m.add(ring(0.015 - 0.0012 * i, 0.005, 10, 5).move(p + Vector((0, 0, 0.044 - 0.005 * i))), 'encia')
    m.add(ball(0.055, seg=16, rings=12).move((0.24, 0.19, 0.055)), 'ojo')
    m.add(ball(0.026, 0.026, 0.012, 12, 8).move((0.240, 0.172, 0.105), rot(0.35, 0, 0)), 'pupila')
    m.add(tube(curve([(0.28, 0.23, 0.05), (0.34, 0.30, 0.02), (0.42, 0.28, 0.015)], 6), 0.012, 7), 'tendon')
    drops(m, e, 'restos_a', 9, 5, 0.014, 0.04, 1.5)


def dust(m, n, h, seed, flecks):
    g = lathe([(0.38, 0), (0.25, h * 0.45), (0.11, h * 0.9), (0, h)][::-1], 34, sharp=180).flip()
    g = dice(g, 0.06)
    bumpy(g, lambda p, q: 0.45 * h * fbm(p + Vector((seed, 0, 0)), 11, 3))
    m.add(g.warp(lambda p: (p.x * (1 + 0.25 * sin(math.atan2(p.y, p.x) * 3 + seed)), p.y * 0.9, max(0.001, p.z))), f'{n}_a', None, 1, lambda p: 0.75 + 0.6 * (0.5 + 0.5 * fbm(p, 16, 2)))

    def f(i, x, y, rng):
        s = rng.uniform(0.006, 0.024)
        m.add(ball(s * rng.uniform(1, 1.6), s, s * 0.7, 7, 5).move((x, y, s * 0.5), rot(0, 0, i)), f'{n}_{"bca"[i % 3]}')
    scatter(m, flecks, 0.52, f, seed)


@res('polvo', 0.96)
def _(m):
    dust(m, 'polvo', 0.040, 5, 34)
    for a in (0.4, 2.6, 4.4):     # pelusas
        g = ball(0.045, seg=12, rings=9)
        bumpy(g, lambda p, n: 0.016 * fbm(p, 40, 2))
        m.add(g.move((0.22 * cos(a), 0.18 * sin(a), 0.045)), 'polvo_c')


@res('tierra', 0.98, grain='carne')
def _(m):
    dust(m, 'tierra', 0.095, 2, 42)
    for i in range(3):
        a = i * 2.2 + 0.5
        x, y = 0.12 * cos(a), 0.10 * sin(a)
        m.add(tube(curve([(x, y, 0.06), (x * 1.2, y * 1.2, 0.13), (x * 1.6, y * 1.6, 0.16)], 5), 0.006, 5), 'hoja')
        for s in (1, -1):
            m.add(muebles.leaf(a + s * 0.8, 0.085, 0.030, (x * 1.5, y * 1.5, 0.150), 0.03, 0.02), 'hoja2')
    m.add(tube(curve([(-0.24, -0.12, 0.02), (-0.15, -0.20, 0.045), (-0.05, -0.17, 0.02), (0.04, -0.23, 0.035)], 12), lambda t: 0.013 * (1 - 0.5 * abs(2 * t - 1)), 7), 'rosado')


@res('esporas', 0.7, glow=0.10)
def _(m):
    dust(m, 'esporas', 0.030, 8, 46)

    def f(i, x, y, rng):
        h = rng.uniform(0.05, 0.19)
        m.add(cyl(0.0035, h, seg=5, bev=0).move((x, y, h / 2)), 'esporas_b')
        s = rng.uniform(0.013, 0.028)
        g = ball(s, seg=10, rings=8)
        m.add(g.move((x, y, h + s * 0.5)), 'esporas_c' if i % 2 else 'esporas_a')
        for k in range(5):
            a = k * 1.256
            m.add(spike((x + s * 0.8 * cos(a), y + s * 0.8 * sin(a), h + s * 0.5), (x + s * 1.7 * cos(a), y + s * 1.7 * sin(a), h + s * 0.9), s * 0.22, 4, n=1), 'esporas_b')
    scatter(m, 17, 0.32, f, 4)


@res('hollin', 0.98)
def _(m):
    """Abanico de quemadura con ceniza."""
    pool(m, lambda a: 0.40 * (1 + 0.26 * abs(sin(a * 6)) + 0.12 * sin(a * 13)), 'hollin_b', 0.0035, 0.95, 1.0)
    pool(m, lambda a: 0.24 * (1 + 0.20 * abs(sin(a * 5 + 1))), 'hollin_a', 0.007, 0.95, 1.0, lambda p: 1.4)

    def f(i, x, y, rng):
        s = rng.uniform(0.012, 0.038)
        g = ball(s, s * 0.8, s * 0.6, 8, 6)
        g.sharp = 20
        m.add(g.move((x, y, s * 0.5), rot(0, 0, i)), 'hollin_b' if i % 3 else 'hollin_c')
    scatter(m, 20, 0.28, f, 3)
    for i in range(5):
        a = i * 1.3
        m.add(ball(0.010, 0.010, 0.006, 7, 5).move((0.10 * cos(a), 0.09 * sin(a), 0.012)), 'brasa')


@res('huellas', 0.6)
def _(m):
    for i in range(4):
        x, y = (0.09 if i % 2 else -0.09), -0.36 + i * 0.24
        P = lambda g: g.move((0, 0, 0), rot(0, 0, 0.12 if i % 2 else -0.12)).move((x, y, 0.002))
        mt = 'huellas_a' if i % 3 else 'huellas_c'
        for k in range(5):
            m.add(P(box(0.108 - 0.012 * abs(k - 2), 0.019, 0.005, 0.002, 1).move((0, -0.045 + k * 0.030, 0))), mt)
        m.add(P(ball(0.043, 0.034, 0.004, 14, 5).move((0, -0.108, 0))), mt)
        for k in range(3):
            m.add(P(ball(0.010, 0.008, 0.003, 7, 5).move((0.075 * cos(k * 2 + i), 0.10 * sin(k * 2 + i), 0))), 'huellas_b')


@res('espuma', 0.75)
def _(m):
    rng = random.Random(5)
    blobs = [ball(rng.uniform(0.06, 0.15), seg=12, rings=8).move((0.31 * math.sqrt(rng.random()) * cos(k * 2.4), 0.28 * math.sqrt(rng.random()) * sin(k * 2.4), 0.040)) for k in range(18)]
    g = fuse(blobs, 0.020, 2, 1700)
    g.warp(lambda p: (p.x, p.y, max(p.z, 0.001)))
    bumpy(g, lambda p, n: 0.010 * fbm(p, 26, 2) * (p.z > 0.01))
    m.add(g, 'espuma_a', None, 1.0, lambda p: tuple(lerp(b, 1.06, smooth(0.0, 0.12, p.z)) for b in (0.55, 0.70, 0.88)))
    bubbles(m, 'espuma_c', 24, 0.42, 9, 0.010, 0.030, 0.004)


@res('basura', 0.85)
def _(m):
    m.add(cyl(0.050, 0.15, seg=16).move((-0.15, 0.10, 0.050), rot(pi / 2, 0, 0.6)), 'rojo')
    m.add(cyl(0.051, 0.05, seg=16).move((-0.15, 0.10, 0.050), rot(pi / 2, 0, 0.6)), 'papel')
    m.add(box(0.19, 0.14, 0.095, 0.004).move((0.15, 0.12, 0.052), rot(0.05, 0.14, 0.5)), 'madera')
    m.add(sheet(lambda u, v: (-0.02 + 0.30 * u, 0.20 + 0.20 * v, 0.008 + 0.016 * sin(u * 6) * sin(v * 5)), 6, 5), 'basura_a', None, 1, lambda p: 0.6 if int((p.y - 0.2) * 40) % 2 and p.x > 0.02 and p.x < 0.24 else 1)
    rng = random.Random(6)
    for i in range(4):
        g = ball(rng.uniform(0.045, 0.070), seg=12, rings=9)
        bumpy(g, lambda p, n: 0.022 * fbm(p, 24, 2))
        g.sharp = 25
        m.add(g.move((rng.uniform(-0.30, 0.28), rng.uniform(-0.30, 0.0), 0.045)), 'basura_a' if i % 2 else 'basura_c')
    for k in range(4):
        a = k * TAU / 4 + 0.4
        m.add(tube(curve([(0.05, -0.20, 0.07), (0.05 + 0.07 * cos(a), -0.20 + 0.07 * sin(a), 0.065), (0.05 + 0.16 * cos(a), -0.20 + 0.16 * sin(a), 0.010)], 6), lambda t: 0.026 * (1 - 0.6 * t), 7, flat=0.4), 'ambar')
    cup_on_side(m, -0.24, -0.14, 1.1)
    m.add(lathe([(0, 0), (0.032, 0), (0.034, 0.15), (0.012, 0.19), (0.012, 0.215), (0, 0.215)], 14).move((0.22, -0.10, 0.034), rot(1.5, 0, -0.7)), 'verde')


@res('confeti', 0.7)
def _(m):
    def f(i, x, y, rng):
        mt = f'confeti_{"abc"[i % 3]}' if i % 5 else 'verde'
        q = rot(rng.uniform(-0.6, 0.6), rng.uniform(-0.6, 0.6), rng.uniform(0, 6))
        g = box(0.034, 0.021, 0.002, 0, 1) if i % 3 else cyl(0.013, 0.002, seg=8, bev=0)
        m.add(g.move((x, y, 0.006 + 0.012 * rng.random()), q), mt)
    scatter(m, 90, 0.48, f, 2)
    for k in range(5):
        a = k * 1.3
        pts = [Vector((0.10 * cos(a) + 0.028 * cos(t * 22) + 0.28 * t * cos(a), 0.10 * sin(a) + 0.28 * t * sin(a), 0.030 + 0.026 * sin(t * 22))) for t in [i / 26 for i in range(27)]]
        m.add(tube(pts, 0.010, 4, flat=0.25), f'confeti_{"abcab"[k]}')
    m.add(lathe([(0.075, 0), (0, 0.17)], 18).move((-0.16, -0.18, 0.062), rot(0.2, 1.2, 0.5)), 'azul', None, 1, lambda p: 1 if int((p.x + p.z) * 34) % 2 else 2.2)


@res('moho', 0.85, grain='carne')
def _(m):
    g = lathe([(0.42, 0), (0.34, 0.045), (0.18, 0.085), (0, 0.10)][::-1], 34, sharp=180).flip()
    g = dice(g, 0.06)
    bumpy(g, lambda p, n: 0.045 * fbm(p, 8, 3))
    m.add(g.warp(lambda p: (p.x * (1 + 0.2 * sin(math.atan2(p.y, p.x) * 4)), p.y, max(0.001, p.z))), 'moho_a', None, 1, lambda p: tuple(lerp(a, b, smooth(-0.1, 0.4, fbm(p, 7, 3))) for a, b in ((0.7, 1.5), (0.75, 1.25), (0.6, 1.6))))

    def f(i, x, y, rng):
        h = rng.uniform(0.05, 0.15)
        z = max(0, 0.08 * (1 - (x * x + y * y) / 0.16))
        m.add(tube([(x, y, z - 0.02), (x * 1.1, y * 1.1, z + h)], 0.0055, 5), 'moho_c')
        r = 0.018 + 0.020 * rng.random()
        if i % 3 == 0:
            m.add(lathe([(0, 0), (r * 1.5, -r * 0.3), (r * 1.6, 0), (r, r * 0.8), (0, r)], 12, sharp=120).move((x * 1.1, y * 1.1, z + h)), 'tomate', None, 0.8)
        else:
            m.add(ball(r, seg=9, rings=7).move((x * 1.1, y * 1.1, z + h)), 'moho_c')
    scatter(m, 24, 0.33, f, 11)


@res('hielo', 0.03, grime=0)
def _(m):
    e = lambda a: 0.44 * (1 + 0.10 * abs(((a * 7 / pi) % 2) - 1) + 0.07 * sin(a * 3))
    rows = [[Vector((e(a) * k * cos(a), e(a) * k * sin(a) * 0.9, z)) for a in [TAU * i / 42 for i in range(42)]] for k, z in ((1.0, 0.0), (0.97, 0.016), (0.5, 0.017), (0, 0.017))]
    m.add(skin(rows, caps=False, sharp=30), 'hielo_a', None, 1, lambda p: 0.8 + 0.35 * (0.5 + 0.5 * fbm(p, 9, 3)))
    rng = random.Random(6)
    for i in range(13):
        a, q = rng.uniform(0, TAU), rng.uniform(0.14, 0.42)
        g = spike((q * cos(a), q * sin(a), 0), (q * 1.25 * cos(a), q * 1.25 * sin(a), rng.uniform(0.06, 0.19)), 0.042, 5, n=2)
        g.sharp = 20
        m.add(g, 'hielo_b' if i % 3 else 'hielo_c')
    for i in range(6):
        a = i * 1.05
        m.add(tube([(0, 0, 0.0185), (0.17 * cos(a), 0.17 * sin(a), 0.0185), (0.34 * cos(a + 0.2), 0.34 * sin(a + 0.2), 0.0185)], 0.0032, 3), 'hielo_c')


@res('huevos', 0.12, glow=0.0)
def _(m):
    pool(m, blot(((3, 0.13, 0), (6, 0.08, 1)), 0.36), 'huevos_b', 0.018)
    MATS['huevos_luz'] = Mat('#ff9af0', 0.4, 0, glow=0.8, grime=0)
    for i, (x, y, s) in enumerate(((0, 0.02, 1.0), (0.17, 0.10, 0.8), (-0.17, 0.08, 0.85), (0.08, -0.16, 0.72), (-0.11, -0.15, 0.66))):
        g = ball(0.092 * s, 0.092 * s, 0.140 * s, 18, 14).warp(lambda p: (p.x * (1 - 0.9 * max(0, p.z)), p.y * (1 - 0.9 * max(0, p.z)), p.z))
        bumpy(g, lambda p, n: 0.006 * fbm(p, 30, 2))
        m.add(g.move((x, y, 0.115 * s), rot(0.14 * sin(i * 2), 0.14 * cos(i * 3), 0)), 'huevos_a', None, 1.0, lambda p: (0.8 + 0.5 * smooth(0, 0.2, p.z)) * (0.65 if fbm(p, 26, 2) > 0.25 else 1))
        for k in range(4):
            a = k * 1.57 + i
            m.add(tube(curve([(x + 0.10 * s * cos(a), y + 0.10 * s * sin(a), 0.01), (x + 0.094 * s * cos(a + 0.3), y + 0.094 * s * sin(a + 0.3), 0.11 * s), (x + 0.030 * cos(a + 0.8), y + 0.030 * sin(a + 0.8), 0.238 * s)], 7), 0.0065, 5), 'huevos_b')
        m.add(ball(0.030 * s, 0.030 * s, 0.018, 10, 6).move((x, y, 0.245 * s)), 'huevos_luz')


@res('escombros', 0.55, 0.3, grain='metal', scale=1.5)
def _(m):
    def f(i, x, y, rng):
        w, d, h = rng.uniform(0.06, 0.18), rng.uniform(0.04, 0.13), rng.uniform(0.012, 0.045)
        m.add(box(w, d, h, 0.004, 1).warp(lambda p: (p.x + p.y * 0.4, p.y, p.z)).move((x, y, h * 0.8 + 0.006), rot(rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), rng.uniform(0, 6))), f'escombros_{"abc"[i % 3]}')
    scatter(m, 17, 0.36, f, 9)
    m.add(ring(0.062, 0.017, 20, 7).move((-0.18, -0.12, 0.030), (0.2, 0.1, 0)), 'laton')
    m.add(tube(curve([(0.05, 0.10, 0.03), (0.16, 0.02, 0.09), (0.27, -0.10, 0.03)], 8), 0.013, 7), 'cobre')
    m.add(box(0.22, 0.030, 0.012, 0.003, 1).move((-0.05, 0.22, 0.04), rot(0.2, 0.15, 0.4)), 'ambar')


@res('cables', 0.5)
def _(m):
    for i, mt in enumerate(('cables_a', 'cables_c', 'azul', 'cables_a', 'verde', 'cables_b')):
        a = i * 1.05
        pts = curve([(0.40 * cos(a), 0.36 * sin(a), 0.02), (0.18 * cos(a + 0.7), 0.18 * sin(a + 0.7), 0.05), (0.12 * cos(a + 2.4), 0.14 * sin(a + 2.4), 0.10 + 0.02 * i), (0.30 * cos(a + 3.3), 0.30 * sin(a + 3.3), 0.05), (0.42 * cos(a + 3.0), 0.36 * sin(a + 3.0), 0.09)], 20)
        m.add(tube(pts, 0.014, 7), mt)
        d = (pts[-1] - pts[-2]).normalized()
        for k in range(3):
            m.add(tube([pts[-1], pts[-1] + d * 0.045 + Vector((0.012 * (k - 1), 0.010 * (k - 1), 0.014 * (k % 2)))], 0.004, 5), 'cobre')
        m.add(ball(0.012, seg=8, rings=6).move(pts[-1] + d * 0.055), 'cian')


def build():
    coll = collection('Residuos')
    out = []
    for n, fn in MAKE.items():
        m = Model('r_' + n)
        fn(m)
        for glass in (False, True):
            ob = m.build(coll, glass=glass, rays=18, reach=0.15, ao_floor=0.5, ground=True)
            if ob:
                ob.name = ob.data.name = 'r_' + n + ('_vidrio' if glass else '')
                out.append(ob)
    return out


if __name__ == '__main__':
    reset()
    miss = set(DATA) - set(MAKE)
    if miss:
        raise SystemExit(f'Faltan residuos: {miss}')
    made = build()
    if 'export' in sys.argv:
        export(made, 'residuos')
    names = list(MAKE)
    for o in made:
        i = names.index(o.name[2:].replace('_vidrio', ''))
        o.location = ((i % 7 - 3) * 1.18, (3 - i // 7) * 1.12, 0)
    if 'export' in sys.argv:
        save_blend('residuos')
    if 'ver' in sys.argv:
        studio((0, -4.6, 6.6), (0, 1.52, 0), '/home/claude/work/m_residuos.png', (1700, 1040), 24, 41, sun=10, bg=(0.10, 0.13, 0.16))
