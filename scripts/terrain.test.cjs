const test=require('node:test');
const assert=require('node:assert/strict');
const THREE=require('three');
const Cave=require('../game/terrain.js');
test('caverna quadrada, seis mesas, sementes reproduzíveis e centro livre',()=>{
 const a=Cave.generate(44),b=Cave.generate(44),c=Cave.generate(45);
 assert.equal(a.mesas.length,6);
 assert.deepEqual(a.heights,b.heights);assert.notDeepEqual(a.heights,c.heights);
 assert.equal(a.at(0,0),0);assert.equal(a.at(70,20),0);
 assert.equal(a.inside(1800,1800),true);assert.equal(a.inside(1801,0),false);
 assert.equal(a.bound(2100,18),1782);assert.equal(a.bound(-2100,18),-1782);
 for(const m of a.mesas){assert.ok(a.at(m.x,m.z)>100);assert.ok(a.inside(m.x,m.z,350))}
});
test('todas as áreas elevadas têm rampas caminháveis, sem degraus ou paredes internas',()=>{
 for(let seed=0;seed<12;seed++){
  const t=Cave.generate(seed),n=Cave.SEGMENTS+1;
  for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
   const k=j*n+i,a=t.heights[k],b=t.heights[k+1],c=t.heights[k+n],d=t.heights[k+n+1];
   assert.ok(Math.hypot(a-b,a-c)/Cave.STEP<.85,'rampa íngreme');
   assert.ok(Math.hypot(d-b,d-c)/Cave.STEP<.85,'rampa íngreme');
  }
  for(const m of t.mesas){
   let climbed=false;const dir=Math.atan2(m.z,m.x);
   for(let d=0;d<600;d+=20){const h=t.at(m.x-Math.cos(dir)*d,m.z-Math.sin(dir)*d);if(h<m.height*.45)climbed=true}
   assert.ok(climbed,'lado voltado ao centro precisa dar acesso à mesa');
  }
 }
});
test('malha de Three.js coincide com altura física e paredes ficam apenas nos limites',()=>{
 const t=Cave.generate(2026),v=Cave.visual(THREE,t,new THREE.Texture()),random=Cave.rng(739);
 assert.equal(v.children.length,2);
 const [floor,wall]=v.children;floor.updateMatrixWorld(true);
 const ray=new THREE.Raycaster();
 for(let i=0;i<40;i++){
  const x=(random()*2-1)*1795,z=(random()*2-1)*1795;
  ray.set(new THREE.Vector3(x,500,z),new THREE.Vector3(0,-1,0));
  const hit=ray.intersectObject(floor)[0];
  assert.ok(hit);assert.ok(Math.abs(hit.point.y-t.at(x,z))<.001);
 }
 const pos=wall.geometry.attributes.position;
 for(let i=0;i<pos.count;i++)assert.ok(Math.max(Math.abs(pos.getX(i)),Math.abs(pos.getZ(i)))>=Cave.HALF);
 Cave.dispose(v);
});
test('spawns válidos até nos cantos, distribuição e acesso ao topo',()=>{
 const t=Cave.generate(1998),random=Cave.rng(912);
 for(const x of [-1782,0,1782])for(const z of [-1782,0,1782])for(let i=0;i<60;i++){
  const s=t.around(x,z,530,850,random,55);
  assert.ok(t.inside(s.x,s.y,55));
  assert.ok(Math.hypot(s.x-x,s.y-z)>=500);
 }
 let elevated=0,near=0;
 for(let i=0;i<250;i++){const p=t.scatter(random,i<20);assert.ok(t.inside(p.x,p.y,45));if(t.at(p.x,p.y)>65)elevated++;if(Math.hypot(p.x,p.y)<740)near++}
 assert.ok(elevated>15);assert.ok(near>=20);
});
test('salto mantém altura absoluta em rampas, aterrissa e não permite salto duplo',()=>{
 const p={jump:0,jumpV:0,airY:100};
 assert.ok(Cave.startJump(p,100));assert.equal(Cave.startJump(p,100),false);
 Cave.advanceJump(p,.1,105);assert.ok(p.jump>0);assert.ok(p.airY>=105);
 let last;
 for(let i=0;i<100;i++){Cave.advanceJump(p,.016,110);last=p.jump}
 assert.equal(last,0);assert.equal(p.airY,110);assert.equal(p.jumpV,0);
 assert.ok(Cave.startJump(p,110));Cave.advanceJump(p,.05,145);assert.equal(p.jump,0);assert.equal(p.airY,145);
});
