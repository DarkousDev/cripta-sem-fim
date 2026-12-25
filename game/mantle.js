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
 // Coordenadas locais: d = avanço da raiz relativo à face superior;
 // x é a tangente da borda, z é a direção de subida. Cada plano descreve
 // exatamente o piso de um lado da face (inclusive a lateral inclinada).
 const TOP_EPS=.07;
 function planeHeight(plane,t,d){return plane.h+plane.t*t+plane.n*d;}
 function requiredLower(pose,plane,t,d){
  let h=-Infinity;
  for(const {vertices:v} of pose.meshes)for(let i=0;i<v.length;i+=3)
   h=Math.max(h,planeHeight(plane,t+v[i],d+v[i+2])-v[i+1]);
  return h;
 }
 // Exato para uma malha triangular e uma face plana: além dos vértices
 // sobre o patamar, testa as interseções das arestas com a face vertical.
 function requiredUpper(pose,plane,t,d){
  let h=-Infinity;
  for(const {vertices:v,edges} of pose.meshes){
   for(let i=0;i<v.length;i+=3)if(v[i+2]+d>0)
    h=Math.max(h,planeHeight(plane,t+v[i],d+v[i+2])-v[i+1]);
   for(let i=0;i<edges.length;i+=2){
    const a=edges[i]*3,b=edges[i+1]*3,az=v[a+2]+d,bz=v[b+2]+d;
    if((az>0)===(bz>0))continue;
    const f=az/(az-bz),x=v[a]+(v[b]-v[a])*f,y=v[a+1]+(v[b+1]-v[a+1])*f;
    h=Math.max(h,planeHeight(plane,t+x,0)-y);
   }
  }
  return h;
 }
 // Limite de avanço para um corpo que ainda está abaixo do topo.
 // Interpolação da aresta no plano do topo evita que só os vértices
 // passem no teste enquanto a superfície do triângulo atravessa a rocha.
 function safeForward(pose,plane,t,d,h){
  let far=-Infinity;
  for(const q of pose.meshes){
   const {vertices:v,edges}=q,signed=q.signed||(q.signed=new Float32Array(v.length/3));
   for(let i=0,j=0;i<v.length;i+=3,j++){
    const y=v[i+1]+h-planeHeight(plane,t+v[i],d+v[i+2])+TOP_EPS;
    signed[j]=y;if(y<0)far=Math.max(far,v[i+2]);
   }
   for(let i=0;i<edges.length;i+=2){
    const a=edges[i],b=edges[i+1],ay=signed[a],by=signed[b];
    if((ay<0)===(by<0))continue;
    const f=ay/(ay-by),z=v[3*a+2]+(v[3*b+2]-v[3*a+2])*f;
    far=Math.max(far,z);
   }
  }
  return -far-.12;
 }
 function constrain(pose,edge,t,d,h,lift=1.2){
  h=Math.max(h,requiredLower(pose,edge.low,t,d)-TOP_EPS);
  const needed=requiredUpper(pose,edge.high,t,d);
  h=Math.max(h,Math.min(needed-TOP_EPS,h+lift));
  if(needed>h+TOP_EPS){
   if(Math.abs(edge.high.n)<1e-8)d=Math.min(d,safeForward(pose,edge.high,t,d,h));
   else{
    // Uma inclinação normal à face muda a altura quando a raiz recua.
    // Bissecção no teste triangular real, sem assumir chão horizontal.
    let hi=d,lo=Math.min(d,-52);
    for(let i=0;i<13;i++){
     const mid=(lo+hi)*.5;
     if(requiredUpper(pose,edge.high,t,mid)<=h+TOP_EPS)lo=mid;else hi=mid;
    }
    d=lo;
   }
  }
  h=Math.max(h,requiredLower(pose,edge.low,t,d)-TOP_EPS,requiredUpper(pose,edge.high,t,d)-TOP_EPS);
  return {d,h};
 }
 function begin(p,target,clips,level,rig){
  const rise=target.h-p.airY,name=choose(rise,level,p.mantleSide),spec=clips?.[name];
  if(rise<5||rise>2*level+.01||!spec||!Array.isArray(spec.motion)||!rig?.prepareMantlePose||!target.high||!target.low)return false;
  const {nx,nz,edgeX,edgeY}=target;
  const startD=(p.x-edgeX)*nx+(p.y-edgeY)*nz,startT=(p.x-edgeX)*nz-(p.y-edgeY)*nx,
        endD=(target.x-edgeX)*nx+(target.y-edgeY)*nz,endT=(target.x-edgeX)*nz-(target.y-edgeY)*nx;
  p.mantleSide=!p.mantleSide;
  p.mantle={name,spec,target,rig,startD,startT,endD,endT,startH:p.airY,d:startD,elapsed:0};
  p.support=null;p.airborne=false;p.jump=p.jumpV=0;p.fallPeak=null;p.pendingLanding=null;p.mantleVisualLift=0;
  p.mantleFrame={name,progress:0,nx,nz};
  return true;
 }
 function advance(p,dt){
  const m=p.mantle;if(!m)return false;
  const {target,spec,rig}=m;
  m.elapsed=Math.min(spec.seconds,m.elapsed+dt);
  const progress=m.elapsed/spec.seconds,[forward,up]=sample(spec.motion,progress),high=spec.height===2;
  let pose=rig.prepareMantlePose(m.name,progress,dt);
  if(!pose?.meshes?.length){
   // Não há como garantir colisão sem a pose real. Volta ao último
   // ponto seguro fora da face e entrega novamente à gravidade.
   p.x=target.edgeX+target.nx*m.startD+target.nz*m.startT;
   p.y=target.edgeY+target.nz*m.startD-target.nx*m.startT;
   p.airY=m.startH;p.mantle=null;p.mantleFrame=null;p.airborne=true;return false;
  }
  const gripStart=high?.20:.22,gripEnd=high?.70:.52,releaseEnd=high?.84:.70;
  const gripWeight=smooth((progress-(high?.10:.11))/(gripStart-(high?.10:.11)))*(1-smooth((progress-gripEnd)/(releaseEnd-gripEnd)));
  const exit=smooth((progress-gripEnd)/(1-gripEnd)),align=smooth(progress/gripStart);
  let t=m.startT+(m.endT-m.startT)*align;
  // Movimento original até o apoio; a entrada no patamar só ocorre na
  // parte final, quando as pernas efetivamente passaram pela quina.
  let d=m.startD+spec.forward*29.15*forward;
  // Alinha a aproximação à distância de apoio real da palma.
  if(progress<gripStart){const a=smooth(progress/gripStart);d=m.startD+((high?-11.8:-16.0)-m.startD)*a;}
  d+=(m.endD-d)*exit;
  const rise=target.h-m.startH,nominal=spec.height*29.15,extra=Math.max(0,rise-nominal);
  let h=m.startH+Math.min(rise,nominal)*up+extra*smooth(progress/(high?.16:.24));
  const lip=.85;
  if(pose.grips?.length&&gripWeight>0){
   let gd=0,gh=0,total=0,highest=-Infinity;
   for(const {point:g,weight=1} of pose.grips){
    gd+=(lip-g.z)*weight;
    const y=planeHeight(target.high,t+g.x,lip)-g.y+.35;
    gh+=y*weight;total+=weight;highest=Math.max(highest,y);
   }
   gd/=total;gh/=total;
   // Permite a mão mais baixa se ajustar por IK, sem mover a raiz
   // por causa da mão que já está soltando.
   gh+=(highest-gh)*.35;
   d+=(gd-d)*gripWeight;h+=(gh-h)*gripWeight;
  }
  // Abertura progressiva: não deixa o desbloqueio de um pé dar um
  // salto horizontal. A restrição de recuo é imediata por segurança.
  d=Math.min(d,m.d+150*Math.max(0,dt));
  const lift=progress>=.985?Infinity:1.5+5.5*smooth((progress-gripEnd+.04)/.18);
  let fit=constrain(pose,target,t,d,h,lift);
  // Ajusta somente a mão de apoio, depois verifica a pele novamente.
  // O ponto alvo é a quina superior, não um ponto no meio da face.
  if(pose.grips?.length&&gripWeight>.6&&rig.fitMantleHands){
   const targets=pose.grips.map(({side,point:g,weight=1})=>{
    const x=target.support?clamp(g.x,-target.gripWidth,target.gripWidth):g.x;
    return {side,weight,point:{x,y:planeHeight(target.high,t+x,lip)-fit.h+.35,z:lip-fit.d}};
   });
   if(targets.some(({point:g},i)=>Math.hypot(g.x-pose.grips[i].point.x,g.y-pose.grips[i].point.y,g.z-pose.grips[i].point.z)>.65)){
    pose=rig.fitMantleHands(m.name,targets,smooth((gripWeight-.6)/.4));
    fit=constrain(pose,target,t,fit.d,fit.h,2.5);
   }
  }
  d=fit.d;h=fit.h;m.d=d;
  p.x=target.edgeX+target.nx*d+target.nz*t;
  p.y=target.edgeY+target.nz*d-target.nx*t;
  p.airY=h;p.jump=0;p.jumpV=0;p.airborne=false;
  p.mantleFrame={name:m.name,progress,nx:target.nx,nz:target.nz,prepared:true};
  if(progress>=1){
   // A pose final neutra já não tem pernas penduradas. Se precisou
   // limitar avanço, deixa o último passo concluir sem teleportar.
   if(Math.abs(d-m.endD)<.08){
    // A malha com pés em alturas diferentes pode precisar de poucos
    // centímetros extras numa rampa. Termina no apoio físico exato
    // e amortiza apenas essa diferença visual (sem pouso falso).
    p.x=target.x;p.y=target.y;p.airY=target.h;
    p.mantleVisualLift=Math.max(0,h-target.h);
    p.support=target.support||null;p.mantle=null;
   }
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
   const x=p.x-s.x,z=p.y-s.y,hx=s.edgeHx??s.hx,hz=s.edgeHz??s.hz;
   // Segmento contra as quatro faces; o alvo é o centro do tampo.
   for(const [nx,nz,edge,extent] of [[1,0,-hx,hz],[-1,0,hx,hz],[0,1,-hz,hx],[0,-1,hz,hx]]){
    const dot=dx*nx+dz*nz;if(dot<.55)continue;
    const coordinate=nx?x:z,d=(edge-coordinate)/(nx?dx:dz);
    if(d<0||d>reach||Math.abs(nx?z+dz*d:x+dx*d)>extent)continue;
    if(!best||d<best.distance){
     const edgeX=s.x+(nx?edge:0),edgeY=s.y+(nz?edge:0);
     best={x:s.x,y:s.y,h:s.h,nx,nz,distance:d,support:s,edgeX,edgeY,edgeH:s.h,gripWidth:Math.max(2,extent-2),
      high:{h:s.h,t:0,n:0},low:{h:terrain.at(s.x,s.y),t:0,n:0}};
    }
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
 return {sample,choose,begin,advance,findObject,supported,move,requiredUpper,requiredLower,safeForward,constrain};
});
