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

const projectileWeapons=[['r38',750,.55,.10,10],['adaga',420,.7,.13,12],['fogo',260,1.6,.20,18]];
test('pistola, adaga e bola de fogo disparam extras um por vez na direção original, sem leque',()=>{
 for(const [k,speed,cooldown,interval,damage] of projectileWeapons){
  for(let count=1;count<=6;count++){
   const a=.73,queue=[C.projectileBurst({k,count,angle:a,speed,at:10,cooldown,damage})],shots=[],origin={x:12,y:22};
   const gap=count===1?0:Math.min(interval,cooldown/count);
   assert.equal(queue[0].interval,gap);
   C.releaseBursts(queue,10,origin,shots);assert.equal(shots.length,1);
   for(let i=1;i<count;i++){
    C.releaseBursts(queue,10+i*gap-.001,origin,shots);assert.equal(shots.length,i);
    origin.x+=4;origin.y+=2;
    C.releaseBursts(queue,10+i*gap,origin,shots);assert.equal(shots.length,i+1);
    assert.equal(shots.at(-1).x,origin.x);assert.equal(shots.at(-1).y,origin.y);
   }
   assert.equal(queue.length,0);
   C.releaseBursts(queue,50,origin,shots);assert.equal(shots.length,count);
   for(const [i,s] of shots.entries()){
    assert.ok(Math.abs(s.bornAt-(10+i*gap))<1e-7);
    assert.equal(s.vx,Math.cos(a)*speed);assert.equal(s.vy,Math.sin(a)*speed);
    assert.equal(s.dmg,damage);assert.equal(s.k,k);assert.equal(s.life,1.4);assert.equal(s.r,7);
    assert.equal(s.seen.size,0);
   }
   if(count>1)assert.notEqual(shots[0].seen,shots[1].seen,'cada tiro pode causar dano independentemente');
  }
 }
 assert.equal(C.isBurstWeapon('katana'),false);assert.equal(C.isBurstWeapon('bastao'),false);
});
test('recarga máxima de Ampulheta e Ferrão não acumula sequências nem elimina tiros',()=>{
 const mult=.92**9*(1-.1*1.3**4);
 for(const [k,speed,baseCooldown,,damage] of projectileWeapons){
  const cooldown=baseCooldown*mult,queue=[],shots=[],origin={x:0,y:0};
  for(let cycle=0;cycle<10;cycle++){
   const at=cycle*cooldown,b=C.projectileBurst({k,count:6,angle:0,speed,at,cooldown,damage});
   assert.ok(b.interval>0&&b.interval*5<cooldown);
   queue.push(b);
   C.releaseBursts(queue,at,origin,shots);
   assert.equal(shots.length,cycle*6+1);
   C.releaseBursts(queue,at+cooldown-1e-7,origin,shots);
   assert.equal(shots.length,(cycle+1)*6);assert.equal(queue.length,0);
  }
  for(let i=1;i<shots.length;i++)assert.ok(shots[i].bornAt>shots[i-1].bornAt,'todos os tiros têm horários distintos');
 }
});
test('tiros vencidos no mesmo frame preservam a distância e seguem o relógio da partida',()=>{
 const cooldown=.18,queue=[C.projectileBurst({k:'r38',count:4,angle:0,speed:750,damage:10,at:0,cooldown})],shots=[],p={x:0,y:0};
 // Relógio parado: nenhum tiro duplicado durante pausas ou menus.
 C.releaseBursts(queue,0,p,shots);
 for(let i=0;i<120;i++)C.releaseBursts(queue,0,p,shots);
 assert.equal(shots.length,1);
 // Um frame longo vence dois extras. Eles são emitidos em momentos distintos,
 // e o movimento parcial do primeiro preserva sua posição adiantada.
 const dt=.10;
 C.releaseBursts(queue,dt,p,shots);assert.equal(shots.length,3);
 for(const s of shots)s.x+=s.vx*C.projectileDelta(s,dt,dt);
 assert.ok(shots[0].x>shots[1].x&&shots[1].x>shots[2].x);
 assert.ok(Math.abs(shots[0].x-shots[1].x-750*.045)<1e-8);
 assert.ok(Math.abs(shots[1].x-shots[2].x-750*.045)<1e-8);
 assert.equal(C.projectileDelta({bornAt:dt},dt,dt),0);
 assert.equal(C.projectileDelta({k:'katana'},dt,dt),dt);
 C.releaseBursts(queue,.15,p,shots);assert.equal(shots.length,4);assert.equal(queue.length,0);
});

test('Amontados de anel substitui a Aljava, soma um projétil por nível e respeita os slots de anel',()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const source=fs.readFileSync(path.join(__dirname,'../game/index.html'),'utf8');
 const slice=(from,to)=>source.slice(source.indexOf(from),source.indexOf(to,source.indexOf(from)+1));
 // Executa as definições e escolhas reais do jogo sem inicializar WebGL.
 const ctx=vm.createContext({window:{CaveInteractions:{MASTER_KEY_MAX:9}},p:{w:{},r:{},it:{}},state:'play',keys:{},touch:null,menu:{hidden:true},slots(){},screen(title,text,options){ctx.options=options}});
 vm.runInContext(slice('const WEAPONS=','let W,H,p,')+slice('const lv=','// Mantém jarros')+slice('function levelUp(){','function openChest(chest){')+'\nthis.defs={WEAPONS,RINGS,ITEMS};this.projectiles=stat.proj;this.levelUp=levelUp;Math.random=()=>.999999;',ctx);
 const ring=ctx.defs.RINGS.proj;
 assert.equal(ring.n,'Amontados de anel');assert.equal(ring.d,'+1 projétil por nível');assert.equal(ring.m,5);
 assert.equal(ctx.defs.ITEMS.proj,undefined);assert.equal(ctx.projectiles(),0);
 for(const [k,def] of Object.entries(ctx.defs.WEAPONS))if(Object.keys(ctx.p.w).length<4)ctx.p.w[k]=def.m||5;
 // Adquirir no level-up cria um anel e não um item; cada nova escolha soma 1.
 for(let l=1;l<=5;l++){
  ctx.levelUp();
  const option=ctx.options.find(([name])=>name.includes('Amontados de anel'));
  assert.ok(option,'anel disponível até nível 5');assert.match(option[0],/\(Anel, (novo|nível \d)\)/);
  option[1]();assert.equal(ctx.p.r.proj,l);assert.equal(ctx.projectiles(),l);assert.equal(ctx.p.it.proj,undefined);
 }
 ctx.levelUp();assert.ok(ctx.options.every(([name])=>!name.includes('Amontados de anel')),'não aparece acima do nível máximo');
 ctx.p.r={roubo:1,dano:1,xp:1,arm:1};ctx.levelUp();assert.ok(ctx.options.every(([name])=>!name.includes('Amontados de anel')),'não cria quinto anel');
 ctx.p.r={roubo:1,dano:1,xp:1,proj:2};ctx.levelUp();
 const upgrade=ctx.options.find(([name])=>name.includes('Amontados de anel'));assert.ok(upgrade,'anel existente pode subir com quatro slots ocupados');upgrade[1]();assert.equal(ctx.projectiles(),3);
});
