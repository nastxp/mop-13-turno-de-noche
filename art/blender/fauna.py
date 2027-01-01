"""Fauna del turno de noche: rata de chatarra, Rasgador, insecto, Glorp, babosa, Reina del Moho y robots aspiradores."""
import math
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, __file__.rsplit('/', 1)[0])
from bestia import Beast
from kit import *  # noqa: F403

sin, cos, pi = math.sin, math.cos, math.pi
LR = (('.L', 1), ('.R', -1))


def mir(p, s):
    return Vector((p[0] * s, p[1], p[2]))


def teeth(m, n, fn, r, bone, mat='hueso'):
    for i in range(n):
        a, b, q = fn(i, i / max(1, n - 1))
        m.add(spike(a, b, r * q, 7, n=4), mat, bone)


def under(z0, z1, k=0.62):
    """Vientre más claro y lomo más oscuro."""
    return lambda p: lerp(1.28, k, smooth(z0, z1, p.z))


# ---------------------------------------------------------------- rata de chatarra

def rata(coll):
    B = Beast('rata', coll)
    B.bone('raiz', (0, 0, 0), (0, 0, 0.08))
    B.bone('cadera', (0, 0.20, 0.30), (0, 0.02, 0.34), 'raiz')
    B.bone('pecho', (0, 0.02, 0.34), (0, -0.20, 0.32), 'cadera')
    B.bone('cabeza', (0, -0.22, 0.34), (0, -0.44, 0.30), 'pecho')
    B.bone('morro', (0, -0.44, 0.30), (0, -0.60, 0.26), 'cabeza')
    B.bone('mandibula', (0, -0.36, 0.265), (0, -0.55, 0.215), 'cabeza')
    tail = curve([(0, 0.36, 0.26), (0.03, 0.52, 0.17), (-0.04, 0.72, 0.09), (0.05, 0.94, 0.05), (0.0, 1.16, 0.06)], 5)
    for i in range(5):
        B.bone(f'cola{i}', tail[i], tail[i + 1], f'cola{i - 1}' if i else 'cadera')
    L = {}
    for s, g in LR:
        L['pd' + s] = [mir(p, g) for p in ((0.115, -0.13, 0.26), (0.165, -0.05, 0.14), (0.155, -0.165, 0.035))]
        L['pt' + s] = [mir(p, g) for p in ((0.125, 0.20, 0.25), (0.190, 0.09, 0.15), (0.180, 0.23, 0.035))]
        B.limb('pd' + s, *L['pd' + s], 'pecho')
        B.limb('pt' + s, *L['pt' + s], 'cadera')
        B.bone('oreja' + s, mir((0.085, -0.285, 0.41), g), mir((0.14, -0.29, 0.55), g), 'cabeza')
    B.rig()

    def body(m):
        lumps = [ball(0.175, 0.20, 0.175).move((0, 0.20, 0.30)), ball(0.165, 0.18, 0.165).move((0, 0.04, 0.345)), ball(0.145, 0.16, 0.145).move((0, -0.13, 0.325)),
                 ball(0.115, 0.13, 0.115).move((0, -0.25, 0.345)), ball(0.108, 0.13, 0.100).move((0, -0.335, 0.340)), ball(0.070, 0.13, 0.060).move((0, -0.45, 0.305)),
                 ball(0.042, 0.07, 0.038).move((0, -0.555, 0.285))]
        for s, g in LR:
            a, b, c = L['pt' + s]
            lumps += [ball(0.095, 0.125, 0.115).move(a + Vector((-0.01 * g, -0.03, 0))), tube([a, b], [0.075, 0.042], 12), tube([b, c], [0.040, 0.026], 12)]
            a, b, c = L['pd' + s]
            lumps += [ball(0.070, 0.080, 0.090).move(a), tube([a, b], [0.056, 0.036], 12), tube([b, c], [0.034, 0.023], 12)]
            lumps.append(ball(0.048, 0.055, 0.042).move((g * 0.062, -0.375, 0.330)))
        g = fuse(lumps, 0.014, 5, 7600)
        bumpy(g, lambda p, n: 0.010 * fbm((p.x * 2, p.y * 0.7, p.z * 1.3), 26, 3) + 0.006 * fbm(p, 9, 2))
        w = B.weights([n for n in B.b if not n.startswith(('oreja', 'mandibula', 'c_', 'p_', 'raiz'))], 0.045)
        m.add(g, 'pelaje', w, 1.0, lambda p: lerp(1.25, 0.62, smooth(0.20, 0.44, p.z)) * (1 - 0.35 * smooth(-0.50, -0.58, p.y)))
        # mechones del lomo y la nuca
        rng = random.Random(4)
        for i in range(74):
            u = i / 73
            y = lerp(-0.26, 0.36, u) + rng.uniform(-0.015, 0.015)
            top = 0.445 + 0.055 * sin(pi * min(1, u * 1.3)) - 0.10 * max(0, u - 0.7) / 0.3
            a = rng.uniform(-1.15, 1.15)
            o = Vector((0.155 * sin(a) * (0.75 + 0.4 * sin(pi * u)), y, top - 0.155 * (1 - cos(a))))
            d = Vector((0.45 * sin(a), 0.85, 0.42 * cos(a))).normalized()
            m.add(spike(o - d * 0.03, o + d * rng.uniform(0.07, 0.125), 0.020, 5, (0, 0, 0.010), 4), 'pelaje2' if i % 3 else 'pelaje', w, rng.uniform(0.7, 1.15))
        # Cresta asimétrica de púas y dos caninos exteriores de raíz oscura.
        for i in range(7):
            y = -0.242 + 0.058 * i
            h = 0.438 + 0.053 * sin(i * 0.38)
            x = -0.053 + 0.018 * sin(i * 2.05)
            m.add(spike((x, y, h - 0.045), (x - 0.047, y + 0.099, h + 0.16 - i * 0.013), 0.028, 6, (-0.008, 0, 0.035), 5), 'hueso', w, 0.62)
        for _, g in LR:
            m.add(spike((g * 0.042, -0.475, 0.285), (g * 0.067, -0.555, 0.156), 0.019, 7, (g * 0.015, -0.025, 0.009), 6), 'hueso', 'morro')
            for j in range(3):
                x = g * (0.124 + j * 0.008)
                m.add(tube([(x * 0.72, -0.224 + j * 0.06, 0.442), (x, -0.195 + j * 0.06, 0.391), (x, -0.209 + j * 0.06, 0.350)], [0.005, 0.013, 0.003], 5), 'tendon', 'pecho')
        # cola anillada
        pts = curve(tail, 40)
        m.add(tube(pts, lambda t: (0.036 * (1 - t) ** 0.8 + 0.005) * (1 + 0.10 * cos(t * 40 * pi)), 8), 'rosado', B.weights([f'cola{i}' for i in range(5)] + ['cadera'], 0.05), 1, lambda p: lerp(0.8, 1.15, smooth(0.4, 1.1, p.y)))
        # hocico, dientes, bigotes
        m.add(ball(0.030, 0.022, 0.022, 12, 8).move((0, -0.615, 0.292)), 'garganta', 'morro', 1.6)
        m.add(ball(0.044, 0.085, 0.026, 14, 8).move((0, -0.475, 0.258)), 'garganta', 'morro')
        jaw = fuse([ball(0.050, 0.10, 0.026).move((0, -0.455, 0.232)), ball(0.030, 0.05, 0.020).move((0, -0.54, 0.228))], 0.010, 2, 500)
        m.add(jaw, 'pelaje', 'mandibula', 0.85)
        m.add(ball(0.026, 0.07, 0.010, 10, 6).move((0, -0.485, 0.250)), 'encia', 'mandibula')
        for s, g in LR:
            m.add(tube(curve([(g * 0.013, -0.578, 0.272), (g * 0.014, -0.600, 0.235), (g * 0.010, -0.592, 0.190)], 6), [0.0135, 0.0135, 0.013, 0.012, 0.011, 0.009, 0.003], 7, flat=0.7), 'hueso', 'morro', 0.9, lambda p: (1, 0.92, 0.6))
            m.add(tube(curve([(g * 0.010, -0.565, 0.236), (g * 0.010, -0.582, 0.262), (g * 0.009, -0.574, 0.284)], 5), [0.010, 0.010, 0.010, 0.008, 0.006, 0.002], 6, flat=0.7), 'hueso', 'mandibula', 0.9)
            for k in range(3):
                m.add(tube(curve([(g * 0.030, -0.560, 0.284 - 0.008 * k), (g * 0.11, -0.575 + 0.03 * k, 0.290 - 0.02 * k), (g * 0.20, -0.53 + 0.05 * k, 0.262 - 0.03 * k)], 6), lambda t: 0.0032 * (1 - 0.8 * t), 4), 'hueso', 'morro', 0.5)
            # ojo, ceño y oreja rasgada
            e = Vector((g * 0.070, -0.408, 0.358))
            m.add(ball(0.030, 0.026, 0.026, 12, 8).move(e), 'garganta', 'cabeza')
            m.add(ball(0.0205, 0.019, 0.019, 12, 8).move(e + Vector((g * 0.008, -0.011, 0.002))), 'brillo', 'cabeza')
            m.add(ball(0.006, 0.006, 0.010, 8, 6).move(e + Vector((g * 0.015, -0.028, 0.003))), 'pupila', 'cabeza')
            m.add(spike(e + Vector((-g * 0.02, -0.035, 0.028)), e + Vector((g * 0.045, 0.05, 0.040)), 0.018, 6, (0, 0, 0.012), 4), 'pelaje2', 'cabeza')

            q = rot(-0.30, g * 0.42, -g * 0.55)
            c = mir((0.112, -0.292, 0.470), g)
            shell_ = ball(0.072, 0.020, 0.088, 18, 12).warp(lambda p: (p.x * (1 - 0.35 * smooth(0, -0.08, p.z)), p.y + 3.0 * p.x * p.x, p.z if not (g > 0 and p.x > 0.022 and p.z > 0.045) else p.z - 0.030))
            m.add(shell_.move(c, q), 'pelaje2', 'oreja' + s, 1.1)
            m.add(ball(0.056, 0.012, 0.070, 16, 10).warp(lambda p: (p.x * (1 - 0.35 * smooth(0, -0.08, p.z)), p.y + 3.0 * p.x * p.x - 0.013, p.z)).move(c, q), 'rosado', 'oreja' + s, 0.9)
            # garras y dedos
            for n in ('pd', 'pt'):
                c = L[n + s][2]
                bn = n + s + '_2'
                m.add(ball(0.036, 0.052, 0.020, 12, 8).move(c + Vector((0, -0.030, -0.014))), 'rosado', bn)
                for k in range(4):
                    dx = (k - 1.5) * 0.020
                    a = c + Vector((dx, -0.060, -0.016))
                    m.add(tube([a, a + Vector((dx * 0.4, -0.026, 0.006)), a + Vector((dx * 0.6, -0.046, -0.010))], [0.0105, 0.0095, 0.008], 6), 'rosado', bn)
                    m.add(spike(a + Vector((dx * 0.6, -0.043, -0.008)), a + Vector((dx * 0.75, -0.076, -0.018)), 0.0065, 5, (0, 0, 0.006), 3), 'hueso', bn, 0.6)
        # chatarra soldada al lomo
        pl = box(0.150, 0.190, 0.014, 0.005, 2, 0.05).warp(lambda p: (p.x, p.y, p.z - 3.2 * p.x * p.x - 0.8 * p.y * p.y))
        m.add(pl.move((0.045, 0.115, 0.522), rot(0.05, 0.28, 0.2)), 'acero', {'cadera': 0.8, 'pecho': 0.2})
        for x, y in ((-0.055, -0.075), (0.055, -0.075), (-0.055, 0.075), (0.055, 0.075)):
            m.add(cyl(0.010, 0.012, seg=8).move((x, y, 0.003)).move((0.045, 0.115, 0.518), rot(0.05, 0.28, 0.2)), 'cobre', {'cadera': 0.8, 'pecho': 0.2})
        m.add(tube(curve([(0.10, 0.03, 0.50), (0.165, -0.06, 0.44), (0.120, -0.19, 0.43), (0.05, -0.245, 0.452)], 10), 0.0085, 6), 'rojo', w)
        m.add(cyl(0.017, 0.012, seg=12).move((0.072, 0.075, 0.532), rot(0.05, 0.28, 0.2)), 'brillo', {'cadera': 0.8, 'pecho': 0.2})
    B.put('rata', body, reach=0.25)

    def tail_wag(a, k):
        for i in range(5):
            B.turn(f'cola{i}', rz=k * sin(a - i * 0.9) * (0.10 + 0.05 * i), rx=0.03 * sin(a * 2 - i))

    def idle(t):
        a = TAU * t
        sn = sin(a * 9) * (0.4 + 0.6 * smooth(0.2, 0.9, sin(a * 1)))
        B.shift('cadera', 0, 0, 0.006 * sin(a * 2))
        B.turn('pecho', rx=-0.02 * sin(a * 2))
        B.turn('cabeza', rx=0.05 * sin(a) + 0.03 * sn, rz=0.30 * sin(a))
        B.turn('morro', rx=0.10 * sn)
        for s, g in LR:
            B.turn('oreja' + s, ry=g * 0.2 * max(0, sin(a * 3 + g)) ** 4)
        tail_wag(a, 1.0)

    def walk(t):
        a = TAU * t
        B.shift('cadera', 0, 0, 0.016 * sin(2 * a))
        B.turn('cadera', rx=0.10 * sin(a * 2 + 0.6), rz=0.10 * sin(a))
        B.turn('pecho', rx=-0.13 * sin(a * 2 + 0.6), rz=-0.12 * sin(a))
        B.turn('cabeza', rx=0.06 * sin(a * 2), rz=0.03 * sin(a))
        for n, ph in (('pd.L', 0), ('pt.R', 0.10), ('pd.R', 0.5), ('pt.L', 0.60)):
            u = (t + ph) % 1
            if u < 0.5:
                y, z = lerp(-0.105, 0.105, u * 2), 0
            else:
                k = (u - 0.5) * 2
                y, z = lerp(0.105, -0.105, smooth(0, 1, k)), 0.075 * sin(pi * k)
            B.shift('c_' + n, 0, y, z)
        tail_wag(a, 1.6)

    def stalk(t):
        a = TAU * t
        B.shift('cadera', 0, 0.055, -0.055 + 0.003 * sin(a * 6))
        B.turn('cadera', rx=0.16)
        B.turn('pecho', rx=0.12)
        B.turn('cabeza', rx=-0.30 + 0.02 * sin(a * 6))
        B.turn('mandibula', rx=0.28)
        for s, g in LR:
            B.turn('oreja' + s, rx=-0.9)
        tail_wag(a * 2, 0.8)

    def leap(t):
        B.shift('cadera', 0, -0.05, 0.02)
        B.turn('cadera', rx=-0.16)
        B.turn('pecho', rx=-0.12)
        B.turn('cabeza', rx=-0.05)
        B.turn('mandibula', rx=0.75)
        for s, g in LR:
            B.shift('c_pd' + s, g * 0.03, -0.20, 0.15)
            B.shift('c_pt' + s, g * 0.02, 0.17, 0.06)
            B.turn('oreja' + s, rx=-1.0)
        for i in range(5):
            B.turn(f'cola{i}', rx=0.12)

    def bite(t):
        B.shift('cadera', 0, -0.06, 0)
        B.turn('cabeza', rx=0.22, rz=0.18)
        B.turn('mandibula', rx=0.62)

    def threat(t):
        a = TAU * t
        B.shift('cadera', 0, 0, 0.045)
        B.turn('cadera', rx=0.18)
        B.turn('pecho', rx=0.10)
        B.turn('cabeza', rx=-0.26, rz=0.10 * sin(a))
        B.turn('mandibula', rx=0.42 + 0.16 * sin(a * 3))
        for s, g in LR:
            B.turn('oreja' + s, rx=-0.7)
        tail_wag(a, 2.2)

    def dead(t):
        B.shift('cadera', 0, 0, -0.16)
        B.turn('cadera', ry=0.25)
        B.turn('pecho', ry=0.20, rx=0.08)
        B.turn('cabeza', rx=0.42, ry=0.45)
        B.turn('mandibula', rx=0.55)
        for s, g in LR:
            B.shift('c_pd' + s, g * 0.09, -0.07, 0)
            B.shift('c_pt' + s, g * 0.09, 0.08, 0)
            B.turn('oreja' + s, rx=-0.5, ry=g * 0.7)
    finish(B, idle, walk, stalk, leap, bite, threat, dead)
    return B


