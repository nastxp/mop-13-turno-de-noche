"""Caja de herramientas de modelado de MOP-13 para Blender 5.x (sin interfaz).

Cada modelo se compone de piezas de malla con bisel y normales ponderadas. Al
cerrarlo se hornean en los vértices la oclusión, el desgaste de los cantos y la
mugre, de modo que el juego dibuja un personaje entero con un solo material.

Atributos que lee el sombreador de src/gfx/deck/models.ts:
  COLOR_0  rgb = color base con oclusión y desgaste · a = brillo propio
  _SURF    x = rugosidad · y = metal · z = cantidad de tinte · w = etiqueta / 256
           etiqueta = pintura * 16 + grano
Ejes de Blender: Z arriba, el frente mira a -Y. El exportador los pasa a Y arriba y +Z.
"""
import math
import os
import random

import bpy  # primero: el resto de módulos de Blender dependen de él
import bmesh
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector, noise
from mathutils.bvhtree import BVHTree

TAU = math.tau
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'glb')

# Zonas que el juego puede recolorear sin duplicar la malla.
PAINT = dict(none=0, uniforme=1, acento=2, piel=3, pelo=4, gorro=5, luz=6, casco=7, borde=8, franja=9)
# Capas del atlas de grano (ver grain.py).
GRAIN = dict(liso=0, tela=1, metal=2, quitina=3, goma=4, pelaje=5, carne=6, pintura=7)


