"""Traje presurizado del turno de noche: conserje, tripulación, cascos, gorros y animaciones."""
import math
import sys

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *  # noqa: F403

SH = Vector((0.222, 0.0, 1.022))          # hombro
AD = Vector((math.sin(math.radians(34)), 0, -math.cos(math.radians(34))))
UP, FO, GR = 0.264, 0.250, 0.075          # brazo, antebrazo, centro del puño
KA = (UP + FO) / 0.485
EL = SH + AD * UP + Vector((0, 0.014, 0))   # codo algo flexionado para que la cinemática sepa hacia dónde doblar
WR = SH + AD * (UP + FO)
HIP = Vector((0.108, 0.0, 0.629))
KN = Vector((0.108, -0.010, 0.376))
AN = Vector((0.108, 0.0, 0.115))
HC = Vector((0, -0.006, 1.338))           # centro del casco
ARM = rot(0, -math.radians(34), 0)        # -Z local -> dirección del brazo


def bones():
    b = {
        'raiz': ((0, 0, 0), (0, 0, 0.12), None, True),
        'cadera': ((0, 0, 0.629), (0, 0, 0.73), 'raiz', True),
        'espalda': ((0, 0, 0.73), (0, 0, 0.89), 'cadera', True),
        'pecho': ((0, 0, 0.89), (0, 0, 1.09), 'espalda', True),
        'cabeza': ((0, 0, 1.13), (0, 0, 1.5), 'pecho', True),
        'labios': ((0, -0.10, 1.261), (0, -0.10, 1.288), 'cabeza', True),
        'ojos': ((0, -0.12, 1.345), (0, -0.12, 1.405), 'cabeza', True),
    }
    for s, n in ((1, '.L'), (-1, '.R')):
        m = lambda p: (p[0] * s, p[1], p[2])
        b['ceja' + n] = (m((0.047, -0.099, 1.396)), m((0.047, -0.099, 1.423)), 'cabeza', True)
        b['brazo' + n] = (m(SH), m(EL), 'pecho', True)
        b['antebrazo' + n] = (m(EL), m(WR), 'brazo' + n, True)
        b['mano' + n] = (m(WR), m(WR + AD * 0.085), 'antebrazo' + n, True)
        b['dedos' + n] = (m(WR + AD * 0.082), m(WR + AD * 0.125), 'mano' + n, True)
        b['yemas' + n] = (m(WR + AD * 0.125), m(WR + AD * 0.165), 'dedos' + n, True)
        b['pulgar' + n] = (m(WR + AD * 0.035 + Vector((-0.012, -0.045, 0))), m(WR + AD * 0.085 + Vector((-0.02, -0.066, 0))), 'mano' + n, True)
        b['muslo' + n] = (m(HIP), m(KN), 'cadera', True)
        b['espinilla' + n] = (m(KN), m(AN), 'muslo' + n, True)
        b['pie' + n] = (m(AN), m((0.108, -0.105, 0.045)), 'espinilla' + n, True)
        b['punta' + n] = (m((0.108, -0.105, 0.045)), m((0.108, -0.18, 0.04)), 'pie' + n, True)
        # controles de animación: no deforman ni se exportan
        b['c_pie' + n] = (m(AN), m(AN + Vector((0, 0.12, 0))), 'raiz', False)
        b['c_rodilla' + n] = (m((0.108, -0.6, 0.4)), m((0.108, -0.6, 0.48)), 'raiz', False)
        b['c_mano' + n] = (m(WR), m(WR + AD * 0.09), 'raiz', False)
        b['c_codo' + n] = (m((EL.x, 0.6, EL.z)), m((EL.x, 0.6, EL.z + 0.08)), 'pecho', False)
    return b


# ---------------------------------------------------------------- pesos

def torso_w(p):
    z = p[2]
    a = smooth(0.70, 0.79, z)
    c = smooth(0.85, 0.97, z)
    w = {'cadera': 1 - a, 'espalda': a * (1 - c), 'pecho': a * c}
    return w


def leg_w(p):
    z = p[2]
    k = smooth(0.33, 0.43, z)
    h = smooth(0.585, 0.67, z) * 0.75
    f = 1 - smooth(0.10, 0.16, z)
    w = {'cadera': h, 'muslo.L': k * (1 - h), 'espinilla.L': (1 - k) * (1 - f), 'pie.L': (1 - k) * f}
    return w


def arm_w(p):
    t = (Vector(p) - SH).dot(AD)
    s = 1 - smooth(-0.07, 0.05, t)
    e = smooth(UP - 0.045, UP + 0.05, t)
    return {'pecho': s * 0.8, 'brazo.L': (1 - s * 0.8) * (1 - e), 'antebrazo.L': (1 - s * 0.8) * e}


def on_arm(g, t, r=None):
    """Pieza definida con el brazo a lo largo de -Z."""
    if r is not None:
        g.move(r=r)
    return g.move((0, 0, -t * KA)).move(SH, ARM)


# ---------------------------------------------------------------- superficie del torso

TORSO = [(0.560, 0.105, 0.098, 0.105), (0.585, 0.158, 0.120, 0.128), (0.625, 0.183, 0.133, 0.143), (0.67, 0.186, 0.134, 0.143),
         (0.71, 0.180, 0.130, 0.137), (0.76, 0.190, 0.138, 0.140), (0.83, 0.206, 0.150, 0.146), (0.90, 0.220, 0.158, 0.150),
         (0.965, 0.226, 0.158, 0.150), (1.02, 0.217, 0.149, 0.143), (1.06, 0.192, 0.137, 0.132), (1.09, 0.160, 0.127, 0.124),
         (1.125, 0.132, 0.120, 0.118)]


def torso_at(z):
    for a, b in zip(TORSO, TORSO[1:]):
        if z <= b[0]:
            t = max(0, (z - a[0]) / (b[0] - a[0]))
            t = t * t * (3 - 2 * t) * 0.5 + t * 0.5
            return tuple(lerp(a[i], b[i], t) for i in (1, 2, 3))
    return TORSO[-1][1:]


def torso_pt(a, z, off=0.0):
    """a = 0 al frente (-Y), crece hacia +X."""
    rx, ry, rb = torso_at(z)
    c, s = math.sin(a), -math.cos(a)
    p = 2.5
    k = (abs(c) ** p + abs(s) ** p) ** (-1 / p)
    d = Vector((c * k * rx, s * k * (rb if s > 0 else ry), 0))
    return d * (1 + off / max(d.length, 1e-5)) + Vector((0, 0, z))


def band(path, w, t, off=0.004, n=24, flare=0.0):
    """Cincha sobre el torso. path: [(ángulo, z)]."""
    pts = [torso_pt(a, z, off) for a, z in path]
    pts = curve(pts, n)
    rows = []
    for i, p in enumerate(pts):
        tan = (pts[min(i + 1, n)] - pts[max(i - 1, 0)]).normalized()
        out = Vector((p.x, p.y, 0)).normalized()
        out = (out - tan * out.dot(tan)).normalized()
        side = tan.cross(out)
        a, b = side * w / 2, out * t
        e = out * (t * 0.35)
        rows.append([p - a, p - a + e, p - a * 0.86 + b, p + a * 0.86 + b, p + a + e, p + a])
    return skin(rows, closed=True, caps=True, sharp=50)


def hoop(z0, z1, off, t=0.004, n=44, mat_pts=6):
    """Banda cerrada que rodea el torso."""
    rows = []
    for z, o in ((z0, off), (z0 + 0.003, off + t), (z1 - 0.003, off + t), (z1, off)):
        rows.append([torso_pt(TAU * i / n, z, o) for i in range(n)])
    return skin(rows, caps=False, sharp=40, wide=1.2)


# ---------------------------------------------------------------- cuerpo