def finish(B, idle, walk, stalk, leap, bite, threat, dead, n=24):
    B.clip('reposo', 90, idle, 2)
    B.clip('andar', n, walk, 1)
    B.clip('acecho', 30, stalk, 2)
    B.clip('salto', 4, leap, 4)
    B.clip('mordisco', 4, bite, 4)
    B.clip('amenaza', 45, threat, 2)
    B.clip('muerte', 4, dead, 4)


# ---------------------------------------------------------------- Rasgador e insecto

def rasgador(coll):
    B = Beast('invasor', coll)
    B.bone('raiz', (0, 0, 0), (0, 0, 0.08))
    B.bone('torax', (0, 0.10, 0.50), (0, -0.10, 0.62), 'raiz')
    B.bone('abdomen', (0, 0.10, 0.50), (0, 0.42, 0.46), 'torax')
    B.bone('aguijon', (0, 0.42, 0.46), (0, 0.72, 0.60), 'abdomen')
    B.bone('cuello', (0, -0.08, 0.64), (0, -0.16, 0.88), 'torax')
    B.bone('cabeza', (0, -0.16, 0.90), (0, -0.44, 0.88), 'cuello')
    B.bone('mandibula', (0, -0.24, 0.82), (0, -0.46, 0.74), 'cabeza')
    legs, arms = {}, {}
    for s, g in LR:
        for i, (y0, y1, y2, x2) in enumerate(((-0.10, -0.26, -0.44, 0.56), (0.05, 0.05, 0.05, 0.66), (0.18, 0.36, 0.52, 0.58))):
            n = f'pata{i}{s}'
            legs[n] = [mir(p, g) for p in ((0.12, y0, 0.50), (0.36, y1, 0.72 - 0.03 * i), (x2, y2, 0.02))]
            B.limb(n, *legs[n], 'torax')
        n = 'garra' + s
        arms[n] = [mir(p, g) for p in ((0.17, -0.10, 0.74), (0.46, -0.04, 0.98), (0.44, -0.42, 0.72))]
        B.limb(n, *arms[n], 'cuello')
        B.bone('hoz' + s, mir((0.44, -0.42, 0.72), g), mir((0.30, -0.62, 0.28), g), n + '_2')
        B.bone('quelicero' + s, mir((0.10, -0.40, 0.80), g), mir((0.07, -0.56, 0.62), g), 'cabeza')
        B.bone('valva' + s, mir((0.115, -0.02, 0.63), g), mir((0.195, -0.02, 0.96), g), 'torax')
    B.rig()

    def body(m):
        Wt = B.weights(['torax', 'abdomen', 'cuello', 'aguijon'], 0.09)
        core = fuse([ball(0.155, 0.21, 0.135).move((0, 0.02, 0.53)), ball(0.17, 0.24, 0.14).move((0, 0.30, 0.47)), ball(0.09, 0.14, 0.08).move((0, 0.52, 0.48)),
                     ball(0.12, 0.13, 0.15).move((0, -0.09, 0.68)), ball(0.095, 0.10, 0.13).move((0, -0.15, 0.80))], 0.020, 4, 2600)
        bumpy(core, lambda p, n: 0.008 * sin(p.y * 70) + 0.008 * fbm(p, 13, 2))
        m.add(core, 'tendon', Wt, 0.75)
        # placas solapadas del abdomen y el tórax
        for i in range(6):
            u = i / 5
            y, z = lerp(-0.02, 0.56, u), lerp(0.60, 0.50, u) - 0.05 * sin(pi * u) * -1
            w, d = lerp(0.22, 0.10, u ** 1.4), 0.135
            pl = ball(w, d, 0.13 - 0.03 * u, 22, 12).warp(lambda p: (p.x * (1 - 0.6 * max(0, p.y)), p.y, max(p.z, -0.045) + 0.10 * abs(p.y) * (p.y > 0)))
            bumpy(pl, lambda p, n: 0.006 * cos(p.x * 60) + 0.004 * fbm(p, 20, 2))
            m.add(pl.move((0, y, z), rot(-0.22, 0, 0)), 'quitina', Wt, 1, lambda p, y=y: lerp(1.25, 0.65, smooth(y - 0.10, y + 0.13, p.y)))
            if i < 5:
                for g in (1, -1):
                    m.add(spike((g * w * 0.45, y + 0.02, z + 0.10), (g * w * 0.95, y + 0.17, z + 0.26 - 0.06 * u), 0.026, 7, (g * 0.02, 0, 0.03)), 'quitina2', Wt)
        # Costillas de quitina y hendiduras sensoriales bajo las placas del dorso.
        for g in (1, -1):
            for i in range(4):
                x, y = g * (0.21 - 0.016 * i), 0.05 + i * 0.106
                m.add(tube(curve([(x * 0.69, y - 0.053, 0.67), (x * 1.15, y, 0.59), (x, y + 0.043, 0.47), (x * 0.55, y, 0.39)], 8), [0.012, 0.015, 0.021, 0.025, 0.023, 0.020, 0.015, 0.010, 0.003], 6), 'quitina2', Wt)
                m.add(tube([(x * 0.68, y - 0.022, 0.681), (x, y + 0.018, 0.635), (x * 1.05, y + 0.041, 0.585)], [0.002, 0.009, 0.003], 5), 'brillo', Wt)
        # aguijón
        pts = curve([(0, 0.54, 0.48), (0, 0.66, 0.52), (0, 0.74, 0.62), (0, 0.73, 0.75)], 12)
        m.add(tube(pts, lambda t: 0.055 * (1 - t) ** 0.7 * (1 + 0.08 * cos(t * 12 * pi)) + 0.002, 10), 'quitina2', 'aguijon')
        # cabeza: escudo alargado, ojos en racimo y fauces
        head = fuse([ball(0.135, 0.17, 0.105).move((0, -0.26, 0.915)), ball(0.10, 0.12, 0.07).move((0, -0.40, 0.875)), ball(0.10, 0.16, 0.09).move((0, -0.12, 0.965))], 0.016, 4, 2000)
        bumpy(head, lambda p, n: 0.007 * fbm(p, 16, 3) + 0.004 * cos(p.x * 90) * (n.z > 0.3))
        m.add(head, 'quitina', 'cabeza', 1, lambda p: lerp(1.3, 0.6, smooth(-0.46, -0.10, p.y)))
        for g in (1, -1):
            bn = 'cabeza'
            m.add(tube(curve([(g * 0.06, -0.20, 1.00), (g * 0.13, -0.02, 1.10), (g * 0.17, 0.18, 1.14), (g * 0.15, 0.36, 1.10)], 14), lambda t: 0.052 * (1 - t) ** 0.65 + 0.002, 9, flat=0.6), 'quitina', bn, 0.9)
            m.add(tube(curve([(g * 0.115, -0.24, 0.94), (g * 0.22, -0.10, 0.99), (g * 0.29, 0.08, 0.97)], 10), lambda t: 0.036 * (1 - t) ** 0.7 + 0.002, 8, flat=0.6), 'quitina2', bn)
            m.add(tube(curve([(g * 0.030, -0.480, 0.925), (g * 0.085, -0.400, 0.965), (g * 0.125, -0.28, 0.985)], 8), lambda t: 0.024 * (1 - 0.4 * t), 8), 'quitina2', bn)
            for k, (x, y, z, r) in enumerate(((0.062, -0.462, 0.905, 0.024), (0.094, -0.415, 0.925, 0.019), (0.114, -0.360, 0.935, 0.015), (0.088, -0.440, 0.876, 0.012))):
                m.add(ball(r * 1.35, r * 1.2, r * 1.2, 10, 7).move((g * x, y + 0.006, z)), 'garganta', bn)
                m.add(ball(r, r, r * 0.8, 10, 7).move((g * (x + 0.003), y - 0.006, z)), 'brillo', bn)
        m.add(ball(0.082, 0.115, 0.055, 16, 10).move((0, -0.385, 0.825)), 'garganta', bn)
        teeth(m, 11, lambda i, u: ((0.086 * sin((u - 0.5) * 2.6), -0.395 - 0.085 * cos((u - 0.5) * 2.6), 0.842), (0.080 * sin((u - 0.5) * 2.6), -0.405 - 0.085 * cos((u - 0.5) * 2.6), 0.752 + 0.020 * (i % 2)), 1 - 0.3 * abs(u - 0.5)), 0.0135, bn)
        jaw = fuse([ball(0.080, 0.125, 0.032).move((0, -0.375, 0.752)), ball(0.05, 0.07, 0.03).move((0, -0.26, 0.79))], 0.012, 3, 700)
        m.add(jaw, 'quitina', 'mandibula', 0.8)
        m.add(ball(0.062, 0.095, 0.016, 14, 7).move((0, -0.385, 0.778)), 'encia', 'mandibula')
        teeth(m, 9, lambda i, u: ((0.070 * sin((u - 0.5) * 2.6), -0.395 - 0.078 * cos((u - 0.5) * 2.6), 0.772), (0.068 * sin((u - 0.5) * 2.6), -0.410 - 0.078 * cos((u - 0.5) * 2.6), 0.842 - 0.018 * (i % 2)), 1 - 0.3 * abs(u - 0.5)), 0.0115, 'mandibula')
        for s, g in LR:
            m.add(tube(curve([(g * 0.105, -0.375, 0.820), (g * 0.155, -0.46, 0.760), (g * 0.115, -0.555, 0.660), (g * 0.045, -0.580, 0.600)], 12), lambda t: 0.036 * (1 - t) ** 0.6 + 0.002, 9), 'hueso', 'quelicero' + s, 1, lambda p: lerp(1.0, 0.45, smooth(0.70, 0.82, p.z)))
            # Mandíbulas externas dentadas: se abren al localizar una vibración.
            for j in range(4):
                a = (g * (0.121 - 0.015 * j), -0.501 - j * 0.020, 0.709 - j * 0.029)
                b = (g * (0.078 - 0.014 * j), a[1] - 0.011, a[2] + 0.048)
                m.add(spike(a, b, 0.011, 5, (0, -0.012, 0), 4), 'hueso', 'quelicero' + s)
            m.add(spike((g * 0.109, -0.276, 0.898), (g * 0.327, -0.127, 0.763), 0.034, 7, (g * 0.061, 0, 0.028)), 'quitina2', 'cabeza')
            # patas: tendón, fémur blindado y tibia de cuchilla
            for i in range(3):
                n = f'pata{i}{s}'
                a, b, c = legs[n]
                m.add(tube([a, lerp(a, b, 0.55), b], [0.052, 0.036, 0.030], 9), 'tendon', n + '_1')
                d = (b - a).normalized()
                m.add(tube([lerp(a, b, 0.20), lerp(a, b, 0.50), lerp(a, b, 0.88), b + d * 0.07], [0.022, 0.062, 0.050, 0.004], 9, flat=0.72), 'quitina', n + '_1')
                q = curve([b + (b - a) * 0.02 + Vector((0, 0, 0.03)), lerp(b, c, 0.33) + Vector((g * 0.055, 0, 0.0)), lerp(b, c, 0.72) + Vector((g * 0.030, 0, 0)), c], 12)
                m.add(tube(q, lambda t: 0.050 * (1 - t) ** 0.62 + 0.006 * (1 - t) + 0.002, 9, flat=0.62), 'quitina', n + '_2', 1, lambda p: lerp(0.55, 1.15, smooth(0.0, 0.55, p.z)))
                m.add(spike(lerp(b, c, 0.12) + Vector((g * 0.03, 0, 0)), b + Vector((g * 0.10, 0.02, 0.12)), 0.024, 7), 'quitina2', n + '_1')
                for k in (0.40, 0.55, 0.68):
                    p = lerp(b, c, k) + Vector((g * 0.045, 0, 0))
                    m.add(spike(p, p + Vector((g * 0.050, 0, 0.035)), 0.010, 5, n=3), 'quitina2', n + '_2')
            # guadañas
            n = 'garra' + s
            a, b, c = arms[n]
            m.add(ball(0.085, 0.10, 0.085, 16, 10).move(a, rot(0.4, 0, 0)), 'quitina', n + '_1')
            m.add(tube([a, lerp(a, b, 0.5), b], [0.056, 0.040, 0.034], 10), 'tendon', n + '_1')
            m.add(tube([lerp(a, b, 0.15), lerp(a, b, 0.5), lerp(a, b, 0.9), lerp(a, b, 1.22)], [0.030, 0.070, 0.054, 0.003], 10, flat=0.7), 'quitina', n + '_1')
            m.add(tube([b, lerp(b, c, 0.35), lerp(b, c, 0.8), c], [0.040, 0.062, 0.050, 0.036], 10, flat=0.72), 'quitina', n + '_2')
            for k in (0.25, 0.5, 0.75):
                p = lerp(b, c, k) + Vector((0, 0, 0.035))
                m.add(spike(p, p + Vector((g * 0.03, 0.055, 0.085)), 0.017, 6, n=4), 'quitina2', n + '_2')
            q = curve([c + Vector((0, 0.03, 0.03)), c + Vector((g * 0.05, -0.13, -0.05)), c + Vector((g * 0.02, -0.22, -0.23)), mir((0.27, -0.60, 0.24), g)], 16)
            m.add(tube(q, lambda t: 0.052 * (1 - t) ** 0.55 + 0.002, 10, flat=0.34), 'hueso', 'hoz' + s, 1, lambda p: lerp(1.05, 0.42, smooth(0.46, 0.74, p.z)))
    B.put('invasor', body, reach=0.3)

    def shell(m):
        # Los dos escudos descansan en el tórax. La garganta queda expuesta al abrirse.
        for s, g in LR:
            n = 'valva' + s
            m.add(ball(0.081, 0.077, 0.067, 14, 8).move((g * 0.121, -0.024, 0.65)), 'tendon', 'torax')
            for i in range(3):
                x = 0.156 + i * 0.034
                y = -0.078 + 0.082 * i
                h = 0.989 + (0.087 if i == 1 else 0)
                shaft = [mir(p, g) for p in ((0.108, -0.02, 0.638), (x, y, 0.743),
                                              (x + 0.063, y + 0.04, h - 0.09), (x + 0.045, y + 0.13, h),
                                              (x - 0.019, y + 0.2, h + 0.066))]
                m.add(tube(shaft, [0.038, 0.085, 0.094, 0.048, 0.002], 10, flat=0.65), 'quitina2', n)
                m.add(spike(shaft[2], shaft[4] + Vector((g * 0.054, 0.04, 0.063)), 0.038, 8,
                            (g * 0.051, 0.018, 0.036)), 'hueso', n)
                m.add(tube([p + Vector((g * d, -0.034, 0.01)) for d, p in
                            zip((0.03, 0.05, 0.06, 0.032), shaft)], [0.002, 0.012, 0.015, 0.003], 6), 'brillo', n)
            # Láminas sensoriales sobre el cuello y espolones de la mandíbula.
            for j in range(3):
                z = 0.68 + j * 0.038
                m.add(tube([mir(p, g) for p in ((0.018, -0.228, z), (0.084, -0.204, z + 0.021),
                      (0.121, -0.165, z + 0.053))], [0.004, 0.015, 0.003], 7), 'brillo', 'cuello')
            m.add(spike(mir((0.086, -0.253, 0.958), g), mir((0.186, -0.21, 1.21), g),
                        0.05, 10, (g * 0.038, -0.072, 0.025), n=9), 'hueso', 'cabeza')
    B.put('coraza', shell, reach=0.3)

    def ram(m):
        # Los cuernos crecen alrededor de los ojos. La quilla y las branquias
        # usan huesos distintos para comprimir el cuello antes de la carrera.
        n = 'cabeza'
        ridge = [(0, 0.12, 1.035), (0, -0.07, 1.068), (0, -0.24, 1.045),
                 (0, -0.435, 1.005), (0, -0.595, 0.935), (0, -0.65, 0.905)]
        m.add(tube(ridge, [0.01, 0.142, 0.171, 0.122, 0.074, 0.01], 14, flat=0.59), 'quitina2', n)
        m.add(tube([(x,y,z+0.058) for x,y,z in ridge[1:-1]], [0.008,0.07,0.054,0.014], 9), 'hueso', n)
        for side, g in LR:
            arc = [mir(p,g) for p in ((0.09,-0.17,0.975),(0.233,-0.088,1.14),
                   (0.385,-0.12,1.121),(0.434,-0.35,1.033),(0.354,-0.558,0.938),
                   (0.213,-0.7,0.985),(0.164,-0.774,1.09))]
            m.add(tube(curve(arc, 28),lambda t: 0.119*(1-t)**0.67+0.003,11), 'hueso', n, 1,
                  lambda p: lerp(1.05, 0.38, smooth(-0.74, -0.2, p.y)))
            for j in range(3):
                z = 0.97 + j*0.044
                arch = [mir(p,g) for p in ((0.07,-0.32,z), (0.17,-0.217,z+0.037), (0.25,-0.083,z+0.084))]
                m.add(tube(arch,[0.009,0.054,0.024],8),'quitina2',n)
                m.add(tube([p+Vector((g*0.021,-0.038,0.02)) for p in arch],[0.002,0.014,0.003],6),'brillo',n)
            for i in range(4):
                z = 0.65 + 0.062*i
                v = [mir(p,g) for p in ((0.105,0.023,z),(0.286,0.12,z+0.164),(0.345,0.374,z+0.23))]
                m.add(tube(v,[0.02,0.072,0.003],8,flat=0.61),'quitina2','valva'+side)
                m.add(tube([p+Vector((g*0.031,0.001,0.018)) for p in v],[0.003,0.018,0.002],6),'brillo','valva'+side)
    B.put('ariete', ram, reach=0.3)

    def set_legs(a, k, lift=0.13):
        for s, g in LR:
            for i in range(3):
                ph = a + (i % 2) * pi + (0 if g > 0 else pi)
                B.shift(f'c_pata{i}{s}', g * 0.03 * k * max(0, sin(ph)), -cos(ph) * 0.15 * k, lift * k * max(0, sin(ph)) ** 0.8)

    def idle(t):
        a = TAU * t
        B.shift('torax', 0, 0, 0.012 * sin(a * 2))
        B.turn('torax', rx=0.02 * sin(a * 2))
        B.turn('abdomen', rx=0.05 * sin(a * 2 + 1))
        B.turn('aguijon', rx=0.10 * sin(a * 2 + 2), rz=0.18 * sin(a))
        B.turn('cabeza', rz=0.28 * sin(a), rx=0.05 * sin(a * 3))
        B.turn('mandibula', rx=0.12 + 0.08 * sin(a * 3))
        for s, g in LR:
            B.shift('c_garra' + s, 0, 0, 0.018 * sin(a * 2 + g))
            B.turn('quelicero' + s, rz=g * 0.14 * sin(a * 6 + g))

    def walk(t):
        a = TAU * t
        set_legs(a, 1)
        B.shift('torax', 0, 0, 0.018 * sin(2 * a))
        B.turn('torax', rz=0.05 * sin(a), ry=0.04 * cos(a))
        B.turn('abdomen', rz=-0.10 * sin(a), rx=0.04 * sin(2 * a))
        B.turn('aguijon', rz=-0.16 * sin(a - 0.8))
        B.turn('cabeza', rx=0.05 * sin(2 * a), rz=-0.04 * sin(a))
        B.turn('mandibula', rx=0.16)
        for s, g in LR:
            B.shift('c_garra' + s, 0, -0.03 * sin(a) * g, 0.03 * sin(2 * a + g))

    def stalk(t):
        a = TAU * t
        tr = sin(a * 8) * 0.004
        B.shift('torax', 0, 0.09, -0.18 + tr)
        B.turn('torax', rx=0.12)
        B.turn('abdomen', rx=-0.28)
        B.turn('aguijon', rx=-0.35)
        B.turn('cuello', rx=0.10)
        B.turn('cabeza', rx=-0.22)
        B.turn('mandibula', rx=0.30)
        for s, g in LR:
            B.shift('c_garra' + s, g * 0.10, 0.17, 0.15)
            B.turn('hoz' + s, rx=-0.45)
            B.turn('quelicero' + s, rz=g * 0.35)
            for i in range(3):
                B.shift(f'c_pata{i}{s}', g * 0.07, 0, 0)

    def leap(t):
        B.shift('torax', 0, -0.10, 0.03)
        B.turn('torax', rx=-0.22)
        B.turn('abdomen', rx=0.30)
        B.turn('aguijon', rx=0.30)
        B.turn('cabeza', rx=0.18)
        B.turn('mandibula', rx=0.85)
        for s, g in LR:
            B.shift('c_garra' + s, -g * 0.02, -0.26, 0.20)
            B.turn('hoz' + s, rx=-0.95)
            B.turn('quelicero' + s, rz=g * 0.8)
            for i in range(3):
                B.shift(f'c_pata{i}{s}', -g * 0.12, 0.16, 0.13)

    def bite(t):
        B.shift('torax', 0, -0.10, -0.05)
        B.turn('torax', rx=0.10)
        B.turn('cabeza', rx=0.22)
        B.turn('mandibula', rx=0.65)
        for s, g in LR:
            B.shift('c_garra' + s, -g * 0.20, -0.12, -0.20)
            B.turn('hoz' + s, rx=0.35)
            B.turn('quelicero' + s, rz=-g * 0.25)

    def threat(t):
        a = TAU * t
        B.shift('torax', 0, 0.03, 0.05)
        B.turn('torax', rx=-0.14)
        B.turn('abdomen', rx=0.22)
        B.turn('cabeza', rx=0.10, rz=0.12 * sin(a))
        B.turn('mandibula', rx=0.55 + 0.16 * sin(a * 4))
        B.turn('aguijon', rx=0.25 + 0.1 * sin(a * 2))
        for s, g in LR:
            B.shift('c_garra' + s, g * 0.17, 0.12, 0.34 + 0.04 * sin(a * 2 + g))
            B.turn('hoz' + s, rx=-0.9)
            B.turn('quelicero' + s, rz=g * (0.5 + 0.2 * sin(a * 5)))

    def dead(t):
        B.shift('torax', 0, 0, -0.37)
        B.turn('torax', ry=0.20, rx=0.12)
        B.turn('cuello', rx=0.42)
        B.turn('cabeza', ry=0.40, rx=0.20)
        B.turn('mandibula', rx=0.55)
        B.turn('abdomen', rx=-0.10)
        for s, g in LR:
            B.shift('c_garra' + s, g * 0.12, -0.05, -0.62)
            for i in range(3):
                B.shift(f'c_pata{i}{s}', -g * 0.22, (i - 1) * -0.10, 0.03)
    finish(B, idle, walk, stalk, leap, bite, threat, dead)
    return B


