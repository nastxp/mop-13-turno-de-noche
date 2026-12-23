"""Herramientas del conserje. Cada una nace con sus dos puños (agarre_R y agarre_L) para la cinemática de los brazos."""
import math
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *  # noqa: F403

FR = rot(math.pi / 2, 0, 0)   # Z local -> frente


def grip(coll, tool, side, loc):
    e = bpy.data.objects.new(f'{tool}_agarre_{side}', None)
    e.empty_display_size = 0.05
    e.location = loc
    coll.objects.link(e)
    return e


def mop_handle(m, pro):
    """Palo a lo largo de +Z desde la articulación."""
    L = 1.215
    m.add(cyl(0.0165, L - 0.10, seg=14, bev=0.002).move((0, 0, 0.10 + (L - 0.10) / 2)), 'metal' if not pro else 'blanco')
    for z in (0.40, 0.78):
        m.add(lathe([(0.0165, -0.020), (0.022, -0.018), (0.022, 0.018), (0.0165, 0.020)], 16).move((0, 0, z)), 'oscuro')
    g = lathe([(0.0165, 0.0), (0.0225, 0.004)] + [(0.0225 - 0.0022 * (i % 2), 0.012 + i * 0.010) for i in range(30)] + [(0.0225, 0.316), (0.0165, 0.32)], 16)
    m.add(g.move((0, 0, 0.845)), 'goma')
    m.add(lathe([(0, 0), (0.021, 0.001), (0.024, 0.010), (0.024, 0.030), (0.014, 0.044), (0, 0.046)], 16).move((0, 0, L - 0.034)), 'ambar' if not pro else 'azul')
    m.add(ring(0.016, 0.0038, 16, 6).move((0, 0, L + 0.020), (math.pi / 2, 0, 0)), 'metal')
    # casquillo cónico, pinza y tornillos
    m.add(lathe([(0.017, 0.30), (0.026, 0.29), (0.028, 0.20), (0.036, 0.17), (0.036, 0.135), (0.050, 0.115), (0.053, 0.075), (0.045, 0.060), (0, 0.055)][::-1], 20), 'ambar' if not pro else 'blanco')
    for z in (0.142, 0.262):
        m.add(lathe([(0.030, -0.009), (0.040, -0.007), (0.040, 0.007), (0.030, 0.009)], 18).move((0, 0, z)), 'metal')
    m.add(cyl(0.010, 0.030, seg=8).move((0.044, 0, 0.142), (0, math.pi / 2, 0)), 'oscuro')
    if pro:
        for i in range(3):
            m.add(ring(0.030, 0.005, 20, 6).move((0, 0, 0.205 + i * 0.026)), 'cian')


def strands(m, pro):
    """Flecos gruesos apoyados en el suelo, repartidos en cuatro huesos."""
    rng = random.Random(7)
    if pro:
        m.add(box(0.46, 0.17, 0.040, 0.016, 3, 0.08).move((0, 0, 0.062)), 'blanco', 'mopa')
        m.add(box(0.40, 0.020, 0.018, 0.006).move((0, -0.084, 0.064)), 'cian', 'mopa')
        m.add(box(0.40, 0.020, 0.018, 0.006).move((0, 0.084, 0.064)), 'cian', 'mopa')
    n = 64 if not pro else 58
    for i in range(n):
        a = TAU * i / n * 1.0 + rng.uniform(-0.05, 0.05)
        lay = i % 3
        ln = (0.235, 0.20, 0.15)[lay] * rng.uniform(0.88, 1.12)
        d = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-d.y, d.x, 0))
        w1, w2 = rng.uniform(-0.05, 0.05), rng.uniform(-0.06, 0.06)
        if pro:
            o = Vector((d.x * 0.20, d.y * 0.07, 0.050))
            pts = [o, o + d * 0.03 + Vector((0, 0, -0.018)), o + d * 0.06 + side * w1 * 0.4 + Vector((0, 0, -0.036))]
            pts = curve(pts, 4)
        else:
            z0 = 0.092 - lay * 0.012
            pts = curve([d * 0.034 + Vector((0, 0, z0)), d * (0.070 + 0.012 * lay) + Vector((0, 0, z0 * 0.82 + 0.018 * (2 - lay))), d * (0.4 * ln + 0.055) + side * w1 + Vector((0, 0, 0.030 + 0.014 * (2 - lay))),
                         d * (0.75 * ln + 0.05) + side * (w1 + w2 * 0.6) + Vector((0, 0, 0.014 + 0.006 * (2 - lay))), d * (ln + 0.045) + side * (w1 + w2) + Vector((0, 0, 0.011))], 8)
        r = 0.0125 if not pro else 0.010
        q = ('fleco_L' if d.x > 0.7 else 'fleco_R' if d.x < -0.7 else 'fleco_F' if d.y < 0 else 'fleco_B')

        def w(p, q=q):
            k = smooth(0.04, 0.17, math.hypot(p[0], p[1]))
            return {'mopa': 1 - k, q: k}
        tone = rng.uniform(0.72, 1.1) * (0.92 if lay else 1.05)
        tip = lambda p: (1, 1, 1) if pro else tuple(lerp(1.0, c, 0.7 * smooth(0.12, 0.27, math.hypot(p.x, p.y))) for c in (0.62, 0.62, 0.50))
        m.add(tube(pts, lambda t: r * (1 - 0.25 * t), 6), 'fleco' if not pro else 'trapo', w, tone, tip)


