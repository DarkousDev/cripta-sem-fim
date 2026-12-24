const test=require('node:test'),assert=require('node:assert/strict'),THREE=require('three');
const C=require('../game/combat.js'),Cave=require('../game/terrain.js');
test('katanas sempre horizontais, inclusive projéteis simultâneos, rampas e upgrades',()=>{
 const t=Cave.generate(44),r=t.ramps[0],x=(r.x0+r.x1)/2,y=(r.z0+r.z1)/2,h=t.at(x,y)+24;
 const meshes=Array.from({length:6},()=>C.katanaMesh(THREE));
 for(let i=0;i<meshes.length;i++){
  const m=meshes[i],a=i*.77,s={x,y,height:h,vx:Math.cos(a),vy:Math.sin(a),r:C.katanaRadius(1+.18*i)};
  C.placeKatana(m,s);m.updateMatrixWorld(true);
  const p=m.geometry.attributes.position;
  for(let j=0;j<p.count;j++)assert.ok(Math.abs(new THREE.Vector3().fromBufferAttribute(p,j).applyMatrix4(m.matrixWorld).y-h)<1e-5);
  const b=new THREE.Box3().setFromObject(m);assert.ok(b.max.y-b.min.y<1e-5);
  assert.ok(m.scale.x===s.r&&m.scale.z===s.r);
 }
 assert.ok(meshes[5].scale.x>meshes[0].scale.x);
});
const foe=(x,y,r=10)=>({x,y,hp:100,r});
const attack=(count,area=1)=>C.staffAttack({x:0,y:0,height:24,angle:0,count,area,damage:12,duration:.8});
test('um bastão dá uma volta completa e causa dano somente quando passa no alvo',()=>{
 const a=attack(1),east=foe(60,0),west=foe(-60,0),far=foe(120,0),enemies=[east,west,far],hits=[];
 const hit=(e,d)=>{e.hp-=d;hits.push(e)};
 assert.equal(a.staffs.length,1);C.advanceStaff(a,.1,{x:0,y:0,height:24},enemies,()=>true,hit);
 assert.equal(east.hp,88);assert.equal(west.hp,100);
 for(let i=0;i<15;i++)C.advanceStaff(a,.05,{x:0,y:0,height:24},enemies,()=>true,hit);
 assert.equal(east.hp,88);assert.equal(west.hp,88);assert.equal(far.hp,100);assert.equal(hits.length,2);
});
test('projéteis extras são bastões distintos, giram em sentidos alternados e ampliam com área',()=>{
 const a=attack(4,1.9);assert.deepEqual(a.staffs.map(s=>s.dir),[1,-1,1,-1]);assert.equal(a.reach,142.5);
 const target=foe(110,0);let hits=0;
 for(const s of a.staffs){
  const delta=C.staffAngle(a,s,.1)-C.staffAngle(a,s,0);assert.ok(Math.sign(delta)===s.dir);
 }
 for(let i=0;i<16;i++)C.advanceStaff(a,.05,{x:0,y:0,height:24},[target],()=>true,()=>hits++);
 assert.equal(hits,4);
 const m=C.staffMesh(THREE);C.placeStaff(m,a,a.staffs[0]);assert.equal(m.scale.x,a.reach-C.STAFF_INNER);
 assert.equal(m.position.y,24);assert.equal(m.children.length,3,'uma haste e duas extremidades');
});
test('o bastão segue o jogador e não atravessa terreno na hora de causar dano',()=>{
 const a=attack(2),target=foe(45,0);let hits=0;
 for(let i=0;i<16;i++)C.advanceStaff(a,.05,{x:i,y:0,height:24},[target],()=>false,()=>hits++);
 assert.equal(hits,0);assert.equal(a.x,15);assert.equal(a.height,24);
 const m=C.staffMesh(THREE);C.placeStaff(m,a,a.staffs[0]);assert.ok(Math.abs(m.position.x-25)<1e-5);
});