def insecto(coll):
    B = Beast('insecto', coll)
    B.bone('raiz', (0, 0, 0), (0, 0, 0.08))
    B.bone('torax', (0, 0.05, 0.34), (0, -0.16, 0.36), 'raiz')
    B.bone('abdomen', (0, 0.08, 0.35), (0, 0.50, 0.30), 'torax')
    B.bone('cabeza', (0, -0.18, 0.36), (0, -0.42, 0.33), 'torax')
    legs = {}
    for s, g in LR:
        B.bone('ala' + s, mir((0.05, 0.0, 0.47), g), mir((0.50, 0.40, 0.56), g), 'torax')
        B.bone('pinza' + s, mir((0.06, -0.42, 0.30), g), mir((0.05, -0.62, 0.22), g), 'cabeza')
        for i, (y0, y1, y2, x2) in enumerate(((-0.12, -0.26, -0.38, 0.46), (0.0, 0.02, 0.04, 0.54), (0.10, 0.28, 0.42, 0.48))):
            n = f'pata{i}{s}'
            legs[n] = [mir(p, g) for p in ((0.10, y0, 0.32), (0.31, y1, 0.47), (x2, y2, 0.015))]
            B.limb(n, *legs[n], 'torax')
    B.rig()

    def body(m):
        m.add(ball(0.15, 0.19, 0.13, 18, 12).move((0, -0.04, 0.36)), 'quitina', 'torax', 1, under(0.28, 0.48))
        for i in range(4):
            u = i / 3
            g = ball(0.185 - 0.045 * u * u * 2, 0.115, 0.165 - 0.05 * u, 18, 10)
            m.add(g.move((0, 0.18 + 0.135 * i, 0.345 - 0.02 * i)), 'quitina' if i % 2 == 0 else 'quitina2', 'abdomen', 1, under(0.22, 0.50))
        m.add(spike((0, 0.62, 0.30), (0, 0.86, 0.36), 0.055, 8, (0, 0, -0.05)), 'hueso', 'abdomen')
        m.add(ball(0.125, 0.125, 0.105, 18, 12).move((0, -0.29, 0.355)), 'quitina', 'cabeza', 1.1, under(0.28, 0.46))
        for s, g in LR:
            m.add(ball(0.072, 0.082, 0.078, 14, 10).move((g * 0.090, -0.335, 0.385)), 'garganta', 'cabeza', 1.4)
            m.add(ball(0.055, 0.062, 0.060, 12, 8).move((g * 0.105, -0.355, 0.392)), 'brillo', 'cabeza')
            m.add(tube(curve([(g * 0.045, -0.38, 0.44), (g * 0.12, -0.52, 0.60), (g * 0.24, -0.66, 0.62)], 8), lambda t: 0.013 * (1 - 0.7 * t), 5), 'quitina2', 'cabeza')
            m.add(tube(curve([(g * 0.060, -0.39, 0.30), (g * 0.110, -0.50, 0.255), (g * 0.035, -0.60, 0.215)], 8), lambda t: 0.030 * (1 - t) ** 0.6 + 0.002, 7), 'hueso', 'pinza' + s)

            def wing(u, v, g=g):
                return (g * (0.05 + 0.55 * v), -0.02 + 0.52 * v * 0.9 + (u - 0.5) * 0.30 * sin(pi * min(1, 0.12 + v * 0.9)), 0.485 + 0.09 * v + 0.014 * sin(u * 14))
            m.add(sheet(wing, 6, 8), 'reflectante', 'ala' + s, 0.9)
            for i in range(3):
                n = f'pata{i}{s}'
                a, b, c = legs[n]
                m.add(tube([a, lerp(a, b, 0.5), b], [0.034, 0.030, 0.022], 7), 'quitina', n + '_1')
                m.add(tube(curve([b, lerp(b, c, 0.5) + Vector((g * 0.03, 0, 0)), c], 6), lambda t: 0.024 * (1 - t) ** 0.6 + 0.004, 7), 'quitina2', n + '_2')
    B.put('insecto', body, reach=0.25, rays=24)

    def wings(a, k):
        for s, g in LR:
            B.turn('ala' + s, ry=g * k * sin(a))

    def idle(t):
        a = TAU * t
        B.shift('torax', 0, 0, 0.012 * sin(a * 2))
        B.turn('abdomen', rx=0.07 * sin(a * 2))
        B.turn('cabeza', rz=0.35 * sin(a), rx=0.08 * sin(a * 5))
        wings(a * 12, 0.10 + 0.25 * max(0, sin(a)) ** 6)
        for s, g in LR:
            B.turn('pinza' + s, rz=g * 0.25 * max(0, sin(a * 6)))

    def walk(t):
        a = TAU * t
        for s, g in LR:
            for i in range(3):
                ph = a + (i % 2) * pi + (0 if g > 0 else pi)
                B.shift(f'c_pata{i}{s}', 0, -cos(ph) * 0.13, 0.10 * max(0, sin(ph)))
        B.turn('torax', rz=0.07 * sin(a))
        B.turn('abdomen', rz=-0.12 * sin(a))
        wings(a * 3, 0.5)

    def stalk(t):
        B.shift('torax', 0, 0.06, -0.10)
        B.turn('abdomen', rx=-0.4)
        wings(TAU * t * 8, 0.4)

    def leap(t):
        B.turn('torax', rx=-0.25)
        B.turn('abdomen', rx=0.4)
        for s, g in LR:
            B.turn('pinza' + s, rz=g * 0.8)
            B.turn('ala' + s, ry=-g * 0.7)
            for i in range(3):
                B.shift(f'c_pata{i}{s}', -g * 0.10, 0.10, 0.12)

    def bite(t):
        B.turn('cabeza', rx=0.3)
        for s, g in LR:
            B.turn('pinza' + s, rz=-g * 0.3)

    def threat(t):
        a = TAU * t
        B.turn('torax', rx=-0.18)
        B.turn('cabeza', rx=0.12)
        for s, g in LR:
            B.turn('pinza' + s, rz=g * (0.5 + 0.3 * sin(a * 5)))
        wings(a * 10, 0.6)

    def dead(t):
        B.shift('torax', 0, 0, -0.17)
        B.turn('torax', ry=0.3)
        B.turn('cabeza', rx=0.5)
        for s, g in LR:
            B.turn('ala' + s, ry=g * 0.5)
            for i in range(3):
                B.shift(f'c_pata{i}{s}', -g * 0.22, 0, 0.05)
    finish(B, idle, walk, stalk, leap, bite, threat, dead)
    return B