def body(m):
    n = 48
    rows, zs = [], [0.56 + (1.125 - 0.56) * i / 46 for i in range(47)]
    for z in zs:
        rows.append([torso_pt(TAU * i / n, z) for i in range(n)])
    g = skin(rows, sharp=180, wide=1.25)

    def folds(p, nn):
        a = math.atan2(p.x, -p.y)
        waist = math.exp(-((p.z - 0.75) / 0.05) ** 2)
        chest = math.exp(-((p.z - 1.0) / 0.07) ** 2) * smooth(0.5, 1.3, abs(a))
        d = waist * 0.012 * math.sin(p.z * 150 + 2.4 * math.sin(a * 2.2) + a * 1.2)
        d += chest * 0.008 * math.sin(p.z * 85 + a * 5)
        d += 0.010 * fbm(p * 1.0, 11, 3) - 0.013 * max(0, 0.16 - abs(fbm(Vector((p.x, p.y, p.z * 1.7)), 7.5, 2))) / 0.16
        d -= 0.006 * math.exp(-((p.x) / 0.006) ** 2) * (1 if p.y < 0 else 0.4)   # cremallera y costura
        return d
    bumpy(g, folds)
    m.add(g, 'mono', torso_w)
    # canesú y cuello
    rows = [[torso_pt(TAU * i / n, z, o) for i in range(n)] for z, o in
            ((1.005, 0.002), (1.008, 0.011), (1.03, 0.013), (1.06, 0.012), (1.09, 0.011), (1.112, 0.009), (1.116, 0.0))]
    m.add(skin(rows, caps=False, sharp=60, wide=1.2), 'mono2', 'pecho')
    m.add(lathe([(0.118, 1.10), (0.150, 1.105), (0.155, 1.118), (0.146, 1.128), (0.150, 1.136), (0.142, 1.15), (0.118, 1.155)], 32), 'metal', 'pecho')

    # pierna
    rows = []
    R = [(0.660, 0.090, 0.112), (0.62, 0.098, 0.112), (0.57, 0.100, 0.107), (0.50, 0.096, 0.108), (0.44, 0.092, 0.108), (0.376, 0.090, 0.108),
         (0.32, 0.090, 0.108), (0.26, 0.092, 0.108), (0.21, 0.094, 0.108), (0.175, 0.090, 0.108), (0.15, 0.078, 0.108)]
    for i in range(31):
        z = 0.660 - (0.660 - 0.15) * i / 30
        for a, b in zip(R, R[1:]):
            if z >= b[0] - 1e-6:
                t = (a[0] - z) / (a[0] - b[0])
                r, x = lerp(a[1], b[1], t), lerp(a[2], b[2], t)
                break
        rows.append([Vector((x + r * 0.96 * math.cos(q), r * 1.06 * math.sin(q), z)) for q in [-TAU * k / 22 for k in range(22)]])
    g = skin(rows, sharp=180, wide=0.6)

    def lf(p, nn):
        a = math.atan2(p.x - 0.108, -p.y)
        knee = math.exp(-((p.z - 0.375) / 0.05) ** 2) * (0.35 + 0.65 * smooth(0.6, 2.4, abs(a)))
        boot = math.exp(-((p.z - 0.195) / 0.045) ** 2)
        d = knee * 0.011 * math.sin(p.z * 165 + a * 1.4) + boot * 0.014 * math.sin(p.z * 135 + 1.8 * math.sin(a * 2 + 1))
        d += 0.012 * fbm(p, 10, 3) - 0.010 * max(0, 0.15 - abs(fbm(p + Vector((5, 0, 0)), 9, 2))) / 0.15
        if p.x < 0.03:
            d = min(d, 0)
        return d
    bumpy(g, lf)
    m.both(g, 'mono', leg_w)
    # rodilleras
    pad = box(0.128, 0.034, 0.142, 0.016, 2, 0.05).warp(lambda p: (p.x, p.y + 4.2 * p.x * p.x + 0.9 * max(0, abs(p.z) - 0.02) ** 1.2, p.z))
    m.both(pad.copy().move((0.108, -0.106, 0.386)), 'goma', {'espinilla.L': 0.5, 'muslo.L': 0.5})
    pad = box(0.094, 0.026, 0.084, 0.012, 2, 0.04).warp(lambda p: (p.x * (1 - 1.4 * (p.z + 0.04)), p.y + 4.0 * p.x * p.x, p.z))
    m.both(pad.move((0.108, -0.122, 0.392)), 'coraza', {'espinilla.L': 0.5, 'muslo.L': 0.5})
    for z in (0.445, 0.33):
        s = ring(0.099, 0.0075, 24, 6).move(s=(0.98, 1.06, 1.9)).move((0.108, 0, z))
        m.both(s, 'negro', 'muslo.L' if z > 0.38 else 'espinilla.L')
    # banda reflectante de la espinilla y bolsillo del muslo
    m.both(lathe([(0.094, -0.016), (0.0995, -0.014), (0.0995, 0.014), (0.094, 0.016)], 26).move(s=(0.97, 1.07, 1)).move((0.108, 0, 0.268)), 'reflectante', 'espinilla.L')
    m.both(box(0.03, 0.094, 0.105, 0.01, 2, 0.05).move((0.206, 0.0, 0.527)), 'mono2', 'muslo.L')
    m.both(box(0.034, 0.1, 0.03, 0.007).move((0.209, 0.0, 0.572)), 'mono2', 'muslo.L')
    m.both(cyl(0.007, 0.006, seg=10, bev=0.002).move((0.2265, 0, 0.566), (0, math.pi / 2, 0)), 'metal', 'muslo.L')

    # bota
    rows = []
    for y, w, h, z0 in ((0.092, 0.040, 0.050, 0.052), (0.086, 0.062, 0.085, 0.040), (0.06, 0.078, 0.118, 0.034), (0.02, 0.081, 0.126, 0.034),
                        (-0.03, 0.080, 0.112, 0.034), (-0.075, 0.084, 0.088, 0.034), (-0.12, 0.087, 0.074, 0.035), (-0.158, 0.080, 0.062, 0.037),
                        (-0.182, 0.060, 0.046, 0.043), (-0.190, 0.034, 0.026, 0.050)):
        rows.append([Vector((0.108 + w * math.copysign(abs(math.cos(q)) ** 0.75, math.cos(q)), y, z0 + h * (0.5 + 0.5 * math.copysign(abs(math.sin(q)) ** 0.7, math.sin(q)))))
                     for q in [TAU * k / 18 for k in range(18)]])
    foot = lambda p: {'punta.L': smooth(-0.085, -0.125, p[1]), 'pie.L': 1 - smooth(-0.085, -0.125, p[1])}
    m.both(skin(rows, sharp=180, wide=0.4), 'goma', foot, 1.25)
    m.both(lathe([(0.070, 0.10), (0.084, 0.108), (0.087, 0.15), (0.086, 0.185), (0.092, 0.19), (0.092, 0.204), (0.078, 0.207)], 22).move(s=(0.97, 1.07, 1)).move((0.108, 0.012, 0)),
           'plastico', {'pie.L': 0.45, 'espinilla.L': 0.55})
    sole = [(-0.074, 0.098), (0.074, 0.098), (0.080, 0.03), (0.076, -0.03), (0.090, -0.09), (0.088, -0.15), (0.058, -0.196), (-0.058, -0.196), (-0.088, -0.15), (-0.090, -0.09), (-0.076, -0.03), (-0.080, 0.03)]
    g = plate(sole, 0.034, 0.007).move((0.108, 0, 0.036), (-math.pi / 2, 0, 0))
    m.both(g, 'negro', foot, 0.8)
    for i in range(7):
        y = 0.075 - i * 0.041
        m.both(box(0.186 if i > 3 else 0.166, 0.02, 0.018, 0.004, 1).move((0.108, y, 0.010)), 'goma', 'pie.L' if y > -0.1 else 'punta.L', 0.7)
    toe = ball(0.083, 0.07, 0.052, 18, 8).warp(lambda p: (p.x, p.y, max(p.z, -0.008)))
    m.both(toe.move((0.108, -0.137, 0.058)), 'acero', 'punta.L')
    for y, z, w in ((-0.052, 0.128, 0.166), (-0.012, 0.153, 0.166)):
        m.both(box(w, 0.030, 0.014, 0.005).warp(lambda p: (p.x, p.y, p.z - 6.5 * p.x * p.x)).move((0.108, y, z), (0.62, 0, 0)), 'negro', 'pie.L')
        m.both(box(0.034, 0.036, 0.012, 0.004).move((0.138, y - 0.006, z + 0.002), (0.62, 0.35, 0)), 'metal', 'pie.L')

    arm(m)
    harness(m)


def arm(m):
    rows = []
    prof = [(-0.055, 0.080), (-0.02, 0.092), (0.03, 0.090), (0.09, 0.083), (0.16, 0.080), (0.21, 0.080), (0.25, 0.079), (0.29, 0.078), (0.34, 0.078), (0.39, 0.076), (0.425, 0.070)]
    for i in range(33):
        t = -0.055 + 0.48 * i / 32
        for a, b in zip(prof, prof[1:]):
            if t <= b[0] + 1e-6:
                r = lerp(a[1], b[1], (t - a[0]) / (b[0] - a[0]))
                break
        rows.append([Vector((r * math.cos(q), r * 1.02 * math.sin(q), -t * KA)) for q in [-TAU * k / 20 for k in range(20)]])
    g = skin(rows, sharp=180, wide=0.5)

    def f(p, nn):
        t = -p.z / KA
        a = math.atan2(p.x, -p.y)
        elbow = math.exp(-((t - 0.25) / 0.045) ** 2)
        d = elbow * 0.0085 * math.sin(t * 165 + a) + math.exp(-((t - 0.385) / 0.035) ** 2) * 0.008 * math.sin(t * 150 + 1.5 * math.sin(2 * a))
        d += math.exp(-((t - 0.07) / 0.05) ** 2) * 0.005 * math.sin(t * 95 + a * 3)
        return d + 0.011 * fbm(p + Vector((3, 1, 0)), 11, 3) - 0.009 * max(0, 0.15 - abs(fbm(p + Vector((1, 4, 0)), 9, 2))) / 0.15
    bumpy(g, f)
    m.both(on_arm(g, 0), 'mono', arm_w)
    # hombrera, bandas y coderas
    cap = ball(0.108, 0.106, 0.088, 22, 12).warp(lambda p: (p.x, p.y, max(p.z, -0.012 + 0.25 * abs(p.x)) if p.z < 0 else p.z))
    m.both(cap.move((SH.x + 0.014, 0, SH.z + 0.012), rot(0, 0.42, 0)), 'coraza', {'brazo.L': 0.62, 'pecho': 0.38})
    m.both(ring(0.102, 0.0085, 26, 8).move((SH.x + 0.018, 0, SH.z + 0.008), rot(0, 0.42, 0)), 'goma', {'brazo.L': 0.62, 'pecho': 0.38})
    for t in (0.128, 0.166):
        m.both(on_arm(lathe([(0.079, -0.0125), (0.0865, -0.011), (0.0865, 0.011), (0.079, 0.0125)], 22), t), 'reflectante', 'brazo.L')
    m.both(on_arm(box(0.05, 0.098, 0.098, 0.022, 3).warp(lambda p: (p.x, p.y, p.z)).move((-0.0, 0.066, 0)), 0.25), 'goma', {'brazo.L': 0.5, 'antebrazo.L': 0.5})
    # puño: junta, anillo de cierre y correa
    m.both(on_arm(lathe([(0.066, -0.055), (0.079, -0.05), (0.081, -0.012), (0.076, -0.006), (0.083, 0.0), (0.083, 0.024), (0.076, 0.03), (0.076, 0.044), (0.064, 0.052)], 24), 0.435), 'goma', 'antebrazo.L')
    m.both(on_arm(lathe([(0.078, -0.010), (0.0885, -0.007), (0.0885, 0.007), (0.078, 0.010)], 24), 0.428), 'metal', 'antebrazo.L')
    m.both(on_arm(lathe([(0.076, -0.007), (0.084, -0.005), (0.084, 0.005), (0.076, 0.007)], 24), 0.462), 'acento', 'antebrazo.L')
    # Cierre de presión en la cara exterior del guante, visible también desde el casco.
    m.both(on_arm(box(0.023, 0.079, 0.051, 0.007, 1).move((0.080, 0, 0)), 0.426), 'oscuro', 'antebrazo.L')
    m.both(on_arm(box(0.006, 0.047, 0.027, 0.002, 1).move((0.093, 0, 0)), 0.426), 'ambar', 'antebrazo.L')
    for j in (-1, 0, 1):
        m.both(on_arm(box(0.005, 0.005, 0.021, 0, 1).move((0.097, j * 0.011, 0)), 0.426), 'negro', 'antebrazo.L')
    # guante: palma, nudillos y dedos en dos falanges
    P = lambda g, t=0: g.move((0, 0, -(UP + FO + t))).move(SH, ARM)
    palm = box(0.056, 0.106, 0.092, 0.022, 3, 0.04)
    m.both(P(palm, 0.045), 'goma', 'mano.L')
    m.both(P(box(0.024, 0.092, 0.058, 0.010, 2).move((0.024, 0, 0)), 0.042), 'plastico', 'mano.L')
    m.both(P(box(0.022, 0.104, 0.024, 0.009, 2).move((0.02, 0, 0)), 0.083), 'plastico', 'mano.L')
    for i in range(4):
        y = (i - 1.5) * 0.0262
        ln = (0.040, 0.044, 0.043, 0.036)[i]
        m.both(P(tube([(0.004, y, 0.004), (0.003, y, -0.5 * ln), (0.0, y * 1.02, -ln)], [0.0145, 0.0155, 0.0145], 10), 0.084), 'goma', 'dedos.L')
        m.both(P(tube([(0.0, y * 1.02, 0.004), (-0.003, y * 1.02, -0.5 * ln), (-0.008, y, -ln * 0.95), (-0.010, y, -ln * 1.08)], [0.0145, 0.0148, 0.012, 0.004], 10), 0.084 + ln), 'goma', 'yemas.L')
        m.both(P(box(0.010, 0.020, 0.026, 0.004, 1).move((0.014, y, 0)), 0.106), 'plastico', 'dedos.L')
    m.both(P(tube([(-0.006, -0.040, 0.0), (-0.012, -0.060, -0.022), (-0.016, -0.067, -0.05), (-0.018, -0.066, -0.066)], [0.018, 0.018, 0.0155, 0.005], 10), 0.032), 'goma', 'pulgar.L')


