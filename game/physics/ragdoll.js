// Ragdoll AnimMan: formas/frames de PhysicsAsset em cm; solver em metros.
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./cannon.min.js'));
 else root.CriptaRagdoll=factory(root.CriptaCannon);
})(typeof window==='object'?window:globalThis,C=>{
 'use strict';
 const STEP=1/120,UNIT=30,DEG=Math.PI/180,STATIC=1,MAX_DISTANCE=20;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const cv=a=>new C.Vec3(...a);
 const cq=q=>new C.Quaternion(q.x,q.y,q.z,q.w);
 const qq=a=>new C.Quaternion(...a);
 const finite=v=>Number.isFinite(v.x)&&Number.isFinite(v.y)&&Number.isFinite(v.z);
 const massVolume=s=>s.type==='capsule'?Math.PI*s.radius*s.radius*s.length+4/3*Math.PI*s.radius**3:s.type==='sphere'?4/3*Math.PI*s.radius**3:s.type==='box'?s.size.reduce((a,b)=>a*b):s.volume;
 function frameQuat(THREE,f){
  const x=new THREE.Vector3(...f.primary).normalize(),y=new THREE.Vector3(...f.secondary);
  y.addScaledVector(x,-y.dot(x)).normalize();
  const z=new THREE.Vector3().crossVectors(x,y).normalize();
  return cq(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z)));
 }
 // Um limite angular unilateral com erro assinado, em vez de motor que
 // força o personagem à pose original após perder a consciência.
 class AngularLimit extends C.Equation{
  constructor(parent,child){super(parent,child,-120,120);this.error=0;this.setSpookParams(1e5,8,STEP);}
  constrain(axis,error,mode){
   this.enabled=mode!=='free';
   this.error=error;
   axis.negate(this.jacobianElementA.rotational);this.jacobianElementB.rotational.copy(axis);
   // Na região livre o limite não aplica torque. Eixos bloqueados são bilaterais.
   this.minForce=mode==='locked'?-120:error<0?0:-120;
   this.maxForce=mode==='locked'?120:error>0?0:120;
   if(mode!=='locked'&&Math.abs(error)<1e-6)this.enabled=false;
  }
  computeB(h){return -this.error*this.a-this.computeGW()*this.b-h*this.computeGiMf();}
 }
 function swingTwist(q){
  // q = swing * twist; twist em torno do eixo primário (X).
  if(q.w<0)q.set(-q.x,-q.y,-q.z,-q.w);
  const tw=new C.Quaternion(q.x,0,0,q.w);
  if(Math.hypot(tw.x,tw.w)<1e-8)tw.set(0,0,0,1);else tw.normalize();
  const sw=q.mult(tw.conjugate());const l=Math.hypot(sw.y,sw.z);
  const factor=l>1e-8?2*Math.atan2(l,Math.max(0,sw.w))/l:2;
  return [2*Math.atan2(tw.x,tw.w),sw.y*factor,sw.z*factor];
 }
 class Joint extends C.PointToPointConstraint{
  constructor(THREE,parent,child,data,scale){
   const a=cv(data.parentFrame.position).scale(scale).vsub(parent.center),b=cv(data.childFrame.position).scale(scale).vsub(child.center);
   super(parent.body,a,child.body,b,1e5);
   this.collideConnected=false;this.data=data;
   this.parentFrame=frameQuat(THREE,data.parentFrame);this.childFrame=frameQuat(THREE,data.childFrame);
   this.limits=[data.twist,data.swing2,data.swing1];
   this.angular=this.limits.map(()=>new AngularLimit(parent.body,child.body));this.equations.push(...this.angular);
   for(const e of this.equations.slice(0,3))e.setSpookParams(1e6,6,STEP);
  }
  angles(){
   const a=this.bodyA.quaternion.mult(this.parentFrame),b=this.bodyB.quaternion.mult(this.childFrame);
   return swingTwist(a.conjugate().mult(b));
  }
  update(){
   super.update();
   const a=this.bodyA.quaternion.mult(this.parentFrame),v=this.angles(),target=v.slice();
   for(let i=0;i<3;i++){
    const spec=this.limits[i],lim=spec.degrees*DEG;
    if(spec.mode!=='free')target[i]=clamp(v[i],-lim,lim);
   }
   // Cone elíptico: respeita as duas amplitudes de swing, inclusive quando uma é zero.
   const ly=this.limits[1],lz=this.limits[2];
   if(ly.mode==='limited'&&lz.mode==='limited'&&ly.degrees>0&&lz.degrees>0){
    const d=Math.hypot(v[1]/(ly.degrees*DEG),v[2]/(lz.degrees*DEG));
    if(d>1){target[1]=v[1]/d;target[2]=v[2]/d;}
   }
   const axes=[new C.Vec3(1,0,0),new C.Vec3(0,1,0),new C.Vec3(0,0,1)];
   for(let i=0;i<3;i++)this.angular[i].constrain(a.vmult(axes[i]),v[i]-target[i],this.limits[i].mode);
  }
 }
 function addShape(body,s,scale,center){
  const off=cv(s.center).scale(scale).vsub(center);
  if(s.type==='capsule'){
   const r=s.radius*scale,l=s.length*scale,axis=cv(s.axis);axis.normalize();
   if(l>1e-5){
    const q=new C.Quaternion();q.setFromVectors(new C.Vec3(0,1,0),axis);
    body.addShape(new C.Cylinder(r,r,l,12),off,q);
    body.addShape(new C.Sphere(r),off.vadd(axis.scale(l/2)));
    body.addShape(new C.Sphere(r),off.vadd(axis.scale(-l/2)));
   }else body.addShape(new C.Sphere(r),off);
  }else if(s.type==='box')body.addShape(new C.Box(cv(s.size).scale(scale/2)),off,qq(s.rotation));
  else if(s.type==='sphere')body.addShape(new C.Sphere(s.radius*scale),off);
  else if(s.type==='convex')body.addShape(new C.ConvexPolyhedron({vertices:s.vertices.map(v=>cv(v).scale(scale)),faces:s.faces}),off);
  else throw Error('Forma física não suportada: '+s.type);
 }
 // Pontos de suporte físicos para uma guarda antitunelamento de altura.
 // Cannon resolve contatos 3D; esta guarda cobre a travessia discreta de
 // uma face superior pela extremidade fina de um corpo em queda veloz.
 function supportPoints(d,scale,center){
  const points=[];
  for(const s of d.shapes){
   const off=cv(s.center).scale(scale).vsub(center);
   if(s.type==='capsule'){
    const axis=cv(s.axis);axis.normalize();
    const r=s.radius*scale;
    points.push({p:off.vadd(axis.scale(s.length*scale/2)),r},{p:off.vadd(axis.scale(-s.length*scale/2)),r});
   }else if(s.type==='sphere')points.push({p:off,r:s.radius*scale});
   else if(s.type==='box'){
    const q=qq(s.rotation);
    for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1]){
     const p=q.vmult(cv([x*s.size[0],y*s.size[1],z*s.size[2]]).scale(scale/2)).vadd(off);points.push({p,r:0});
    }
   }else if(s.type==='convex')for(const v of s.vertices)points.push({p:cv(v).scale(scale).vadd(off),r:0});
  }
  return points;
 }
 function supportGap(terrain,unit,p,r){
  if(r){
   const n=terrain.normal(p.x*unit,p.z*unit);
   p.x-=n[0]*r;p.y-=n[1]*r;p.z-=n[2]*r;
  }
  const floor=terrain.at(p.x*unit,p.z*unit)/unit;
  return {point:p,floor,gap:p.y-floor};
 }
 function enforceTerrain(terrain,unit,item,previous){
  const body=item.body;
  let penetration=0,side=false;
  for(const sample of item.supports){
   const point=body.quaternion.vmult(sample.p).vadd(body.position);
   const test=supportGap(terrain,unit,point,sample.r);
   if(test.gap>=-.008)continue;
   const old=supportGap(terrain,unit,previous.rotation.vmult(sample.p).vadd(previous.position),sample.r);
   // Se o ponto entrou pela face lateral de uma plataforma, não o
   // teletransporte para o topo. O solver físico resolve a parede.
   if(test.floor-old.floor>.28&&old.point.y<test.floor-.025){side=true;continue;}
   if(test.floor-old.floor<-.28&&test.gap>old.gap)continue;
   // Corrige contato com o piso apenas quando o ponto está sobre (ou
   // pouco abaixo) dele antes/depois do passo, não ao tocar a lateral.
   if(old.gap>-.30||test.gap>-.30)penetration=Math.max(penetration,-test.gap);
  }
  let moved=false;
  if(side){body.position.x=previous.position.x;body.position.z=previous.position.z;body.velocity.x*=.2;body.velocity.z*=.2;moved=true;}
  if(penetration>.008){
   body.position.y+=Math.min(.24,penetration-.002);
   if(body.velocity.y<0)body.velocity.y=0;
   moved=true;
  }
  if(moved){body.aabbNeedsUpdate=true;body.wakeUp();}
 }
 function buildTerrain(world,terrain,origin,unit,props=[]){
  // A mesma tesselação do mapa: cada quad superior vira um sólido
  // convexo com faces verticais até abaixo do piso inferior. Isso resolve
  // cápsula/caixa/convexo em rampas e bordas (trimesh não cobre todos).
  const geo=terrain.geometry(),area=geo.positions,reach=unit*MAX_DISTANCE,bottom=-2.5;
  let count=0,propCount=0;
  for(let i=0;i<area.length;i+=12){
   const p=Array.from({length:4},(_,j)=>Array.from(area.slice(i+j*3,i+j*3+3)));
   if(Math.abs(p[0][0]-p[1][0])>.001||Math.abs(p[2][0]-p[3][0])>.001||p[2][0]<=p[0][0]||p[1][2]<=p[0][2])continue;
   if(p[2][0]<origin.x*unit-reach||p[0][0]>origin.x*unit+reach||p[1][2]<origin.z*unit-reach||p[0][2]>origin.z*unit+reach)continue;
   const mx=(p[0][0]+p[2][0])/2/unit,mz=(p[0][2]+p[1][2])/2/unit;
   const top=[p[0],p[1],p[3],p[2]].map(([x,y,z])=>new C.Vec3(x/unit-mx,y/unit,z/unit-mz));
   const verts=top.concat(top.map(v=>new C.Vec3(v.x,bottom,v.z)));
   // As faces são orientadas para fora; cada sólido acompanha a rampa exata.
   const faces=[[0,1,2,3],[7,6,5,4],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
   const solid=new C.Body({mass:0,position:new C.Vec3(mx,0,mz),collisionFilterGroup:STATIC,shape:new C.ConvexPolyhedron({vertices:verts,faces})});
   world.addBody(solid);count++;
  }
  if(!count)throw Error('Sem terreno físico próximo ao personagem');
  // As paredes perimetrais sólidas, inclusive acima do topo das plataformas.
  const half=1800/unit,thick=.6;
  for(const [x,z,sx,sz] of [[half+thick,0,thick,half+thick],[-half-thick,0,thick,half+thick],[0,half+thick,half+thick,thick],[0,-half-thick,half+thick,thick]]){
   const wall=new C.Body({mass:0,position:new C.Vec3(x,8,z),collisionFilterGroup:STATIC,shape:new C.Box(new C.Vec3(sx,12,sz))});world.addBody(wall);
  }
  for(const prop of props){
   const pos=cv(prop.position).scale(1/unit),size=cv(prop.size).scale(1/unit);
   if(pos.distanceTo(origin)>MAX_DISTANCE||!finite(pos)||!finite(size)||Math.min(size.x,size.y,size.z)<=0)continue;
   const shape=prop.type==='jar'?new C.Cylinder(Math.max(size.x,size.z)/2,Math.max(size.x,size.z)/2,size.y,12):new C.Box(size.scale(.5));
   world.addBody(new C.Body({mass:0,position:pos,quaternion:qq(prop.rotation),collisionFilterGroup:STATIC,shape}));propCount++;
  }
  return {count,propCount};
 }
 function descendantsDistance(graph,a,b){
  if(graph.get(a)?.has(b))return 1;
  for(const n of graph.get(a)||[])if(graph.get(n)?.has(b))return 2;
  return 3;
 }
 function create(THREE,model,asset){
  if(!C||asset?.schema!==1||!asset.bodies?.length||!asset.joints?.length)throw Error('PhysicsAsset inválido');
  const definitions=asset.bodies.filter(b=>b.collision&&!b.kinematic),bones=new Map();
  for(const d of asset.bodies){
   const bone=model.getObjectByName(d.bone);
   if(!bone)throw Error('Osso físico ausente: '+d.bone);
   if(bones.has(d.bone))throw Error('Corpo duplicado: '+d.bone);
   bones.set(d.bone,bone);
  }
  const graph=new Map(definitions.map(d=>[d.bone,new Set()]));
  for(const j of asset.joints){
   if(!bones.has(j.parent)||!bones.has(j.child))throw Error('Restrição sem osso');
   if(graph.has(j.parent)&&graph.has(j.child)){graph.get(j.parent).add(j.child);graph.get(j.child).add(j.parent);}
  }
  if(definitions.length>29)throw Error('Muitos corpos para máscara física');
  const depth=bone=>{let d=0;for(let p=bone.parent;p;p=p.parent)d++;return d;};
  const hierarchy=definitions.slice().sort((a,b)=>depth(bones.get(a.bone))-depth(bones.get(b.bone)));
  let world=null,bodies=new Map(),joints=[],saved=[],accumulator=0,age=0,sleeping=false,unit=UNIT,origin=null,terrainCount=0,propCount=0,activeTerrain=null;
  const tempPos=new THREE.Vector3(),tempQ=new THREE.Quaternion(),tempScale=new THREE.Vector3(),parentQ=new THREE.Quaternion();
  function reset(){
   for(const s of saved){s.bone.position.copy(s.position);s.bone.quaternion.copy(s.rotation);s.bone.scale.copy(s.scale);}
   saved=[];world=null;bodies.clear();joints=[];accumulator=age=0;sleeping=false;terrainCount=propCount=0;activeTerrain=null;
   model.updateWorldMatrix(true,true);
  }
  function begin(terrain,options={}){
   if(world)return true;
   unit=options.unit||UNIT;
   model.updateWorldMatrix(true,true);
   saved=hierarchy.map(d=>{const bone=bones.get(d.bone);return {bone,position:bone.position.clone(),rotation:bone.quaternion.clone(),scale:bone.scale.clone()};});
   try{
    world=new C.World({gravity:new C.Vec3(0,-341/unit,0),allowSleep:true});
    world.broadphase=new C.SAPBroadphase(world);
    world.solver.iterations=28;world.solver.tolerance=.0005;
    world.defaultContactMaterial.friction=.65;world.defaultContactMaterial.restitution=.03;
    world.defaultContactMaterial.contactEquationStiffness=1e7;
    world.defaultContactMaterial.contactEquationRelaxation=5;
    const pelvis=bones.get('pelvis')||saved[0].bone;
    pelvis.getWorldPosition(tempPos);origin=cv(tempPos.toArray()).scale(1/unit);
    const built=buildTerrain(world,terrain,origin,unit,options.props);terrainCount=built.count;propCount=built.propCount;activeTerrain=terrain;
    const volume=definitions.reduce((n,d)=>n+d.shapes.reduce((v,s)=>v+massVolume(s),0),0);
    // Nenhuma massa explícita no T3D: distribuição por volumes, total 75 kg.
    const velocity=cv(options.velocity||[0,0,0]).scale(1/unit),push=cv(options.impulse||[0,0,0]);
    for(const [i,d] of definitions.entries()){
     const bone=bones.get(d.bone);
     bone.matrixWorld.decompose(tempPos,tempQ,tempScale);
     const scale=tempScale.x/unit;
     let localVolume=0,center=new C.Vec3();
     for(const s of d.shapes){const v=massVolume(s);center.vadd(cv(s.center).scale(v),center);localVolume+=v;}
     center.scale(scale/localVolume,center);
     const q=cq(tempQ),pos=cv(tempPos.toArray()).scale(1/unit).vadd(q.vmult(center));
     const body=new C.Body({mass:75*localVolume/volume,position:pos,quaternion:q,velocity:velocity.clone(),linearDamping:.22,angularDamping:clamp(1-Math.exp(-d.angularDamping*.065),.15,.96),allowSleep:true,sleepSpeedLimit:.12,sleepTimeLimit:.8,collisionFilterGroup:1<<(i+1),collisionFilterMask:-1});
     for(const s of d.shapes)addShape(body,s,scale,center);
     body.updateAABB();world.addBody(body);
     bodies.set(d.bone,{definition:d,bone,body,center,scale,supports:supportPoints(d,scale,center)});
    }
    // O export T3D não inclui a tabela de pares desativados do Chaos.
    // Exclui vizinhos de até dois elos e volumes já sobrepostos na pose de
    // entrada, para não causar explosões entre os colliders anatômicos.
    const all=[...bodies.values()];
    for(let i=0;i<all.length;i++)for(let k=i+1;k<all.length;k++){
     const a=all[i],b=all[k];
     if(descendantsDistance(graph,a.definition.bone,b.definition.bone)<=2||a.body.aabb.overlaps(b.body.aabb)){
      a.body.collisionFilterMask&=~b.body.collisionFilterGroup;b.body.collisionFilterMask&=~a.body.collisionFilterGroup;
     }
    }
    for(const spec of asset.joints){
     if(spec.linearFree)continue;
     const parent=bodies.get(spec.parent),child=bodies.get(spec.child);
     if(!parent||!child)continue;
     const j=new Joint(THREE,parent,child,spec,parent.scale);world.addConstraint(j);joints.push(j);
    }
    // Impulso de impacto aplicado ao tronco, em vez de deslocar a malha.
    const chest=bodies.get('spine_03')||bodies.get('pelvis');
    if(chest)chest.body.applyImpulse(push,new C.Vec3(0,.08,0));
    return true;
   }catch(e){reset();throw e;}
  }
  function sync(){
   for(const d of hierarchy){
    const {bone,body,center}=bodies.get(d.bone);
    const p=body.position.vsub(body.quaternion.vmult(center));
    tempPos.set(p.x*unit,p.y*unit,p.z*unit);tempQ.set(body.quaternion.x,body.quaternion.y,body.quaternion.z,body.quaternion.w);
    if(bone.parent){
     bone.parent.updateWorldMatrix(true,false);bone.parent.worldToLocal(tempPos);
     bone.parent.getWorldQuaternion(parentQ);tempQ.premultiply(parentQ.invert());
    }
    bone.position.copy(tempPos);bone.quaternion.copy(tempQ.normalize());
    bone.updateMatrixWorld(true);
   }
  }
  function update(dt){
   if(!world)return false;
   if(sleeping)return true;
   accumulator+=clamp(dt||0,0,.1);
   let steps=0;
   while(accumulator+1e-9>=STEP&&steps++<12){
    const previous=new Map([...bodies].map(([name,{body}])=>[name,{position:body.position.clone(),rotation:body.quaternion.clone()}]));
    world.step(STEP);age+=STEP;accumulator-=STEP;
    for(const [name,item] of bodies){
     const {body}=item;
     enforceTerrain(activeTerrain,unit,item,previous.get(name));
     if(!finite(body.position)||!finite(body.velocity)||!Number.isFinite(body.quaternion.w)||body.position.distanceTo(origin)>MAX_DISTANCE)throw Error('Ragdoll fora dos limites');
     const speed=body.velocity.length();if(speed>22)body.velocity.scale(22/speed,body.velocity);
     const spin=body.angularVelocity.length();if(spin>30)body.angularVelocity.scale(30/spin,body.angularVelocity);
    }
   }
   sync();
   if(age>1.5&&([...bodies.values()].every(({body})=>body.sleepState===C.Body.SLEEPING)||age>=8)){sleeping=true;accumulator=0;}
   return true;
  }
  function stats(){
   if(!world)return null;
   let maxAnchorError=0,maxJointError=0,minY=Infinity,maxY=-Infinity;
   for(const j of joints){
    const a=j.bodyA.pointToWorldFrame(j.pivotA),b=j.bodyB.pointToWorldFrame(j.pivotB);maxAnchorError=Math.max(maxAnchorError,a.distanceTo(b));
    j.angles().forEach((r,i)=>{const l=j.limits[i];if(l.mode!=='free')maxJointError=Math.max(maxJointError,Math.max(0,Math.abs(r)-l.degrees*DEG));});
   }
   for(const {body} of bodies.values()){body.updateAABB();minY=Math.min(minY,body.aabb.lowerBound.y);maxY=Math.max(maxY,body.aabb.upperBound.y);}
   return {bodyCount:bodies.size,jointCount:joints.length,terrainCount,propCount,age,sleeping,minY,maxY,maxAnchorError,maxJointError,pelvis:bodies.get('pelvis')?.body.position.toArray(),mass:[...bodies.values()].reduce((m,x)=>m+x.body.mass,0)};
  }
  return {begin,update,reset,stats,get active(){return !!world;},get center(){const pos=bodies.get('pelvis')?.body.position;return pos?[pos.x*unit,pos.y*unit,pos.z*unit]:null;},bodyCount:definitions.length,jointCount:asset.joints.filter(j=>!j.linearFree).length};
 }
 return {create};
});
