"""Bake the owner's two matching ALS crouch transitions as animation-only GLB.
Usage: blender -b -t 2 --python scripts/convert-crouch.py -- INPUT_DIR OUTPUT_GLB
INPUT_DIR must contain Correr.fbx, ALS_N_to_CLF.FBX and ALS_CLF_to_N.FBX.
"""
import bpy
import json
import math
import pathlib
import struct
import sys
import tempfile
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
source, output = map(pathlib.Path, args)
output.parent.mkdir(parents=True, exist_ok=True)


def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(source / name))
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    return arm, [o for o in bpy.context.scene.objects if o.type == 'MESH']


def signature(arm):
    return {b.name: (b.parent.name if b.parent else None, list(sum((tuple(row) for row in b.matrix_local), ())))
            for b in arm.data.bones}


def assert_same_rig(arm, expected):
    actual = signature(arm)
    assert actual.keys() == expected.keys(), "Mismatched bone names"
    for n, (parent, matrix) in actual.items():
        p, m = expected[n]
        assert parent == p and max(abs(a-b) for a,b in zip(matrix,m)) < .001, n


def capture(arm, meshes, frames):
    result = []
    scene = bpy.context.scene
    for f in frames:
        scene.frame_set(f)
        bpy.context.view_layer.update()
        minimum = math.inf
        deps = bpy.context.evaluated_depsgraph_get()
        for ob in meshes:
            ev = ob.evaluated_get(deps)
            me = ev.to_mesh()
            minimum = min(minimum, min((ev.matrix_world @ v.co).z for v in me.vertices))
            ev.to_mesh_clear()
        assert math.isfinite(minimum)
        # Preserve the actual pelvis rotations and crouch depth. Correct
        # millimetric sole penetration in the source, not the root motion.
        pelvis = arm.pose.bones['pelvis']
        mat = pelvis.matrix.copy()
        mat.translation += arm.matrix_world.inverted().to_3x3() @ Vector((0, 0, .0006-minimum))
        pelvis.matrix = mat
        bpy.context.view_layer.update()
        result.append({b.name: b.matrix_basis.decompose() for b in arm.pose.bones})
    return result


def export(arm, poses, name, dest):
    scene = bpy.context.scene
    arm.animation_data_clear()
    for previous in list(bpy.data.actions):
        bpy.data.actions.remove(previous)
    arm.animation_data_create()
    action = bpy.data.actions.new(name)
    arm.animation_data.action = action
    arm.location = (0, 0, 0)
    for i, pose in enumerate(poses, 1):
        for bone in arm.pose.bones:
            loc, quat, scale = pose[bone.name]
            bone.rotation_mode = 'QUATERNION'
            bone.location, bone.rotation_quaternion, bone.scale = loc, quat, scale
            for prop in ('location', 'rotation_quaternion', 'scale'):
                bone.keyframe_insert(prop, frame=i, group=bone.name)
    scene.frame_start, scene.frame_end = 1, len(poses)
    scene.render.fps = 30
    scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB', use_selection=True,
                               export_animations=True, export_animation_mode='ACTIONS',
                               export_force_sampling=True, export_optimize_animation_size=True,
                               export_anim_slide_to_zero=True)


def read_glb(path):
    blob = path.read_bytes()
    assert blob[:4] == b'glTF'
    n, typ = struct.unpack_from('<II', blob, 12)
    assert typ == 0x4e4f534a
    doc = json.loads(blob[20:20+n])
    size, typ = struct.unpack_from('<II', blob, 20+n)
    assert typ == 0x004e4942
    return doc, blob[28+n:28+n+size]


def merge(paths, names):
    doc, data = read_glb(paths[0])
    assert not doc.get('meshes') and len(doc['animations']) == 1
    doc['animations'][0]['name'] = names[0]
    node_map = {n['name']: i for i,n in enumerate(doc['nodes'])}
    for path,name in zip(paths[1:],names[1:]):
        j, more = read_glb(path)
        assert not j.get('meshes') and len(j['animations']) == 1
        mapping = {i: node_map[n['name']] for i,n in enumerate(j['nodes'])}
        assert len(mapping) == len(node_map)
        offset, view_base, accessor_base = len(data), len(doc['bufferViews']), len(doc['accessors'])
        assert offset % 4 == 0
        for view in j['bufferViews']:
            view['byteOffset'] = view.get('byteOffset', 0) + offset
            doc['bufferViews'].append(view)
        for accessor in j['accessors']:
            accessor['bufferView'] += view_base
            doc['accessors'].append(accessor)
        anim = j['animations'][0]
        anim['name'] = name
        for sampler in anim['samplers']:
            sampler['input'] += accessor_base
            sampler['output'] += accessor_base
        for channel in anim['channels']:
            channel['target']['node'] = mapping[channel['target']['node']]
        doc['animations'].append(anim)
        data += more
    doc['buffers'][0]['byteLength'] = len(data)
    content = json.dumps(doc,separators=(',',':')).encode()
    content += b' ' * ((-len(content)) % 4)
    size = 12+8+len(content)+8+len(data)
    output.write_bytes(struct.pack('<4sII', b'glTF',2,size)+struct.pack('<II',len(content),0x4e4f534a)+content+struct.pack('<II',len(data),0x004e4942)+data)


ref, _ = load('Correr.fbx')
expected = signature(ref)
assert len(expected) == 67
names = ['ALS_N_to_CLF','ALS_CLF_to_N','ALS_N_to_CLF_Light','ALS_CLF_to_N_Light']
with tempfile.TemporaryDirectory() as temp:
    paths = [pathlib.Path(temp) / (n+'.glb') for n in names]
    arm, meshes = load('ALS_N_to_CLF.FBX')
    assert_same_rig(arm, expected)
    a,b = map(int,arm.animation_data.action.frame_range)
    assert (a,b) == (1,32)
    down = capture(arm, meshes, range(a,b+1))
    light = down[:14]
    # Export each from a fresh copy of the imported rest rig so the
    # animated bind transforms and root scale remain identical.
    for idx,poses in [(0,down),(2,light),(3,list(reversed(light)))]:
        rig,_ = load('ALS_N_to_CLF.FBX')
        export(rig, poses, names[idx], paths[idx])
    rig, meshes = load('ALS_CLF_to_N.FBX')
    assert_same_rig(rig, expected)
    a,b = map(int,rig.animation_data.action.frame_range)
    assert (a,b) == (1,32)
    up = capture(rig, meshes, range(a,b+1))
    # Both vendor clips share an identical crouched endpoint.
    for n in expected:
        assert down[-1][n][1].rotation_difference(up[0][n][1]).angle < .01, n
    export(rig, up, names[1], paths[1])
    merge(paths, names)
print('WROTE',output,output.stat().st_size,flush=True)