def harness(m):
    # cinturón, hebilla, trabillas y bolsas
    m.add(hoop(0.682, 0.728, 0.001, 0.012), 'negro', 'cadera')
    m.add(box(0.074, 0.022, 0.054, 0.008).move((0, -0.150, 0.705)), 'metal', 'cadera')
    m.add(box(0.044, 0.026, 0.026, 0.006).move((0, -0.152, 0.705)), 'oscuro', 'cadera')
    for a in (0.75, 2.2):
        p = torso_pt(a, 0.700, 0.026)
        g = box(0.074, 0.05, 0.082, 0.014, 2, 0.04).move(p, rot(0, 0, a))
        f = box(0.079, 0.055, 0.032, 0.010).move(p + Vector((0, 0, 0.028)), rot(0, 0, a))
        m.both(g, 'negro', 'cadera')
        m.both(f, 'plastico', 'cadera')
    # bandas del pecho y tirantes
    m.add(hoop(0.852, 0.886, 0.002, 0.0055), 'reflectante', torso_w)
    for s in (1, -1):
        m.add(band([(s * 0.42, 0.725), (s * 0.52, 0.80), (s * 0.60, 0.90), (s * 0.66, 0.99), (s * 0.80, 1.06), (s * 1.0, 1.092)], 0.046, 0.010, 0.008), 'negro', torso_w)
        p = torso_pt(s * 0.56, 0.835, 0.016)
        m.add(box(0.058, 0.016, 0.034, 0.005).move(p, rot(0, 0, s * 0.56)), 'metal', torso_w)
        # portaherramientas del tirante y parche de peligro del hombro
        p = torso_pt(s * 0.665, 0.975, 0.024)
        if s > 0:  # linterna
            m.add(cyl(0.013, 0.075, seg=12).move(p, rot(0.12, 0, 0)), 'plastico', 'pecho')
            m.add(cyl(0.0135, 0.012, seg=12).move(p + Vector((0, -0.002, 0.043)), rot(0.12, 0, 0)), 'luz_ambar', 'pecho')
    # caja del pecho
    m.add(box(0.156, 0.060, 0.128, 0.016, 3, 0.05).move((0, -0.178, 0.965)), 'plastico', 'pecho')
    m.add(frame_plate(0.128, 0.098, 0.012, 0.012, 0.004).move((0, -0.209, 0.969)), 'metal', 'pecho')
    m.add(box(0.030, 0.014, 0.012, 0.004).move((-0.045, -0.209, 0.910)), 'luz_roja', 'pecho')
    m.add(box(0.030, 0.014, 0.012, 0.004).move((0.0, -0.209, 0.910)), 'cian', 'pecho')
    m.add(cyl(0.010, 0.016, seg=12).move((0.047, -0.210, 0.910), (math.pi / 2, 0, 0)), 'ambar', 'pecho')
    for s in (1, -1):
        m.add(cyl(0.017, 0.028, seg=14).move((s * 0.086, -0.176, 0.948), (0, math.pi / 2, 0)), 'metal', 'pecho')
        w = lambda p: {'pecho': 1 - 0.75 * smooth(1.10, 1.19, p[2]), 'cabeza': 0.75 * smooth(1.10, 1.19, p[2])}
        if s < 0:
            # tubo corrugado del casco a la caja, como en la portada
            pts = curve([(-0.128, -0.115, 1.215), (-0.176, -0.150, 1.150), (-0.196, -0.182, 1.055), (-0.168, -0.200, 0.965), (-0.098, -0.180, 0.948)], 64)
            m.add(tube(pts, lambda t: 0.0225 + 0.0042 * math.cos(t * 64 * math.pi), 12), 'goma', w)
            for q, r in ((pts[1], 0.03), (pts[-2], 0.028)):
                m.add(ball(r, r, r * 0.8, 12, 8).move(q), 'metal', w)
        else:
            pts = curve([(0.098, -0.180, 0.948), (0.17, -0.185, 0.93), (0.215, -0.13, 0.90), (0.222, 0.0, 0.88), (0.17, 0.13, 0.87)], 40)
            m.add(tube(pts, 0.0125, 8), 'negro', 'pecho')


def hero(m):
    """Dorsal del conserje, pulverizador, trapo y llavero."""
    m.add(box(0.104, 0.006, 0.074, 0.003).move((0, -0.210, 0.969)), 'negro', 'pecho')
    m.add(text('13', 0.080, 0.006).move((0, -0.2155, 0.966)), 'luz_ambar', 'pecho', 0.9)
    # pulverizador en la cadera derecha
    c = Vector((-0.236, -0.015, 0.655))
    m.add(lathe([(0.0, -0.075), (0.030, -0.074), (0.034, -0.066), (0.034, 0.012), (0.028, 0.032), (0.014, 0.044), (0.014, 0.060), (0, 0.060)], 16).move(c), 'verde', 'cadera')
    m.add(lathe([(0.0345, -0.045), (0.0355, -0.044), (0.0355, -0.004), (0.0345, -0.003)], 16).move(c), 'blanco', 'cadera')
    m.add(box(0.026, 0.066, 0.026, 0.007).move(c + Vector((0, -0.012, 0.074))), 'rojo', 'cadera')
    m.add(box(0.012, 0.012, 0.036, 0.004).move(c + Vector((0, -0.030, 0.050)), (0.35, 0, 0)), 'rojo', 'cadera')
    m.add(ring(0.037, 0.006, 18, 6).move(c + Vector((0, 0, -0.02))), 'negro', 'cadera')
    # trapo colgado del cinturón

    def cloth(u, v):
        a = 1.32 + (u - 0.5) * 0.62 + 0.05 * math.sin(v * 7 + u * 4) * v
        z = 0.722 - v * (0.215 + 0.035 * math.sin(u * 5.2 + 0.5))
        p = torso_pt(a, max(0.60, z), 0.024 + 0.012 * v + 0.013 * math.sin(u * 17 + v * 3) * (0.3 + v))
        return (p.x, p.y, z)
    m.add(sheet(cloth, 14, 12), 'trapo', {'cadera': 0.8, 'muslo.L': 0.2})
    # llavero y mosquetón
    m.add(ring(0.020, 0.0035, 18, 6).move((0.128, -0.138, 0.665), (0, 0.9, 0.4)), 'laton', 'cadera')
    for i in range(3):
        m.add(box(0.007, 0.004, 0.046, 0.0015, 1).move((0.128 + (i - 1) * 0.011, -0.142 - i * 0.003, 0.630), rot(0, (i - 1) * 0.28, 0)), ('laton', 'metal', 'cobre')[i], 'cadera')
    # parches del brazo: llaves cruzadas y banda de peligro
    for s in (1, -1):
        w = {'brazo.L' if s > 0 else 'brazo.R': 1.0}
        put = lambda g, t: on_arm(g.move((0, 0, 0), rot(0, 0, 0.62)).move((0, 0, 0)), t) if s > 0 else on_arm(g.move((0, 0, 0), rot(0, 0, 0.62)), t).mirror(0)
        face = lambda g: g.move((0, -0.090, 0))
        m.add(put(face(box(0.062, 0.006, 0.058, 0.004)), 0.075), 'negro', w)
        for a in (0.78, -0.78):
            m.add(put(face(box(0.008, 0.006, 0.050, 0.002, 1).move((0, -0.003, 0), rot(0, a, 0))), 0.075), 'reflectante', w)
            for e in (1, -1):
                q = rot(0, a, 0) @ Vector((0, 0, 0.022 * e))
                m.add(put(face(ring(0.0075, 0.0032, 10, 5, 4.4, 0.9).move(q + Vector((0, -0.004, 0)), rot(math.pi / 2, 0, 0))), 0.075), 'reflectante', w)
    # bolsillo de pecho con solapa y bolígrafos
    p = torso_pt(-0.86, 0.80, 0.008)
    m.add(box(0.080, 0.016, 0.078, 0.006, 2, 0.04).move(p, rot(0, 0, -0.86)), 'mono2', torso_w)
    m.add(box(0.084, 0.020, 0.024, 0.005).move(p + Vector((0, 0, 0.033)), rot(0, 0, -0.86)), 'mono', torso_w)


