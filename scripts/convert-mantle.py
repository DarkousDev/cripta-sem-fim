"""Blender: blender -b --python scripts/convert-mantle.py -- /path/to/FBX-directory
Export only the animated skeleton, keeping authored poses and a separate root-motion curve."""
import bpy, sys, pathlib, json
base = pathlib.Path(__file__).resolve().parents[1]/'game/assets/characters/shinobi'
folder = pathlib.Path(sys.argv[sys.argv.index('--')+1])
config = json.loads((base/'character.json').read_text())
for state, name, seconds in [('mantleLowLH','ALS_N_Mantle_1m_LH',1.15),('mantleLowRH','ALS_N_Mantle_1m_RH',1.15),('mantleHigh','ALS_N_Mantle_2m',1.95)]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(folder/(name+'.FBX')))
    arm = next(o for o in bpy.context.scene.objects if o.type=='ARMATURE')
    action = arm.animation_data.action
    lo, hi = map(int,action.frame_range)
    samples = []
    for frame in range(lo,hi+1):
        bpy.context.scene.frame_set(frame)
        samples.append(arm.matrix_world.translation.copy())
    delta = samples[-1]-samples[0]
    forward, height = -delta.y, delta.z
    assert abs(forward-.65)<.01 and abs(height-(2 if state=='mantleHigh' else 1))<.01
    motion = [[round(-(v.y-samples[0].y)/forward,6),round((v.z-samples[0].z)/height,6)] for v in samples]
    for channel in list(action.fcurves):
        if channel.data_path=='location': action.fcurves.remove(channel)
    arm.location=(0,0,0)
    action.name=name
    for other in list(bpy.data.actions):
        if other!=action: bpy.data.actions.remove(other)
    bpy.context.scene.frame_set(lo)
    bpy.context.scene.frame_start=lo
    bpy.context.scene.frame_end=hi
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    bpy.context.view_layer.objects.active=arm
    dest='animations/'+state+'.glb'
    bpy.ops.export_scene.gltf(filepath=str(base/dest),export_format='GLB',use_selection=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_anim_slide_to_zero=True,export_optimize_animation_size=True)
    config['animations'][state]={'file':dest,'clip':name,'loop':False,'seconds':seconds,'motion':motion,'height':round(height,3),'forward':round(forward,3)}
    print(state, len(samples), 'bytes', (base/dest).stat().st_size,flush=True)
(base/'character.json').write_text(json.dumps(config,indent=2)+'\n')
