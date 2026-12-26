const test=require('node:test');
const assert=require('node:assert/strict');
const THREE=require('three');
const Cave=require('../game/terrain.js');
const flatPoint=(t,s)=>{for(let z=s.z0+100;z<s.z1-100;z+=80)for(let x=s.x0+100;x<s.x1-100;x+=80)if(!t.rampAt(x,z)&&t.canStand(x,z,40))return {x,y:z};throw Error('Setor sem piso plano')};
test('seis setores grandes e planos, quatro alturas e sementes reproduzíveis',()=>{
 const a=Cave.generate(44),b=Cave.generate(44),c=Cave.generate(45);
 assert.equal(a.sectors.length,6);assert.ok(a.ramps.length>=7&&a.ramps.length<=11);
 assert.deepEqual(a.sectors,b.sectors);assert.notDeepEqual(a.sectors,c.sectors);
 assert.deepEqual([...new Set(a.sectors.map(s=>s.tier))].sort(),[0,2,4,6]);
 assert.equal(a.at(0,0),0);assert.equal(a.at(70,20),0);
 assert.equal(a.inside(1800,1800),true);assert.equal(a.inside(1801,0),false);
 assert.equal(a.bound(2100,18),1782);assert.equal(a.bound(-2100,18),-1782);
 for(const s of a.sectors){
  assert.ok(s.x1-s.x0>=680&&s.z1-s.z0>=680);
  const p=flatPoint(a,s);assert.equal(a.at(p.x,p.y),s.height);
  assert.equal(a.slope(p.x,p.y),0);
 }
});
test('todas as áreas são alcançáveis em várias sementes; rampas têm largura e inclinação transitáveis',()=>{
 for(const seed of [...Array.from({length:30},(_,i)=>i),149]){
  const t=Cave.generate(seed),n=t.navigation(),flow=t.flowTo(0,0);
  assert.equal(flow.visited,n.valid.reduce((sum,v)=>sum+v,0),'malha de navegação desconectada: '+seed);
  for(const s of t.sectors){
   const p=flatPoint(t,s),k=t.nearestNode(p.x,p.y,32);assert.ok(k>=0&&flow.next[k]>=0,'setor inacessível');
   assert.ok(t.ramps.some(r=>r.to===s.id||r.from===s.id));
  }
  for(const r of t.ramps){
   assert.ok(r.width>=220&&r.width<=540&&r.rise/r.length<.5);
   assert.equal(t.at(r.entry.x,r.entry.y),r.low);
   assert.equal(t.at(r.exit.x,r.exit.y),r.high);
   assert.ok(t.clearPath(r.entry.x,r.entry.y,r.exit.x,r.exit.y,32),'subida bloqueada');
   assert.ok(t.clearPath(r.exit.x,r.exit.y,r.entry.x,r.entry.y,32),'descida bloqueada');
   const mid=r.foot+r.dir*r.length*.5,h=t.at(r.axis==='x'?mid:r.center,r.axis==='x'?r.center:mid);
   assert.ok(Math.abs(h-(r.low+r.rise*.5))<1e-7);

  }
 }
});
function cliff(t){
 for(const r of t.ramps){
  const a=t.sectors[r.from],b=t.sectors[r.to];
  const lo=r.axis==='x'?Math.max(a.z0,b.z0):Math.max(a.x0,b.x0),hi=r.axis==='x'?Math.min(a.z1,b.z1):Math.min(a.x1,b.x1);
  for(let s=lo+70;s<hi-70;s+=15){
   const point=d=>r.axis==='x'?{x:r.edge+r.dir*d,y:s}:{x:s,y:r.edge+r.dir*d};
   const low=point(-50),high=point(50);
   if(t.at(low.x,low.y)===r.low&&t.at(high.x,high.y)===r.high&&t.canStand(low.x,low.y,35)&&t.canStand(high.x,high.y,35)&&!t.clearPath(low.x,low.y,high.x,high.y,0))return {low,high,r};
  }
 }
 throw Error('Não encontrei desnível vertical');
}
test('movimento impede subir pela face lateral, inclusive durante pulo, e permite percorrer rampas',()=>{
 const t=Cave.generate(2026),r=t.ramps.find(r=>r.rise>=110);
 const p={...r.entry};const a=Math.atan2(r.exit.y-p.y,r.exit.x-p.x);
 for(let i=0;i<400&&Math.hypot(r.exit.x-p.x,r.exit.y-p.y)>1;i++){const d=Math.min(5,Math.hypot(r.exit.x-p.x,r.exit.y-p.y));t.walk(p,Math.cos(a)*d,Math.sin(a)*d,18,true)}
 assert.ok(Math.hypot(r.exit.x-p.x,r.exit.y-p.y)<2);assert.equal(t.at(p.x,p.y),r.high);
 const {low,high}=cliff(t),actor={...low,jump:0,jumpV:0,airY:t.at(low.x,low.y)};
 Cave.startJump(actor,actor.airY);
 for(let i=0;i<40;i++){t.walkPlayer(actor,(high.x-low.x)/20,(high.y-low.y)/20,18);Cave.advanceJump(actor,1/60,t.at(actor.x,actor.y))}
 assert.equal(t.at(actor.x,actor.y),t.at(low.x,low.y));
});
test('jogador cai da plataforma de forma física, sem salto duplo ou subida pela parede',()=>{
 for(const seed of [0,4,44,2026]){
  const t=Cave.generate(seed),{low,high,r}=cliff(t),p={...high,airY:r.high,jump:0,jumpV:0,airborne:false,hp:100};
  const dx=(low.x-high.x)/40,dz=(low.y-high.y)/40;let falling=false,landing=null;
  for(let i=0;i<40;i++){
   t.walkPlayer(p,dx,dz,18);
   if(p.airborne&&!falling){falling=true;assert.ok(p.airY>=r.high-1);assert.ok(p.jump>100);assert.equal(Cave.startJump(p,t.at(p.x,p.y)),false)}
   landing=Cave.advanceJump(p,1/60,t.at(p.x,p.y))||landing;
  }
  assert.ok(falling);assert.equal(t.at(p.x,p.y),r.low);
  for(let i=0;i<240&&!landing;i++)landing=Cave.advanceJump(p,1/60,r.low);
  assert.ok(landing&&Math.abs(landing.drop-r.rise)<1&&landing.impactSpeed>200);
  assert.equal(p.airY,r.low);assert.equal(p.jump,0);assert.equal(p.airborne,false);assert.equal(p.hp,100);
  for(let i=0;i<50;i++){t.walkPlayer(p,-dx,-dz,18);Cave.advanceJump(p,1/60,t.at(p.x,p.y))}
  assert.equal(t.at(p.x,p.y),r.low);
 }
});
test('queda rente à parede não atravessa a face, mesmo soltando o controle na borda',()=>{
 const radius=Cave.PLAYER_RADIUS;const axes=new Set();
 for(const seed of [0,4,44,2026,99,149]){
  const t=Cave.generate(seed),{low,high,r}=cliff(t);axes.add(r.axis);
  const nx=(high.x-low.x)/100,nz=(high.y-low.y)/100;
  const point=d=>({x:low.x+nx*(50+d),y:low.y+nz*(50+d)});
  const p={...point(1.5),airY:r.high,jump:0,jumpV:0,airborne:false,hp:100};
  t.walkPlayer(p,-nx*4,-nz*4);assert.ok(p.airborne,'deve poder sair da borda');
  let landing=null;
  for(let i=0;i<180;i++){
   landing=t.advancePlayer(p,1/60)||landing;
   assert.equal(t.playerContacts(p.x,p.y,p.airY).length,0,'penetração na queda '+seed);
   // Rosto da parede no nível baixo: medir a folga real, não os pés.
   if(p.airY<r.high-.1)assert.ok((p.x-low.x)*nx+(p.y-low.y)*nz<=50-radius+.001);
  }
  assert.ok(landing&&Math.abs(landing.drop-r.rise)<1);
  assert.equal(p.airY,r.low);assert.equal(p.airborne,false);assert.equal(p.hp,100);
  // Aproximação rápida e salto no nível baixo não podem atravessar a face.
  const a={...low,airY:r.low,jump:0,jumpV:0,airborne:false};
  t.walkPlayer(a,nx*180,nz*180);
  assert.equal(t.at(a.x,a.y),r.low);assert.equal(t.playerContacts(a.x,a.y,a.airY).length,0);
  assert.ok(Cave.startJump(a,r.low));
  for(let i=0;i<60;i++){
   t.walkPlayer(a,nx*8,nz*8);t.advancePlayer(a,1/60);
   assert.equal(t.at(a.x,a.y),r.low);assert.equal(t.playerContacts(a.x,a.y,a.airY).length,0);
  }
  // Corrigir uma posição antiga que já esteja parcialmente dentro da parede.
  const b={...point(-1),airY:r.low,jump:0,jumpV:0,airborne:false};
  t.advancePlayer(b,1/60);
  assert.equal(t.playerContacts(b.x,b.y,b.airY).length,0);
  assert.ok((b.x-low.x)*nx+(b.y-low.y)*nz<=50-radius+.001);
 }
 assert.equal(axes.size,2,'cobrir as duas orientações do mapa');
});
test('quinas diagonais bloqueiam o corpo sem impedir deslizar junto à parede',()=>{
 const t=Cave.generate(4),r=Cave.PLAYER_RADIUS;
 // Quina convexa com plataforma alta em (-x,+z) nesta semente.
 const corner={x:-800,y:520},p={x:corner.x+r*.9,y:corner.y-r*.36,airY:110,jump:0,jumpV:0,airborne:false};
 assert.equal(t.at(p.x,p.y),110);assert.equal(t.at(corner.x-40,corner.y+40),220);
 assert.equal(t.canStand(p.x,p.y,r),false);
 t.walkPlayer(p,0,0);t.advancePlayer(p,1/60);
 assert.ok(Math.hypot(p.x-corner.x,p.y-corner.y)>=r);
 assert.equal(t.playerContacts(p.x,p.y,p.airY).length,0);
 const {low,high}=cliff(t),nx=(high.x-low.x)/100,nz=(high.y-low.y)/100;
 const a={...low,airY:t.at(low.x,low.y),jump:0,jumpV:0,airborne:false};
 t.walkPlayer(a,nx*60,nz*60);const before={...a};
 t.walkPlayer(a,nx*12-nz*12,nz*12+nx*12);t.advancePlayer(a,1/60);
 assert.ok(Math.abs((a.x-before.x)*nz-(a.y-before.y)*nx)>5,'deslize tangencial bloqueado');
 assert.equal(t.playerContacts(a.x,a.y,a.airY).length,0);
});
test('raio que protege o corpo mantém todas as rampas percorríveis nos dois sentidos',()=>{
 for(const seed of [0,4,44,99,149,2026]){
  const t=Cave.generate(seed);
  for(const r of t.ramps)for(const reverse of [false,true]){
   const start=reverse?r.exit:r.entry,end=reverse?r.entry:r.exit;
   const p={...start,airY:t.at(start.x,start.y),jump:0,jumpV:0,airborne:false};
   for(let i=0;i<500;i++){
    const dx=end.x-p.x,dz=end.y-p.y,d=Math.hypot(dx,dz);
    if(d<.1)break;
    const m=Math.min(5,d)/d;t.walkPlayer(p,dx*m,dz*m);t.advancePlayer(p,1/60);
    assert.equal(p.airborne,false,'queda durante rampa '+seed);
    assert.equal(t.playerContacts(p.x,p.y,p.airY).length,0,'contato durante rampa '+seed);
   }
   assert.ok(Math.hypot(end.x-p.x,end.y-p.y)<.1,'rampa bloqueada '+seed);
   assert.ok(Math.abs(p.airY-t.at(end.x,end.y))<.05);
  }
 }
});
test('passagens rentes à rampa ficam livres, sem subir a face lateral',()=>{
 const radius=Cave.PLAYER_RADIUS;
 assert.equal(radius,12,'volume compacto do corpo, nunca a extensão dos membros');
 for(const seed of [0,4,44,99,149,2026]){
  const t=Cave.generate(seed);
  for(const r of t.ramps)for(const side of [-1,1]){
   const point=(long,gap)=>r.axis==='x'?{x:r.foot+r.dir*long,y:r.center+side*(r.width/2+gap)}:{x:r.center+side*(r.width/2+gap),y:r.foot+r.dir*long};
   const actor=(long,gap)=>{const a=point(long,gap);return {...a,airY:t.at(a.x,a.y),airborne:false,jump:0,jumpV:0}};
   const transverse=a=>side*((r.axis==='x'?a.y:a.x)-r.center)-r.width/2;
   const longitudinal=a=>r.dir*((r.axis==='x'?a.x:a.y)-r.foot);
   const dx=r.axis==='x'?r.dir:0,dz=r.axis==='z'?r.dir:0;
   // Andar no piso inferior a 15 unidades da face (a colisão de 30
   // empurrava o personagem para longe). Voltar pela mesma passagem.
   const outside=actor(-40,15);
   for(const sign of [1,-1]){
    const end=sign>0?r.length-40:-40;
    for(let i=0;i<400&&sign*(end-longitudinal(outside))>.1;i++){
     const d=Math.min(4,Math.abs(end-longitudinal(outside)));
     t.walkPlayer(outside,dx*d*sign,dz*d*sign);t.advancePlayer(outside,1/60);
     assert.ok(Math.abs(transverse(outside)-15)<.05,'barreira invisível ao lado da rampa '+seed+'/'+r.id);
     assert.equal(outside.airY,r.low);
    }
    assert.ok(Math.abs(longitudinal(outside)-end)<.1,'passagem lateral bloqueada');
   }
   // Subir e descer quase na borda do lado alto, sem um repulsor
   // invisível criado pela altura crescente da própria rampa.
   const on=actor(-40,-4);
   for(const sign of [1,-1]){
    const end=sign>0?r.length+40:-40;
    for(let i=0;i<500&&sign*(end-longitudinal(on))>.1;i++){
     const d=Math.min(4,Math.abs(end-longitudinal(on)));
     t.walkPlayer(on,dx*d*sign,dz*d*sign);t.advancePlayer(on,1/60);
     assert.ok(Math.abs(transverse(on)+4)<.05,'borda alta empurrou o jogador '+seed+'/'+r.id);
     assert.equal(on.airborne,false);
    }
    assert.ok(Math.abs(longitudinal(on)-end)<.1,'borda transitável bloqueada');
   }
   // A face de pedra continua sólida: tentar entrar pelo lado
   // baixo no meio da rampa não pode teletransportar para o topo.
   const a=actor(r.length*.6,35),lx=r.axis==='x'?0:-side,lz=r.axis==='x'?-side:0;
   for(let i=0;i<35;i++){t.walkPlayer(a,lx*4,lz*4);t.advancePlayer(a,1/60);}
   assert.equal(a.airY,r.low);assert.ok(transverse(a)>=radius-.05&&transverse(a)<radius+.1);
   assert.equal(t.playerContacts(a.x,a.y,a.airY).length,0);
  }
 }
});
test('dimensões realmente variadas e recortes deslocados entre setores',()=>{
 const widths=new Set(),lengths=new Set(),counts=new Set(),sizes=new Set();let stagger=false;
 for(let seed=0;seed<50;seed++){
  const t=Cave.generate(seed);counts.add(t.ramps.length);
  for(const r of t.ramps){widths.add(r.width);lengths.add(r.length)}
  for(const s of t.sectors)sizes.add((s.x1-s.x0)+'x'+(s.z1-s.z0));
  if(new Set(t.sectors.map(s=>s.x1-s.x0)).size>=4&&new Set(t.sectors.map(s=>s.z1-s.z0)).size>=3)stagger=true;
 }
 assert.ok(widths.size>=12&&lengths.size>=15&&counts.size>=2&&sizes.size>=60&&stagger);
});
test('inimigos usam rampas e alcançam o jogador em outro setor',()=>{
 for(const seed of [4,10,11,44,149,2026]){
  const t=Cave.generate(seed),highest=t.sectors.find(r=>r.tier===6),goal=flatPoint(t,highest);
  const actor={x:0,y:0};
  for(let i=0;i<2000&&Math.hypot(goal.x-actor.x,goal.y-actor.y)>25;i++){
   const dest=t.route(actor,goal,32),d=Math.min(8,Math.hypot(dest.x-actor.x,dest.y-actor.y)),a=Math.atan2(dest.y-actor.y,dest.x-actor.x);
   t.walk(actor,Math.cos(a)*d,Math.sin(a)*d,32,true);
  }
  assert.ok(Math.hypot(goal.x-actor.x,goal.y-actor.y)<25,'inimigo preso: '+seed);assert.equal(t.at(actor.x,actor.y),highest.height);
 }
});
test('malha de Three.js coincide com os planos e rampas; paredes externas só na borda',()=>{
 const t=Cave.generate(2026),v=Cave.visual(THREE,t,new THREE.Texture()),random=Cave.rng(739);
 assert.equal(v.children.length,2);
 const [floor,wall]=v.children;floor.updateMatrixWorld(true);const ray=new THREE.Raycaster();
 for(let i=0;i<150;i++){
  const x=(random()*2-1)*1795,z=(random()*2-1)*1795;
  ray.set(new THREE.Vector3(x,650,z),new THREE.Vector3(0,-1,0));const hit=ray.intersectObject(floor)[0];
  assert.ok(hit);assert.ok(Math.abs(hit.point.y-t.at(x,z))<.001);
 }
 for(const r of t.ramps){
  const x=r.axis==='x'?(r.x0+r.x1)/2:r.center,z=r.axis==='x'?r.center:(r.z0+r.z1)/2;
  ray.set(new THREE.Vector3(x,650,z),new THREE.Vector3(0,-1,0));assert.ok(Math.abs(ray.intersectObject(floor)[0].point.y-t.at(x,z))<.001);
 }
 const pos=wall.geometry.attributes.position;for(let i=0;i<pos.count;i++)assert.ok(Math.max(Math.abs(pos.getX(i)),Math.abs(pos.getZ(i)))>=Cave.HALF);
 // Uma sonda horizontal logo acima do piso precisa encontrar a parede
 // exatamente na borda, inclusive quando o piso está no nível de 6 m.
 wall.updateMatrixWorld(true);
 const levels=new Set();
 for(let a=-1700;a<=1700;a+=70)for(const side of [0,1,2,3]){
  const x=side===0?-Cave.HALF:side===1?Cave.HALF:a,z=side===2?-Cave.HALF:side===3?Cave.HALF:a;
  const dx=side===0?-1:side===1?1:0,dz=side===2?-1:side===3?1:0,h=t.at(x,z);
  levels.add(h);ray.set(new THREE.Vector3(x-dx*2,h+2,z-dz*2),new THREE.Vector3(dx,0,dz));
  const hit=ray.intersectObject(wall)[0];assert.ok(hit&&Math.abs(hit.distance-2)<.001,'fresta na parede: '+[x,h,z]);
 }
 assert.ok(levels.has(330));
 Cave.dispose(v);
});
test('spawns respeitam limites, desníveis e regiões elevadas',()=>{
 const t=Cave.generate(1998),random=Cave.rng(912);
 for(const x of [-1782,0,1782])for(const z of [-1782,0,1782])for(let i=0;i<40;i++){
  const s=t.around(x,z,530,850,random,55);assert.ok(t.canStand(s.x,s.y,55));assert.ok(Math.hypot(s.x-x,s.y-z)>=500);
 }
 const regions=new Set();let near=0;
 for(let i=0;i<250;i++){const p=t.scatter(random,i<20);assert.ok(t.canStand(p.x,p.y,35));regions.add(t.sectorAt(p.x,p.y).id);if(Math.hypot(p.x,p.y)<740)near++}
 assert.equal(regions.size,6);assert.ok(near>=20);
});
test('salto mantém altura absoluta em rampas, aterrissa e não permite salto duplo',()=>{
 const p={jump:0,jumpV:0,airY:100};
 assert.ok(Cave.startJump(p,100));assert.equal(Cave.startJump(p,100),false);
 Cave.advanceJump(p,.1,105);assert.ok(p.jump>0);assert.ok(p.airY>=105);
 for(let i=0;i<100;i++)Cave.advanceJump(p,.016,110);
 assert.equal(p.jump,0);assert.equal(p.airY,110);assert.equal(p.jumpV,0);
 assert.ok(Cave.startJump(p,110));Cave.advanceJump(p,.05,145);assert.equal(p.jump,0);assert.equal(p.airY,145);
});

