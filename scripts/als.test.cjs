const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const A=require('../game/als.js'),T=global.THREE=require('three');
global.self=global.window=global;require('three/examples/js/loaders/GLTFLoader.js');
const raw=fs.readFileSync(path.resolve(__dirname,'../game/assets/als.glb'));
const file=new Promise((ok,fail)=>new T.GLTFLoader().parse(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),'',ok,fail));
async function motion(){
 const g=await file,bank={};
 for(const a of g.animations){
  const points=g.userData.motion[a.name];
  if(points)bank[a.name.slice(4)]={points,seconds:a.duration};
 }
 return bank;
}
const dt=1/120;
function step(p,i={},n=1,bank){for(let k=0;k<n;k++)A.step(p,i,dt,bank)}
test('AnimMan do ALS com todos os clipes e deformação da malha',async()=>{
 const g=await file;assert.equal(g.animations.length,28);
 const mixer=new T.AnimationMixer(g.scene);
 g.scene.scale.setScalar(100);
 let count=0;g.scene.traverse(o=>{if(o.isSkinnedMesh)count++});assert.equal(count,15);
 for(const clip of g.animations){
  assert.match(clip.name,/^ALS_/);assert.ok(clip.duration>0);
  for(const t of clip.tracks)assert.ok(g.scene.getObjectByName(t.name.split('.')[0]));
  mixer.stopAllAction();mixer.clipAction(clip).play();mixer.update(clip.duration/2);g.scene.updateMatrixWorld(true);
  const head=g.scene.getObjectByName('head').getWorldPosition(new T.Vector3());
  assert.ok(Number.isFinite(head.y)&&head.y<205&&head.y>0,clip.name);
  if(clip.name==='ALS_N_Pose'){
   const box=new T.Box3(),v=new T.Vector3();
   g.scene.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.geometry.attributes.position.count;i++)box.expandByPoint(o.boneTransform(i,v).applyMatrix4(o.matrixWorld))});
   assert.ok(Math.abs(box.min.y)<1&&box.max.y>178&&box.max.y<190);
  }
 }
});
test('perfil Normal, aceleração, frenagem, corrida e velocidade diagonal',()=>{
 for(const [opts,v] of [[{},375],[{walk:true},175],[{sprint:true},650],[{right:1},375]]){
  const p=A.start();if(opts.walk)step(p,{walk:true});
  const key={forward:1,right:opts.right,sprint:opts.sprint};step(p,key);
  assert.ok(Math.abs(p.speed-2000*dt)<.01);
  step(p,key,130);assert.ok(Math.abs(p.speed-v)<.01);
  step(p);assert.ok(p.speed<v&&p.speed>0);step(p,{},130);assert.equal(p.speed,0);
 }
 assert.equal(A.curve(650).acceleration,750);assert.equal(A.curve(375).brake,1250);
});
test('gravidade, altura, velocidade inicial e bloqueio de salto duplo',()=>{
 const p=A.start();step(p,{jump:true});assert.equal(p.vy,420-980*dt);
 let apex=0;for(let i=0;i<110;i++){step(p,{jump:i===25});apex=Math.max(apex,p.y)}
 assert.ok(Math.abs(apex-90)<.02);assert.equal(p.y,0);assert.equal(p.air,false);assert.equal(A.pose(p),'N_Land_Light');
});
test('colisão da cápsula, escalada por trajetória da raiz e queda das plataformas',async()=>{
 const bank=await motion();
 for(const b of A.blocks){
  const p=A.start();p.x=b.x;step(p,{forward:1},290);
  assert.equal(p.z,b.z-b.d/2-35);
  step(p,{jump:true,forward:1},1,bank);assert.match(A.pose(p),/Mantle/);
  step(p,{},350,bank);assert.equal(p.action,null);assert.equal(p.y,b.h);
  step(p,{forward:1},185,bank);assert.ok(p.air||p.y===0);
  step(p,{},160,bank);assert.equal(p.y,0);
 }
});
test('rolamento ALS percorre 275 cm e respeita os limites',async()=>{
 const bank=await motion();
 for(const z of [0,2130]){
  const p=A.start();p.z=z;step(p,{stance:true},1,bank);assert.ok(p.crouch);
  step(p,{},14,bank);step(p,{stance:true},1,bank);assert.equal(A.pose(p),'N_LandRoll_F');
  step(p,{},200,bank);assert.equal(p.z,Math.min(z+275,A.arena-A.normal.radius));assert.equal(p.action,null);
 }
});
test('cenas DEV usam apenas o controlador ALS e não inicializam o jogo anterior',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../game/index.html'),'utf8');
 assert.match(html,/src="als.js"/);assert.doesNotMatch(html,/combat.js|character.js|terrain.js|cannon.min|ragdoll|enemies.js|WEAPONS|RINGS|ITEMS/);
});