def crew_chest(m):
    m.add(box(0.104, 0.006, 0.074, 0.003).move((0, -0.210, 0.969)), 'negro', 'pecho')
    for i in range(4):
        w = (0.074, 0.05, 0.066, 0.034)[i]
        m.add(box(w, 0.005, 0.008, 0.002, 1).move((-0.037 + w / 2, -0.2145, 0.994 - i * 0.0165)), 'luz', 'pecho')


def backpack(m):
    B = 'pecho'
    m.add(box(0.316, 0.150, 0.372, 0.034, 3, 0.07).move((0, 0.214, 0.930)), 'coraza', B)
    m.add(box(0.250, 0.040, 0.300, 0.020, 2, 0.07).move((0, 0.284, 0.930)), 'plastico', B)
    m.add(box(0.330, 0.156, 0.030, 0.012).move((0, 0.214, 0.806)), 'negro', B)
    m.add(box(0.330, 0.156, 0.030, 0.012).move((0, 0.214, 1.052)), 'negro', B)
    for i in range(6):
        m.add(box(0.150, 0.014, 0.011, 0.003, 1).move((0, 0.306, 0.835 + i * 0.021), (0.5, 0, 0)), 'oscuro', B)
    m.add(box(0.164, 0.010, 0.016, 0.004).move((0, 0.307, 1.024)), 'cian', B)
    m.add(text('MOP', 0.062, 0.006).move((0, 0, 0), rot(0, 0, math.pi)).move((0, 0.3065, 0.985)), 'blanco', B)
    for s in (1, -1):
        x = s * 0.176
        m.add(lathe([(0, -0.150), (0.030, -0.146), (0.043, -0.130), (0.043, 0.112), (0.033, 0.134), (0.014, 0.142), (0.014, 0.156), (0, 0.156)], 18).move((x, 0.226, 0.915)), 'ambar' if s > 0 else 'metal', B)
        for z in (0.83, 0.99):
            m.add(ring(0.0445, 0.006, 20, 6).move((x, 0.226, z)), 'oscuro', B)
        m.add(cyl(0.02, 0.014, seg=8).move((x, 0.226, 1.078)), 'rojo', B)
        m.add(tube(curve([(x, 0.226, 1.072), (x * 0.92, 0.215, 1.125), (s * 0.128, 0.150, 1.150), (s * 0.110, 0.108, 1.150)], 14), 0.0115, 8), 'negro', B)
        # Carril de bloqueo de las bombonas y racor superior.
        m.add(box(0.026, 0.023, 0.238, 0.006, 1).move((s * 0.108, 0.302, 0.927)), 'acero', B)
        for h in (0.826, 1.028):
            m.add(cyl(0.008, 0.012, seg=6, bev=0).move((s * 0.108, 0.315, h), FR), 'laton', B)
        m.add(ring(0.022, 0.005, 12, 5).move((x, 0.226, 1.081)), 'cobre', B)
    # antena y piloto
    m.add(cyl(0.004, 0.16, seg=6, bev=0).move((-0.12, 0.26, 1.19)), 'oscuro', B)
    m.add(ball(0.011, seg=10, rings=6).move((-0.12, 0.26, 1.275)), 'luz_roja', B)


# ---------------------------------------------------------------- casco

FR = rot(math.pi / 2, 0, 0)       # eje Z local -> frente (-Y)


def helmet(m, dark_visor):
    H = 'cabeza'
    R, op = 0.200, math.radians(59)
    k = Matrix.Diagonal((1.0, 1.02, 0.985)) @ FR
    prof = [(R * math.sin(a), R * math.cos(a)) for a in [math.pi - (math.pi - op) * i / 22 for i in range(23)]]
    prof += [((R - 0.012) * math.sin(op - 0.01), (R - 0.012) * math.cos(op) + 0.006), ((R - 0.022) * math.sin(op + 0.05), (R - 0.022) * math.cos(op + 0.05))]
    m.add(lathe(prof, 40).move(HC, k), 'casco', H)
    # aro del visor y luces de la portada
    zr, rr = R * math.cos(op), R * math.sin(op)
    m.add(ring(rr - 0.002, 0.0125, 44, 10).move((0, 0, zr + 0.002)).move(HC, k), 'oscuro', H)
    m.add(ring(rr - 0.0105, 0.0055, 44, 6).move((0, 0, zr + 0.010)).move(HC, k), 'goma', H)
    for a0, a1 in ((math.radians(68), math.radians(112)), (math.radians(-22), math.radians(24)), (math.radians(156), math.radians(202))):
        m.add(ring(rr + 0.001, 0.0052, 12, 6, a1 - a0, a0).move((0, 0, zr + 0.0132)).move(HC, k), 'luz', H)
    # visera
    a = [math.radians(61) * i / 12 for i in range(13)]
    vis = lathe([(0.1955 * math.sin(q), 0.1955 * math.cos(q) + 0.006) for q in reversed(a)], 36).move(HC, k)
    m.add(vis, 'visor' if dark_visor else 'cristal', H)
    for s in (1, -1):
        # cascos de comunicaciones
        c = HC + Vector((s * 0.200, 0.018, 0.0))
        m.add(cyl(0.066, 0.030, seg=24, bev=0.007).move(c, (0, math.pi / 2, 0)), 'goma', H)
        m.add(cyl(0.050, 0.044, seg=24, bev=0.009).move(c + Vector((s * 0.006, 0, 0)), (0, math.pi / 2, 0)), 'metal', H)
        m.add(cyl(0.031, 0.056, seg=20, bev=0.006).move(c + Vector((s * 0.006, 0, 0)), (0, math.pi / 2, 0)), 'plastico', H)
        m.add(box(0.012, 0.011, 0.066, 0.004).move(c + Vector((s * 0.030, 0, 0)), (0.0, 0, 0)), 'luz', H)
        m.add(box(0.026, 0.030, 0.052, 0.008).move(HC + Vector((s * 0.188, -0.040, -0.066)), rot(0, -s * 0.34, s * 0.2)), 'oscuro', H)
        m.add(ring(0.203, 0.0062, 14, 6, 1.05, 0.62 if s > 0 else math.pi - 1.67).move((0, 0, 0), rot(math.pi / 2, 0, 0)).move(HC + Vector((0, 0.070, 0)), s=(0.95, 1, 0.94)), 'goma', H)
        # Guías curvadas de la visera y tornillos de cuarto de vuelta.
        for a in (0.64, -0.64):
            p = Vector((s * math.cos(a), 0, math.sin(a)))
            m.add(cyl(0.009, 0.009, seg=6, bev=0).move(HC + p * (rr - 0.003) + Vector((0, -0.120, 0)), FR), 'laton', H)
    m.add(box(0.137, 0.025, 0.049, 0.009, 2).warp(lambda p: (p.x, p.y - 2.4 * p.x * p.x, p.z)).move(HC + Vector((0, 0.193, -0.026))), 'oscuro', H)
    for j in range(-2, 3):
        m.add(box(0.015, 0.005, 0.017, 0.002, 1).move(HC + Vector((j * 0.022, 0.206 - 0.00115 * j * j, -0.026))), 'luz' if abs(j) < 2 else 'metal', H)
    if dark_visor:
        # Reguladores de aire laterales, racores y dos latiguillos protegidos.
        # Todo gira con el casco, incluso al mirar hacia una consola.
        for g in (1, -1):
            c = HC + Vector((g * 0.113, -0.113, -0.111))
            axis = rot(math.pi / 2 + 0.28, 0, g * 0.45)
            for r, depth, offset, mat in ((0.048, 0.044, 0, 'goma'), (0.043, 0.026, 0.025, 'metal'),
                                          (0.036, 0.013, 0.04, 'negro')):
                m.add(cyl(r, depth, seg=16, bev=0.003).move((0, 0, offset)).move(c, axis), mat, H)
            m.add(ring(0.036, 0.003, 18, 5).move((0, 0, 0.045)).move(c, axis), 'laton', H)
            for i in range(-2, 3):
                m.add(box(0.058 - 0.005 * i * i, 0.005, 0.005).move((0, i * 0.011, 0.047)).move(c, axis), 'metal', H)
            pts = curve([c, HC + Vector((g * 0.174, -0.093, -0.111)),
                         HC + Vector((g * 0.211, -0.037, -0.084)), HC + Vector((g * 0.20, 0.01, -0.04))], 18)
            m.add(tube(pts, lambda t: 0.012 + 0.0016 * math.cos(16 * math.pi * t), 8), 'goma', H)
            for i in (4, 14):
                m.add(tube(pts[i:i+2], 0.015, 9), 'laton', H)
    # mentonera y anillo de cuello
    m.add(box(0.150, 0.056, 0.040, 0.014, 2, 0.05).warp(lambda p: (p.x, p.y + 2.6 * p.x * p.x, p.z)).move(HC + Vector((0, -0.127, -0.150)), (-0.5, 0, 0)), 'oscuro', H)
    for i in range(5):
        m.add(box(0.011, 0.008, 0.022, 0.002, 1).move(HC + Vector(((i - 2) * 0.021, -0.156 + 2.6 * ((i - 2) * 0.021) ** 2, -0.157)), (-0.5, 0, 0)), 'negro', H, 0.5)
    m.add(lathe([(0.112, 1.150), (0.146, 1.150), (0.158, 1.158), (0.158, 1.176), (0.150, 1.184), (0.155, 1.196), (0.146, 1.212), (0.112, 1.214)], 34), 'metal', H)
    m.add(ring(0.1585, 0.0048, 34, 6).move((0, 0, 1.167)), 'negro', H)