// Fixture mínima para a integração com o mapa; o teste do GLB
// usa a malha real e a cinemática de todos os ossos.
const mantleFixture={prepareMantlePose:()=>({meshes:[{vertices:new Float32Array([-2,0,-2,2,0,-2,0,4,2]),edges:new Uint32Array([0,1,1,2,2,0])}],grips:[]})};
test('escalada nasce em faces reais, seleciona altura e termina sobre apoio válido',()=>{
 const Mantle=require('../game/mantle'),clips=require('../game/assets/characters/shinobi/character.json').animations;
 let low=0,high=0,tooHigh=0;
 for(const seed of [4,44,149,2026]){
  const t=Cave.generate(seed);
  for(const r of t.ramps)for(const side of [-1,1])for(const frac of [.28,.78]){
   const along=r.foot+r.dir*r.length*frac,across=r.center+side*(r.width/2+12.02);
   const p=r.axis==='x'?{x:along,y:across}:{x:across,y:along};
   p.airY=t.at(p.x,p.y);p.jump=0;p.airborne=false;
   const nx=r.axis==='x'?0:-side,nz=r.axis==='x'?-side:0;
   if(p.airY!==r.low)continue;
   assert.equal(t.findLedge(p,-nx,-nz),null,'não escala olhando para longe');
   const ledge=t.findLedge(p,nx,nz);
   if(r.rise*frac>2*Cave.LEVEL){assert.equal(ledge,null);tooHigh++;continue}
   if(!ledge)continue;
   const start=p.airY;assert.ok(Mantle.begin(p,ledge,clips,Cave.LEVEL,mantleFixture));
   if(ledge.h-start<=Cave.LEVEL){assert.equal(p.mantle.name,'mantleLowLH');low++}else{assert.equal(p.mantle.name,'mantleHigh');high++}
   assert.ok(!p.airborne);let steps=0;
   while(p.mantle&&steps++<200)Mantle.advance(p,1/60);assert.ok(!p.mantle,'escalada deve terminar');
   assert.equal(p.airY,t.at(p.x,p.y));assert.equal(p.airY,ledge.h);assert.equal(p.airborne,false);
   assert.equal(t.playerContacts(p.x,p.y,p.airY).length,0);
   assert.ok(t.canStand(p.x,p.y,Cave.PLAYER_RADIUS));assert.equal(p.mantleFrame.progress,1);
   assert.ok(Cave.startJump(p,p.airY));
  }
 }
 assert.ok(low>0&&high>0&&tooHigh>0);
 assert.equal(Mantle.choose(20,Cave.LEVEL,true),'mantleLowRH');
});
test('baú fechado serve de apoio, salto e saída voltam à gravidade normal',()=>{
 const M=require('../game/mantle'),clips=require('../game/assets/characters/shinobi/character.json').animations,t=Cave.generate(44);
 let opened=false;const s={x:0,y:0,h:20,hx:11,hz:9,valid:()=>!opened};
 const p={x:0,y:-22,airY:0,jump:0,airborne:false,jumpV:0};
 const dest=M.findObject(p,0,1,t,[s]);assert.ok(dest);assert.equal(M.findObject(p,0,-1,t,[s]),null);
 assert.ok(M.begin(p,dest,clips,Cave.LEVEL,mantleFixture));for(let i=0;p.mantle&&i<200;i++)M.advance(p,1/60);assert.ok(!p.mantle);
 assert.equal(p.support,s);assert.equal(p.airY,20);
 for(let i=0;i<10;i++)M.move(p,0,0,1/60,t,Cave);
 assert.equal(p.airY,20);assert.ok(Cave.startJump(p,20));
 for(let i=0;i<90;i++)M.move(p,0,0,1/60,t,Cave);
 assert.equal(p.airY,20);assert.equal(p.airborne,false);
 M.move(p,15,0,1/60,t,Cave);assert.equal(p.support,null);assert.ok(p.airborne);assert.ok(p.airY>0);
 for(let i=0;i<60;i++)M.move(p,0,0,1/60,t,Cave);assert.equal(p.airY,0);assert.equal(p.airborne,false);
 Object.assign(p,{x:0,y:0,airY:20,support:s});opened=true;M.move(p,0,0,1/60,t,Cave);
 assert.equal(p.support,null);assert.equal(p.airborne,true);
});
test('câmera testa paredes e rampas sem amostragem e passagem rasa não reinicia queda',()=>{
 const t=Cave.generate(44);
 const r=t.ramps.find(r=>r.rise===110);
 const pnt=(l,gap)=>r.axis==='x'?{x:r.foot+r.dir*l,y:r.center+r.width/2+gap}:{x:r.center+r.width/2+gap,y:r.foot+r.dir*l};
 const a=pnt(r.length*.9,16),b=pnt(r.length*.9,-20);
 assert.equal(t.cameraClear(a.x,a.y,r.low+22,b.x,b.y,r.low+45),false);
 assert.equal(t.cameraClear(a.x,a.y,r.low+22,b.x,b.y,r.high+280),true);
 const p=pnt(r.length*.01,-3);p.airY=t.at(p.x,p.y);p.jump=0;p.airborne=false;p.jumpV=0;
 const dx=r.axis==='x'?0:1,dz=r.axis==='x'?1:0;
 for(let i=0;i<16;i++){t.walkPlayer(p,dx*2,dz*2);const land=t.advancePlayer(p,1/60);assert.equal(land,null);assert.equal(p.airborne,false)}
});