def lin(c):
    if isinstance(c, str):
        c = int(c.lstrip('#'), 16)
    if isinstance(c, int):
        c = ((c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255)
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


class Mat:
    def __init__(self, color, rough=0.6, metal=0.0, paint='none', grain='liso', glow=0.0, wear=0.0, grime=0.5, scale=1.0, glass=False):
        self.color = lin(color)
        self.rough, self.metal, self.glow = rough, metal, glow
        self.paint, self.grain = PAINT[paint], GRAIN[grain]
        self.wear, self.grime, self.scale, self.glass = wear, grime, scale, glass


MATS = {
    # traje
    'mono': Mat(0xffffff, 0.86, 0, 'uniforme', 'tela', wear=0.28, grime=1.0, scale=5.5),
    'mono2': Mat(0xb9b9b9, 0.9, 0, 'uniforme', 'tela', wear=0.2, grime=1.0, scale=5.5),
    'coraza': Mat(0xffffff, 0.46, 0.05, 'uniforme', 'pintura', wear=0.85, grime=0.8, scale=2.2),
    'acento': Mat(0xffffff, 0.5, 0.05, 'acento', 'pintura', wear=0.7, grime=0.7, scale=2.2),
    'casco': Mat(0xffffff, 0.36, 0.08, 'casco', 'pintura', wear=0.75, grime=0.7, scale=2.2),
    'gorro': Mat(0xffffff, 0.75, 0, 'gorro', 'tela', wear=0.2, grime=0.6, scale=6),
    'gorro_duro': Mat(0xffffff, 0.4, 0.04, 'gorro', 'pintura', wear=0.7, grime=0.6, scale=2.2),
    'piel': Mat(0xffffff, 0.55, 0, 'piel', 'liso', grime=0.25),
    'pelo': Mat(0xffffff, 0.62, 0, 'pelo', 'pelaje', grime=0.6, scale=3),
    'reflectante': Mat(0xd6dde0, 0.34, 0.45, grain='tela', wear=0.35, grime=0.9, scale=5),
    'goma': Mat(0x20262c, 0.78, 0.0, grain='goma', wear=0.25, grime=0.4, scale=5),
    'negro': Mat(0x14181d, 0.62, 0.1, grain='tela', wear=0.35, grime=0.4, scale=5),
    'cuero': Mat(0x3a2c22, 0.7, 0.0, grain='carne', wear=0.45, grime=0.6, scale=2),
    'plastico': Mat(0x2a323a, 0.48, 0.05, grain='pintura', wear=0.5, grime=0.5, scale=2),
    'metal': Mat(0x8d9aa3, 0.36, 0.92, grain='metal', wear=0.4, grime=0.9, scale=1.6),
    'acero': Mat(0x59656f, 0.42, 0.9, grain='metal', wear=0.6, grime=0.9, scale=1.6),
    'oscuro': Mat(0x2b333b, 0.5, 0.75, grain='metal', wear=0.8, grime=0.7, scale=1.6),
    'cobre': Mat(0xb8693c, 0.38, 0.95, grain='metal', wear=0.5, grime=1.0, scale=1.6),
    'laton': Mat(0xd9a441, 0.34, 0.95, grain='metal', wear=0.5, grime=0.9, scale=1.6),
    'ambar': Mat(0xf2a51f, 0.45, 0.04, grain='pintura', wear=0.85, grime=0.8, scale=2.2),
    'rojo': Mat(0xc9321f, 0.45, 0.04, grain='pintura', wear=0.75, grime=0.8, scale=2.2),
    'azul': Mat(0x2c6fae, 0.45, 0.04, grain='pintura', wear=0.7, grime=0.8, scale=2.2),
    'verde': Mat(0x3f9a63, 0.45, 0.04, grain='pintura', wear=0.7, grime=0.8, scale=2.2),
    'blanco': Mat(0xe9ebe6, 0.42, 0.02, grain='pintura', wear=0.5, grime=0.9, scale=2.2),
    'loza': Mat(0xf1f3f1, 0.16, 0.0, grime=0.7),
    'visor': Mat(0x140d08, 0.07, 0.9),
    'cristal': Mat(0xbfe6f0, 0.05, 0.1, glass=True, grime=0),
    'ojo': Mat(0xf6f4ec, 0.18, 0, grime=0.1),
    'pupila': Mat(0x15100e, 0.1, 0, grime=0),
    'boca': Mat(0x5a1c1c, 0.4, 0, grime=0.2),
    'cian': Mat(0x7df0ff, 0.4, 0, glow=1.0, grime=0),
    'luz': Mat(0xffffff, 0.4, 0, 'luz', glow=1.0, grime=0),
    'luz_ambar': Mat(0xffa62e, 0.4, 0, glow=1.0, grime=0),
    'luz_roja': Mat(0xff3420, 0.4, 0, glow=1.0, grime=0),
    'luz_verde': Mat(0x5bff9d, 0.4, 0, glow=1.0, grime=0),
    'luz_blanca': Mat(0xfff0d8, 0.4, 0, glow=1.0, grime=0),
    'fleco': Mat(0xc9c5b4, 0.95, 0, grain='tela', grime=1.3, scale=6),
    'trapo': Mat(0xa3a08f, 0.95, 0, grain='tela', grime=1.2, scale=5),
    # nave
    'casco_nave': Mat(0xffffff, 0.5, 0.18, 'uniforme', 'pintura', wear=0.8, grime=1.0, scale=0.9),
    'borde_nave': Mat(0xffffff, 0.45, 0.5, 'borde', 'metal', wear=0.8, grime=1.0, scale=0.9),
    'franja_nave': Mat(0xffffff, 0.5, 0.05, 'franja', 'pintura', wear=0.9, grime=0.9, scale=0.9),
    'madera': Mat(0x8a5a35, 0.6, 0, grain='pelaje', wear=0.4, grime=0.9, scale=1.2),
    'tierra': Mat(0x2d2117, 0.98, 0, grain='carne', grime=0.6, scale=2),
    'hoja': Mat(0x4c9a3f, 0.55, 0, grime=0.8),
    'hoja2': Mat(0x7cc04a, 0.55, 0, grime=0.7),
    'tomate': Mat(0xe0412b, 0.28, 0, grime=0.4),
    'tela_cama': Mat(0xffffff, 0.92, 0, 'uniforme', 'tela', grime=0.9, scale=4),
    'sabana': Mat(0xdfe5e6, 0.9, 0, grain='tela', grime=0.8, scale=4),
    # fauna: el tono base llega como tinte por especie
    'pellejo': Mat(0xffffff, 0.5, 0, 'piel', 'carne', grime=1.0, scale=1.6),
    'quitina': Mat(0xffffff, 0.27, 0.22, 'piel', 'quitina', wear=0.35, grime=1.0, scale=1.5),
    'quitina2': Mat(0xffffff, 0.3, 0.2, 'acento', 'quitina', wear=0.35, grime=1.0, scale=1.5),
    'pelaje': Mat(0xffffff, 0.88, 0, 'piel', 'pelaje', grime=1.0, scale=2.4),
    'pelaje2': Mat(0xffffff, 0.92, 0, 'acento', 'pelaje', grime=1.0, scale=2.4),
    'tendon': Mat(0x8c2c37, 0.3, 0, grain='carne', grime=0.9, scale=2.5),
    'encia': Mat(0xa5323c, 0.16, 0, grain='carne', grime=0.9, scale=2.5),
    'garganta': Mat(0x2a0b12, 0.25, 0, grain='carne', grime=1.0, scale=2.5),
    'hueso': Mat(0xf0dcae, 0.34, 0, grain='carne', wear=0.0, grime=1.4, scale=1.2),
    'rosado': Mat(0xb96a66, 0.5, 0, grain='carne', grime=0.9, scale=2.5),
    'brillo': Mat(0xffffff, 0.3, 0, 'luz', glow=0.9, grime=0),
    'moho': Mat(0xffffff, 0.8, 0, 'acento', 'carne', grime=1.0, scale=2),
}


def V(*a):
    return Vector(a[0]) if len(a) == 1 else Vector(a)


def rot(rx=0, ry=0, rz=0):
    return Euler((rx, ry, rz), 'XYZ').to_matrix()


def fbm(p, s=1.0, o=3):
    return noise.fractal(Vector(p) * s, 1.0, 2.0, o) if o > 1 else noise.noise(Vector(p) * s)


def lerp(a, b, t):
    return a + (b - a) * t


def smooth(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a) if b != a else float(x >= b)))
    return t * t * (3 - 2 * t)


class Geo:
    """Malla ligera: vértices, caras y UV por esquina opcional."""

    def __init__(self, v, f, uv=None, sharp=52):
        self.v = [Vector(p) for p in v]
        self.f = [tuple(q) for q in f]
        self.uv = uv
        self.sharp = sharp

    def move(self, loc=(0, 0, 0), r=None, s=None):
        m = r if r is not None else Matrix.Identity(3)
        if isinstance(m, (tuple, list)):
            m = rot(*m)
        if s is not None:
            sv = Vector((s, s, s)) if isinstance(s, (int, float)) else Vector(s)
            m = m @ Matrix.Diagonal(sv)
        o = Vector(loc)
        self.v = [m @ p + o for p in self.v]
        if m.determinant() < 0:
            self.flip()
        return self

    def flip(self):
        self.f = [tuple(reversed(q)) for q in self.f]
        if self.uv:
            self.uv = [list(reversed(q)) for q in self.uv]
        return self

    def warp(self, fn):
        self.v = [Vector(fn(p)) for p in self.v]
        return self

    def mirror(self, axis=0):
        return self.copy().move(s=[-1 if i == axis else 1 for i in range(3)])

    def copy(self):
        return Geo([p.copy() for p in self.v], list(self.f), [list(q) for q in self.uv] if self.uv else None, self.sharp)

    def __add__(self, o):
        n = len(self.v)
        uv = None
        if self.uv and o.uv:
            uv = self.uv + o.uv
        return Geo(self.v + o.v, self.f + [tuple(i + n for i in q) for q in o.f], uv, self.sharp)

    def bm(self):
        b = bmesh.new()
        vs = [b.verts.new(p) for p in self.v]
        for q in self.f:
            try:
                b.faces.new([vs[i] for i in q])
            except ValueError:
                pass
        b.verts.index_update()
        b.faces.index_update()
        b.normal_update()
        return b