def crest(m):
    """Cresta con los dos focos. Se quita cuando el casco lleva gorro."""
    H = 'cabeza'
    m.add(box(0.074, 0.200, 0.030, 0.012, 2, 0.05).warp(lambda p: (p.x * (1 - 0.8 * max(0, p.y)), p.y, p.z - 2.3 * p.y * p.y)).move(HC + Vector((0, 0.022, 0.203))), 'casco', H)
    m.add(box(0.092, 0.052, 0.036, 0.011).move(HC + Vector((0, -0.112, 0.176)), (0.45, 0, 0)), 'oscuro', H)
    for s in (1, -1):
        m.add(cyl(0.0145, 0.014, seg=14).move(HC + Vector((s * 0.024, -0.142, 0.170)), (math.pi / 2 + 0.45, 0, 0)), 'luz_blanca', H)


def head(m):
    """Cabeza de dibujo animado dentro de la burbuja: se lee desde la cámara cenital."""
    H = 'cabeza'
    c = HC + Vector((0, 0.022, -0.010))
    g = ball(0.128, 0.120, 0.138, 26, 18)
    g.warp(lambda p: (p.x * (1 + 0.16 * smooth(0.02, -0.10, p.z)) * (1 - 0.22 * smooth(-0.08, -0.14, p.z)), p.y, p.z))
    blush = lambda p: (1, 1 - 0.20 * math.exp(-(((abs(p.x) - 0.066) / 0.026) ** 2 + ((p.z - c.z + 0.036) / 0.022) ** 2)) * (p.y < c.y),
                       1 - 0.16 * math.exp(-(((abs(p.x) - 0.066) / 0.026) ** 2 + ((p.z - c.z + 0.036) / 0.022) ** 2)) * (p.y < c.y))
    m.add(g.move(c), 'piel', H, 1.0, blush)
    m.add(ball(0.020, 0.024, 0.018, 12, 8).move(c + Vector((0, -0.124, -0.016))), 'piel', H, 0.97)
    for s in (1, -1):
        m.add(ball(0.020, 0.026, 0.034, 10, 8).move(c + Vector((s * 0.132, 0.006, -0.006))), 'piel', H, 0.95)
        e = c + Vector((s * 0.047, -0.103, 0.019))
        m.add(ball(0.032, 0.020, 0.037, 16, 10).move(e), 'ojo', 'ojos')
        m.add(ball(0.020, 0.009, 0.024, 12, 8).move(e + Vector((-s * 0.004, -0.014, -0.003))), 'pelo', 'ojos', 0.7)
        m.add(ball(0.013, 0.009, 0.017, 12, 8).move(e + Vector((-s * 0.004, -0.0145, -0.003))), 'pupila', 'ojos')
        m.add(ball(0.0055, 0.004, 0.0055, 8, 6).move(e + Vector((-s * 0.004 + 0.006, -0.0235, 0.007))), 'ojo', 'ojos')
        m.add(box(0.052, 0.014, 0.0125, 0.005).warp(lambda p: (p.x, p.y + 3 * p.x * p.x, p.z - 6 * p.x * p.x)).move(e + Vector((0, -0.012, 0.049)), rot(0, s * 0.12, 0)), 'pelo', 'ceja.L' if s > 0 else 'ceja.R')
    m.add(tube(curve([(-0.032, -0.111, -0.064), (0, -0.119, -0.071), (0.032, -0.111, -0.064)], 8), [0.003, 0.006, 0.007, 0.007, 0.0075, 0.007, 0.007, 0.006, 0.003], 8).move(c), 'boca', 'labios')


def hair(style):
    def make(m):
        H = 'cabeza'
        c = HC + Vector((0, 0.022, -0.010))

        def cap(p):
            q = p.normalized()
            line = 0.34 - 0.55 * smooth(-0.55, 0.1, q.y) - 0.06 * math.sin(q.x * 11)
            if q.z < line:
                k = line - q.z
                return p * (1 - 0.24 * smooth(0, 0.18, k))
            return p * (1 + 0.012 * math.sin(q.x * 32 + q.y * 6))
        if style != 'calvo':
            m.add(ball(0.141, 0.134, 0.150, 30, 20).warp(cap).move(c), 'pelo', H)
        if style == 'corto':
            for i in range(5):
                x = (i - 2) * 0.034
                m.add(spike((x, -0.080, 0.112), (x * 1.3 + 0.022, -0.128, 0.076 + 0.007 * (i % 2)), 0.024, 8, (0, -0.02, 0.012)).move(c), 'pelo', H)
        elif style == 'largo':
            for s in (1, -1):
                m.add(tube(curve([(s * 0.105, 0.01, 0.075), (s * 0.140, 0.004, 0.0), (s * 0.137, 0.004, -0.075), (s * 0.112, -0.012, -0.118)], 10), lambda t: 0.036 * (1 - 0.4 * t), 10, flat=0.75).move(c), 'pelo', H)
            m.add(tube(curve([(-0.02, -0.088, 0.108), (0.052, -0.113, 0.088), (0.108, -0.082, 0.040)], 8), lambda t: 0.026 * (1 - 0.55 * t), 10).move(c), 'pelo', H)
        elif style == 'mono':
            m.add(ball(0.056, seg=16, rings=10).move(c + Vector((0, 0.07, 0.142))), 'pelo', H)
            m.add(tube(curve([(-0.095, -0.066, 0.076), (0, -0.111, 0.103), (0.095, -0.066, 0.076)], 10), 0.025, 10).move(c), 'pelo', H)
        elif style == 'tupe':
            m.add(ball(0.090, 0.050, 0.036, 16, 10).move(c + Vector((0.014, -0.074, 0.126)), rot(-0.3, 0.16, 0)), 'pelo', H)
    return make


def moustache(m):
    c = HC + Vector((0, 0.022, -0.010))
    for s in (1, -1):
        m.add(tube(curve([(0, -0.129, -0.038), (s * 0.032, -0.126, -0.045), (s * 0.064, -0.108, -0.036)], 8), lambda t: 0.0155 * (1 - t ** 2 * 0.85), 10).move(c), 'pelo', 'cabeza')


def beard(m):
    moustache(m)
    c = HC + Vector((0, 0.022, -0.010))
    g = ball(0.128, 0.110, 0.098, 24, 14).warp(lambda p: (p.x, p.y, min(p.z, -0.004 + 0.55 * abs(p.x) if p.y < 0 else -0.004)))
    m.add(g.move(c + Vector((0, -0.014, -0.066))), 'pelo', 'cabeza')


def glasses(m):
    c = HC + Vector((0, 0.022, -0.010))
    for s in (1, -1):
        m.add(ring(0.040, 0.0052, 22, 6).move((0, 0, 0), FR).move(c + Vector((s * 0.047, -0.124, 0.018))), 'negro', 'cabeza')
    m.add(tube([(-0.010, -0.128, 0.022), (0.010, -0.128, 0.022)], 0.005, 6).move(c), 'negro', 'cabeza')


def alien_head(m):
    H = 'cabeza'
    c = HC + Vector((0, 0.022, -0.010))
    g = ball(0.140, 0.128, 0.150, 26, 18).warp(lambda p: (p.x * (1 - 0.42 * smooth(0.03, -0.15, p.z)), p.y, p.z))
    spots = lambda p: 0.72 if fbm(p, 17, 2) > 0.28 else 1.0
    m.add(g.move(c), 'piel', H, 1, spots)
    for s in (1, -1):
        e = c + Vector((s * 0.054, -0.094, 0.018))
        m.add(ball(0.040, 0.026, 0.054, 18, 12).move(e, rot(0, s * 0.42, -s * 0.2)), 'pupila', 'ojos')
        m.add(ball(0.010, 0.006, 0.013, 8, 6).move(e + Vector((0.008, -0.027, 0.018))), 'ojo', 'ojos')
    m.add(ball(0.015, 0.010, 0.006, 10, 6).move(c + Vector((0, -0.108, -0.078))), 'boca', H)


def robot_head(m):
    H = 'cabeza'
    c = Vector((0, -0.004, 1.335))
    m.add(box(0.330, 0.290, 0.262, 0.052, 4, 0.07).move(c), 'coraza', H)
    m.add(box(0.272, 0.036, 0.178, 0.036, 3).move(c + Vector((0, -0.140, 0.006))), 'negro', H)
    m.add(box(0.238, 0.030, 0.146, 0.028, 3, 0.05).move(c + Vector((0, -0.147, 0.006))), 'visor', H)
    for s in (1, -1):
        m.add(cyl(0.028, 0.012, seg=18).move((0, 0, 0), FR).move(c + Vector((s * 0.055, -0.166, 0.020))), 'cian', 'ojos')
        m.add(cyl(0.052, 0.030, seg=20).move(c + Vector((s * 0.176, 0, 0.004)), (0, math.pi / 2, 0)), 'metal', H)
        m.add(cyl(0.026, 0.044, seg=16).move(c + Vector((s * 0.178, 0, 0.004)), (0, math.pi / 2, 0)), 'ambar', H)
    for i in range(5):
        m.add(box(0.013, 0.008, 0.012 + 0.010 * (i % 2), 0.002, 1).move(c + Vector(((i - 2) * 0.020, -0.165, -0.042))), 'cian', H, 0.8)
    m.add(lathe([(0.10, 1.150), (0.128, 1.152), (0.120, 1.166), (0.130, 1.178), (0.120, 1.190), (0.128, 1.204), (0.10, 1.21)], 26), 'goma', H)
    m.add(box(0.150, 0.180, 0.026, 0.010).move(c + Vector((0, 0.01, 0.140))), 'oscuro', H)
    m.add(cyl(0.007, 0.090, seg=8).move(c + Vector((0.052, 0.04, 0.190))), 'metal', H)
    m.add(ball(0.020, seg=12, rings=8).move(c + Vector((0.052, 0.04, 0.244))), 'luz_roja', H)


# ---------------------------------------------------------------- gorros