test('colisão da escalada detecta interseção de triângulo mesmo com vértices fora da pedra',()=>{
 const M=require('../game/mantle');
 // Vértice baixo está fora da parede; vértice alto está acima do topo.
 // A aresta diagonal ainda cruza a face abaixo do topo.
 const pose={meshes:[{vertices:new Float32Array([0,0,-4,0,12,4,1,12,4]),edges:new Uint32Array([0,1,1,2,2,0])}]};
 const edge={low:{h:0,t:0,n:0},high:{h:10,t:0,n:0}};
 assert.equal(M.requiredUpper(pose,edge.high,0,0),4);
 const fit=M.constrain(pose,edge,0,0,0,.1);
 assert.ok(fit.d<0);assert.ok(M.requiredUpper(pose,edge.high,0,fit.d)<=fit.h+.071);
});

test('minimapa: direção real, relevo monocromático e objetos disponíveis',()=>{
 const M=require('../game/minimap.js'),t=Cave.generate(44);
 const center=M.SIZE/2;
 assert.equal(M.project(0,Cave.HALF),center);
 assert.equal(M.project(-Cave.HALF,Cave.HALF),M.PAD);
 assert.equal(M.project(Cave.HALF,Cave.HALF),M.SIZE-M.PAD);
 for(const [face,dx,dy] of [[0,0,1],[Math.PI/2,1,0],[Math.PI,0,-1],[-Math.PI/2,-1,0]]){
  const [x,y]=M.arrowPoints(center,center,face)[0];
  assert.ok(Math.abs(x-center-dx*7.6)<1e-8&&Math.abs(y-center-dy*7.6)<1e-8);
 }
 assert.equal(M.heightColor(0,330),'rgb(0,0,0)');
 assert.deepEqual([110,220,330].map(h=>M.heightColor(h,330)),['rgb(30,30,30)','rgb(60,60,60)','rgb(90,90,90)']);
 const record=()=>{const calls=[],ctx={calls,createLinearGradient(...coords){calls.push(['gradient',...coords]);return {addColorStop(...a){calls.push(['stop',...a])}}}};
  for(const method of ['scale','fillRect','strokeRect','drawImage','beginPath','moveTo','lineTo','stroke','fill','arc','closePath'])ctx[method]=(...a)=>calls.push([method,ctx.fillStyle,...a]);
  return {ctx,getContext:()=>ctx};};
 const canvas=record(),base=record(),map=M.create(canvas,Cave.HALF,Cave.LEVEL,()=>base);
 const chests=[{x:10,y:12,opened:false},{x:90,y:80,opened:true}],jars=[{x:50,y:60,broken:false},{x:70,y:80,broken:true}];
 map.draw(t,{x:0,y:0},Math.PI/2,chests,jars);
 assert.equal(canvas.width,canvas.height);assert.equal(canvas.width,480);
 assert.equal(canvas.ctx.calls.filter(a=>a[0]==='fillRect'&&a[1]===M.GOLD).length,1);
 assert.equal(canvas.ctx.calls.filter(a=>a[0]==='arc'&&a[1]===M.BLUE).length,1);
 assert.equal(base.ctx.calls.filter(a=>a[0]==='gradient').length,t.ramps.length);
 const staticCount=base.ctx.calls.length,drawCount=canvas.ctx.calls.length;
 chests[0].opened=true;jars[0].broken=true;map.draw(t,{x:100,y:-100},Math.PI,chests,jars);
 assert.equal(base.ctx.calls.length,staticCount,'não redesenha terreno a cada frame');
 const dynamic=canvas.ctx.calls.slice(drawCount);
 assert.equal(dynamic.filter(a=>a[0]==='fillRect'&&a[1]===M.GOLD).length,0);
 assert.equal(dynamic.filter(a=>a[0]==='arc'&&a[1]===M.BLUE).length,0);
 map.draw(Cave.generate(45),{x:0,y:0},0,[],[]);
 assert.ok(base.ctx.calls.length>staticCount,'refaz terreno ao iniciar outro mapa');
});