def foam(m):
    """Extintor recortado con boquilla de campana."""
    m.add(lathe([(0, -0.165), (0.062, -0.160), (0.074, -0.140), (0.074, 0.070), (0.058, 0.110), (0.030, 0.124), (0.030, 0.150), (0, 0.150)], 24).move((0, 0.03, 0.0), rot(math.pi / 2 + 0.24, 0, 0)), 'rojo')
    m.add(lathe([(0.075, -0.05), (0.0775, -0.048), (0.0775, 0.020), (0.075, 0.022)], 24).move((0, 0.03, 0.0), rot(math.pi / 2 + 0.24, 0, 0)), 'blanco')
    m.add(box(0.060, 0.090, 0.060, 0.014).move((0, -0.155, 0.035)), 'oscuro')
    m.add(tube(curve([(0, -0.18, 0.03), (0, -0.27, 0.01), (0, -0.36, -0.045)], 8), 0.024, 14), 'metal')
    m.add(lathe([(0.022, 0), (0.026, 0.05), (0.050, 0.15), (0.058, 0.17), (0.052, 0.17), (0.022, 0.06), (0, 0.05)], 22).move((0, -0.345, -0.035), rot(math.pi / 2 + 0.42, 0, 0)), 'negro')
    m.add(cyl(0.024, 0.016, seg=18).move((0.040, -0.150, 0.045), (0, math.pi / 2, 0)), 'blanco')
    m.add(cyl(0.019, 0.019, seg=18).move((0.041, -0.150, 0.045), (0, math.pi / 2, 0)), 'cian')


def vacuum(m):
    """Aspiradora de mano: depósito transparente con ciclón y boca plana."""
    m.add(box(0.170, 0.230, 0.150, 0.040, 4, 0.06).move((0, 0.03, 0.005)), 'ambar')
    m.add(box(0.176, 0.080, 0.110, 0.020).move((0, 0.075, 0.0)), 'negro')
    for i in range(5):
        m.add(box(0.182, 0.008, 0.070, 0.003, 1).move((0, 0.050 + i * 0.014, 0.004)), 'oscuro')
    m.add(cyl(0.062, 0.120, seg=22).move((0, -0.130, 0.004), FR), 'visor')
    m.add(ring(0.063, 0.010, 24, 8).move((0, -0.078, 0.004), FR), 'metal')
    m.add(ring(0.063, 0.010, 24, 8).move((0, -0.188, 0.004), FR), 'metal')
    m.add(cyl(0.030, 0.110, seg=14).move((0, -0.130, 0.004), FR), 'cian')
    m.add(tube(curve([(0, -0.19, 0.0), (0, -0.30, -0.04), (0, -0.42, -0.13), (0, -0.50, -0.205)], 40), lambda t: 0.034 + 0.004 * math.cos(t * 40 * math.pi), 14), 'goma')
    m.add(box(0.260, 0.085, 0.050, 0.014, 2, 0.06).move((0, -0.520, -0.232), rot(-0.55, 0, 0)), 'negro')
    m.add(box(0.250, 0.020, 0.020, 0.006).move((0, -0.560, -0.214), rot(-0.55, 0, 0)), 'ambar')


