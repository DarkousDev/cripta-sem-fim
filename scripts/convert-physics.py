"""Convert Unreal PhysicsAsset T3D into AnimMan's GLB bone-local coordinates.

Usage: python scripts/convert-physics.py AnimMan_PhysicsAsset.T3D game/assets/characters/shinobi/physics.json
Requires numpy and scipy for convex hull reconstruction; runtime needs neither.
"""
import hashlib
import json
import math
import re
import sys
from pathlib import Path
import numpy as np
from scipy.spatial import ConvexHull
from scipy.spatial.transform import Rotation

TOKEN = re.compile(r'"(?:[^"\\]|\\.)*"|[(),=]|[^\s(),=]+')
def parse(text):
    tokens = TOKEN.findall(text)
    i = 0
    def value():
        nonlocal i
        token = tokens[i]; i += 1
        if token == '(':
            items = []; fields = {}
            while tokens[i] != ')':
                if i+1 < len(tokens) and tokens[i+1] == '=':
                    key = tokens[i]; i += 2; fields[key] = value()
                else:
                    items.append(value())
                if tokens[i] == ',': i += 1
            i += 1
            if fields and items: raise ValueError("Mixed struct")
            return fields if fields else items
        if token.startswith('"'): return token[1:-1]
        if token in ('True','False'): return token == 'True'
        try: return float(token)
        except ValueError: return token
    result = value()
    if i != len(tokens): raise ValueError("Trailing data")
    return result

# Non-root FBX bone axes match (X,-Y,Z); root GLB has Y-up (X,Z,Y).
# Verified against the asset joint anchor positions and GLB bone translations.
M = np.diag([1., -1., 1.])
ROOT = np.array([[1.,0,0],[0,0,1],[0,1,0]])
def vec(a=None, defaults=(0,0,0), root=False):
    a = a or {}
    return (ROOT if root else M) @ np.array([a.get(k, d) for k,d in zip('XYZ',defaults)])
def xyz(a, defaults=(0,0,0)):
    return np.array([(a or {}).get(k,d) for k,d in zip('XYZ',defaults)])
def rot(a=None):
    a=a or {}
    # UE Rotator is yaw about Z, pitch about -Y, roll about -X.
    return M @ Rotation.from_euler('ZYX',[a.get('Yaw',0),-a.get('Pitch',0),-a.get('Roll',0)],degrees=True).as_matrix() @ M

def rounded(x):
    if isinstance(x,np.ndarray): return [rounded(v) for v in x.tolist()]
    if isinstance(x,(float,np.floating)): return round(float(x),7)
    if isinstance(x,list): return [rounded(v) for v in x]
    if isinstance(x,dict): return {k:rounded(v) for k,v in x.items()}
    return x

def shapes(geom,root):
    result=[]
    for e in geom.get('SphylElems',[]):
        result.append(dict(type='capsule',center=vec(e.get('Center'),root=root),axis=rot(e.get('Rotation')) @ np.array([0,0,1.]),radius=e['Radius'],length=e['Length']))
    for e in geom.get('BoxElems',[]):
        result.append(dict(type='box',center=vec(e.get('Center'),root=root),rotation=Rotation.from_matrix(rot(e.get('Rotation'))).as_quat(),size=xyz(e)))
    for e in geom.get('SphereElems',[]):
        result.append(dict(type='sphere',center=vec(e.get('Center'),root=root),radius=e['Radius']))
    for e in geom.get('ConvexElems',[]):
        t=e.get('Transform',{})
        scale=xyz(t.get('Scale3D'),(1,1,1))
        r=t.get('Rotation',{})
        q=[r.get(k,d) for k,d in zip('XYZW',(0,0,0,1))]
        qrot=Rotation.from_quat(q).as_matrix()
        pos=xyz(t.get('Translation'))
        points=np.array([M @ (qrot @ (xyz(v)*scale)+pos) for v in e['VertexData']])
        hull=ConvexHull(points)
        ids=list(hull.vertices); remap={v:i for i,v in enumerate(ids)}
        vertices=points[ids]; center=vertices.mean(axis=0)
        faces=[]
        for face in hull.simplices:
            a,b,c=points[face]
            if np.dot(np.cross(b-a,c-a),a-center)<0:face=face[[0,2,1]]
            faces.append([remap[v] for v in face])
        result.append(dict(type='convex',center=center,vertices=vertices-center,faces=faces,volume=float(hull.volume),sourceVertexCount=len(points)))
    return result

def convert(file):
    raw=file.read_bytes();text=raw.decode('utf-8-sig')
    bodies=[];joints=[]
    for block in re.findall(r'Begin Object Name="SkeletalBodySetup_\d+"[^\n]*\n(.*?)End Object',text,re.S):
        props={k:v.strip() for k,v in re.findall(r'^\s*(\w+)=(.*)$',block,re.M)}
        name=props['BoneName'].strip('"'); geom=parse(props['AggGeom'])
        instance=parse(props.get('DefaultInstance','()')); profile=parse(props.get('CurrentPhysicalAnimationProfile','()'))
        bodies.append(dict(bone=name,kinematic=props.get('PhysicsType')=='PhysType_Kinematic',collision=props.get('CollisionReponse')!='BodyCollision_Disabled',
                           angularDamping=instance.get('AngularDamping',0),physicalAnimation=profile.get('PhysicalAnimationData',{}),shapes=shapes(geom,name=='root')))
    for block in re.findall(r'Begin Object Name="PhysicsConstraintTemplate_\d+"[^\n]*\n(.*?)End Object',text,re.S):
        item=parse(re.search(r'DefaultInstance=(.*)',block).group(1)); profile=item['ProfileInstance']; cone=profile.get('ConeLimit',{});twist=profile.get('TwistLimit',{})
        def limit(d,prefix,motion,default):
            mode=d.get(motion,'ACM_Free')
            return dict(mode=mode.removeprefix('ACM_').lower(),degrees=0 if mode=='ACM_Locked' else d.get(prefix,default) if mode=='ACM_Limited' else 180)
        def frame(index):
            root=item[f'ConstraintBone{index}']=='root'
            return dict(position=vec(item.get(f'Pos{index}'),root=root),primary=vec(item.get(f'PriAxis{index}'),(1,0,0),root=root),secondary=vec(item.get(f'SecAxis{index}'),(0,1,0),root=root))
        linear=profile.get('LinearLimit',{})
        joints.append(dict(child=item['ConstraintBone1'],parent=item['ConstraintBone2'],childFrame=frame(1),parentFrame=frame(2),
                           swing1=limit(cone,'Swing1LimitDegrees','Swing1Motion',45),
                           swing2=limit(cone,'Swing2LimitDegrees','Swing2Motion',45),
                           twist=limit(twist,'TwistLimitDegrees','TwistMotion',45),
                           linearFree=all(linear.get(f'{a}Motion')=='LCM_Free' for a in 'XYZ'),sourceDrive=profile.get('AngularDrive',{})))
    if not bodies or not joints:raise ValueError('No physics bodies/constraints')
    return rounded(dict(schema=1,source=file.name,sourceSHA256=hashlib.sha256(raw).hexdigest(),units='bone-local centimeters, GLB axes',bodies=bodies,joints=joints))
if __name__=='__main__':
    Path(sys.argv[2]).write_text(json.dumps(convert(Path(sys.argv[1])),separators=(',',':'),ensure_ascii=False)+'\n')