# ---------------------------------------------------------------- Glorp

def glorp(coll):
    B = Beast('glorp', coll)
    B.bone('raiz', (0, 0, 0), (0, 0, 0.08))
    B.bone('masa', (0, 0.02, 0.02), (0, 0.02, 0.34), 'raiz')
    B.bone('coronilla', (0, 0.02, 0.34), (0, 0.02, 0.70), 'masa')
    B.bone('boca', (0, -0.28, 0.33), (0, -0.28, 0.45), 'masa')
    lob = {}
    for s, g in LR:
        e0, e1, e2 = mir((0.13, -0.10, 0.60), g), mir((0.20, -0.16, 0.80), g), mir((0.22, -0.20, 0.96), g)
        B.bone('tallo' + s, e0, e1, 'coronilla')
        B.bone('ojo' + s, e1, e2, 'tallo' + s)
        for i, y in enumerate((-0.24, 0.06, 0.32)):
            n = f'lobulo{i}{s}'
            lob[n] = (mir((0.24 - 0.05 * (i == 2), y, 0.12), g), mir((0.46 - 0.08 * abs(i - 1), y * 1.35, 0.05), g))
            B.bone(n, *lob[n], 'masa')
    B.rig()
    mouth = Vector((0, -0.325, 0.345))
    FRM = rot(pi / 2 - 0.22, 0, 0)

    def body(m):
        lumps = [ball(0.36, 0.36, 0.30, 26, 18).move((0, 0.03, 0.30)), ball(0.27, 0.27, 0.24, 22, 16).move((0, 0.03, 0.47)), ball(0.44, 0.44, 0.13, 26, 12).move((0, 0.04, 0.105)),
                 ball(0.24, 0.12, 0.22, 20, 12).move((0, -0.27, 0.34))]
        for n, (a, b) in lob.items():
            lumps.append(tube([a, lerp(a, b, 0.6), b], [0.13, 0.105, 0.070], 14))
            lumps.append(ball(0.085, 0.085, 0.055).move(b))
        for s, g in LR:
            lumps.append(tube(curve([mir((0.11, -0.08, 0.55), g), mir((0.17, -0.13, 0.72), g), mir((0.215, -0.185, 0.86), g)], 6), [0.085, 0.066, 0.052, 0.046, 0.046, 0.05, 0.055], 12))
        # babas que gotean por el labio
        for x, z in ((-0.15, 0.17), (0.02, 0.13), (0.14, 0.20)):
            lumps.append(tube([(x, -0.33, 0.28), (x * 1.02, -0.385, z + 0.05), (x * 1.03, -0.39, z)], [0.050, 0.030, 0.026], 10))
        g = fuse(lumps, 0.022, 6, 5200)

        def carve(p):
            q = FRM.transposed() @ (p - mouth)
            r = math.hypot(q.x / 1.12, q.y)
            if q.z > -0.10 and r < 0.20 and p.y < -0.1:
                k = smooth(0.20, 0.10, r)
                p = p + (FRM @ Vector((0, 0, -1))) * 0.16 * k
            return p
        g.warp(carve)
        bumpy(g, lambda p, n: 0.011 * fbm(p, 8, 2) + 0.012 * max(0, fbm(p + Vector((4, 0, 0)), 14, 2) - 0.12))
        w = B.weights(['masa', 'coronilla', 'tallo.L', 'tallo.R', 'ojo.L', 'ojo.R'] + list(lob), 0.10)

        def tone(p):
            sp = smooth(0.18, 0.30, fbm(p + Vector((1, 2, 3)), 9, 2))
            base = lerp(0.62, 1.22, smooth(0.02, 0.62, p.z))
            return tuple(base * c for c in (1 + 0.35 * sp, 1 + 0.30 * sp, 1 - 0.1 * sp))
        m.add(g, 'pellejo', w, 1.0, tone)
        # boca: labio, garganta y corona de dientes en dos anillos
        o = lambda p: FRM @ Vector(p) + mouth
        lip = ring(0.172, 0.036, 34, 10).move(s=(1.12, 1, 1)).move(mouth, FRM)
        bumpy(lip, lambda p, n: 0.006 * sin(math.atan2(p.z - mouth.z, p.x) * 15))
        m.add(lip, 'encia', {'boca': 0.8, 'masa': 0.2})
        m.add(lathe([(0.175, 0.005), (0.14, -0.045), (0.09, -0.09), (0.0, -0.115)][::-1], 28).flip().move(s=(1.12, 1, 1)).move(mouth, FRM), 'garganta', {'boca': 0.8, 'masa': 0.2})
        tn = curve([o((0, -0.02, -0.09)), o((0, -0.05, -0.01)), o((0.02, -0.10, 0.06)), o((0.03, -0.17, 0.05))], 10)
        m.add(tube(tn, lambda t: 0.052 * (1 - 0.55 * t), 10, flat=1.4), 'encia', 'boca', 1.25)
        for k, (r0, r1, n, ln, rr) in enumerate(((0.166, 0.085, 17, 0.055, 0.021), (0.125, 0.065, 12, 0.02, 0.016))):
            for i in range(n):
                a = TAU * (i + 0.5 * k) / n
                q = 1 + 0.22 * sin(i * 2.4)
                m.add(spike(o((1.12 * r0 * cos(a), r0 * sin(a), 0.012 - 0.045 * k)), o((1.12 * lerp(r0, r1, q) * cos(a), lerp(r0, r1, q) * sin(a), ln * q - 0.02 * k)), rr, 7, n=4), 'hueso', 'boca')
        # ojos sobre tallos
        for s, g in LR:
            c = mir((0.225, -0.205, 0.925), g)
            m.add(ball(0.088, 0.088, 0.088, 20, 14).move(c), 'ojo', 'ojo' + s)
            m.add(ball(0.048, 0.020, 0.052, 16, 8).move(c + Vector((-g * 0.012, -0.078, -0.004))), 'brillo', 'ojo' + s)
            m.add(ball(0.024, 0.012, 0.036, 12, 8).move(c + Vector((-g * 0.013, -0.093, -0.004))), 'pupila', 'ojo' + s)
            lid = ball(0.096, 0.096, 0.096, 20, 14).warp(lambda p: (p.x, p.y, max(p.z, 0.018 + 0.25 * p.y)))
            m.add(lid.move(c), 'pellejo', 'ojo' + s, 0.72)
    B.put('glorp', body, reach=0.3)

    def horns(m):
        """Rasgos del Glorp gigante del Baño 7."""
        for s, g in LR:
            m.add(tube(curve([mir((0.17, 0.04, 0.60), g), mir((0.32, 0.06, 0.76), g), mir((0.36, 0.0, 0.94), g), mir((0.29, -0.06, 1.06), g)], 12), lambda t: 0.070 * (1 - t) ** 0.7 * (1 + 0.05 * cos(t * 30)) + 0.002, 10), 'hueso', 'coronilla', 0.85)
        for i in range(5):
            a = (i - 2) * 0.55
            m.add(spike((0.10 * sin(a), 0.12, 0.66), (0.22 * sin(a), 0.30, 0.86 - 0.05 * abs(i - 2)), 0.050, 8, (0, 0.03, 0.04)), 'quitina2', 'coronilla')
        for s, g in LR:
            for k in range(4):
                m.add(ball(0.030, 0.030, 0.026, 10, 8).move(mir((0.30 - 0.02 * k, -0.10 + 0.13 * k, 0.40 + 0.03 * (k % 2)), g)), 'brillo', 'masa')
    B.put('glorp_cuernos', horns, reach=0.2)

    def squash(k, y=0.0):
        """k > 0 aplasta y ensancha."""
        B.size('masa', 1 + 0.55 * k, 1 + 0.55 * k, 1 - k)

    def eyes(a, k=1.0, fwd=0.0):
        for s, g in LR:
            B.turn('tallo' + s, rx=-0.10 * k * sin(a + g) + fwd, ry=g * 0.14 * k * sin(a * 2 + g))
            B.turn('ojo' + s, rx=0.14 * k * sin(a + g + 1) + fwd * 0.4, rz=0.35 * k * sin(a * 1 + g * 0.8))

    def lobes(a, k):
        for n, (p, q) in lob.items():
            i, g = int(n[6]), (1 if n.endswith('.L') else -1)
            B.turn(n, rz=g * k * 0.30 * sin(a + i * 2.1 + (0 if g > 0 else 1.6)), ry=-g * k * 0.22 * max(0, cos(a + i * 2.1)))

    def idle(t):
        a = TAU * t
        squash(0.035 * sin(a * 2))
        B.turn('coronilla', ry=0.07 * sin(a), rx=0.05 * cos(a))
        lobes(a * 2, 0.4)
        eyes(a)
        B.size('boca', 0.62 + 0.03 * sin(a * 2), 1, 0.34 + 0.05 * sin(a * 2))

    def walk(t):
        a = TAU * t
        hop = max(0, sin(a))
        squash(0.15 * cos(a) - 0.04)
        B.shift('raiz', 0, 0, 0)
        B.shift('masa', 0, -0.05 * sin(a), 0.075 * hop)
        B.turn('masa', rx=0.12 * cos(a))
        B.turn('coronilla', rx=-0.16 * cos(a - 0.7))
        lobes(a, 1.3)
        eyes(a, 1.4, 0.10 * cos(a))
        B.size('boca', 0.66, 1, 0.38)

    def stalk(t):
        a = TAU * t
        squash(0.24 + 0.01 * sin(a * 8))
        B.shift('masa', 0, 0.09, 0)
        B.turn('masa', rx=-0.10)
        eyes(a * 3, 0.3, 0.35)
        lobes(a, 0.5)
        B.size('boca', 0.80, 1, 0.62)

    def leap(t):
        squash(-0.20)
        B.shift('masa', 0, -0.10, 0.05)
        B.turn('masa', rx=0.20)
        for n in lob:
            B.turn(n, ry=(1 if n.endswith('.L') else -1) * 0.7)
        eyes(0, 0, -0.55)
        B.size('boca', 1.35, 1, 1.45)

    def bite(t):
        squash(0.06)
        B.shift('masa', 0, -0.10, 0)
        B.turn('masa', rx=0.18)
        eyes(0, 0, -0.35)
        B.size('boca', 1.30, 1, 1.18)

    def threat(t):
        a = TAU * t
        squash(-0.09 + 0.03 * sin(a * 4))
        B.turn('coronilla', rx=-0.12)
        eyes(a * 2, 0.6, -0.10)
        lobes(a * 2, 0.8)
        B.size('boca', 1.16 + 0.10 * sin(a * 4), 1, 1.12 + 0.14 * sin(a * 4))

    def dead(t):
        squash(0.52)
        B.turn('coronilla', ry=0.3)
        for s, g in LR:
            B.turn('tallo' + s, ry=g * 1.0)
            B.turn('ojo' + s, ry=g * 0.8, rx=0.5)
        B.size('boca', 0.9, 1, 0.5)
    finish(B, idle, walk, stalk, leap, bite, threat, dead)
    return B


