const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const THREE=require('three'),Cave=require('../game/terrain.js'),Ragdoll=require('../game/physics/ragdoll.js');
const game=path.resolve(__dirname,'../game'),assetDir=path.join(game,'assets/characters/shinobi');

test('PhysicsAsset do AnimMan conserva corpos, formas convexas, limites e raiz livre',async()=>{
 const asset=JSON.parse(await fs.readFile(path.join(assetDir,'physics.json'),'utf8'));
 assert.equal(asset.schema,1);assert.equal(asset.source,'AnimMan_PhysicsAsset.T3D');
 assert.equal(asset.bodies.length,21);assert.equal(asset.joints.length,20);
 const root=asset.bodies.find(b=>b.bone==='root');
 assert.ok(root.kinematic&&!root.collision);
 assert.ok(asset.joints.find(j=>j.parent==='root'&&j.child==='pelvis').linearFree);
 for(const side of ['l','r']){
  const foot=asset.bodies.find(b=>b.bone==='foot_'+side).shapes[0],hand=asset.bodies.find(b=>b.bone==='hand_'+side).shapes[0],leg=asset.bodies.find(b=>b.bone==='calf_'+side).shapes[0];
  assert.equal(foot.type,'convex');assert.ok(foot.vertices.length>100&&foot.faces.length>200&&foot.sourceVertexCount>=foot.vertices.length);
  assert.equal(hand.type,'box');assert.equal(leg.type,'capsule');assert.ok(Math.abs(leg.length-31.58668)<.001);
  const knee=asset.joints.find(j=>j.child==='calf_'+side);
  assert.equal(knee.swing1.degrees,60);assert.equal(knee.swing2.mode,'locked');assert.equal(knee.twist.mode,'locked');
 }
 assert.equal(asset.bodies.find(b=>b.bone==='spine_03').shapes.length,2);
});

test('ragdoll real no GLB: queda, rampa, parede, reset e animações preservadas',async()=>{
 global.THREE=THREE;global.window=global;global.self=global;global.CriptaRagdoll=Ragdoll;
 const prevFetch=global.fetch;
 try{
  require('three/examples/js/loaders/GLTFLoader.js');require('../game/character.js');
  const config=JSON.parse(await fs.readFile(path.join(assetDir,'character.json'),'utf8')),asset=JSON.parse(await fs.readFile(path.join(assetDir,config.physics),'utf8'));
  global.fetch=async url=>({ok:true,json:async()=>url.endsWith('physics.json')?asset:config});
  const loader=new THREE.GLTFLoader(),loaded=new Map();
  const rig=await global.loadShinobi(THREE,{loadAsync:async file=>{
   if(!loaded.has(file)){const data=await fs.readFile(path.join(game,file));loaded.set(file,await new Promise((resolve,reject)=>loader.parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'',resolve,reject)))}
   return loaded.get(file);
  }});
  assert.ok(rig.physicsReady);assert.equal(rig.physicsState,null);
  const hero=new THREE.Group();hero.scale.setScalar(30);hero.add(rig.root);hero.updateMatrixWorld(true);
  const terrain=Cave.generate(44),r=terrain.ramps[0],rx=(r.x0+r.x1)/2,rz=(r.z0+r.z1)/2;
  function bounds(){
   hero.updateMatrixWorld(true);
   const b=new THREE.Box3(),v=new THREE.Vector3();let minGap=Infinity;
   hero.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.geometry.attributes.position.count;i++){o.boneTransform(i,v).applyMatrix4(o.matrixWorld);b.expandByPoint(v);minGap=Math.min(minGap,v.y-terrain.at(v.x,v.z));}});
   return {b,minGap};
  }
  function step(n,dead,info={},moving=false,jumping=false,v=0){for(let i=0;i<n;i++)rig.update(1/60,moving,jumping,dead,v,info);}
  const scenarios=[
   {name:'plano',x:0,z:0,h:0,v:[0,0,0],impulse:[0,0,25],steps:160},
   {name:'queda alta',x:0,z:0,h:330,v:[0,-60,0],impulse:[12,0,18],steps:230},
   {name:'rampa',x:rx,z:rz,h:terrain.at(rx,rz),v:[20,0,20],impulse:[0,0,20],steps:180},
   {name:'parede',x:1785,z:0,h:terrain.at(1785,0),v:[90,0,0],impulse:[25,0,0],steps:180},
   {name:'props',x:0,z:0,h:0,v:[20,0,0],impulse:[25,0,0],steps:150,props:[{type:'chest',position:[22,8,0],size:[18,16,20],rotation:[0,0,0,1]},{type:'jar',position:[-40,7,8],size:[10,14,10],rotation:[0,0,0,1]}]}
  ];
  for(const q of scenarios){
   rig.reset();hero.position.set(q.x,q.h,q.z);hero.updateMatrixWorld(true);
   step(8,false,{},true);assert.equal(rig.animationState,'run');assert.equal(rig.physicsState,null);
   const alive=bounds();assert.ok(alive.b.max.y-alive.b.min.y>45);
   const info={terrain,velocity:q.v,impulse:q.impulse,props:q.props};
   step(1,true,info);assert.equal(rig.animationState,'ragdoll');
   const initial=rig.physicsState;assert.equal(initial.bodyCount,20);assert.equal(initial.jointCount,19);assert.ok(Math.abs(initial.mass-75)<.01);assert.ok(initial.maxAnchorError<.1);assert.equal(initial.propCount,q.props?.length||0);
   step(q.steps,true,{terrain});const final=rig.physicsState,{b,minGap}=bounds();
   assert.ok(final&&final.maxAnchorError<.10,q.name+': articulações separadas '+JSON.stringify(final));
   assert.ok(final.maxJointError<.28,q.name+': limite articular '+JSON.stringify(final));
   assert.ok(minGap>-3,q.name+': atravessou o piso '+minGap);
   assert.ok(b.max.y-b.min.y<32,q.name+': corpo não deitou');
   assert.ok(Math.abs(b.max.x)<=1803&&Math.abs(b.min.x)<=1803&&Math.abs(b.max.z)<=1803&&Math.abs(b.min.z)<=1803,q.name+': atravessou parede');
   if(q.name==='queda alta')assert.ok(rig.physicsCenter[1]<25,'queda de 330 unidades alcança o chão, sem tunelamento');
   rig.reset();assert.equal(rig.physicsState,null);assert.equal(rig.animationState,'idle');
   assert.ok(bounds().b.max.y-bounds().b.min.y>51,'reset recupera escala e pose em pé');
  }
  hero.position.set(0,0,0);rig.reset();step(20,false,{},true);step(7,false,{speedRatio:1,height:12},true,true,90);
  assert.match(rig.animationState,/^jumpRun/);assert.equal(rig.physicsState,null);
 }finally{global.fetch=prevFetch;delete global.THREE;delete global.window;delete global.self;delete global.loadShinobi;delete global.CriptaRagdoll;}
});