def hats():
    H = 'cabeza'
    top = HC + Vector((0, 0.022, 0.168))

    def captain(m):
        m.add(lathe([(0.0, -0.03), (0.164, -0.03), (0.168, 0.002), (0.166, 0.022), (0.208, 0.052), (0.204, 0.068), (0.12, 0.080), (0, 0.082)], 32).move(top + Vector((0, 0.01, 0))), 'blanco', H)
        m.add(lathe([(0.166, -0.032), (0.173, -0.030), (0.173, 0.010), (0.166, 0.012)], 32).move(top + Vector((0, 0.01, 0))), 'negro', H)
        m.add(ring(0.173, 0.005, 32, 6).move(top + Vector((0, 0.01, 0.010))), 'laton', H)
        v = sheet(lambda u, v: ((u - 0.5) * (0.26 - 0.08 * v * v), -0.150 - 0.075 * v + 0.55 * (u - 0.5) ** 2, -0.020 - 0.040 * v - 0.3 * (u - 0.5) ** 2), 12, 4)
        m.add(v.move(top + Vector((0, 0.0, 0.0))), 'visor', H)
        m.add(ball(0.020, 0.010, 0.022, 10, 8).move(top + Vector((0, -0.186, 0.038))), 'laton', H)
        for s in (1, -1):
            m.add(spike((s * 0.010, -0.184, 0.038), (s * 0.066, -0.170, 0.054), 0.011, 6).move(top), 'laton', H)

    def chef(m):
        m.add(lathe([(0.0, -0.03), (0.146, -0.03), (0.150, 0.0), (0.146, 0.055), (0.10, 0.06), (0, 0.06)], 28).move(top + Vector((0, 0.01, 0))), 'blanco', H)
        puff = [ball(0.082, 0.082, 0.078, 14, 10).move((0.098 * math.cos(a), 0.098 * math.sin(a), 0.105 + 0.012 * math.sin(3 * a))) for a in [TAU * i / 7 for i in range(7)]] + [ball(0.12, 0.12, 0.088, 18, 12).move((0, 0, 0.128))]
        m.add(fuse(puff, 0.018, 3, 1500).move(top + Vector((0, 0.01, 0))), 'sabana', H, 1.12)

    def hardhat(m):
        g = ball(0.182, 0.200, 0.126, 30, 16).warp(lambda p: (p.x, p.y, max(p.z, 0)))
        m.add(g.move(top + Vector((0, 0.01, -0.030))), 'gorro_duro', H)
        m.add(lathe([(0.176, -0.008), (0.218, -0.012), (0.222, -0.004), (0.180, 0.012)], 34).move(s=(1, 1.09, 1)).move(top + Vector((0, 0.0, -0.028))), 'gorro_duro', H)
        for x in (-0.052, 0, 0.052):
            m.add(tube(curve([(x, -0.176, 0.006), (x, -0.110, 0.094 - abs(x) * 0.2), (x, 0, 0.130 - abs(x) * 0.3), (x, 0.110, 0.094 - abs(x) * 0.2), (x, 0.180, 0.006)], 14), 0.0115, 8).move(top + Vector((0, 0.01, -0.030))), 'gorro_duro', H)
        m.add(box(0.062, 0.040, 0.044, 0.010).move(top + Vector((0, -0.205, 0.018)), (-0.2, 0, 0)), 'oscuro', H)
        m.add(cyl(0.020, 0.012, seg=16).move((0, 0, 0), FR).move(top + Vector((0, -0.227, 0.020))), 'luz_blanca', H)

    def tactical(m):
        g = ball(0.216, 0.218, 0.205, 32, 18).warp(lambda p: (p.x, p.y, max(p.z, 0.015 if p.y < -0.09 else -0.045)))
        m.add(g.move(HC + Vector((0, 0.016, 0.028))), 'gorro_duro', H)
        m.add(tube(curve([(-0.176, -0.138, 0.044), (-0.10, -0.206, 0.044), (0, -0.226, 0.044), (0.10, -0.206, 0.044), (0.176, -0.138, 0.044)], 16), 0.011, 8).move(HC), 'negro', H)
        for s in (1, -1):
            m.add(box(0.020, 0.120, 0.030, 0.006).move(HC + Vector((s * 0.216, 0.03, 0.105)), rot(0, -s * 0.35, 0)), 'oscuro', H)
        m.add(box(0.070, 0.034, 0.050, 0.010).move(HC + Vector((0, -0.186, 0.142)), (0.6, 0, 0)), 'oscuro', H)

    def sunhat(m):
        m.add(lathe([(0.150, 0.0), (0.24, -0.016), (0.312, -0.036), (0.316, -0.030), (0.24, -0.004), (0.156, 0.014)], 40, sharp=120).warp(lambda p: (p.x, p.y, p.z + 0.018 * math.sin(math.atan2(p.y, p.x) * 3 + 1) * smooth(0.2, 0.31, math.hypot(p.x, p.y)))).move(top), 'gorro', H)
        m.add(lathe([(0.152, -0.02), (0.158, 0.03), (0.148, 0.082), (0.11, 0.108), (0, 0.112)], 30).move(top), 'gorro', H)
        m.add(lathe([(0.153, 0.002), (0.163, 0.004), (0.162, 0.034), (0.153, 0.036)], 30).move(top), 'rojo', H)
        for i in range(6):
            a = TAU * i / 6
            m.add(ball(0.019, 0.019, 0.010, 10, 6).move((0.022 * math.cos(a), 0, 0.022 * math.sin(a)), FR @ rot(0, 0, 0)).move(top + Vector((0.105, -0.140, 0.034)), rot(0, 0, 0.6)), 'blanco', H)
        m.add(ball(0.014, seg=10, rings=6).move(top + Vector((0.111, -0.150, 0.034))), 'ambar', H)

    def medic(m):
        m.add(lathe([(0.0, -0.03), (0.156, -0.03), (0.160, 0.0), (0.150, 0.062), (0.13, 0.074), (0, 0.078)], 30).move(s=(1, 0.94, 1)).move(top + Vector((0, 0.012, 0))), 'blanco', H)
        for a in (0, math.pi / 2):
            m.add(box(0.078, 0.014, 0.026, 0.004).move((0, 0, 0), rot(0, a, 0)).move(top + Vector((0, -0.138, 0.028)), (-0.1, 0, 0)), 'rojo', H)
        for a in (0, math.pi / 2):
            m.add(box(0.130, 0.044, 0.012, 0.004).move((0, 0, 0), rot(0, 0, a)).move(top + Vector((0, 0.012, 0.079))), 'rojo', H)

    def beanie(m):
        g = ball(0.188, 0.190, 0.150, 32, 16).warp(lambda p: (p.x, p.y, max(p.z, 0)))
        bumpy(g, lambda p, n: 0.005 * math.sin(math.atan2(p.y, p.x) * 26))
        m.add(g.move(top + Vector((0, 0.012, -0.050))), 'gorro', H)
        g = lathe([(0.180, -0.028), (0.206, -0.022), (0.208, 0.024), (0.184, 0.030)], 78, sharp=180)
        bumpy(g, lambda p, n: 0.004 * math.sin(math.atan2(p.y, p.x) * 39))
        m.add(g.move(top + Vector((0, 0.012, -0.044))), 'gorro', H, 0.82)
        g = ball(0.052, seg=20, rings=14)
        bumpy(g, lambda p, n: 0.012 * fbm(p, 60, 2))
        m.add(g.move(top + Vector((0, 0.012, 0.130))), 'fleco', H, 1.25)

    def antennae(m):
        for s in (1, -1):
            pts = curve([(s * 0.075, 0.0, -0.008), (s * 0.095, -0.01, 0.070), (s * 0.135, -0.03, 0.130), (s * 0.162, -0.062, 0.165)], 14)
            m.add(tube(pts, lambda t: 0.014 * (1 - 0.35 * t), 8).move(top), 'gorro', H)
            m.add(ball(0.031, seg=14, rings=10).move(top + pts[-1]), 'luz_verde', H)

    return dict(captain=captain, chef=chef, hardhat=hardhat, helmet=tactical, sunhat=sunhat, medic=medic, beanie=beanie, alien=antennae)


# ---------------------------------------------------------------- animación

def clamp01(x):
    return max(0.0, min(1.0, x))


def slip(u):
    """Curva de la caída. Es la misma que src/core/posture.ts, que manda sobre la cámara y el sonido."""
    I = 0.275
    lost = smooth(0, 0.15, u)
    drop = clamp01((u - 0.036) / (I - 0.036))
    bounce = math.sin(math.pi * clamp01((u - I) / 0.119))
    sit, rise = smooth(0.53, 0.755, u), smooth(0.739, 1, u)
    back, settle = smooth(0.047, 0.354, u), smooth(0.348, 0.46, u)
    flail = smooth(0, 0.14, u) * (1 - smooth(0.19, 0.42, u))
    tuck = smooth(0.51, 0.764, u) * (1 - rise)
    impact = math.sin(math.pi * clamp01((u - I) / 0.099))
    hip = 0.629 - 0.406 * drop * drop + 0.055 * bounce + 0.406 * rise
    pitch = -1.42 * back + 0.063 * settle + 1.357 * sit + 0.43 * tuck
    side = math.sin(math.pi * clamp01(u / 0.57))
    return dict(hip=hip, pitch=pitch, flat=lost * (1 - rise), kick=lost * (1 - smooth(0.17, 0.43, u)), flail=flail, tuck=tuck,
                impact=impact, roll=0.109 * side - 0.05 * impact - 0.06 * tuck, rise=rise)


def pole_angle(ob, con, base):
    """Prueba ángulos hasta que la cadena en reposo coincide con el hueso sin animar."""
    rest = ob.data.bones[base].matrix_local.to_3x3()

    def err(a):
        con.pole_angle = a
        bpy.context.view_layer.update()
        m = ob.pose.bones[base].matrix.to_3x3()
        return sum((m.col[i] - rest.col[i]).length for i in range(3))
    best = min((math.radians(d) for d in range(-180, 180, 10)), key=err)
    best = min((best + math.radians(d / 2) for d in range(-20, 21)), key=err)
    con.pole_angle = best
    return best


