"""Lámina de control: los doce tripulantes con sus colores y accesorios."""
import sys
sys.path.insert(0, __file__.rsplit('/', 1)[0])
import traje
from kit import *  # noqa: F403

# (uniforme, acento, casco, piel, pelo, gorro, [piezas])
CREW = {
    'capitan': ('#2f4a9a', '#ffd23f', '#eef0ea', '#e8b48c', '#8d8a86', '#ffffff', ['cara', 'barba', 'pelo_corto', 'gorro_captain']),
    'cientifica': ('#e6ecf2', '#4ff0ff', '#e6ecf2', '#c98d63', '#3a2418', '#3a2418', ['cara', 'pelo_mono', 'gafas']),
    'ingeniero': ('#e8762c', '#ffd23f', '#f0a030', '#d9a077', '#4a2f1c', '#ffc32e', ['cara', 'pelo_corto', 'bigote', 'gorro_hardhat']),
    'cocinero': ('#f4f4f8', '#ff4d5a', '#f4f4f8', '#f2c49b', '#2e2018', '#ffffff', ['cara', 'bigote', 'pelo_corto', 'gorro_chef']),
    'turista': ('#ff5d9e', '#3ac6c6', '#ff86b6', '#f5c7a8', '#e8c35a', '#f5e6a8', ['cara', 'pelo_largo', 'gafas', 'gorro_sunhat']),
    'inspector': ('#6e7286', '#d8dcea', '#8b90a6', '#e3b495', '#2a2a35', '#2a2a35', ['cara', 'pelo_tupe', 'gafas']),
    'medica': ('#e8f4f8', '#ff4d5a', '#f4f8f8', '#a8714c', '#1c1418', '#ffffff', ['cara', 'pelo_largo', 'gorro_medic']),
    'seguridad': ('#4a6a44', '#5c7a52', '#55784c', '#d49a70', '#2a2016', '#3e5a3a', ['cara', 'pelo_corto', 'gorro_helmet']),
    'diplomatico': ('#8a4ad8', '#ffd23f', '#9a62e0', '#7ad88a', '#3a9a5a', '#7ad88a', ['cara_alien', 'gorro_alien']),
    'paranoico': ('#8a8a7a', '#c8a020', '#9a9a88', '#e8c0a0', '#8a7a6a', '#c8a020', ['cara', 'pelo_corto', 'gafas', 'gorro_beanie']),
    'contrabandista': ('#3a3040', '#5a3a1e', '#4a4252', '#b8865c', '#14101c', '#2a2a35', ['cara', 'barba', 'pelo_corto', 'gorro_beanie']),
    'robot': ('#7a86ad', '#4ff0ff', '#7a86ad', '#9aa4c0', '#56618a', '#56618a', ['cabeza_robot']),
}

coll, arm, made = traje.build()
by = {o.name: o for o in made}
clipn = ['reposo', 'trabajar', 'reposo', 'trabajar', 'panico', 'reposo', 'reposo', 'correr', 'reposo', 'panico', 'reposo', 'flotar']
for i, (n, (a, b, h, p, q, g, parts)) in enumerate(CREW.items()):
    col = [0, a, b, p, q, g, '#7df0ff', h]
    rig = arm.copy()
    rig.data = arm.data
    bpy.context.scene.collection.objects.link(rig)
    for pb in rig.pose.bones:
        for c in pb.constraints:
            if hasattr(c, 'target') and c.target == arm:
                c.target = rig
            if c.type == 'IK':
                c.pole_target = rig
    rig.location = ((i % 6 - 2.5) * 1.05, (i // 6) * 1.15 - 0.2, (i // 6) * 0.42)
    rig.animation_data_create()
    rig.animation_data.action = bpy.data.actions[clipn[i]]
    names = ['cuerpo', 'mochila', 'pantalla'] + ([] if n == 'robot' else ['casco', 'casco_vidrio']) + parts
    for x in names:
        o = by[x].copy()
        bpy.context.scene.collection.objects.link(o)
        o.parent = rig
        o.modifiers['Esqueleto'].object = rig
        for s, slot in enumerate(o.material_slots):
            m = MATS[slot.material.name]
            if m.paint and m.paint < 8:
                key = f'{slot.material.name}_{n}'
                ma = slot.material.copy()
                ma.name = key
                ma.node_tree.nodes['Tinte'].outputs[0].default_value = (*lin(col[m.paint]), 1)
                slot.link = 'OBJECT'
                slot.material = ma
for o in made:
    o.hide_render = True
bpy.context.scene.frame_set(6)
studio((0, -6.6, 2.4), (0, 0.2, 0.93), '/home/claude/work/r_crew.png', (1700, 900), 24, 40, sun=6, bg=(0.05, 0.07, 0.09))
