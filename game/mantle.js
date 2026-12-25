// Escalada baseada nas curvas de root motion dos FBX fornecidos.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveMantle=api;
})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)};
 function sample(curve,t){
  const f=clamp(t,0,1)*(curve.length-1),i=Math.floor(f),j=Math.min(i+1,curve.length-1),u=f-i;
  return curve[i].map((v,k)=>v+(curve[j][k]-v)*u);
 }
 function choose(rise,level,side){return rise<=level+.01?(side?'mantleLowRH':'mantleLowLH'):'mantleHigh'}
 function begin(p,target,clips,level){
  const rise=target.h-p.airY,name=choose(rise,level,p.mantleSide),spec=clips?.[name];
  if(rise<5||rise>2*level+.01||!spec||!Array.isArray(spec.motion))return false;
  p.mantleSide=!p.mantleSide;
  p.mantle={name,spec,target,startX:p.x,startY:p.y,startH:p.airY,elapsed:0};
  p.support=null;p.airborne=false;p.jump=p.jumpV=0;p.fallPeak=null;p.pendingLanding=null;
  p.mantleFrame={name,progress:0,nx:target.nx,nz:target.nz};
  return true;
 }
 function advance(p,dt){
  const m=p.mantle;if(!m)return false;
  const {target,spec}=m;
  m.elapsed=Math.min(spec.seconds,m.elapsed+dt);
  const progress=m.elapsed/spec.seconds,[forward,up]=sample(spec.motion,progress);
  // O rig tem 53 unidades de altura, enquanto o mapa inscreve 55
  // unidades por metro. Compensação progressiva antes do contato das mãos.
  const rise=target.h-m.startH,nominal=spec.height*29.15,extra=Math.max(0,rise-nominal);
  const height=Math.min(rise,nominal)*up+extra*smooth(progress/(spec.height===2?.16:.24));
  p.x=m.startX+(target.x-m.startX)*forward;
  p.y=m.startY+(target.y-m.startY)*forward;
  p.airY=m.startH+height;p.jump=0;p.jumpV=0;p.airborne=false;
  p.mantleFrame={name:m.name,progress,nx:target.nx,nz:target.nz};
  if(progress>=1){
   p.x=target.x;p.y=target.y;p.airY=target.h;
   p.support=target.support||null;p.mantle=null;
  }
  return true;
 }
 function supported(p,s=p.support){
  return !!s&&s.valid()&&Math.abs(p.x-s.x)<=s.hx&&Math.abs(p.y-s.y)<=s.hz;
 }
 // Objetos de topo sólido (baús fechados). Jarros são quebráveis,
 // portanto não constituem plataformas. A área de apoio é conservadora.
 function findObject(p,dx,dz,terrain,objects,reach=25,maxRise=110){
  const len=Math.hypot(dx,dz);if(!len)return null;dx/=len;dz/=len;
  let best=null;
  for(const s of objects){
   if(!s.valid()||supported(p,s)||s.h-p.airY<5||s.h-p.airY>maxRise||!terrain.canStand(s.x,s.y,12))continue;
   if(Math.abs(terrain.at(s.x,s.y)-terrain.at(p.x,p.y))>2.5)continue;
   const x=p.x-s.x,z=p.y-s.y;
   // Segmento contra as quatro faces; o alvo é o centro do tampo.
   for(const [nx,nz,edge,extent] of [[1,0,-s.hx,s.hz],[-1,0,s.hx,s.hz],[0,1,-s.hz,s.hx],[0,-1,s.hz,s.hx]]){
    const dot=dx*nx+dz*nz;if(dot<.55)continue;
    const coordinate=nx?x:z,d=(edge-coordinate)/(nx?dx:dz);
    if(d<0||d>reach||Math.abs(nx?z+dz*d:x+dx*d)>extent)continue;
    if(!best||d<best.distance)best={x:s.x,y:s.y,h:s.h,nx,nz,distance:d,support:s};
   }
  }
  return best;
 }
 // Movimento normal reutiliza o solver do terreno. Enquanto em um
 // tampo, queda/saída e salto mantêm a altura absoluta, sem chão invisível.
 function move(p,dx,dz,dt,terrain,cave){
  const s=p.support;
  if(!s){terrain.walkPlayer(p,dx,dz);return terrain.advancePlayer(p,dt)}
  if(!s.valid()){
   p.support=null;
   if(!p.airborne){p.airborne=true;p.jumpV=0;p.fallPeak=p.airY;p.jump=Math.max(0,p.airY-terrain.at(p.x,p.y))}
   terrain.walkPlayer(p,dx,dz);return terrain.advancePlayer(p,dt);
  }
  if(p.airborne){
   terrain.walkPlayer(p,dx,dz);
   if(supported(p,s)&&p.airY>=s.h)return cave.advanceJump(p,dt,s.h);
   p.support=null;return terrain.advancePlayer(p,dt);
  }
  const q={x:p.x,y:p.y,airY:terrain.at(p.x,p.y),airborne:false,jump:0,jumpV:0};
  terrain.walkPlayer(q,dx,dz);p.x=q.x;p.y=q.y;
  if(supported(p,s)){p.airY=s.h;p.jump=p.jumpV=0;return null}
  p.support=null;p.airborne=true;p.jumpV=0;p.fallPeak=p.airY;p.jump=Math.max(0,p.airY-terrain.at(p.x,p.y));
  return terrain.advancePlayer(p,dt);
 }
 return {sample,choose,begin,advance,findObject,supported,move};
});