const Interactions=require('../game/interactions.js');
test('potes e baús usam um único alvo próximo, sem atravessar desníveis',()=>{
 const t=Cave.generate(44);
 const p={x:0,y:0,airY:t.at(0,0),hp:100};
 const chest={x:60,y:0,opened:false},jar={x:24,y:0,broken:false};
 assert.equal(Interactions.nearest(t,p,[chest],[jar]).object,jar);
 jar.broken=true;assert.equal(Interactions.nearest(t,p,[chest],[jar]).object,chest);
 chest.opened=true;assert.equal(Interactions.nearest(t,p,[chest],[jar]),null);
 jar.broken=false;chest.opened=false;
 p.airY+=90;assert.equal(Interactions.nearest(t,p,[chest],[jar]),null);
 p.airY=t.at(0,0);p.mantle={};assert.equal(Interactions.nearest(t,p,[chest],[jar]),null);
 const wall=cliff(t),low=wall.low,high=wall.high;
 // Uma interação não pode alcançar um objeto através de uma face vertical,
 // mesmo se os pontos de interação estiverem suficientemente próximos.
 const terrain={at:()=>0,clearPath:()=>false};
 assert.equal(Interactions.nearest(terrain,{x:0,y:0,airY:0,hp:100},[{x:10,y:0}],[]),null);
 assert.ok(!t.clearPath(low.x,low.y,high.x,high.y));
});
test('quebrar pote concede 20–50 de ouro ou XP uma única vez',()=>{
 const p={gold:0,xp:0};
 for(const [roll,amount,kind] of [[0,0,'gold'],[.99,.999999,'xp']]){
  const jar={broken:false},values=[roll,amount],result=Interactions.breakJar(p,jar,()=>values.shift());
  assert.deepEqual(result,{kind,amount:kind==='gold'?20:50});
  assert.equal(jar.broken,true);assert.equal(Interactions.breakJar(p,jar),null);
 }
 assert.equal(p.gold,20);assert.equal(p.xp,50);
 assert.equal(Interactions.JAR_COUNT,45);assert.equal(Interactions.JARS_NEAR_START,8);assert.ok(Interactions.JAR_SPACING>=80);
});

