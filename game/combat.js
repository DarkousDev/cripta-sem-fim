// Regras de área e geometria dos ataques horizontais.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveCombat=api;
})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const TAU=Math.PI*2,STAFF_INNER=10,STAFF_THICKNESS=3.5;
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 function segmentDistanceSq(x,y,ax,ay,bx,by){
  const dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy,t=l?clamp(((x-ax)*dx+(y-ay)*dy)/l,0,1):0;
  return (x-ax-t*dx)**2+(y-ay-t*dy)**2;
 }
 const katanaRadius=area=>32*area;
 // Cada objeto recebe uma geometria já horizontal; nunca gira uma geometria
 // compartilhada de novo quando outro projétil precisa de uma instância.
 function katanaMesh(THREE){
  const g=new THREE.RingGeometry(.52,1,48,1,-Math.PI/2,Math.PI);
  g.rotateX(-Math.PI/2);
  return new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0xeaf6ff,side:THREE.DoubleSide,transparent:true,opacity:.92,depthWrite:false}));
 }
 function placeKatana(o,s){
  o.position.set(s.x,s.height,s.y);o.rotation.set(0,Math.atan2(-s.vy,s.vx),0);
  o.scale.set(s.r,1,s.r);
 }
 function staffAttack({x,y,height,angle,count,area,damage,duration}){
  count=Math.max(1,Math.floor(count));
  return {x,y,height,angle,reach:75*area,damage,duration,elapsed:0,
   staffs:Array.from({length:count},(_,i)=>({dir:i%2?-1:1,offset:i*TAU/count,seen:new Set()}))};
 }
 function staffAngle(attack,staff,elapsed=attack.elapsed){
  return attack.angle+staff.offset+staff.dir*TAU*clamp(elapsed/attack.duration,0,1);
 }
 // Dano no percurso real de cada bastão, não instantâneo em todo o círculo.
 // Amostragem do arco e da translação do jogador evita pular inimigos entre frames.
 function advanceStaff(attack,dt,pivot,foes,canHit,hit){
  const from=attack.elapsed,to=Math.min(attack.duration,from+dt);
  const movement=Math.hypot(pivot.x-attack.x,pivot.y-attack.y);
  const steps=Math.max(1,Math.ceil(Math.max((to-from)/attack.duration*TAU*attack.reach,movement)/5));
  const candidates=foes.filter(e=>e.hp>0&&segmentDistanceSq(e.x,e.y,attack.x,attack.y,pivot.x,pivot.y)<=(attack.reach+e.r+STAFF_THICKNESS)**2);
  for(const staff of attack.staffs){
   for(let i=0;i<=steps;i++){
    const f=i/steps,elapsed=from+(to-from)*f;
    const x=attack.x+(pivot.x-attack.x)*f,y=attack.y+(pivot.y-attack.y)*f,h=attack.height+(pivot.height-attack.height)*f;
    const angle=staffAngle(attack,staff,elapsed),dx=Math.cos(angle),dy=Math.sin(angle);
    const ax=x+dx*STAFF_INNER,ay=y+dy*STAFF_INNER,bx=x+dx*attack.reach,by=y+dy*attack.reach;
    for(const e of candidates){
     if(e.hp<=0||staff.seen.has(e)||segmentDistanceSq(e.x,e.y,ax,ay,bx,by)>(e.r+STAFF_THICKNESS)**2||!canHit(e,x,y,h))continue;
     staff.seen.add(e);hit(e,attack.damage);
    }
   }
  }
  attack.x=pivot.x;attack.y=pivot.y;attack.height=pivot.height;attack.elapsed=to;
  return to>=attack.duration;
 }
 function staffMesh(THREE){
  const root=new THREE.Group();
  function rod(radius,length,x,color){
   const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,10).rotateZ(-Math.PI/2),
    new THREE.MeshPhongMaterial({color,shininess:38}));
   mesh.position.x=x;root.add(mesh);
  }
  // Um único bastão radial, como o ponteiro de um relógio. As extremidades
  // douradas fazem parte da mesma peça, não são projéteis separados.
  rod(2.6,1,.5,0x9c3227);rod(3.45,.10,.05,0xe7bf57);rod(3.45,.10,.95,0xe7bf57);
  return root;
 }
 function placeStaff(o,attack,staff){
  const a=staffAngle(attack,staff);
  o.position.set(attack.x+Math.cos(a)*STAFF_INNER,attack.height,attack.y+Math.sin(a)*STAFF_INNER);
  o.rotation.set(0,-a,0);o.scale.set(attack.reach-STAFF_INNER,1,1);
 }
 return {TAU,STAFF_INNER,STAFF_THICKNESS,segmentDistanceSq,katanaRadius,katanaMesh,placeKatana,staffAttack,staffAngle,advanceStaff,staffMesh,placeStaff};
});