def sprayer(m, cold):
    """Pulverizador de mochila corta; la versión criogénica añade serpentín y escarcha."""
    main, tip = ('blanco', 'cian') if cold else ('verde', 'luz_verde')
    m.add(box(0.110, 0.260, 0.110, 0.030, 3, 0.06).move((0, 0.0, 0.0)), main)
    m.add(box(0.116, 0.120, 0.050, 0.012).move((0, -0.01, 0.042)), 'plastico')
    for s in (1, -1):
        m.add(lathe([(0, -0.110), (0.030, -0.106), (0.038, -0.090), (0.038, 0.080), (0.026, 0.100), (0.012, 0.104), (0.012, 0.118), (0, 0.118)], 18).move((s * 0.082, 0.035, 0.0), FR), 'metal' if cold else 'blanco')
        m.add(lathe([(0.0385, -0.030), (0.040, -0.028), (0.040, 0.028), (0.0385, 0.030)], 18).move((s * 0.082, 0.035, 0.0), FR), tip)
        m.add(tube(curve([(s * 0.082, -0.083, 0.0), (s * 0.070, -0.135, 0.01), (s * 0.028, -0.160, 0.0)], 8), 0.010, 8), 'negro')
    m.add(tube(curve([(0, -0.12, 0.0), (0, -0.25, -0.02), (0, -0.40, -0.075)], 10), 0.024, 14), 'acero')
    if cold:
        pts = [Vector((0.040 * math.cos(t * 7 * TAU), -0.17 - 0.17 * t, 0.040 * math.sin(t * 7 * TAU) - 0.01 - 0.040 * t)) for t in [i / 84 for i in range(85)]]
        m.add(tube(pts, 0.0072, 6), 'cobre')
        m.add(lathe([(0.026, 0), (0.044, 0.03), (0.044, 0.060), (0.030, 0.066), (0, 0.05)], 20).move((0, -0.385, -0.068), rot(math.pi / 2 + 0.33, 0, 0)), 'blanco')
        m.add(cyl(0.026, 0.01, seg=18).move((0, -0.444, -0.090), rot(math.pi / 2 + 0.33, 0, 0)), 'cian')
    else:
        m.add(lathe([(0.026, 0), (0.034, 0.02), (0.060, 0.060), (0.060, 0.072), (0.030, 0.072), (0, 0.06)], 20).move((0, -0.385, -0.068), rot(math.pi / 2 + 0.33, 0, 0)), 'negro')
        m.add(cyl(0.040, 0.008, seg=18).move((0, -0.456, -0.093), rot(math.pi / 2 + 0.33, 0, 0)), 'luz_verde', None, 0.8)
    m.add(cyl(0.022, 0.012, seg=18).move((0, 0.02, 0.070)), 'negro')
    m.add(cyl(0.017, 0.014, seg=18).move((0, 0.02, 0.071)), tip)


def pistol_grip(m, y, z):
    m.add(box(0.036, 0.052, 0.125, 0.014, 3).move((0, y, z), rot(-0.28, 0, 0)), 'goma')
    m.add(tube(curve([(0, y - 0.030, z + 0.045), (0, y - 0.066, z + 0.020), (0, y - 0.040, z - 0.020)], 8), 0.006, 6), 'oscuro')


def trap(m):
    m.add(lathe([(0, -0.045), (0.215, -0.045), (0.235, -0.030), (0.235, 0.0), (0.205, 0.022), (0.10, 0.028), (0, 0.028)], 36).move((0, 0, 0.045)), 'ambar')
    m.add(lathe([(0.236, -0.026), (0.242, -0.024), (0.242, -0.006), (0.236, -0.004)], 36).move((0, 0, 0.045)), 'negro')
    m.add(lathe([(0.0, 0.0), (0.135, 0.0), (0.135, 0.010), (0.0, 0.010)], 30).move((0, 0, 0.072)), 'oscuro')
    m.add(ring(0.118, 0.007, 34, 6).move((0, 0, 0.083)), 'luz_roja')
    for i in range(12):
        a = TAU * i / 12
        m.add(spike((0.185 * math.cos(a), 0.185 * math.sin(a), 0.060), (0.135 * math.cos(a), 0.135 * math.sin(a), 0.135), 0.018, 8, (0.02 * math.cos(a), 0.02 * math.sin(a), 0.02)), 'metal')
    m.add(lathe([(0, 0), (0.040, 0.0), (0.040, 0.016), (0.026, 0.026), (0, 0.028)], 18).move((0, 0, 0.082)), 'tomate')