# ---------------------------------------------------------------- babosa

def babosa(coll):
    B = Beast('babosa', coll)
    B.bone('raiz', (0, 0, 0), (0, 0, 0.08))
    ys = (0.62, 0.36, 0.10, -0.16, -0.42)
    for i in range(4):
        B.bone(f'cuerpo{i}', (0, ys[i], 0.14), (0, ys[i + 1], 0.14), f'cuerpo{i - 1}' if i else 'raiz')
    B.bone('concha', (0, 0.18, 0.28), (0, 0.18, 0.62), 'cuerpo1')
    B.bone('cabeza', (0, -0.42, 0.17), (0, -0.62, 0.20), 'cuerpo3')
    B.bone('boca', (0, -0.62, 0.15), (0, -0.62, 0.23), 'cabeza')
    for s, g in LR:
        B.bone('tallo' + s, mir((0.07, -0.52, 0.28), g), mir((0.12, -0.60, 0.44), g), 'cabeza')
        B.bone('ojo' + s, mir((0.12, -0.60, 0.44), g), mir((0.145, -0.66, 0.57), g), 'tallo' + s)
    B.rig()
    chain = [f'cuerpo{i}' for i in range(4)]

    def body(m):
        lumps = [ball(0.20 - 0.10 * abs(u - 0.45) ** 1.4 * 1.6, 0.17, 0.155 - 0.05 * abs(u - 0.5), 18, 12).move((0, lerp(0.62, -0.42, u), 0.145)) for u in [i / 7 for i in range(8)]]
        lumps += [tube([(0, 0.62, 0.10), (0, 0.80, 0.06), (0, 0.94, 0.03)], [0.12, 0.07, 0.02], 14), ball(0.165, 0.15, 0.145).move((0, -0.50, 0.185))]
        for s, g in LR:
            lumps.append(tube(curve([mir((0.06, -0.49, 0.24), g), mir((0.10, -0.57, 0.38), g), mir((0.14, -0.645, 0.52), g)], 6), [0.050, 0.040, 0.033, 0.030, 0.030, 0.032, 0.036], 10))
        g = fuse(lumps, 0.018, 5, 4200)
        bumpy(g, lambda p, n: 0.010 * fbm(p, 14, 2) + 0.010 * max(0, fbm(p, 24, 2) - 0.05) * (n.z > 0))
        w = B.weights(chain + ['cabeza', 'tallo.L', 'tallo.R', 'ojo.L', 'ojo.R'], 0.09)
        m.add(g, 'pellejo', w, 1, lambda p: lerp(1.25, 0.72, smooth(0.05, 0.30, p.z)) * (1.25 if fbm(p, 11, 2) > 0.22 else 1))

        def skirt(u, v):
            y = lerp(-0.56, 0.82, v)
            k = (1 - abs(2 * v - 0.9) ** 3) * (1 if v < 0.95 else 0.4)
            x = (0.13 + 0.13 * max(0, k)) * (1 if v < 0.75 else 1 - 2.6 * (v - 0.75))
            a = (u - 0.5) * 2
            return (a * x, y, 0.030 + 0.030 * (1 - a * a) + 0.016 * sin(v * 42) * abs(a) ** 3)
        m.add(sheet(skirt, 14, 44), 'moho', B.weights(chain + ['cabeza'], 0.09), 1.0)
        # caparazón en espiral con placas de chatarra
        pts, rad = [], []
        for i in range(64):
            t = i / 63
            a = t * TAU * 2.15
            r = 0.215 * (1 - t) ** 1.15
            pts.append(Vector((0.055 * (t - 0.1) * 0, 0.20 + r * cos(a), 0.44 + r * sin(a) + 0.02)))
            rad.append(0.150 * (1 - t) ** 0.95 + 0.012)
        shell = tube(pts, rad, 18, fn=lambda u, w: 1 + 0.045 * cos(u * 150))
        m.add(shell, 'quitina2', 'concha', 1, lambda p: 0.75 + 0.55 * (0.5 + 0.5 * sin(math.atan2(p.z - 0.45, p.y - 0.2) * 9)))
        for i, a in enumerate((0.3, 1.0, 1.7, 2.4)):
            o = Vector((0, 0.20 + 0.33 * cos(a), 0.46 + 0.33 * sin(a)))
            m.add(spike(o, Vector((0, 0.20 + 0.52 * cos(a), 0.46 + 0.52 * sin(a))), 0.055, 8, (0, 0.04, 0)), 'hueso', 'concha', 0.8)
        for s, g in LR:
            for a in (0.5, 1.35, 2.2):
                m.add(ball(0.030, 0.034, 0.034, 10, 8).move((g * 0.125, 0.20 + 0.20 * cos(a), 0.46 + 0.20 * sin(a))), 'brillo', 'concha')
            c = mir((0.150, -0.668, 0.545), g)
            m.add(ball(0.052, seg=16, rings=10).move(c), 'ojo', 'ojo' + s)
            m.add(ball(0.027, 0.012, 0.030, 12, 8).move(c + Vector((0, -0.045, 0))), 'pupila', 'ojo' + s)
            m.add(ball(0.057, seg=16, rings=10).warp(lambda p: (p.x, p.y, max(p.z, 0.008 + 0.2 * p.y))).move(c), 'pellejo', 'ojo' + s, 0.7)
        M = rot(pi / 2 - 0.1, 0, 0)
        o = Vector((0, -0.630, 0.165))
        m.add(ring(0.070, 0.020, 24, 8).move(s=(1.25, 1, 1)).move(o, M), 'encia', 'boca')
        m.add(lathe([(0, -0.05), (0.05, -0.03), (0.072, 0.0)], 20).flip().move(s=(1.25, 1, 1)).move(o, M), 'garganta', 'boca')
        for i in range(12):
            a = TAU * i / 12
            m.add(spike(o + M @ Vector((0.086 * cos(a), 0.068 * sin(a), 0.006)), o + M @ Vector((0.036 * cos(a), 0.030 * sin(a), 0.030)), 0.012, 6, n=3), 'hueso', 'boca')
    B.put('babosa', body, reach=0.3)

    def wave(a, k):
        for i in range(4):
            B.turn(f'cuerpo{i}', rx=0.09 * k * sin(a - i * 1.4), rz=0.05 * k * sin(a * 0.5 - i))
        B.turn('concha', rx=-0.10 * k * sin(a - 1.6), ry=0.05 * k * sin(a))
        for s, g in LR:
            B.turn('tallo' + s, rx=0.14 * k * sin(a + g), ry=g * 0.14 * sin(a + g))
            B.turn('ojo' + s, rx=0.2 * k * sin(a + g + 1), rz=0.3 * sin(a * 0.5 + g))

    def idle(t):
        wave(TAU * t * 2, 0.45)
        B.size('boca', 0.8, 1, 0.55)

    def walk(t):
        a = TAU * t
        wave(a, 1.0)
        B.shift('cuerpo0', 0, 0.04 * sin(a), 0)
        B.size('boca', 0.8, 1, 0.55)

    def stalk(t):
        B.turn('cuerpo1', rx=0.12)
        B.turn('cuerpo3', rx=-0.25)
        B.turn('cabeza', rx=-0.2)
        B.size('boca', 1.1, 1, 1.0)

    def leap(t):
        B.turn('cuerpo2', rx=-0.2)
        B.turn('cabeza', rx=0.1)
        B.size('boca', 1.7, 1, 1.8)

    def bite(t):
        B.turn('cuerpo3', rx=0.1)
        B.turn('cabeza', rx=0.22)
        B.size('boca', 1.55, 1, 1.4)

    def threat(t):
        a = TAU * t
        B.turn('cuerpo2', rx=-0.16)
        B.turn('cuerpo3', rx=-0.26 + 0.05 * sin(a * 2))
        B.turn('cabeza', rx=0.22)
        B.size('boca', 1.45 + 0.2 * sin(a * 4), 1, 1.45 + 0.2 * sin(a * 4))
        for s, g in LR:
            B.turn('tallo' + s, ry=g * 0.35)

    def dead(t):
        B.turn('concha', ry=0.75)
        B.turn('cabeza', rx=0.25, ry=0.3)
        for s, g in LR:
            B.turn('tallo' + s, rx=0.9, ry=g * 0.7)
        B.size('boca', 1.2, 1, 0.6)
    finish(B, idle, walk, stalk, leap, bite, threat, dead, 36)
    return B