test('preço dos baús pagos segue 30, 50, 75, 105, 140 e não cresce em baús gratuitos',()=>{
 const p={gold:1000,paidChests:0,chestCost:Interactions.chestPrice(0),it:{}};
 const costs=[30,50,75,105,140,180,225];
 for(let i=0;i<costs.length;i++){
  assert.equal(p.chestCost,costs[i]);
  const paid={free:false,opened:false},prev=p.gold;
  assert.deepEqual(Interactions.payChest(p,paid),{ok:true,free:false,masterKey:false,paid:costs[i]});
  assert.equal(p.gold,prev-costs[i]);assert.equal(p.paidChests,i+1);
  assert.equal(Interactions.payChest(p,paid).ok,false);
  const cost=p.chestCost,amount=p.gold;
  assert.deepEqual(Interactions.payChest(p,{free:true,lidOpen:true}),{ok:true,free:true,masterKey:false,paid:0});
  assert.equal(p.chestCost,cost);assert.equal(p.gold,amount);assert.equal(p.paidChests,i+1);
 }
});
test('Chave mestra segue bônus de 10% × 1,3 por nível, não cobra ouro nem permite rerrolar',()=>{
 assert.equal(Interactions.masterKeyChance(0),0);
 assert.equal(Interactions.masterKeyChance(1),.10);
 assert.equal(Interactions.masterKeyChance(2),.13);
 assert.ok(Math.abs(Interactions.masterKeyChance(3)-.169)<1e-10);
 assert.ok(Interactions.masterKeyChance(Interactions.MASTER_KEY_MAX)<1);
 const p={gold:0,paidChests:0,chestCost:30,it:{masterKey:1}};
 const lucky={opened:false};
 assert.deepEqual(Interactions.payChest(p,lucky,()=>.099),{ok:true,free:true,masterKey:true,paid:0});
 assert.equal(p.gold,0);assert.equal(p.chestCost,30);assert.equal(p.paidChests,0);
 const locked={opened:false};
 assert.deepEqual(Interactions.payChest(p,locked,()=>.12),{ok:false,reason:'gold'});
 assert.deepEqual(Interactions.payChest(p,locked,()=>{throw Error('rerolou!')}),{ok:false,reason:'gold'});
 assert.equal(locked.opened,false);
 p.it.masterKey=2;
 assert.equal(Interactions.payChest(p,locked,()=>{throw Error('rerolou!')}).masterKey,true);
 const unlucky={opened:false};p.gold=30;
 assert.equal(Interactions.payChest(p,unlucky,()=>.99).paid,30);
 assert.equal(p.chestCost,50);assert.equal(p.gold,0);
});
test('chefes sempre deixam baús; elites têm 20%; mapa mantém seis baús grátis distintos',()=>{
 for(const boss of ['BOCARRINHA','LINGUAZINHA'])assert.equal(Interactions.dropsChest({boss},()=>{throw Error('boss não deve sortear')}),true);
 assert.equal(Interactions.dropsChest({elite:1},()=>.19999),true);
 assert.equal(Interactions.dropsChest({elite:1},()=>.20),false);
 assert.equal(Interactions.dropsChest({},()=>0),false);
 const chests=Array.from({length:55},()=>({free:false,opened:false,lidOpen:false}));
 Interactions.scatterFreeChests(chests,Cave.rng(35));
 assert.equal(chests.length,55);assert.equal(chests.filter(c=>c.free).length,6);
 assert.ok(chests.every(c=>!c.opened&&!c.lidOpen));
 const terrain=Cave.generate(44),p={x:0,y:0,airY:0,hp:100},drop={x:24,y:0,free:true,lidOpen:true,opened:false};
 assert.equal(Interactions.nearest(terrain,p,[drop],[]).object,drop);
 Interactions.payChest({gold:0,chestCost:30,it:{}},drop);
 assert.equal(Interactions.nearest(terrain,p,[drop],[]),null,'drop já coletado');
});
test('variantes do baú mantêm madeira, douram ferragens e articulam tampa sem alterar o modelo pago',()=>{
 const VM=require('../game/chest-model.js'),fs=require('node:fs'),path=require('node:path');
 const glb=fs.readFileSync(path.join(__dirname,'../game/assets/props/chest.glb'));
 const gltf=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
 const model=new THREE.Group(),wood=new THREE.MeshStandardMaterial({color:0x9a5b2b});
 // Reconstrói os limites das peças do GLB para testar a articulação real,
 // sem carregar a textura ou depender de um navegador no CI.
 for(const [i,node] of gltf.nodes.entries())if(node.mesh!==undefined){
  const parent=gltf.nodes.find(n=>n.children?.includes(i)),a=gltf.accessors[gltf.meshes[node.mesh].primitives[0].attributes.POSITION];
  const min=new THREE.Vector3(...a.min).add(new THREE.Vector3(...parent.matrix.slice(12,15))).multiplyScalar(20);
  const max=new THREE.Vector3(...a.max).add(new THREE.Vector3(...parent.matrix.slice(12,15))).multiplyScalar(20);
  const bounds=new THREE.Box3(min,max),mesh=new THREE.Mesh(new THREE.BoxGeometry(...bounds.getSize(new THREE.Vector3()).toArray()),wood);
  mesh.position.copy(bounds.getCenter(new THREE.Vector3()));mesh.name=node.name;model.add(mesh);
 }
 const {closed,opened}=VM.variants(THREE,model);
 assert.equal(model.getObjectByName('Object_25').material,wood);
 assert.equal(closed.getObjectByName('Object_5').material,wood);
 assert.equal(closed.getObjectByName('Object_7').material,wood);
 assert.equal(closed.getObjectByName('Object_25').material.name,'Ferragens douradas');
 assert.equal(closed.getObjectByName('Object_15').material.name,'Ferragens douradas');
 const hinge=opened.getObjectByName('Tampa articulada');
 assert.ok(hinge&&hinge.rotation.x>Math.PI/2);
 assert.equal(opened.getObjectByName('Object_7').parent,hinge);
 assert.equal(opened.getObjectByName('Object_27').parent,hinge);
 assert.equal(opened.getObjectByName('Object_25').visible,false);
 const closedBox=new THREE.Box3().setFromObject(closed),openBox=new THREE.Box3().setFromObject(opened);
 assert.ok(openBox.max.y>closedBox.max.y+9);
 assert.ok(openBox.min.y>=closedBox.min.y-1e-5);
 assert.equal(VM.fallback(THREE,true,true).getObjectByName('Tampa articulada').rotation.x,VM.OPEN_ANGLE);
});

