"""Escena de presentación del protagonista con la fregona en las manos (retrato.blend)."""
import sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import traje
import equipo
from kit import *  # noqa: F403


def hold(rig, s, point, up, fingers):
    """Coloca la mano cerrada en torno a una barra: el pulgar mira a up."""
    g = 1 if s == '.L' else -1
    f0 = Vector((traje.AD.x * g, 0, traje.AD.z))
    t0 = Vector((0, -1, 0))
    n0 = traje.ARM @ Vector((-1, 0, 0))
    n0 = Vector((n0.x * g, n0.y, n0.z))
    sign = 1 if f0.cross(t0).dot(n0) > 0 else -1
    t1 = Vector(up).normalized()
    f1 = Vector(fingers)
    f1 = (f1 - t1 * f1.dot(t1)).normalized()
    n1 = f1.cross(t1) * sign
    a = Matrix((f0, t0, n0)).transposed()
    b = Matrix((f1, t1, n1)).transposed()
    rig.to('c_mano' + s, Vector(point) - f1 * 0.078 - n1 * 0.040)
    rig.turn('c_mano' + s, q=(b @ a.inverted()).to_quaternion())
    rig.turn('dedos' + s, ry=g * 1.45)
    rig.turn('yemas' + s, ry=g * 1.75)
    rig.turn('pulgar' + s, rz=-g * 0.2, rx=-0.55, ry=g * 0.9)


def scene():
    coll, arm, made = traje.build()
    traje.show(traje.HERO, made)
    c2, tools = equipo.build()
    keep = {'fregona', 'fregona_huesos', 'fregona_flecos'}
    for o in tools:
        if o.name not in keep:
            o.hide_render = o.hide_viewport = True
    by = {o.name: o for o in tools}
    rig = traje.Rig.__new__(traje.Rig)
    rig.ob = arm
    rig.rest = {b.name: b.matrix_local.to_3x3() for b in arm.data.bones}
    rig.head = {b.name: b.head_local.copy() for b in arm.data.bones}
    base, tip = Vector((0.13, -0.66, 0.02)), Vector((-0.155, -0.215, 1.13))
    ax = (tip - base).normalized()
    mop = by['fregona']
    mop.location = base
    mop.rotation_mode = 'QUATERNION'
    mop.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(ax)
    by['fregona_huesos'].location = base + Vector((0.03, -0.02, 0.0))
    rig.clear()
    rig.shift('cadera', (0.014, -0.004, -0.012))
    rig.turn('cadera', rx=0.04, rz=-0.06, ry=0.03)
    rig.turn('espalda', rx=0.07, rz=-0.10, ry=-0.03)
    rig.turn('pecho', rx=0.06, rz=-0.14)
    rig.turn('cabeza', rx=-0.05, rz=0.46, ry=0.04)
    for s, g in (('.L', 1), ('.R', -1)):
        rig.to('c_pie' + s, (g * 0.135, -0.05 if g > 0 else 0.045, 0.115))
        rig.turn('c_pie' + s, rz=g * 0.22)
    hold(rig, '.R', base + ax * 1.06, ax, (0.80, -0.50, 0.0))
    hold(rig, '.L', base + ax * 0.815, ax, (-0.80, -0.55, 0.1))
    arm.animation_data.action = None
    act = bpy.data.actions.new('posar')
    act.use_fake_user = True
    arm.animation_data.action = act
    rig.key(0)
    bpy.context.scene.frame_set(0)
    return arm


def lights(T=(0, -0.1, 0.8)):
    sc = bpy.context.scene
    T = Vector(T)
    for loc, e, c, s in (((1.9, -3.0, 2.6), 210, (1, 0.94, 0.86), 1.5), ((-2.6, -2.2, 1.5), 85, (0.62, 0.83, 1), 2.2),
                         ((2.2, 2.2, 2.0), 190, (0.30, 0.78, 1), 1.0), ((-2.4, 1.9, 1.7), 190, (1, 0.50, 0.18), 1.0)):
        ld = bpy.data.lights.new('Foco', 'AREA')
        ld.energy, ld.color, ld.size = e, c, s
        lo = bpy.data.objects.new('Foco', ld)
        lo.location = T + Vector(loc)
        lo.rotation_euler = (T - lo.location).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(lo)


def cameras():
    sc = bpy.context.scene
    out = []
    for n, loc, t in (('Frente', (1.42, -3.2, 1.36), (0.02, -0.17, 0.765)), ('Espalda', (-1.9, 2.9, 1.65), (0, -0.05, 0.76)), ('Detalle', (0.75, -1.75, 1.45), (-0.02, -0.03, 1.10))):
        cd = bpy.data.cameras.new(n)
        cd.lens = 58
        co = bpy.data.objects.new(n, cd)
        co.location = loc
        co.rotation_euler = (Vector(t) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(co)
        out.append(co)
    return out


def stage():
    sc = bpy.context.scene
    m = Model('plataforma')
    m.add(lathe([(0, -0.05), (0.92, -0.05), (0.95, -0.03), (0.95, -0.006), (0.90, 0.0), (0, 0.0)], 72), 'oscuro')
    m.add(ring(0.952, 0.008, 90, 6).move((0, 0, -0.02)), 'cian')
    for i in range(36):
        a = TAU * i / 36
        m.add(box(0.03, 0.006, 0.002, 0.001, 1).move((0.86 * math.cos(a), 0.86 * math.sin(a), 0.001), rot(0, 0, a)), 'ambar')
    m.build(rays=12)
    me = bpy.data.meshes.new('Suelo')
    me.from_pydata([(-12, -12, -0.05), (12, -12, -0.05), (12, 12, -0.05), (-12, 12, -0.05)], [], [(0, 1, 2, 3)])
    fo = bpy.data.objects.new('Suelo', me)
    fm = bpy.data.materials.new('Suelo')
    fm.use_nodes = True
    b = fm.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.030, 0.042, 0.055, 1)
    b.inputs['Roughness'].default_value = 0.28
    me.materials.append(fm)
    sc.collection.objects.link(fo)
    sc.world = bpy.data.worlds.new('Fondo')
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.030, 0.050, 0.070, 1)
    bg.inputs[1].default_value = 1.0
    sc.render.engine = 'CYCLES'
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Punchy'
    sc.view_settings.exposure = 0.55


if __name__ == '__main__':
    scene()
    stage()
    lights()
    cams = cameras()
    sc = bpy.context.scene
    sc.camera = cams[0]
    sc.render.resolution_x, sc.render.resolution_y = 1100, 1350
    if 'blend' in sys.argv:
        sc.cycles.samples = 256
        for im in bpy.data.images:
            if im.filepath:
                im.pack()
        save_blend('retrato')
    if 'ver' in sys.argv:
        sc.cycles.samples = 24
        sc.render.resolution_percentage = 55
        for c in (cams[:1] + cams[2:] if 'rapido' in sys.argv else cams):
            sc.camera = c
            sc.render.filepath = '/home/claude/work/r_%s.png' % c.name
            bpy.ops.render.render(write_still=True)