# ---------------------------------------------------------------- Reina del Moho

def reina(coll):
    B = Beast('reina', coll)
    B.bone('raiz', (0, 0, 0), (0, 0, 0.06))
    B.bone('tronco', (0, 0.02, 0.06), (0, 0.0, 0.38), 'raiz')
    B.bone('busto', (0, 0.0, 0.38), (0, -0.02, 0.62), 'tronco')
    B.bone('cabeza', (0, -0.02, 0.62), (0, -0.04, 0.86), 'busto')
    B.bone('mandibula', (0, -0.08, 0.585), (0, -0.24, 0.53), 'busto')
    B.bone('sombrero', (0, 0.0, 0.80), (0, 0.0, 1.04), 'cabeza')
    arms, roots = {}, {}
    for s, g in LR:
        pts = curve([mir((0.13, 0.0, 0.50), g), mir((0.34, -0.05, 0.62), g), mir((0.50, -0.20, 0.48), g), mir((0.48, -0.40, 0.30), g)], 4)
        arms[s] = pts
        for i in range(4):
            B.bone(f'zarcillo{i}{s}', pts[i], pts[i + 1], f'zarcillo{i - 1}{s}' if i else 'busto')
    for i in range(7):
        a = TAU * (i + 0.5) / 7
        d = Vector((cos(a), sin(a), 0))
        roots[i] = (d * 0.16 + Vector((0, 0, 0.12)), d * 0.34 + Vector((0, 0, 0.09)), d * 0.60 + Vector((0, 0, 0.02)))
        B.bone(f'raiz{i}a', roots[i][0], roots[i][1], 'raiz')
        B.bone(f'raiz{i}b', roots[i][1], roots[i][2], f'raiz{i}a')
    B.rig()

    def mushroom(m, base, h, r, bone, seed, tilt=(0, 0)):
        rng = random.Random(seed)
        R = rot(tilt[0], tilt[1], 0)
        base = Vector(base)
        m.add(tube([base, base + R @ Vector((0, 0, h * 0.5)), base + R @ Vector((0, 0, h))], [r * 0.30, r * 0.22, r * 0.24], 10), 'sabana', bone, 0.8)
        top = base + R @ Vector((0, 0, h))
        cap = lathe([(0, -0.02 * r), (r * 0.5, -0.10 * r), (r * 0.94, -0.22 * r), (r, -0.12 * r), (r * 0.86, 0.22 * r), (r * 0.5, 0.52 * r), (0, 0.62 * r)], 24, sharp=100)
        bumpy(cap, lambda p, n: 0.05 * r * fbm(p, 4 / r, 2))
        m.add(cap.move(top, R), 'quitina2', bone, 1, lambda p: 0.8 + 0.4 * smooth(-0.1 * r, 0.6 * r, (p - top).z))
        for i in range(7):
            a, q = rng.uniform(0, TAU), rng.uniform(0.15, 0.72)
            z = 0.62 * r * (1 - q ** 1.8) + 0.02 * r
            m.add(ball(r * rng.uniform(0.07, 0.14), seg=8, rings=6).move(top + R @ Vector((q * r * cos(a), q * r * sin(a), z)), None, (1, 1, 0.5)), 'sabana', bone, 1.1)
        for i in range(18):
            a = TAU * i / 18
            m.add(box(0.006 * r / 0.1, r * 0.62, r * 0.08, 0, 1).move((0, r * 0.60, -0.13 * r)).move(r=rot(0, 0, a)).move(top, R), 'sabana', bone, 0.7)

    def body(m):
        lumps = [ball(0.24, 0.22, 0.16).move((0, 0.02, 0.13)), ball(0.17, 0.16, 0.20).move((0, 0.01, 0.32)), ball(0.19, 0.16, 0.15).move((0, 0.0, 0.50)), ball(0.17, 0.155, 0.15).move((0, -0.03, 0.68)), ball(0.15, 0.13, 0.08).move((0, -0.06, 0.60))]
        for i, (a, b, c) in roots.items():
            lumps.append(tube(curve([a, b, c], 6), lambda t: 0.090 * (1 - t) ** 0.8 + 0.018, 12))
        for s, g in LR:
            lumps.append(tube(curve(arms[s], 14), lambda t: 0.075 * (1 - 0.72 * t), 12))
        g = fuse(lumps, 0.020, 4, 7000)
        o = Vector((0, -0.17, 0.585))

        def carve(p):
            r = math.hypot(p.x / 1.7, p.z - o.z) / 0.062
            return p + Vector((0, 0.09 * smooth(1.15, 0.45, r), 0)) if p.y < -0.05 else p
        g.warp(carve)
        bumpy(g, lambda p, n: 0.016 * fbm(p, 9, 3) + 0.012 * max(0, fbm(p + Vector((3, 3, 0)), 22, 2)))
        w = B.weights([n for n in B.b if n not in ('raiz', 'mandibula', 'sombrero')], 0.06)
        m.add(g, 'pellejo', w, 1, lambda p: tuple(lerp(0.55, 1.2, smooth(0, 0.7, p.z)) * c for c in ((1.25, 1.3, 0.8) if fbm(p, 8, 2) > 0.12 else (1, 1, 1))))
        # rostro
        for s, g in LR:
            e = mir((0.070, -0.165, 0.735), g)
            m.add(ball(0.045, 0.030, 0.034, 14, 10).move(e, rot(0, g * 0.45, 0)), 'garganta', 'cabeza')
            m.add(ball(0.030, 0.022, 0.021, 14, 10).move(e + Vector((0, -0.016, 0)), rot(0, g * 0.45, 0)), 'brillo', 'cabeza')
            m.add(tube(curve([mir((0.015, -0.185, 0.765), g), mir((0.075, -0.190, 0.790), g), mir((0.150, -0.140, 0.830), g)], 6), lambda t: 0.024 * (1 - 0.7 * t), 8), 'pellejo', 'cabeza', 0.6)
        m.add(ball(0.098, 0.05, 0.055, 18, 10).move((0, -0.115, 0.585)), 'garganta', 'busto')
        teeth(m, 11, lambda i, u: ((lerp(-0.095, 0.095, u), -0.175 + 0.9 * (u - 0.5) ** 2 * 0.2, 0.632 - 0.02 * abs(u - 0.5)), (lerp(-0.088, 0.088, u), -0.182 + 0.9 * (u - 0.5) ** 2 * 0.2, 0.570 + 0.014 * (i % 2)), 1), 0.0115, 'busto')
        m.add(fuse([ball(0.095, 0.075, 0.026).move((0, -0.135, 0.538))], 0.012, 2, 400), 'pellejo', 'mandibula', 0.75)
        teeth(m, 9, lambda i, u: ((lerp(-0.082, 0.082, u), -0.182 + 0.9 * (u - 0.5) ** 2 * 0.2, 0.548), (lerp(-0.080, 0.080, u), -0.186 + 0.9 * (u - 0.5) ** 2 * 0.2, 0.600 - 0.012 * (i % 2)), 1), 0.0105, 'mandibula')
        # corona de setas
        mushroom(m, (0, 0.0, 0.76), 0.10, 0.30, 'sombrero', 1)
        for i, (x, y, z, h, r, tx, ty) in enumerate(((0.17, 0.06, 0.70, 0.13, 0.10, -0.2, 0.7), (-0.17, 0.05, 0.70, 0.12, 0.115, -0.2, -0.7), (0.10, 0.14, 0.56, 0.15, 0.09, -0.9, 0.5), (-0.13, 0.13, 0.50, 0.14, 0.10, -0.9, -0.5),
                                                       (0.22, 0.10, 0.14, 0.13, 0.085, -0.3, 0.5), (-0.24, 0.02, 0.14, 0.15, 0.095, 0.1, -0.5), (0.02, 0.22, 0.20, 0.13, 0.10, -0.8, 0))):
            mushroom(m, (x, y, z), h, r, 'cabeza' if z > 0.65 else 'busto' if z > 0.4 else 'tronco', 5 + i, (tx, ty))
        # bolsas de esporas
        rng = random.Random(9)
        for i in range(26):
            a = rng.uniform(0, TAU)
            z = rng.uniform(0.06, 0.52)
            r = 0.235 - 0.15 * z + 0.01
            m.add(ball(rng.uniform(0.018, 0.040), seg=10, rings=8).move((r * cos(a), 0.02 + r * 0.94 * sin(a), z)), 'brillo' if i % 3 == 0 else 'moho', 'tronco' if z < 0.38 else 'busto', 1.1)
        for s, g in LR:
            e = arms[s][-1]
            for k in range(4):
                a = (k - 1.5) * 0.55
                m.add(spike(e, e + Vector((g * 0.10 * sin(a) - g * 0.02, -0.13 * cos(a * 0.7), -0.07 + 0.03 * k)), 0.022, 7, (0, -0.02, 0.03)), 'hueso', f'zarcillo3{s}', 0.75)
    B.put('reina', body, reach=0.25)

    def sway(a, k, arm=0.0):
        B.turn('tronco', ry=0.05 * k * sin(a), rx=0.03 * k * cos(a))
        B.turn('busto', ry=0.06 * k * sin(a - 0.6), rz=0.08 * k * sin(a))
        B.turn('cabeza', ry=0.08 * k * sin(a - 1.2), rx=0.04 * k * sin(a * 2))
        B.turn('sombrero', ry=0.06 * k * sin(a - 1.8))
        for s, g in LR:
            for i in range(4):
                B.turn(f'zarcillo{i}{s}', rx=-arm * (0.5 if i < 2 else 0.25) + 0.13 * k * sin(a * 2 - i * 0.9 + g), rz=g * 0.12 * k * sin(a - i * 0.8))
        for i in range(7):
            B.turn(f'raiz{i}b', rz=0.12 * k * sin(a * 2 + i))

    def idle(t):
        sway(TAU * t, 1.0)
        B.turn('mandibula', rx=0.10 + 0.08 * sin(TAU * t * 2))

    def walk(t):
        a = TAU * t
        sway(a, 1.7)
        B.shift('tronco', 0, 0, 0.018 * sin(a * 2))
        for i in range(7):
            B.turn(f'raiz{i}a', rz=0.30 * sin(a + i * 2.7))

    def stalk(t):
        sway(TAU * t * 2, 0.4, 0.5)
        B.turn('tronco', rx=0.10)
        B.turn('mandibula', rx=0.35)

    def leap(t):
        sway(0, 0, 1.0)
        B.turn('busto', rx=0.25)
        B.turn('mandibula', rx=0.7)

    def bite(t):
        sway(0, 0, -0.4)
        B.turn('busto', rx=0.30)
        B.turn('cabeza', rx=0.10)
        B.turn('mandibula', rx=0.6)

    def threat(t):
        a = TAU * t
        sway(a, 1.0, 1.1)
        B.turn('mandibula', rx=0.55 + 0.12 * sin(a * 3))

    def dead(t):
        B.turn('tronco', rx=-0.30, ry=0.22)
        B.turn('busto', rx=-0.35)
        B.turn('cabeza', rx=-0.45, ry=0.3)
        B.turn('mandibula', rx=0.6)
        for s, g in LR:
            for i in range(4):
                B.turn(f'zarcillo{i}{s}', rx=0.35)
    finish(B, idle, walk, stalk, leap, bite, threat, dead, 36)
    return B