test('HUD limita as barras à porcentagem do máximo, mesmo com um milhão de vida',()=>{
 const Hud=require('../game/hud.js');
 assert.equal(Hud.percentage(100,100),100);
 assert.equal(Hud.percentage(500000,1000000),50);
 assert.equal(Hud.percentage(1000000,1000000),100);
 assert.equal(Hud.percentage(1100000,1000000),100);
 assert.equal(Hud.percentage(-5,100),0);
 assert.equal(Hud.percentage(10,0),0);
 assert.equal(Hud.percentage(Infinity,100),0);
});
test('HUD de chefes usa uma barra por boss vivo e limpa a interface ao morrer ou retornar ao menu',()=>{
 const Hud=require('../game/hud.js');
 function el(){
  return {style:{},attrs:{},children:[],hidden:true,textContent:'',
   setAttribute(name,value){this.attrs[name]=value},
   appendChild(child){this.children.push(child);child.parent=this},
   remove(){this.parent.children.splice(this.parent.children.indexOf(this),1)}
  };
 }
 const ids=Object.fromEntries(['player-hud','boss-hud','hp','xp','hp-text','xp-text','hp-track','xp-track'].map(id=>[id,el()]));
 const hud=Hud.create({getElementById:id=>ids[id],createElement:el});
 const p={hp:100,max:100,xp:4,need:8},b1={boss:'BOCARRINHA',hp:1500,max:2000},b2={boss:'LINGUAZINHA',hp:3000,max:6000},normal={hp:20};
 hud.draw(p,[normal]);assert.equal(ids['player-hud'].hidden,false);assert.equal(ids['boss-hud'].hidden,true);
 assert.equal(ids.hp.style.width,'100%');assert.equal(ids.xp.style.width,'50%');
 hud.draw(p,[normal,b1,b2]);assert.equal(ids['boss-hud'].hidden,false);
 const [row1,row2]=ids['boss-hud'].children;
 assert.equal(row1.children[0].textContent,'BOCARRINHA');assert.equal(row2.children[0].textContent,'LINGUAZINHA');
 assert.equal(row1.children[1].children[0].style.width,'75%');assert.equal(row2.children[1].children[0].style.width,'50%');
 p.max=1000000;p.hp=1000000;p.xp=99999;p.need=100;
 b1.hp=500;b2.hp=0;
 hud.draw(p,[b1,b2,normal]);
 assert.equal(ids.hp.style.width,'100%');assert.equal(ids.xp.style.width,'100%');
 assert.equal(ids['hp-text'].textContent,'1.000.000 / 1.000.000');
 assert.deepEqual(ids['boss-hud'].children,[row1],'reutiliza o elemento do chefe e remove o derrotado');
 assert.equal(row1.children[1].children[0].style.width,'25%');
 b1.hp=0;hud.draw(p,[b1,b2]);assert.equal(ids['boss-hud'].hidden,true);assert.equal(ids['boss-hud'].children.length,0);
 b1.hp=2000;hud.draw(p,[b1]);p.hp=0;hud.draw(p,[b1]);assert.equal(ids['boss-hud'].hidden,true);
 hud.draw(null);assert.equal(ids['player-hud'].hidden,true);assert.equal(ids['boss-hud'].hidden,true);
});

