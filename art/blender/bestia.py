"""Esqueleto y animación de las criaturas: extremidades con cinemática inversa y clips por instinto."""
import bpy
from mathutils import Euler, Quaternion, Vector

from kit import *  # noqa: F403
from traje import pole_angle


class Beast:
    def __init__(self, name, coll):
        self.name, self.coll = name, coll
        self.b, self.limbs, self.segs = {}, [], []

    def bone(self, n, a, b, parent=None, deform=True):
        self.b[n] = (tuple(a), tuple(b), parent, deform)
        if deform:
            self.segs.append((n, a, b))
        return self

    def limb(self, n, a, b, c, parent, tip=None):
        """Dos segmentos con control en la punta. El codo o la rodilla ya viene doblado."""
        a, b, c = Vector(a), Vector(b), Vector(c)
        self.bone(n + '_1', a, b, parent)
        self.bone(n + '_2', b, c, n + '_1')
        mid = a + (c - a) * ((b - a).dot(c - a) / (c - a).length_squared)
        d = (b - mid).normalized()
        self.b['c_' + n] = (tuple(c), tuple(c + Vector((0, 0.06, 0))), 'raiz', False)
        self.b['p_' + n] = (tuple(b + d * 0.45), tuple(b + d * 0.45 + Vector((0, 0, 0.05))), parent, False)
        self.limbs.append(n)
        return self

    def weights(self, only=None, soft=0.05):
        return segment_weights([s for s in self.segs if not only or s[0] in only], soft)

    def rig(self):
        self.ob = armature(self.name, self.b, self.coll)
        for n in self.limbs:
            c = self.ob.pose.bones[n + '_2'].constraints.new('IK')
            c.target, c.subtarget, c.chain_count = self.ob, 'c_' + n, 2
            c.pole_target, c.pole_subtarget = self.ob, 'p_' + n
            pole_angle(self.ob, c, n + '_1')
        self.rest = {b.name: b.matrix_local.to_3x3() for b in self.ob.data.bones}
        self.head = {b.name: b.head_local.copy() for b in self.ob.data.bones}
        return self.ob

    def turn(self, n, rx=0, ry=0, rz=0):
        m = self.rest[n]
        self.ob.pose.bones[n].rotation_quaternion = (m.inverted() @ Euler((rx, ry, rz)).to_matrix() @ m).to_quaternion()

    def shift(self, n, *d):
        self.ob.pose.bones[n].location = self.rest[n].inverted() @ Vector(d)

    def size(self, n, *s):
        """Escala en ejes del cuerpo; solo para huesos alineados con ellos."""
        m = self.rest[n]
        v = m.inverted() @ Vector(s)
        self.ob.pose.bones[n].scale = tuple(abs(x) for x in v)

    def clip(self, name, frames, pose, step=2):
        act = bpy.data.actions.new(f'{self.name}|{name}')
        act.use_fake_user = True
        if not self.ob.animation_data:
            self.ob.animation_data_create()
        self.ob.animation_data.action = act
        for f in range(0, frames + 1, step):
            for b in self.ob.pose.bones:
                b.location, b.rotation_quaternion, b.scale = (0, 0, 0), (1, 0, 0, 0), (1, 1, 1)
            pose(f / frames)
            for b in self.ob.pose.bones:
                b.keyframe_insert('rotation_quaternion', frame=f)
                b.keyframe_insert('location', frame=f)
                b.keyframe_insert('scale', frame=f)
        act.frame_range = (0, frames)
        act.use_frame_range = True

    def put(self, name, fn, **kw):
        m = Model(name)
        fn(m)
        ob = m.build(self.coll, **kw)
        ob.name = ob.data.name = name
        bind(ob, self.ob)
        return ob