class Rig:
    def __init__(self, ob):
        self.ob = ob
        self.rest = {b.name: b.matrix_local.to_3x3() for b in ob.data.bones}
        self.head = {b.name: b.head_local.copy() for b in ob.data.bones}
        for s in ('.L', '.R'):
            pb = ob.pose.bones['espinilla' + s]
            c = pb.constraints.new('IK')
            c.target, c.subtarget, c.chain_count = ob, 'c_pie' + s, 2
            c.pole_target, c.pole_subtarget = ob, 'c_rodilla' + s
            pole_angle(ob, c, 'muslo' + s)
            r = ob.pose.bones['pie' + s].constraints.new('COPY_ROTATION')
            r.target, r.subtarget = ob, 'c_pie' + s
            r.target_space = r.owner_space = 'POSE'
            r.mix_mode = 'REPLACE'
            pb = ob.pose.bones['antebrazo' + s]
            c = pb.constraints.new('IK')
            c.target, c.subtarget, c.chain_count = ob, 'c_mano' + s, 2
            c.pole_target, c.pole_subtarget = ob, 'c_codo' + s
            pole_angle(ob, c, 'brazo' + s)
            r = ob.pose.bones['mano' + s].constraints.new('COPY_ROTATION')
            r.target, r.subtarget = ob, 'c_mano' + s
            r.mix_mode = 'REPLACE'
            r.target_space = r.owner_space = 'POSE'
        # el pie copia la rotación del control: ambos huesos se orientan igual
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode='EDIT')
        eb = ob.data.edit_bones
        for s in ('.L', '.R'):
            c, f = eb['c_pie' + s], eb['pie' + s]
            c.tail = f.tail
            c.roll = f.roll
            h = eb['mano' + s]
            c = eb['c_mano' + s]
            c.tail, c.roll = h.tail, h.roll
        bpy.ops.object.mode_set(mode='OBJECT')
        self.rest = {b.name: b.matrix_local.to_3x3() for b in ob.data.bones}

    def turn(self, name, rx=0, ry=0, rz=0, q=None):
        """Giro en ejes del personaje. rx > 0 inclina hacia delante."""
        r = q or Euler((rx, ry, rz), 'XYZ').to_quaternion()
        m = self.rest[name]
        self.ob.pose.bones[name].rotation_quaternion = (m.inverted() @ r.to_matrix() @ m).to_quaternion()

    def shift(self, name, d):
        self.ob.pose.bones[name].location = self.rest[name].inverted() @ Vector(d)

    def to(self, name, p):
        self.shift(name, Vector(p) - self.head[name])

    def key(self, f):
        for b in self.ob.pose.bones:
            b.keyframe_insert('rotation_quaternion', frame=f)
            if b.name == 'cadera' or b.name.startswith('c_') or b.name == 'raiz':
                b.keyframe_insert('location', frame=f)

    def clear(self):
        for b in self.ob.pose.bones:
            b.location = (0, 0, 0)
            b.rotation_quaternion = (1, 0, 0, 0)
            b.scale = (1, 1, 1)
        for s, g in (('.L', 1), ('.R', -1)):
            self.shift('c_codo' + s, (g * 0.42, -0.10, -0.06))

    def clip(self, name, frames_, pose, step=2):
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        if not self.ob.animation_data:
            self.ob.animation_data_create()
        self.ob.animation_data.action = act
        for f in range(0, frames_ + 1, step):
            self.clear()
            pose(f / frames_)
            self.key(f)
        act.frame_range = (0, frames_)
        act.use_frame_range = True
        return act

    # mano relajada o cerrada
    def fist(self, s, k, thumb=None):
        sg = 1 if s == '.L' else -1
        self.turn('dedos' + s, ry=sg * k * 1.35)
        self.turn('yemas' + s, ry=sg * k * 1.45)
        self.turn('pulgar' + s, rz=sg * (thumb if thumb is not None else k) * 0.7, rx=0.25 * k)