const Enemies=require('../game/enemies.js');
test('zumbis só surgem no minuto 3, com presença de 30% nos spawns e 40% nas hordas',()=>{
 assert.equal(Enemies.kindAt(179.999,false,()=>0),'skeleton');
 assert.equal(Enemies.kindAt(180,false,()=>.29999),'zombie');
 assert.equal(Enemies.kindAt(180,false,()=>.30),'skeleton');
 assert.equal(Enemies.kindAt(240,true,()=>.39999),'zombie');
 assert.equal(Enemies.kindAt(240,true,()=>.40),'skeleton');
 for(const t of [240,600]){
  const kinds=Enemies.hordeKinds(t);
  assert.equal(kinds.length,30);assert.equal(kinds.filter(k=>k==='zombie').length,12);
 }
 assert.ok(Enemies.hordeKinds(179).every(k=>k==='skeleton'));
 assert.equal(Enemies.create(179,{kind:'zombie'},()=>.99).kind,'skeleton');
});
test('zumbi tem dobro da vida, mais dano, velocidade menor e mantém o sistema de elite',()=>{
 const skeleton=Enemies.create(180,{kind:'skeleton'},()=>.99),zombie=Enemies.create(180,{kind:'zombie'},()=>.99);
 assert.equal(skeleton.hp,66);assert.equal(zombie.hp,132);
 assert.equal(zombie.max,zombie.hp);assert.equal(Enemies.damage(skeleton),9);assert.equal(Enemies.damage(zombie),15);
 assert.ok(zombie.v<skeleton.v);assert.equal(zombie.r,15);
 const elite=Enemies.create(180,{kind:'zombie'},()=>0);
 assert.equal(elite.elite,1);assert.equal(elite.hp,zombie.hp*2);assert.equal(Enemies.damage(elite),19.5);
 assert.ok(Enemies.height(elite)>Enemies.height(zombie));assert.equal(Interactions.dropsChest(elite,()=>.19),true);
 assert.deepEqual(Enemies.rewards(zombie,()=>.999),{xp:2,gold:4});
 assert.deepEqual(Enemies.rewards(elite,()=>.999),{xp:3,gold:15});
 for(const boss of ['BOCARRINHA','LINGUAZINHA']){
  const e=Enemies.create(420,{boss},()=>0);assert.equal(e.kind,'boss');assert.equal(e.elite,0);
  assert.equal(Enemies.damage(e),25);assert.equal(Interactions.dropsChest(e),true);
  assert.equal(e.hp,boss==='BOCARRINHA'?2000:6000);
 }
});
test('animação do zumbi acompanha distância real e não avança o passo quando bloqueado',()=>{
 const z=Enemies.create(180,{kind:'zombie'},()=>.99);
 for(let i=0;i<20;i++)Enemies.advanceGait(z,z.v*.05,.05);
 assert.ok(z.gait>.95);assert.ok(z.gaitPhase>0);const phase=z.gaitPhase;
 for(let i=0;i<20;i++)Enemies.advanceGait(z,0,.05);
 assert.equal(z.gaitPhase,phase);assert.ok(z.gait<.01);
});
test('zumbi low-poly tem membros articulados, lotes de instâncias reaproveitados e pés próximos ao chão',()=>{
 const Zombie=require('../game/zombie.js'),scene=new THREE.Scene(),crowd=Zombie.create(THREE,scene,330);
 assert.equal(crowd.batches.length,10);
 assert.ok(crowd.batches.every(b=>b.mesh.instanceColor.count===330),'cores pré-alocadas na capacidade completa');
 const e={x:0,y:0,r:15,kind:'zombie',hit:0,gait:.9,gaitPhase:1};
 crowd.begin();crowd.draw(e,0,0,180);crowd.finish();
 assert.equal(crowd.count,1);assert.ok(crowd.batches.every(b=>b.mesh.count===1));
 const a=crowd.batches.map(({mesh})=>Array.from(mesh.instanceMatrix.array.slice(0,16)));
 assert.ok(a.flat().every(Number.isFinite));
 const shin=[5,9].map(i=>new THREE.Vector3(0,-11.35,1).applyMatrix4(crowd.batches[i].node.matrixWorld));
 assert.ok(Math.abs(Math.min(...shin.map(v=>v.y)))<1e-5,'pé não encostou no piso');
 e.gaitPhase+=2;crowd.begin();crowd.draw(e,0,0,180.3);crowd.finish();
 assert.notDeepEqual(Array.from(crowd.batches[4].mesh.instanceMatrix.array.slice(0,16)),a[4]);
 crowd.begin();for(let i=0;i<250;i++)crowd.draw({...e,x:i,y:i*.5},0,0,181);crowd.finish();
 assert.ok(crowd.batches.every(b=>b.mesh.count===250));
 const tint=new THREE.Color();crowd.batches[0].mesh.getColorAt(249,tint);assert.deepEqual(tint.toArray(),[1,1,1]);
 crowd.begin();crowd.draw({...e,elite:1},0,0,181);crowd.finish();crowd.batches[0].mesh.getColorAt(0,tint);assert.ok(tint.r>1&&tint.g<1&&tint.b<1);
 crowd.begin();crowd.finish();assert.ok(crowd.batches.every(b=>b.mesh.count===0));
});