def from_bm(b, sharp=52):
    b.verts.index_update()
    g = Geo([v.co.copy() for v in b.verts], [tuple(v.index for v in f.verts) for f in b.faces], None, sharp)
    b.free()
    return g


# ---------------------------------------------------------------- primitivas

def box(w, d, h, r=0.012, seg=2, dice=0, sharp=52):
    b = bmesh.new()
    bmesh.ops.create_cube(b, size=1)
    bmesh.ops.scale(b, vec=(w, d, h), verts=b.verts)
    r = min(r, 0.49 * min(w, d, h))
    if r > 0:
        bmesh.ops.bevel(b, geom=list(b.edges), offset=r, segments=seg, profile=0.5, affect='EDGES')
    if dice:
        chop(b, dice)
    return from_bm(b, sharp)


def chop(b, size):
    """Trocea las caras grandes para que la oclusión por vértice tenga detalle."""
    for _ in range(5):
        long = [e for e in b.edges if e.calc_length() > size]
        if not long:
            break
        bmesh.ops.subdivide_edges(b, edges=long, cuts=1, use_grid_fill=True)


def dice(g, size):
    b = g.bm()
    chop(b, size)
    return from_bm(b, g.sharp)


def lathe(prof, seg=20, arc=TAU, sharp=52, start=0.0):
    """Perfil [(radio, z)] de abajo arriba en torno a Z."""
    closed = abs(arc - TAU) < 1e-6
    n = seg if closed else seg + 1
    v, f, uv = [], [], []
    ln = [0.0]
    for a, b in zip(prof, prof[1:]):
        ln.append(ln[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    rm = max(p[0] for p in prof)
    for r, z in prof:
        for i in range(n):
            a = start + arc * i / seg
            v.append((r * math.cos(a), r * math.sin(a), z))
    for j in range(len(prof) - 1):
        for i in range(seg):
            k = (i + 1) % n
            q = (j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i)
            t = [(arc * i / seg * rm, ln[j]), (arc * (i + 1) / seg * rm, ln[j]),
                 (arc * (i + 1) / seg * rm, ln[j + 1]), (arc * i / seg * rm, ln[j + 1])]
            keep = [m for m in range(4) if not any((Vector(v[q[m]]) - Vector(v[q[l]])).length < 1e-6 for l in range(m))]
            if len(keep) >= 3:
                f.append(tuple(q[m] for m in keep))
                uv.append([t[m] for m in keep])
    return weld(Geo(v, f, uv, sharp))


def weld(g, d=1e-5):
    key, remap, nv = {}, [], []
    for p in g.v:
        k = (round(p.x / d), round(p.y / d), round(p.z / d))
        if k not in key:
            key[k] = len(nv)
            nv.append(p)
        remap.append(key[k])
    nf, nuv = [], []
    for i, q in enumerate(g.f):
        m = [remap[j] for j in q]
        if len(set(m)) < 3:
            continue
        keep = [j for j in range(len(m)) if m[j] not in m[:j]]
        nf.append(tuple(m[j] for j in keep))
        if g.uv:
            nuv.append([g.uv[i][j] for j in keep])
    return Geo(nv, nf, nuv if g.uv else None, g.sharp)


def cyl(r, h, r2=None, seg=20, bev=0.006, sharp=52):
    r2 = r if r2 is None else r2
    b = min(bev, h * 0.45, r * 0.45, max(r2, 1e-4) * 0.45)
    return lathe([(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)], seg, sharp=sharp)


def ball(rx, ry=None, rz=None, seg=20, rings=12, sharp=180):
    ry = rx if ry is None else ry
    rz = rx if rz is None else rz
    g = lathe([(math.sin(math.pi * i / rings), -math.cos(math.pi * i / rings)) for i in range(rings + 1)], seg, sharp=sharp)
    m = max(rx, ry, rz)
    g.uv = [[(a * m, b * m) for a, b in q] for q in g.uv]
    return g.move(s=(rx, ry, rz))


def ring(R, r, seg=28, sides=8, arc=TAU, start=0.0):
    closed = abs(arc - TAU) < 1e-6
    n = seg if closed else seg + 1
    v, f, uv = [], [], []
    for i in range(n):
        a = start + arc * i / seg
        for j in range(sides):
            b = TAU * j / sides
            q = R + r * math.cos(b)
            v.append((q * math.cos(a), q * math.sin(a), r * math.sin(b)))
    for i in range(seg):
        k = (i + 1) % n
        for j in range(sides):
            l = (j + 1) % sides
            f.append((i * sides + j, k * sides + j, k * sides + l, i * sides + l))
            uv.append([(arc * i / seg * R, r * TAU * j / sides), (arc * (i + 1) / seg * R, r * TAU * j / sides),
                       (arc * (i + 1) / seg * R, r * TAU * (j + 1) / sides), (arc * i / seg * R, r * TAU * (j + 1) / sides)])
    if not closed:
        f.append(tuple(reversed(range(sides))))
        uv.append([(0, 0)] * sides)
        f.append(tuple((n - 1) * sides + j for j in range(sides)))
        uv.append([(0, 0)] * sides)
        # orientación hacia fuera
    return Geo(v, f, uv, 180 if closed else 60)


def skin(rows, uv_v=None, closed=True, caps=True, sharp=180, wide=1.0):
    """Une anillos de igual número de puntos. rows: lista de listas de Vector."""
    m = len(rows[0])
    v = [p for r in rows for p in r]
    f, uv = [], []
    if uv_v is None:
        uv_v = [0.0]
        for a, b in zip(rows, rows[1:]):
            uv_v.append(uv_v[-1] + sum((Vector(b[i]) - Vector(a[i])).length for i in range(m)) / m)
    for j in range(len(rows) - 1):
        for i in range(m if closed else m - 1):
            k = (i + 1) % m
            f.append((j * m + i, j * m + k, (j + 1) * m + k, (j + 1) * m + i))
            u0, u1 = wide * i / m, wide * (i + 1) / m
            uv.append([(u0, uv_v[j]), (u1, uv_v[j]), (u1, uv_v[j + 1]), (u0, uv_v[j + 1])])
    if caps and closed:
        for j, rev in ((0, True), (len(rows) - 1, False)):
            c = sum((Vector(p) for p in rows[j]), Vector()) / m
            v.append(c)
            q = len(v) - 1
            for i in range(m):
                k = (i + 1) % m
                f.append((q, j * m + k, j * m + i) if rev else (q, j * m + i, j * m + k))
                uv.append([(0.5, 0.5), (0, 0), (0.1, 0)])
    return weld(Geo(v, f, uv, sharp))


def frames(pts):
    pts = [Vector(p) for p in pts]
    tan = []
    for i in range(len(pts)):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        tan.append((b - a).normalized())
    up = Vector((0, 0, 1)) if abs(tan[0].z) < 0.9 else Vector((0, 1, 0))
    n = (up - tan[0] * up.dot(tan[0])).normalized()
    out = []
    for i, t in enumerate(tan):
        if i:
            q = tan[i - 1].rotation_difference(t)
            n = (q @ n)
            n = (n - t * n.dot(t)).normalized()
        out.append((pts[i], t, n, t.cross(n)))
    return out


def tube(pts, r, seg=10, caps=True, flat=1.0, sharp=180, fn=None):
    """Tubo por una curva. r: número, lista o función de t. flat aplasta el eje binormal."""
    fr = frames(pts)
    n = len(fr)
    rows = []
    rad = []
    for i, (p, t, a, b) in enumerate(fr):
        u = i / (n - 1)
        q = r(u) if callable(r) else (r[i] if isinstance(r, (list, tuple)) else r)
        rad.append(q)
        row = []
        for j in range(seg):
            w = TAU * j / seg
            k = q * (fn(u, w) if fn else 1)
            row.append(p + a * math.cos(w) * k + b * math.sin(w) * k * flat)
        rows.append(row)
    return skin(rows, caps=caps, sharp=sharp, wide=TAU * max(rad) if max(rad) > 0 else 1)


def curve(pts, n=12):
    """Catmull-Rom por los puntos dados."""
    P = [Vector(p) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    segs = len(P) - 3
    for i in range(n + 1):
        x = i / n * segs
        k = min(int(x), segs - 1)
        t = x - k
        a, b, c, d = P[k:k + 4]
        out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out


def spike(a, b, r, seg=8, bend=(0, 0, 0), n=6, power=0.8):
    a, b = Vector(a), Vector(b)
    mid = (a + b) / 2 + Vector(bend)
    pts = [a * (1 - t) ** 2 + mid * 2 * t * (1 - t) + b * t * t for t in [i / n for i in range(n + 1)]]
    return tube(pts, lambda t: r * max(0.02, (1 - t) ** power), seg)


def superellipse(cx, cy, z, rx, ry, p=2.4, n=28, tilt=0.0, back=None):
    """Anillo horizontal. back permite otra profundidad en la espalda (+Y)."""
    out = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        k = (abs(c) ** p + abs(s) ** p) ** (-1 / p)
        y = s * k * (back if back is not None and s > 0 else ry)
        out.append(Vector((cx + c * k * rx, cy + y, z + tilt * y)))
    return out


def plate(poly, depth, bev=0.006, seg=2, sharp=48, dice_=0):
    """Polígono en XZ (visto de frente) extruido hacia +Y desde y=0."""
    b = bmesh.new()
    front = [b.verts.new((x, 0, z)) for x, z in poly]
    f = b.faces.new(front)
    b.normal_update()
    if f.normal.y > 0:
        f.normal_flip()
    r = bmesh.ops.extrude_face_region(b, geom=[f])
    vs = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(b, vec=(0, depth, 0), verts=vs)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    if bev:
        ed = [e for e in b.edges if e.is_manifold and e.calc_face_angle(0) > 0.5]
        bmesh.ops.bevel(b, geom=ed, offset=bev, segments=seg, profile=0.5, affect='EDGES')
    bmesh.ops.triangulate(b, faces=[q for q in b.faces if len(q.verts) > 4])
    if dice_:
        chop(b, dice_)
    return from_bm(b, sharp)


def frame_plate(w, h, t, depth, bev=0.006, r=0.03):
    """Marco rectangular centrado en XZ, con hueco."""
    g = box(w, depth, t, bev).move((0, 0, h / 2 - t / 2)) + box(w, depth, t, bev).move((0, 0, -h / 2 + t / 2))
    g = g + box(t, depth, h - 2 * t + 0.004, bev).move((w / 2 - t / 2, 0, 0)) + box(t, depth, h - 2 * t + 0.004, bev).move((-w / 2 + t / 2, 0, 0))
    return g


def text(s, size=0.1, depth=0.004, align='CENTER'):
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body = s
    cu.size = size
    cu.extrude = depth / 2
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.resolution_u = 2
    ob = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = ob.evaluated_get(dg).to_mesh()
    g = Geo([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons], None, 40)
    ob.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    # de XY a plano frontal XZ mirando a -Y
    return g.move(r=(math.pi / 2, 0, 0))


def sheet(fn, nu, nv, sharp=180, double=True):
    v = [Vector(fn(i / nu, j / nv)) for j in range(nv + 1) for i in range(nu + 1)]
    f, uv = [], []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            f.append((a, a + 1, a + nu + 2, a + nu + 1))
            uv.append([(i / nu * 0.3, j / nv * 0.3), ((i + 1) / nu * 0.3, j / nv * 0.3), ((i + 1) / nu * 0.3, (j + 1) / nv * 0.3), (i / nu * 0.3, (j + 1) / nv * 0.3)])
    g = Geo(v, f, uv, sharp)
    if double:
        h = g.copy().flip()
        h.v = [p + Vector((0, 0, -0.0015)) for p in h.v]
        g = g + h
    else:
        # Una sola cara: siempre la de arriba, porque el juego descarta los reversos.
        a, b, _, d = (v[i] for i in f[len(f) // 2 + nu // 2])
        if (b - a).cross(d - a).z < 0:
            g.flip()
    return g


def fuse(geos, voxel=0.02, smooth_it=4, keep=None, sharp=180):
    """Fusiona volúmenes en una piel continua (remallado por vóxeles) y la simplifica."""
    acc = geos[0]
    for g in geos[1:]:
        a, b = acc.copy(), g.copy()
        a.uv = b.uv = None
        acc = a + b
    me = bpy.data.meshes.new('fuse')
    me.from_pydata(acc.v, [], acc.f)
    ob = bpy.data.objects.new('fuse', me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('r', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = voxel
    s = ob.modifiers.new('s', 'SMOOTH')
    s.factor = 0.5
    s.iterations = smooth_it
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    mesh = ev.to_mesh()
    g = Geo([v.co.copy() for v in mesh.vertices], [tuple(p.vertices) for p in mesh.polygons], None, sharp)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    if keep:
        g = simplify(g, keep)
    return g


def simplify(g, faces):
    me = bpy.data.meshes.new('d')
    me.from_pydata(g.v, [], g.f)
    ob = bpy.data.objects.new('d', me)
    bpy.context.scene.collection.objects.link(ob)
    tris = sum(len(q) - 2 for q in g.f)
    if tris > faces:
        m = ob.modifiers.new('d', 'DECIMATE')
        m.ratio = faces / tris
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    mesh = ev.to_mesh()
    h = Geo([v.co.copy() for v in mesh.vertices], [tuple(p.vertices) for p in mesh.polygons], None, g.sharp)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return h


def bumpy(g, fn):
    """Desplaza cada vértice por su normal: fn(posición, normal) -> distancia."""
    b = g.bm()
    b.verts.ensure_lookup_table()
    n = [v.normal.copy() for v in b.verts]
    b.free()
    g.v = [p + n[i] * fn(p, n[i]) for i, p in enumerate(g.v)] if len(n) == len(g.v) else g.v
    return g


# ---------------------------------------------------------------- modelo

class Model:
    """Conjunto de piezas con material, huesos y sombreado horneado en los vértices."""

    def __init__(self, name):
        self.name = name
        self.parts = []

    def add(self, g, mat, bone=None, tone=1.0, shade=None):
        """bone: nombre, dict de pesos o función(posición) -> dict. shade: función(p) -> multiplicador o color."""
        self.parts.append((g, mat, bone, tone, shade))
        return self

    def both(self, g, mat, bone=None, tone=1.0, shade=None):
        """Añade la pieza y su espejo. El sufijo .L pasa a .R."""
        self.add(g, mat, bone, tone, shade)
        flip = lambda n: n[:-2] + '.R' if n.endswith('.L') else n
        if callable(bone):
            other = lambda p: {flip(k): w for k, w in bone(Vector((-p[0], p[1], p[2]))).items()}
        elif isinstance(bone, dict):
            other = {flip(k): w for k, w in bone.items()}
        else:
            other = flip(bone) if bone else None
        sh = (lambda p: shade(Vector((-p[0], p[1], p[2])))) if shade else None
        self.add(g.mirror(0), mat, other, tone, sh)
        return self

    def build(self, collection=None, ground=False, rays=40, reach=0.45, seed=3, glass=False, extra=None, ao_floor=0.3):
        """Hornea y devuelve el objeto de Blender. glass elige las piezas transparentes o las opacas."""
        parts = [p for p in self.parts if MATS[p[1]].glass == glass]
        if not parts:
            return None
        verts, faces, norm, uvs, cols, surf, slots, weights = [], [], [], [], [], [], [], []
        solid = [p for p in self.parts if not MATS[p[1]].glass and MATS[p[1]].glow == 0]
        tv, tf = [], []
        for g, *_ in solid:
            n = len(tv)
            tv += g.v
            tf += [tuple(i + n for i in q) for q in g.f]
        for g in extra or []:
            n = len(tv)
            tv += g.v
            tf += [tuple(i + n for i in q) for q in g.f]
        if ground:
            n = len(tv)
            tv += [Vector((-9, -9, 0)), Vector((9, -9, 0)), Vector((9, 9, 0)), Vector((-9, 9, 0))]
            tf += [(n, n + 1, n + 2, n + 3)]
        tree = BVHTree.FromPolygons(tv, tf) if tf else None
        rng = random.Random(seed)
        hemi = []
        for i in range(rays):
            u, w = (i + 0.5) / rays, (i * 0.61803398875) % 1
            r = math.sqrt(u)
            hemi.append(Vector((r * math.cos(TAU * w), r * math.sin(TAU * w), math.sqrt(max(0, 1 - u)))))
        names = []
        for g, mname, bone, tone, shade in parts:
            m = MATS[mname]
            if mname not in names:
                names.append(mname)
            slot = names.index(mname)
            base = len(verts)
            b = g.bm()
            if len(b.faces) != len(g.f):
                g.uv = None
            b.verts.ensure_lookup_table()
            fn = [f.normal.copy() for f in b.faces]
            fa = [f.calc_area() for f in b.faces]
            b.faces.index_update()
            cosl = math.cos(math.radians(g.sharp))
            rough0 = m.rough
            for v in b.verts:
                p, nrm = v.co, v.normal
                if nrm.length < 0.5:
                    nrm = Vector((0, 0, 1))
                ao = 1.0
                if tree and m.glow == 0 and not m.glass:
                    q = Vector((0, 0, 1)).rotation_difference(nrm)
                    hit = 0.0
                    o = p + nrm * 0.004
                    for d in hemi:
                        r = tree.ray_cast(o, q @ d, reach)
                        if r[0] is not None:
                            hit += 1 - (r[3] / reach) ** 1.5 * 0.85
                    ao = 1 - hit / rays
                    ao = ao_floor + (1 - ao_floor) * max(0.0, ao) ** 1.05
                convex = 0.0
                k = 0
                for e in v.link_edges:
                    d = p - e.other_vert(v).co
                    if d.length > 1e-6:
                        convex += nrm.dot(d.normalized())
                        k += 1
                convex = convex / k if k else 0
                n1 = 0.5 + 0.5 * fbm(p, 9 + seed, 3)
                n2 = 0.5 + 0.5 * fbm(p + Vector((7, 3, 1)), 3.1, 3)
                col = np.array(m.color) * tone
                tint, rough, metal = 1.0 if m.paint else 0.0, rough0, m.metal
                if shade:
                    s = shade(p)
                    col = col * (np.array(s) if hasattr(s, '__len__') else s)
                if m.wear and convex > 0.06:
                    w = smooth(0.42, 0.7, n1 + convex * 0.9 - 0.22) * m.wear
                    bare = np.array([0.42, 0.43, 0.43]) if m.grain != GRAIN['tela'] else col * 0 + 0.52
                    if m.grain in (GRAIN['tela'], GRAIN['goma']):
                        col = col * (1 + 0.5 * w)
                    else:
                        col = col * (1 - w) + bare * w
                        tint *= 1 - w
                        metal = metal + (0.85 - metal) * w
                        rough = rough + (0.34 - rough) * w * 0.8
                if m.grain == GRAIN['tela'] and m.paint:
                    # lamparones y salpicaduras del oficio
                    st = smooth(0.60, 0.78, 0.5 + 0.5 * fbm(p + Vector((2, 8, 5)), 5.5, 4)) + 0.8 * smooth(0.70, 0.80, n1)
                    st = min(1, st) * 0.55
                    col = col * (1 - st) + col * np.array([0.30, 0.25, 0.20]) * st
                    rough = min(1, rough + 0.05 * st)
                if m.grime:
                    dirt = min(1.0, m.grime * ((1 - ao) * 0.62 + max(0, n2 - 0.6) * 0.75))
                    col = col * (1 - 0.42 * dirt) + np.array([0.028, 0.022, 0.017]) * dirt * 0.5
                    rough = min(1, rough + 0.22 * dirt)
                    metal *= 1 - 0.4 * dirt
                col = col * (0.93 + 0.14 * n1) if m.glow == 0 else col
                col = np.clip(col * ao, 0, 1)
                verts.append(p.copy())
                cols.append((*col, m.glow))
                surf.append((rough, metal, tint, (m.paint * 16 + m.grain) / 256))
                w = bone(p) if callable(bone) else bone
                weights.append(w if isinstance(w, dict) else ({w: 1.0} if w else {}))
            bverts = b.verts
            for i, f in enumerate(b.faces):
                faces.append(tuple(v.index + base for v in f.verts))
                slots.append(slot)
                nf = fn[i]
                ax = max(range(3), key=lambda a: abs(nf[a]))
                for j, v in enumerate(f.verts):
                    acc = Vector()
                    for lf in v.link_faces:
                        nn = fn[lf.index]
                        if nn.dot(nf) >= cosl:
                            acc += nn * fa[lf.index]
                    norm.append(acc.normalized() if acc.length > 1e-12 else nf)
                    if g.uv:
                        u, w = g.uv[i][j] if len(b.faces) == len(g.f) else (0, 0)
                    else:
                        c = v.co
                        u, w = ((c.y, c.z), (c.x, c.z), (c.x, c.y))[ax]
                    # dentro de [0, 1] para poder cuantizarlo; el sombreador deshace la escala
                    uvs.append((u * m.scale / 32 + 0.5, w * m.scale / 32 + 0.5))
            b.free()
        me = bpy.data.meshes.new(self.name)
        me.from_pydata(verts, [], faces)
        me.polygons.foreach_set('use_smooth', [True] * len(faces))
        me.polygons.foreach_set('material_index', slots)
        uvl = me.uv_layers.new(name='UVMap')
        uvl.data.foreach_set('uv', np.array(uvs, np.float32).ravel())
        c = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
        c.data.foreach_set('color', np.array(cols, np.float32).ravel())
        s = me.attributes.new('_SURF', 'FLOAT_COLOR', 'POINT')
        s.data.foreach_set('color', np.array(surf, np.float32).ravel())
        me.color_attributes.active_color_index = 0
        me.color_attributes.render_color_index = 0
        if len(me.loops) != len(norm):
            print('  aviso: malla corregida en', self.name, len(me.loops), len(norm))
        else:
            me.update()
            cn = me.attributes.new('custom_normal', 'FLOAT_VECTOR', 'CORNER')
            cn.data.foreach_set('vector', np.array([tuple(n) for n in norm], np.float32).ravel())
        for n in names:
            me.materials.append(material(n))
        ob = bpy.data.objects.new(self.name, me)
        (collection or bpy.context.scene.collection).objects.link(ob)
        groups = {}
        for i, w in enumerate(weights):
            tot = sum(w.values()) or 1
            for k, x in w.items():
                if x / tot > 0.004:
                    groups.setdefault(k, []).append((i, x / tot))
        for k, lst in groups.items():
            vg = ob.vertex_groups.new(name=k)
            for i, x in lst:
                vg.add([i], x, 'REPLACE')
        return ob


# Tintes de muestra para ver los modelos en Blender. En el juego llegan de cada tripulante o nave.
SAMPLE = {1: 0xf2ac22, 2: 0xe9ebe6, 3: 0xe9b08a, 4: 0x4a2f20, 5: 0xf2ac22, 6: 0x7df0ff, 7: 0xf2ac22, 8: 0xbfcfdd, 9: 0x375c86}


def material(name):
    """Principled que interpreta los atributos horneados igual que el juego."""
    m = MATS[name]
    ma = bpy.data.materials.get(name)
    if ma:
        return ma
    ma = bpy.data.materials.new(name)
    ma.use_nodes = True
    nt = ma.node_tree
    bs = nt.nodes['Principled BSDF']
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Color'
    at = nt.nodes.new('ShaderNodeAttribute')
    at.attribute_name = '_SURF'
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(at.outputs['Color'], sep.inputs[0])
    out = col.outputs[0]
    if m.paint:
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        nt.links.new(sep.outputs[2], mix.inputs['Factor'])
        nt.links.new(out, mix.inputs[6])
        rgb = nt.nodes.new('ShaderNodeRGB')
        rgb.label = 'Tinte'
        rgb.name = 'Tinte'
        rgb.outputs[0].default_value = (*lin(SAMPLE[m.paint]), 1)
        nt.links.new(rgb.outputs[0], mix.inputs[7])
        out = mix.outputs[2]
    nt.links.new(out, bs.inputs['Base Color'])
    nt.links.new(sep.outputs[0], bs.inputs['Roughness'])
    nt.links.new(sep.outputs[1], bs.inputs['Metallic'])
    if m.glow:
        nt.links.new(out, bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value = 3.5 * m.glow
    if m.glass:
        bs.inputs['Transmission Weight'].default_value = 0.92
        bs.inputs['Roughness'].default_value = 0.03
        for l in list(bs.inputs['Roughness'].links):
            nt.links.remove(l)
        bs.inputs['IOR'].default_value = 1.05
    tex = GRAINS.get(m.grain)
    if tex:
        im = nt.nodes.new('ShaderNodeTexImage')
        im.image = tex
        uv = nt.nodes.new('ShaderNodeUVMap')
        big = nt.nodes.new('ShaderNodeVectorMath')
        big.operation = 'SCALE'
        big.inputs['Scale'].default_value = 32
        nt.links.new(uv.outputs[0], big.inputs[0])
        nt.links.new(big.outputs[0], im.inputs[0])
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.7
        nt.links.new(im.outputs[0], nm.inputs['Color'])
        nt.links.new(nm.outputs[0], bs.inputs['Normal'])
    return ma


GRAINS = {}


def load_grains():
    d = os.path.join(ROOT, 'grano')
    for n, i in GRAIN.items():
        p = os.path.join(d, n + '.png')
        if i and os.path.exists(p):
            im = bpy.data.images.load(p, check_existing=True)
            im.colorspace_settings.name = 'Non-Color'
            GRAINS[i] = im


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    GRAINS.clear()
    load_grains()
    sc = bpy.context.scene
    sc.render.fps = 30
    return sc


def collection(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(c)
    return c


# ---------------------------------------------------------------- esqueleto

def armature(name, bones, coll=None):
    """bones: {nombre: (cabeza, cola, padre, deforma)}"""
    ad = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, ad)
    (coll or bpy.context.scene.collection).objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for n, (h, t, par, deform) in bones.items():
        b = ad.edit_bones.new(n)
        b.head, b.tail = h, t
        b.use_deform = deform
        if par:
            b.parent = ad.edit_bones[par]
    bpy.ops.object.mode_set(mode='OBJECT')
    ad.display_type = 'STICK'
    for pb in ob.pose.bones:
        pb.rotation_mode = 'QUATERNION'
    return ob


def bind(ob, arm):
    ob.parent = arm
    m = ob.modifiers.new('Esqueleto', 'ARMATURE')
    m.object = arm


def segment_weights(segs, soft=0.06):
    """Reparte por cercanía a segmentos de hueso [(nombre, a, b)] con transición suave."""
    S = [(n, Vector(a), Vector(b)) for n, a, b in segs]

    def fn(p):
        p = Vector(p)
        d = []
        for n, a, b in S:
            ab = b - a
            t = max(0, min(1, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
            d.append(((p - (a + ab * t)).length, n))
        m = min(d)[0]
        w = {}
        for x, n in d:
            k = math.exp(-((x - m) / soft) ** 2 * 3)
            if k > 0.02:
                w[n] = w.get(n, 0) + k
        top = sorted(w.items(), key=lambda q: -q[1])[:4]
        return dict(top)
    return fn


# ---------------------------------------------------------------- salida

def export(objs, name, anim=False, folder=None):
    """GLB con un único material opaco y otro de vidrio. La edición se conserva en el .blend."""
    folder = folder or OUT
    os.makedirs(folder, exist_ok=True)
    keep = {}
    stubs = {}
    for k in ('mop', 'vidrio'):
        stubs[k] = bpy.data.materials.get('_' + k) or bpy.data.materials.new('_' + k)
    for ob in objs:
        if ob.type != 'MESH':
            continue
        me = ob.data
        idx = np.zeros(len(me.polygons), np.int32)
        me.polygons.foreach_get('material_index', idx)
        keep[ob.name] = (list(me.materials), idx.copy())
        glass = any(MATS[m.name].glass for m in me.materials if m and m.name in MATS)
        me.materials.clear()
        me.materials.append(stubs['vidrio' if glass else 'mop'])
        me.polygons.foreach_set('material_index', np.zeros(len(idx), np.int32))
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objs:
        ob.hide_set(False)
        ob.select_set(True)
    path = os.path.join(folder, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_yup=True,
        export_attributes=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True, export_materials='EXPORT', export_extras=False,
        export_normals=True, export_tangents=False, export_apply=False, export_skins=True, export_def_bones=True,
        export_animations=anim, export_animation_mode='ACTIONS', export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_optimize_animation_keep_anim_armature=False,
        export_rest_position_armature=True, export_influence_nb=4, export_morph=False, export_lights=False, export_cameras=False,
    )
    for ob in objs:
        if ob.name in keep:
            mats, idx = keep[ob.name]
            ob.data.materials.clear()
            for m in mats:
                ob.data.materials.append(m)
            ob.data.polygons.foreach_set('material_index', idx)
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == 'MESH')
    print(f'· {name}.glb  {tris} triángulos  {os.path.getsize(path) // 1024} KB')
    return path


def save_blend(name):
    p = os.path.join(ROOT, name + '.blend')
    bpy.ops.wm.save_as_mainfile(filepath=p, compress=True, copy=True)


def studio(cam, target, out, size=(900, 900), samples=24, lens=55, floor=True, bg=(0.018, 0.026, 0.036), sun=3.0, frame=None):
    """Imagen de control con Cycles."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.resolution_x, sc.render.resolution_y = size
    if frame is not None:
        sc.frame_set(frame)
    made = []
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    bgn = sc.world.node_tree.nodes.get('Background') or sc.world.node_tree.nodes.new('ShaderNodeBackground')
    bgn.inputs[0].default_value = (*bg, 1)
    bgn.inputs[1].default_value = 1.6
    cd = bpy.data.cameras.new('c')
    cd.lens = lens
    co = bpy.data.objects.new('c', cd)
    co.location = cam
    co.rotation_euler = (Vector(target) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(co)
    sc.camera = co
    made.append(co)
    T = Vector(target)
    for loc, e, c, s in (((-2.6, -3.2, 3.6), 120 * sun / 3, (1, 0.93, 0.84), 1.6), ((2.8, 1.6, 2.2), 130, (0.35, 0.8, 1), 1.0),
                         ((-2.4, 2.2, 1.4), 70, (1, 0.45, 0.16), 0.8), ((1.6, -3.4, 1.0), 26, (0.7, 0.85, 1), 2.0)):
        ld = bpy.data.lights.new('l', 'AREA')
        ld.energy, ld.color, ld.size = e, c, s
        lo = bpy.data.objects.new('l', ld)
        lo.location = T + Vector(loc)
        lo.rotation_euler = (T - lo.location).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(lo)
        made.append(lo)
    if floor:
        me = bpy.data.meshes.new('f')
        me.from_pydata([(-9, -9, -0.001), (9, -9, -0.001), (9, 9, -0.001), (-9, 9, -0.001)], [], [(0, 1, 2, 3)])
        fo = bpy.data.objects.new('f', me)
        fm = bpy.data.materials.new('f')
        fm.use_nodes = True
        fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.065, 0.08, 1)
        fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.35
        me.materials.append(fm)
        sc.collection.objects.link(fo)
        made.append(fo)
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    for o in made:
        bpy.data.objects.remove(o)