# ---------------------------------------------------------------- robots aspiradores

def robots(coll):
    """Dron amigo, aspiradora rebelde y Rey Aspirador comparten chasis y esqueleto."""
    B = Beast('robots', coll)
    B.bone('raiz', (0, 0, 0), (0, 0, 0.06))
    B.bone('chasis', (0, 0, 0.06), (0, 0, 0.26), 'raiz')
    B.bone('cepillo.L', (0.27, -0.23, 0.02), (0.27, -0.23, 0.08), 'raiz')
    B.bone('cepillo.R', (-0.27, -0.23, 0.02), (-0.27, -0.23, 0.08), 'raiz')
    B.bone('torre', (0, 0.05, 0.26), (0, 0.05, 0.80), 'chasis')
    B.bone('mandibula', (0, -0.10, 0.20), (0, -0.40, 0.14), 'chasis')
    B.bone('ojos', (0, -0.30, 0.245), (0, -0.30, 0.30), 'chasis')
    h = curve([(0.20, 0.16, 0.60), (0.38, 0.14, 0.86), (0.52, -0.10, 0.90), (0.50, -0.36, 0.62)], 4)
    for i in range(4):
        B.bone(f'manguera{i}', h[i], h[i + 1], f'manguera{i - 1}' if i else 'torre')
    B.rig()

    def chassis(m, main, r=0.355):
        C = 'chasis'
        m.add(lathe([(0, 0.035), (r - 0.05, 0.035), (r - 0.01, 0.06), (r - 0.005, 0.10), (r - 0.03, 0.115), (0, 0.115)], 48), 'negro', C)
        m.add(lathe([(r - 0.05, 0.105), (r, 0.115), (r + 0.008, 0.135), (r + 0.004, 0.185), (r - 0.025, 0.225), (r - 0.09, 0.245), (0, 0.250)], 48), main, C)
        m.add(ring(r + 0.007, 0.0095, 56, 8).move((0, 0, 0.120)), 'goma', C)
        m.add(lathe([(0.21, 0.240), (0.235, 0.247), (0.235, 0.255), (0.215, 0.262), (0, 0.262)], 40), 'oscuro', C)
        for i in range(3):
            a = 0.6 + i * 0.5
            m.add(box(0.05, 0.016, 0.006, 0.002, 1).move((0.155 * cos(a + 0.4), 0.155 * sin(a + 0.4), 0.263), rot(0, 0, a + 0.4 + pi / 2)), 'negro', C)
        for g in (1, -1):
            m.add(cyl(0.070, 0.048, seg=22, bev=0.010).move((g * 0.235, 0.05, 0.070), (0, pi / 2, 0)), 'goma', C)
            bn = 'cepillo' + ('.L' if g > 0 else '.R')
            c = Vector((g * 0.27, -0.23, 0.0))
            m.add(cyl(0.034, 0.030, seg=14).move(c + Vector((0, 0, 0.040))), 'metal', bn)
            for i in range(3):
                a = TAU * i / 3
                d = Vector((cos(a), sin(a), 0))
                for k in range(5):
                    q = Vector((-d.y, d.x, 0)) * (k - 2) * 0.011
                    m.add(tube([c + d * 0.03 + Vector((0, 0, 0.036)), c + d * 0.10 + q * 1.4 + Vector((0, 0, 0.022)), c + d * 0.155 + q * 2.4 + Vector((0, 0, 0.007))], [0.0055, 0.0045, 0.002], 4), 'fleco', bn, 0.8)

    def cleanbot(m):
        C = 'chasis'
        chassis(m, 'coraza')
        m.add(lathe([(0, 0.258), (0.125, 0.258), (0.135, 0.268), (0.120, 0.300), (0, 0.312)], 30).move((0, 0.05, 0)), 'coraza', C)
        m.add(ring(0.130, 0.006, 32, 6).move((0, 0.05, 0.272)), 'cian', C)
        # pantalla con ojos
        m.add(box(0.300, 0.050, 0.105, 0.030, 4, 0.05).warp(lambda p: (p.x, p.y + 1.2 * p.x * p.x, p.z)).move((0, -0.325, 0.190), rot(-0.32, 0, 0)), 'visor', C)
        for g in (1, -1):
            m.add(ball(0.026, 0.010, 0.034, 14, 8).move((g * 0.062, -0.352, 0.200), rot(-0.32, 0, 0)), 'cian', 'ojos')
        m.add(tube(curve([(-0.030, -0.350, 0.163), (0, -0.354, 0.153), (0.030, -0.350, 0.163)], 6), 0.0045, 6), 'cian', C)
        m.add(tube([(0.16, 0.16, 0.25), (0.17, 0.18, 0.40), (0.175, 0.19, 0.44)], [0.006, 0.005, 0.005], 6), 'metal', C)
        m.add(ball(0.018, seg=10, rings=8).move((0.176, 0.192, 0.455)), 'luz_verde', C)
        m.add(text('07', 0.075, 0.004).move((0, 0, 0), rot(-pi / 2, 0, 0)).move((0, 0.055, 0.3125)), 'negro', C)

    def rogue(m):
        C = 'chasis'
        chassis(m, 'rojo')
        m.add(box(0.33, 0.060, 0.080, 0.016, 2, 0.05).warp(lambda p: (p.x, p.y + 1.1 * p.x * p.x, p.z)).move((0, -0.310, 0.195), rot(-0.25, 0, 0)), 'negro', C)
        for g in (1, -1):
            m.add(box(0.074, 0.018, 0.022, 0.006).move((g * 0.076, -0.335, 0.210), rot(-0.25, -g * 0.38, 0)), 'luz_roja', 'ojos')
            m.add(box(0.100, 0.030, 0.018, 0.005).move((g * 0.076, -0.330, 0.236), rot(-0.25, -g * 0.38, 0)), 'oscuro', C)
            m.add(tube(curve([(g * 0.12, 0.10, 0.25), (g * 0.20, 0.20, 0.34), (g * 0.10, 0.27, 0.30), (g * 0.04, 0.20, 0.25)], 10), 0.009, 6), 'cobre' if g > 0 else 'azul', C)
        jaw = plate([(-0.17, -0.02), (0.17, -0.02), (0.15, 0.03), (-0.15, 0.03)], 0.12, 0.006).move((0, -0.42, 0.105))
        m.add(jaw, 'acero', 'mandibula')
        for i in range(9):
            x = (i - 4) * 0.036
            m.add(spike((x, -0.395, 0.132), (x, -0.415, 0.190), 0.014, 5, n=3), 'metal', 'mandibula')
            m.add(spike((x + 0.018, -0.355, 0.180), (x + 0.018, -0.378, 0.132), 0.013, 5, n=3), 'metal', C)
        for i in range(5):
            a = -0.9 + i * 0.45
            m.add(spike((0.16 * sin(a), 0.20 * cos(a), 0.24), (0.24 * sin(a), 0.33 * cos(a), 0.37), 0.030, 6), 'oscuro', C)

    def king(m):
        C, T = 'chasis', 'torre'
        chassis(m, 'coraza', 0.40)
        m.add(ring(0.408, 0.012, 60, 8).move((0, 0, 0.190)), 'laton', C)
        # depósito, ventanas y ciclón
        m.add(lathe([(0, 0.25), (0.255, 0.25), (0.262, 0.27), (0.262, 0.33), (0.245, 0.345), (0.245, 0.56), (0.262, 0.575), (0.262, 0.62), (0.235, 0.66), (0.13, 0.70), (0, 0.71)], 44).move((0, 0.05, 0)), 'coraza', T)
        for z in (0.30, 0.60):
            m.add(ring(0.264, 0.013, 48, 8).move((0, 0.05, z)), 'laton', T)
        for i in range(7):
            a = 0.35 + i * 0.41
            m.add(box(0.050, 0.020, 0.175, 0.010).move((0, 0.243, 0)).move((0, 0.05, 0.452), rot(0, 0, a - pi / 2 + 0.0)), 'visor', T)
            m.add(box(0.024, 0.010, 0.140, 0.004).move((0, 0.252, 0)).move((0, 0.05, 0.452), rot(0, 0, a - pi / 2)), 'luz_ambar', T, 0.7)
        # cara: ceño, ojos y parrilla dentada
        for g in (1, -1):
            m.add(ball(0.055, 0.030, 0.046, 18, 12).move((g * 0.095, -0.185, 0.500)), 'negro', T)
            m.add(ball(0.036, 0.022, 0.030, 16, 10).move((g * 0.095, -0.202, 0.500)), 'luz_roja', T)
            m.add(box(0.125, 0.050, 0.030, 0.008).move((g * 0.090, -0.195, 0.555), rot(0, -g * 0.36, 0)), 'oscuro', T)
            m.add(tube(curve([(g * 0.03, -0.215, 0.405), (g * 0.09, -0.230, 0.420), (g * 0.16, -0.195, 0.450)], 8), lambda t: 0.024 * (1 - 0.8 * t), 8), 'laton', T)
        m.add(box(0.40, 0.10, 0.115, 0.030, 3, 0.06).warp(lambda p: (p.x, p.y + 1.0 * p.x * p.x, p.z)).move((0, -0.335, 0.185)), 'negro', C)
        jaw = box(0.38, 0.12, 0.040, 0.012, 2, 0.06).warp(lambda p: (p.x, p.y + 1.0 * p.x * p.x, p.z)).move((0, -0.375, 0.118))
        m.add(jaw, 'laton', 'mandibula')
        for i in range(11):
            x = (i - 5) * 0.034
            m.add(spike((x, -0.425 + x * x, 0.130), (x, -0.430 + x * x, 0.200), 0.017, 6, n=3), 'hueso', 'mandibula')
            if i < 10:
                m.add(spike((x + 0.017, -0.392 + x * x, 0.245), (x + 0.017, -0.405 + x * x, 0.178), 0.016, 6, n=3), 'hueso', C)
        # corona hecha con boquillas
        m.add(lathe([(0.175, 0.665), (0.200, 0.668), (0.205, 0.735), (0.190, 0.740), (0.178, 0.735)], 36).move((0, 0.05, 0)), 'laton', T)
        for i in range(8):
            a = TAU * i / 8
            o = Vector((0.193 * cos(a), 0.05 + 0.193 * sin(a), 0.72))
            d = Vector((cos(a) * 0.045, sin(a) * 0.045, 0.125))
            m.add(tube([o, o + d * 0.6, o + d], [0.034, 0.022, 0.005], 8), 'laton', T)
            m.add(ball(0.017, seg=10, rings=8).move(o + d), 'rojo' if i % 2 else 'cian', T)
        # manguera con boca de succión
        pts = curve(h, 60)
        m.add(tube(pts, lambda t: 0.052 + 0.007 * cos(t * 60 * pi), 12), 'goma', B.weights([f'manguera{i}' for i in range(4)] + [T], 0.05))
        d = (h[-1] - h[-2]).normalized()
        q = Vector((0, 0, 1)).rotation_difference(d).to_matrix()
        m.add(lathe([(0.050, 0), (0.060, 0.01), (0.060, 0.04), (0.115, 0.13), (0.120, 0.16), (0.104, 0.16), (0.05, 0.05), (0, 0.045)], 28).move(h[-1], q), 'laton', 'manguera3')
        for i in range(8):
            a = TAU * i / 8
            o = h[-1] + q @ Vector((0.108 * cos(a), 0.108 * sin(a), 0.15))
            m.add(spike(o, h[-1] + q @ Vector((0.060 * cos(a), 0.060 * sin(a), 0.20)), 0.018, 6, n=3), 'hueso', 'manguera3')
    B.put('cleanbot', cleanbot, reach=0.2)
    B.put('rogue', rogue, reach=0.2)
    B.put('rey', king, reach=0.25)

    def spin(a, k=1):
        B.turn('cepillo.L', rz=a * 2 * k)
        B.turn('cepillo.R', rz=-a * 2 * k)

    def hose(a, k, up=0.0):
        for i in range(4):
            B.turn(f'manguera{i}', rx=0.10 * k * sin(a - i) - up * 0.18, rz=0.13 * k * sin(a * 0.5 - i * 0.7))

    def idle(t):
        a = TAU * t
        for s, g in LR:
            B.turn('cepillo' + s, rz=g * TAU * 3 * t)
        B.shift('chasis', 0, 0, 0.004 * sin(a * 4))
        B.turn('torre', rz=0.10 * sin(a), rx=0.02 * sin(a * 2))
        B.shift('ojos', 0.018 * sin(a), 0, 0)
        B.turn('mandibula', rx=0.05 + 0.05 * sin(a * 2))
        hose(a * 2, 0.7)

    def walk(t):
        a = TAU * t
        for s, g in LR:
            B.turn('cepillo' + s, rz=g * a)
        B.turn('chasis', rx=0.03 * sin(a * 2), ry=0.025 * sin(a))
        B.turn('torre', rx=0.05 * sin(a * 2 - 0.6), ry=0.05 * sin(a - 0.6))
        hose(a, 1.2)

    def stalk(t):
        B.turn('chasis', rx=-0.14)
        B.turn('mandibula', rx=0.35)
        hose(0, 0, 1.6)

    def leap(t):
        B.turn('chasis', rx=0.12)
        B.turn('mandibula', rx=0.6)
        hose(0, 0, 0.6)

    def bite(t):
        B.turn('chasis', rx=0.10)
        B.turn('mandibula', rx=0.5)
        hose(0, 0, -0.8)

    def threat(t):
        a = TAU * t
        B.shift('chasis', 0.006 * sin(a * 12), 0, 0)
        B.turn('chasis', rx=-0.06)
        B.turn('mandibula', rx=0.35 + 0.25 * sin(a * 5))
        hose(a * 2, 1.0, 1.2)

    def dead(t):
        B.turn('chasis', ry=0.14, rx=0.05)
        B.turn('torre', rx=0.20, ry=0.12)
        B.turn('mandibula', rx=0.5)
        hose(0, 0, -1.3)
    finish(B, idle, walk, stalk, leap, bite, threat, dead)
    return B