def bag(m):
    g = ball(0.27, 0.23, 0.30, 34, 24)
    g.warp(lambda p: (p.x * (1 - 0.70 * smooth(0.10, 0.30, p.z)), p.y * (1 - 0.70 * smooth(0.10, 0.30, p.z)), max(p.z, -0.24)))
    bumpy(g, lambda p, n: 0.030 * fbm(p, 6, 3) + 0.012 * math.sin(math.atan2(p.y, p.x) * 9 + p.z * 5) * smooth(-0.1, 0.25, p.z))
    m.add(g.move((0, 0, 0.24)), 'negro')
    m.add(ring(0.050, 0.013, 18, 8).move((0, 0, 0.520)), 'ambar')
    for a in (0.4, 1.9, 3.6, 5.0):
        m.add(spike((0.02 * math.cos(a), 0.02 * math.sin(a), 0.52), (0.115 * math.cos(a), 0.115 * math.sin(a), 0.60), 0.036, 8), 'negro')


def cup(m):
    m.add(lathe([(0, 0), (0.036, 0), (0.046, 0.095), (0.049, 0.100), (0.044, 0.100), (0.042, 0.085), (0, 0.084)], 20), 'blanco')
    m.add(lathe([(0.0405, 0.030), (0.0445, 0.030), (0.0465, 0.066), (0.0425, 0.066)], 20), 'cobre')
    m.add(cyl(0.041, 0.004, seg=18, bev=0).move((0, 0, 0.086)), 'cuero', None, 0.6)


GRIPS = {   # derecha y izquierda, en el espacio de cada herramienta
    'fregona': ((0, 0, 1.055), (0, 0, 0.790)),
    'superfregona': ((0, 0, 1.055), (0, 0, 0.790)),
    'espuma': ((0, 0.050, -0.110), (0, -0.170, -0.018)),
    'aspiradora': ((0, 0.055, 0.128), (0.0, -0.215, -0.050)),
    'desinfectante': ((0, 0.070, -0.110), (0, -0.215, -0.050)),
    'crio': ((0, 0.070, -0.110), (0, -0.215, -0.050)),
    'trampa': ((-0.200, 0.0, 0.045), (0.200, 0.0, 0.045)),
    'bolsa': ((-0.200, -0.030, 0.33), (0.200, -0.030, 0.33)),
}


def build():
    coll = collection('Equipo')
    out = []

    def put(name, fn, arm=None, **kw):
        m = Model(name)
        fn(m)
        ob = m.build(coll, reach=0.2, **kw)
        ob.name = ob.data.name = name
        if arm:
            bind(ob, arm)
        out.append(ob)
        return ob
    for pro in (False, True):
        n = 'superfregona' if pro else 'fregona'
        put(n, lambda m: mop_handle(m, pro))
        B = {'mopa': ((0, 0, 0.10), (0, 0, 0.02), None, True)}
        for q, d in (('L', (1, 0)), ('R', (-1, 0)), ('F', (0, -1)), ('B', (0, 1))):
            B['fleco_' + q] = ((d[0] * 0.05, d[1] * 0.05, 0.05), (d[0] * 0.22, d[1] * 0.22, 0.02), 'mopa', True)
        arm = armature(n + '_huesos', B, coll)
        out.append(arm)
        put(n + '_flecos', lambda m: strands(m, pro), arm)

    def with_grip(fn, y, z):
        def f(m):
            fn(m)
            pistol_grip(m, y, z)
        return f
    put('espuma', with_grip(foam, 0.050, -0.105))

    def vac(m):
        vacuum(m)
        m.add(tube(curve([(0, 0.13, 0.070), (0, 0.105, 0.135), (0, 0.02, 0.142), (0, -0.035, 0.080)], 12), 0.018, 10), 'goma')
    put('aspiradora', vac)
    put('desinfectante', with_grip(lambda m: sprayer(m, False), 0.070, -0.105))
    put('crio', with_grip(lambda m: sprayer(m, True), 0.070, -0.105))
    put('trampa', trap)
    put('bolsa', bag)
    put('taza', cup)
    for n, (r, l) in GRIPS.items():
        out.append(grip(coll, n, 'R', r))
        out.append(grip(coll, n, 'L', l))
    return coll, out


if __name__ == '__main__':
    reset()
    coll, out = build()
    if 'export' in sys.argv:
        export(out, 'equipo')
    if 'ver' in sys.argv:
        x = -1.9
        for o in out:
            if o.type == 'MESH':
                if o.name.endswith('_flecos'):
                    o.parent.location = (x - 0.45, 0, 0)
                    continue
                o.location = (x, 0, 0 if 'fregona' in o.name or o.name in ('trampa', 'bolsa', 'taza') else 0.35)
                x += 0.45
        studio((0, -4.6, 2.0), (0, 0, 0.42), '/home/claude/work/r_equipo.png', (1500, 640), 20, 48)