def clips(r):
    S = (('.L', 1), ('.R', -1))
    sin, cos, pi = math.sin, math.cos, math.pi

    def hang(s, sg, swing=0.0, out=0.0, bend=0.0):
        """Brazo colgando: mano junto al muslo."""
        x = sg * (0.318 + out)
        y = 0.012 - 0.24 * swing
        z = 0.570 + 0.075 * abs(swing) + bend * 0.16 + (0.03 if swing > 0 else 0)
        r.to('c_mano' + s, (x, y - bend * 0.17, z))
        d = Vector((sg * 0.10, -0.34 * swing - bend * 0.8, -1)).normalized()
        q = Vector(AD if sg > 0 else (-AD.x, AD.y, AD.z)).rotation_difference(d)
        r.turn('c_mano' + s, q=q)

    def reposo(t):
        a = TAU * t
        br = sin(a * 2)
        w = sin(a)
        r.shift('cadera', (0.011 * w, 0.0, -0.008 - 0.004 * br))
        r.turn('cadera', ry=0.025 * w)
        r.turn('espalda', rx=0.03 + 0.012 * br, ry=-0.022 * w)
        r.turn('pecho', rx=-0.012 + 0.020 * br, ry=-0.018 * w)
        r.turn('cabeza', rx=-0.018 * br + 0.05 * smooth(0.55, 0.66, t) * (1 - smooth(0.78, 0.9, t)), rz=0.34 * smooth(0.12, 0.2, t) * (1 - smooth(0.36, 0.45, t)) - 0.38 * smooth(0.5, 0.58, t) * (1 - smooth(0.74, 0.83, t)))
        for s, g in S:
            r.to('c_pie' + s, (g * 0.122, 0.018 * g, 0.115))
            r.turn('c_pie' + s, rz=g * 0.20)
            hang(s, g, 0.05 * sin(a + g), 0.01 + 0.006 * br, 0.10)
            r.fist(s, 0.42 + 0.05 * br)

    def correr(t):
        """Trote con apoyo de un tercio del ciclo: es lo que pide la velocidad del juego con piernas cortas."""
        a = TAU * t
        r.shift('cadera', (0.012 * cos(a), -0.018, -0.030 + 0.026 * cos(2 * a + 0.5)))
        r.turn('cadera', rx=0.10, rz=0.17 * sin(a), ry=0.055 * cos(a))
        r.turn('espalda', rx=0.075, rz=-0.12 * sin(a))
        r.turn('pecho', rx=0.05 + 0.02 * cos(2 * a), rz=-0.20 * sin(a), ry=-0.035 * cos(a))
        r.turn('cabeza', rx=-0.15 - 0.022 * cos(2 * a), rz=0.13 * sin(a))
        for s, g in S:
            ph = (t + (0.25 if g > 0 else 0.75)) % 1      # 0 = despegue por detrás
            # en t = 0.25 (fase pi/2) el pie izquierdo está más adelantado
            ph = (t - 0.25 + (0 if g > 0 else 0.5)) % 1   # 0 = contacto delante
            st = 0.36
            if ph < st:
                u = ph / st
                y, z = lerp(-0.265, 0.285, u), 0.115 + 0.040 * smooth(0.62, 1, u)
                pitch = lerp(-0.34, 0, smooth(0, 0.22, u)) + 0.62 * smooth(0.6, 1, u)
                toe = -0.55 * smooth(0.6, 0.95, u)
            else:
                u = (ph - st) / (1 - st)
                y = lerp(0.285, -0.265, u * u * (3 - 2 * u)) + 0.06 * sin(pi * u) * (1 - u)
                z = 0.155 + 0.165 * sin(pi * min(1, u * 1.12)) ** 1.2 * (1 - 0.35 * u) - 0.040 * smooth(0.6, 1, u)
                pitch = lerp(0.62, 1.05, sin(pi * min(1, u * 1.7))) * (1 - smooth(0.35, 0.85, u)) - 0.34 * smooth(0.6, 1, u)
                toe = -0.55 * (1 - smooth(0, 0.2, u))
            r.to('c_pie' + s, (g * 0.098, y, z))
            r.turn('c_pie' + s, rx=pitch)
            r.turn('punta' + s, rx=toe)
            sw = -sin(a) * g
            hang(s, g, sw * 0.78, 0.012, 0.42 + 0.16 * sw)
            r.fist(s, 0.75)

    def trabajar(t):
        a = TAU * t
        tap = lambda p: max(0, sin(p)) ** 3
        r.shift('cadera', (0.008 * sin(a), -0.012, -0.016))
        r.turn('cadera', rx=0.05)
        r.turn('espalda', rx=0.12, rz=0.05 * sin(a))
        r.turn('pecho', rx=0.11 + 0.012 * sin(2 * a), rz=0.09 * sin(a))
        r.turn('cabeza', rx=0.13 - 0.20 * smooth(0.60, 0.67, t) * (1 - smooth(0.8, 0.88, t)), rz=0.24 * sin(a))
        for s, g in S:
            r.to('c_pie' + s, (g * 0.13, 0.03 * g, 0.115))
            r.turn('c_pie' + s, rz=g * 0.22)
            x = g * (0.135 + 0.05 * sin(a * (1 if g > 0 else 2) + g))
            r.to('c_mano' + s, (x, -0.375 - 0.025 * cos(a * 2 + g), 0.845 + 0.045 * tap(a * 4 + (0 if g > 0 else 2)) + 0.02 * sin(a + g)))
            d = Vector((-g * 0.16, -0.93, -0.30)).normalized()
            q = Vector(AD if g > 0 else (-AD.x, AD.y, AD.z)).rotation_difference(d)
            r.turn('c_mano' + s, q=q @ Quaternion(AD if g > 0 else Vector((-AD.x, 0, AD.z)), -g * 1.25))
            r.fist(s, 0.30 + 0.22 * tap(a * 4 + (0 if g > 0 else 2)))

    def panico(t):
        a = TAU * t
        r.shift('cadera', (0.016 * sin(a), 0, -0.014 + 0.016 * abs(sin(a))))
        r.turn('cadera', ry=0.05 * sin(a))
        r.turn('espalda', rx=-0.07, ry=-0.06 * sin(a))
        r.turn('pecho', rx=-0.10, ry=-0.08 * sin(a), rz=0.12 * sin(a))
        r.turn('cabeza', rx=-0.12 + 0.05 * sin(2 * a), rz=-0.34 * sin(a))
        for s, g in S:
            r.to('c_pie' + s, (g * 0.125, 0.0, 0.115 + 0.03 * max(0, g * sin(a))))
            r.to('c_mano' + s, (g * (0.335 + 0.055 * sin(2 * a + g)), -0.075 - 0.04 * cos(2 * a), 1.405 + 0.05 * sin(2 * a + (0 if g > 0 else 2.0))))
            d = Vector((g * (0.22 + 0.42 * sin(2 * a + g)), -0.12, 1)).normalized()
            r.turn('c_mano' + s, q=Vector(AD if g > 0 else (-AD.x, AD.y, AD.z)).rotation_difference(d))
            r.to('c_codo' + s, (g * 0.90, 0.22, 1.02))
            r.fist(s, 0.05)

    def flotar(t):
        a = TAU * t
        r.shift('cadera', (0, 0, 0.012 * sin(a)))
        r.turn('cadera', rx=0.18 + 0.05 * sin(a), ry=0.05 * cos(a))
        r.turn('espalda', rx=0.12 + 0.03 * sin(a))
        r.turn('pecho', rx=0.05 + 0.03 * cos(a))
        r.turn('cabeza', rx=-0.26, rz=0.2 * sin(a))
        for s, g in S:
            k = sin(a + (0 if g > 0 else 2.3))
            r.to('c_pie' + s, (g * (0.17 + 0.02 * k), 0.13 + 0.09 * k * g + (0.08 if g > 0 else -0.06), 0.205 + 0.045 * k))
            r.turn('c_pie' + s, rx=0.72 + 0.14 * k)
            r.to('c_mano' + s, (g * (0.50 + 0.03 * k), -0.16 - 0.06 * k, 0.99 + 0.085 * k))
            d = Vector((g * 0.85, -0.42, -0.2 + 0.32 * k)).normalized()
            r.turn('c_mano' + s, q=Vector(AD if g > 0 else (-AD.x, AD.y, AD.z)).rotation_difference(d))
            r.fist(s, 0.22 + 0.08 * k)

    def caida(t):
        f = slip(t)
        q = Euler((-f['pitch'] * -1, 0, 0)).to_quaternion()
        # cabeceo: negativo tumba de espaldas (+Y en Blender)
        r.shift('cadera', (0.0, 0.0, f['hip'] - 0.629))
        r.turn('cadera', rx=f['pitch'] * 0.86, ry=f['roll'])
        r.turn('espalda', rx=f['pitch'] * 0.07 + 0.22 * f['tuck'])
        r.turn('pecho', rx=f['pitch'] * 0.07 + 0.18 * f['tuck'] + 0.10 * f['impact'])
        r.turn('cabeza', rx=0.46 * f['flat'] * (1 - f['tuck']) - 0.25 * f['impact'] - 0.30 * f['tuck'])
        for s, g in S:
            th = f['flat'] * 1.55 + f['kick'] * (0.73 if g > 0 else 0.17) + f['tuck'] * 0.368
            sh = th - 0.096 - f['kick'] * (0.217 if g > 0 else 0.86) - f['tuck'] * (1.224 if g > 0 else 1.824)
            ky, kz = -0.252 * sin(th), f['hip'] - 0.252 * cos(th)
            ay, az = ky - 0.25 * sin(sh), max(0.115, kz - 0.25 * cos(sh))
            k = smooth(0, 0.06, t) * (1 - smooth(0.9, 1, t))
            rest = Vector((g * 0.115, 0.0, 0.115))
            p = Vector((g * (0.108 + 0.10 * f['flat']), ay, az))
            r.to('c_pie' + s, rest.lerp(p, k))
            r.turn('c_pie' + s, rx=-max(0, sh) * k * 0.95, rz=g * 0.25 * f['flat'])
            r.to('c_rodilla' + s, (g * (0.108 + 0.12 * f['flat']), -0.6 + 0.35 * f['flat'], 0.4 + 0.75 * f['flat']))
            sy, sz = 0.4 * -sin(f['pitch']) , f['hip'] + 0.4 * cos(f['pitch'])
            ez = max(0.107, sz - 0.237 + 0.33 * f['flail'] - 0.101 * f['tuck'])
            ex = g * (0.282 + 0.16 * f['flat'])
            hx = ex + g * (0.165 * f['flat'] - 0.09 * f['tuck'] + 0.03)
            hz = max(0.085, ez - 0.154 + (0.38 + g * 0.08) * f['flail'])
            hy = sy - 0.24 * (1 - f['flat']) - 0.10 + 0.30 * f['tuck'] - 0.12 * f['flail']
            r.to('c_mano' + s, (hx, hy, hz))
            d = Vector((g * (0.35 + 0.6 * f['flat']), -0.25 + 0.2 * f['tuck'], -0.8 + 1.5 * f['flail'])).normalized()
            r.turn('c_mano' + s, q=Vector(AD if g > 0 else (-AD.x, AD.y, AD.z)).rotation_difference(d))
            r.fist(s, 0.10 + 0.25 * f['tuck'])

    def dormir(t):
        """De pie en reposo total. El juego tumba la raíz sobre la cama."""
        a = TAU * t
        r.turn('espalda', rx=-0.02 + 0.012 * sin(a))
        r.turn('pecho', rx=0.022 * sin(a))
        r.turn('cabeza', rx=0.10, rz=0.30)
        for s, g in S:
            r.to('c_pie' + s, (g * 0.12, 0.0, 0.115))
            r.turn('c_pie' + s, rx=0.45, rz=g * 0.35)
            r.to('c_mano' + s, (g * 0.315, -0.03, 0.62 + 0.004 * sin(a)))
            r.turn('c_mano' + s, q=Vector(AD if g > 0 else (-AD.x, AD.y, AD.z)).rotation_difference(Vector((g * 0.1, -0.12, -1)).normalized()))
            r.fist(s, 0.35)

    def derrota(t):
        """Cuerpo desmadejado. El juego lo gira de costado con el balanceo de la pose."""
        r.turn('cadera', rx=0.12)
        r.turn('espalda', rx=0.16, rz=0.12)
        r.turn('pecho', rx=0.14, rz=0.14)
        r.turn('cabeza', rx=0.28, ry=0.32)
        for s, g in S:
            r.to('c_pie' + s, (g * 0.10, 0.10 if g > 0 else -0.13, 0.17 if g > 0 else 0.24))
            r.turn('c_pie' + s, rx=0.55)
            r.to('c_mano' + s, (g * (0.36 if g > 0 else 0.27), -0.20 if g > 0 else -0.27, 0.80 if g > 0 else 0.72))
            r.turn('c_mano' + s, q=Vector(AD if g > 0 else (-AD.x, AD.y, AD.z)).rotation_difference(Vector((g * 0.3, -0.7, -0.6)).normalized()))
            r.fist(s, 0.25)

    def agarrar(t):
        """Puños cerrados. El juego solo usa los dedos de este clip."""
        for s, g in S:
            r.turn('dedos' + s, ry=g * 1.45)
            r.turn('yemas' + s, ry=g * 1.75)
            r.turn('pulgar' + s, rz=-g * 0.2, rx=-0.55, ry=g * 0.9)

    r.clip('agarrar', 4, agarrar, 4)
    r.clip('reposo', 120, reposo, 3)
    r.clip('correr', 24, correr, 1)
    r.clip('trabajar', 72, trabajar, 2)
    r.clip('panico', 24, panico, 1)
    r.clip('flotar', 120, flotar, 4)
    r.clip('caida', 60, caida, 1)
    r.clip('dormir', 90, dormir, 5)
    r.clip('derrota', 10, derrota, 5)


# ---------------------------------------------------------------- montaje

def build():
    sc = reset()
    coll = collection('Traje')
    arm_ob = armature('Esqueleto', bones(), coll)
    rig = Rig(arm_ob)
    made = []

    def put(name, fn, extra=None, **kw):
        m = Model(name)
        fn(m)
        for glass in (False, True):
            ob = m.build(coll, glass=glass, **kw)
            if ob:
                ob.name = ob.data.name = name + ('_vidrio' if glass else '')
                bind(ob, arm_ob)
                made.append(ob)
        return m
    base = put('cuerpo', body)
    shell = [p[0] for p in base.parts]
    put('mochila', backpack, extra=shell)
    put('dorsal', hero, extra=shell)
    put('pantalla', crew_chest)
    put('casco_mop', lambda m: helmet(m, True))
    put('casco', lambda m: helmet(m, False))
    put('cresta', crest)
    put('cara', head)
    for n in ('corto', 'largo', 'mono', 'tupe'):
        put('pelo_' + n, hair(n))
    put('bigote', moustache)
    put('barba', beard)
    put('gafas', glasses)
    put('cara_alien', alien_head)
    put('cabeza_robot', robot_head)
    for n, fn in hats().items():
        put('gorro_' + n, fn)
    clips(rig)
    return coll, arm_ob, made


def show(names, made):
    for o in made:
        on = any(o.name == n or o.name == n + '_vidrio' for n in names)
        o.hide_render = not on
        o.hide_viewport = not on


HERO = ['cuerpo', 'mochila', 'dorsal', 'casco_mop', 'cresta']


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    coll, arm_ob, made = build()
    if 'export' in args:
        for o in made:
            o.hide_viewport = o.hide_render = False
        rig_action = arm_ob.animation_data.action
        arm_ob.animation_data.action = None
        for pb in arm_ob.pose.bones:
            pb.location = (0, 0, 0)
            pb.rotation_quaternion = (1, 0, 0, 0)
        export([arm_ob] + made, 'traje', anim=True)
        arm_ob.animation_data.action = bpy.data.actions['reposo']
        show(HERO, made)
        save_blend('traje')
    if 'ver' in args:
        show(HERO, made)
        arm_ob.animation_data.action = bpy.data.actions['reposo']
        studio((-1.5, -2.9, 1.55), (0, 0, 0.80), '/home/claude/work/r_traje.png', (760, 900), 20, 60, frame=0)