SPECIES = dict(rata=rata, invasor=rasgador, insecto=insecto, glorp=glorp, babosa=babosa, reina=reina, robots=robots)
LOOK = {   # piel, acento, brillo: muestra para Blender; el juego aplica la paleta de cada nave
    'rata': ('#8a6a52', '#4a342a', '#ff3a1c'), 'invasor': ('#5a2f52', '#a2504a', '#ff6a1e'), 'insecto': ('#7a3d2a', '#c98a3a', '#c8ff3a'),
    'glorp': ('#5fc05a', '#3a7a3a', '#ffb52a'), 'babosa': ('#b99a4a', '#7a5a8a', '#b5ff5a'), 'reina': ('#6f8a4a', '#b8456a', '#ffd24a'), 'robots': ('#c23a58', '#ffd23f', '#ff3a1c'),
}


if __name__ == '__main__':
    which = [a for a in sys.argv[1:] if a in SPECIES] or list(SPECIES)
    for n in which:
        reset()
        for i, c in zip((3, 2, 6), LOOK[n]):
            SAMPLE[i] = int(c[1:], 16)
        SAMPLE[1] = 0x2fb6bd if n == 'robots' else SAMPLE[3]
        coll = collection(n)
        B = SPECIES[n](coll)
        if 'export' in sys.argv:
            B.ob.animation_data.action = None
            for pb in B.ob.pose.bones:
                pb.location, pb.rotation_quaternion, pb.scale = (0, 0, 0), (1, 0, 0, 0), (1, 1, 1)
            export([B.ob] + [o for o in coll.objects if o.type == 'MESH'], n, anim=True)
            B.ob.animation_data.action = bpy.data.actions[n if n != 'invasor' else 'invasor'].copy() if False else bpy.data.actions[f'{B.name}|reposo']
            save_blend('fauna_' + n)
        if 'ver' in sys.argv:
            for c, f in (('reposo', 10), ('amenaza', 6), ('andar', 5), ('salto', 0)) if 'todo' in sys.argv else (('amenaza', 6),):
                B.ob.animation_data.action = bpy.data.actions[f'{B.name}|{c}']
                if n == 'robots':
                    for o, x in (('cleanbot', -0.95), ('rogue', 0), ('rey', 1.05)):
                        ob = bpy.data.objects[o]
                        ob.parent = None
                        ob.location.x = x
                studio((1.5, -2.5, 1.65), (0, -0.02, 0.42), f'/home/claude/work/f_{n}_{c}.png', (620, 560), 16, 30 if n == 'robots' else 50, sun=5, frame=f, bg=(0.05, 0.07, 0.09))
