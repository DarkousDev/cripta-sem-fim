// Caverna em grandes plataformas planas; rampas específicas conectam os níveis.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveTerrain=api;
})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const HALF=1800,LEVEL=55,NAV_STEP=60,NAV_SIZE=2*HALF/NAV_STEP,NAV_RADIUS=34,PLAYER_RADIUS=12,WALL_EPS=.05;
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
 function rng(seed){
  let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296};
 }
 function hash(x,z,seed){
  let n=Math.imul(x,374761393)^Math.imul(z,668265263)^seed;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;
 }
 function noise(x,z,seed,period=0){
  const i=Math.floor(x),j=Math.floor(z),u=smooth(x-i),v=smooth(z-j);
  const wrap=n=>period?((n%period)+period)%period:n;
  const h=(a,b)=>hash(wrap(a),wrap(b),seed);
  const a=h(i,j)*(1-u)+h(i+1,j)*u,b=h(i,j+1)*(1-u)+h(i+1,j+1)*u;
  return a*(1-v)+b*v;
 }
 // Cada célula do mapa pertence a um setor retangular ou a uma rampa explícita.
 function generate(seed,attempt=0){
  seed=seed>>>0;const random=rng(seed^Math.imul(attempt,0x9e3779b9)),swap=random()<.5,flipX=random()<.5,flipZ=random()<.5;
  const pick=(a,b,step=20)=>a+Math.floor(random()*(Math.floor((b-a)/step)+1))*step;
  const overlaps=(a,b,m=0)=>a.x0<b.x1+m&&a.x1>b.x0-m&&a.z0<b.z1+m&&a.z1>b.z0-m;
  // Três faixas com recortes independentes, não uma grade de colunas iguais.
  // As partições têm larguras, proporções, orientação e posições distintas por semente.
  let sectors,ramps,zs,splits;
  function layout(fallback=false){
   zs=[-HALF,fallback?-620:pick(-1100,-360),fallback?620:pick(360,1100),HALF];
   splits=fallback?[460,460,460]:[pick(-840,840),pick(480,940),pick(-840,840)];
   if(flipX)splits=splits.map(x=>-x);
   const pattern=[[2,4],[0,2],[2,6]];
   sectors=[];ramps=[];const reserved=[];
   for(let j=0;j<3;j++)for(let i=0;i<2;i++){
    const tier=pattern[flipZ?2-j:j][flipX?1-i:i],x0=i?splits[j]:-HALF,x1=i?HALF:splits[j],z0=zs[j],z1=zs[j+1];
    sectors.push({id:j*2+i,x0,x1,z0,z1,x:(x0+x1)/2,z:(z0+z1)/2,height:tier*LEVEL,tier,ramps:[]});
    reserved.push([]);
   }
   // Reserva uma área plana e livre ao iniciar a partida.
   reserved[sectors.find(s=>s.tier===0).id].push({x0:-155,x1:155,z0:-155,z1:155});
   function connect(a,b,axis,required){
    if(a.height===b.height)return true;
    const low=a.height<b.height?a:b,high=low===a?b:a,dir=axis==='x'?Math.sign(high.x-low.x):Math.sign(high.z-low.z);
    const edge=axis==='x'?(dir>0?low.x1:low.x0):(dir>0?low.z1:low.z0);
    const rise=high.height-low.height,depth=axis==='x'?low.x1-low.x0:low.z1-low.z0;
    const lo=axis==='x'?Math.max(low.z0,high.z0):Math.max(low.x0,high.x0),hi=axis==='x'?Math.min(low.z1,high.z1):Math.min(low.x1,high.x1);
    const minLength=Math.ceil(rise/.47/20)*20,maxLength=Math.min(depth-130,minLength+300);
    const minWidth=220,maxWidth=Math.min(540,Math.floor((hi-lo-260)/20)*20);
    if(maxLength<minLength||maxWidth<minWidth)return !required;
    function make(center,width,length){
     const foot=edge-dir*length;
     const r={id:ramps.length,from:low.id,to:high.id,axis,dir,edge,foot,width,length,low:low.height,high:high.height,rise,center};
     if(axis==='x')Object.assign(r,{x0:Math.min(foot,edge),x1:Math.max(foot,edge),z0:center-width/2,z1:center+width/2,entry:{x:foot-dir*56,y:center},exit:{x:edge+dir*56,y:center}});
     else Object.assign(r,{z0:Math.min(foot,edge),z1:Math.max(foot,edge),x0:center-width/2,x1:center+width/2,entry:{x:center,y:foot-dir*56},exit:{x:center,y:edge+dir*56}});
     const zMin=center-width/2,zMax=center+width/2;
     const l=axis==='x'?{x0:Math.min(edge,foot-dir*85),x1:Math.max(edge,foot-dir*85),z0:zMin,z1:zMax}:{z0:Math.min(edge,foot-dir*85),z1:Math.max(edge,foot-dir*85),x0:zMin,x1:zMax};
     const h=axis==='x'?{x0:Math.min(edge,edge+dir*100),x1:Math.max(edge,edge+dir*100),z0:zMin,z1:zMax}:{z0:Math.min(edge,edge+dir*100),z1:Math.max(edge,edge+dir*100),x0:zMin,x1:zMax};
     if(reserved[low.id].some(q=>overlaps(q,l,130))||reserved[high.id].some(q=>overlaps(q,h,130)))return false;
     ramps.push(r);low.ramps.push(r);reserved[low.id].push(l);reserved[high.id].push(h);return true;
    }
    for(let k=0;k<60;k++){
     const width=pick(minWidth,maxWidth),length=pick(minLength,Math.floor(maxLength/20)*20);
     const a=lo+width/2+130,b=hi-width/2-130;
     if(make(a+random()*(b-a),width,length))return true;
    }
    // Se uma combinação grande não couber, mantém a conexão com uma rampa menor.
    for(let center=lo+minWidth/2+130;center<=hi-minWidth/2-130;center+=15)
     if(make(center,minWidth,minLength))return true;
    return !required;
   }
   // Sete acessos essenciais nas vizinhanças principais; depois possíveis atalhos
   // nas junções deslocadas entre duas faixas, quando o espaço permite.
   for(let j=0;j<2;j++)for(let i=0;i<2;i++)if(!connect(sectors[j*2+i],sectors[(j+1)*2+i],'z',true))return false;
   for(let j=0;j<3;j++)if(!connect(sectors[j*2],sectors[j*2+1],'x',true))return false;
   for(let j=0;j<2;j++)for(let i=0;i<2;i++)if(random()<.55)connect(sectors[j*2+i],sectors[(j+1)*2+1-i],'z',false);
   return true;
  }
  let ready=false;
  for(let n=0;n<30&&!ready;n++)ready=layout();
  for(let n=0;n<20&&!ready;n++)ready=layout(true);
  if(!ready)return generate(attempt<15?seed:44,attempt<15?attempt+1:0);
  // Rotação ortogonal do layout, incluindo os acessos; a origem continua no piso baixo.
  if(swap){
   for(const s of sectors){[s.x0,s.z0]=[s.z0,s.x0];[s.x1,s.z1]=[s.z1,s.x1];[s.x,s.z]=[s.z,s.x]}
   for(const r of ramps){[r.x0,r.z0]=[r.z0,r.x0];[r.x1,r.z1]=[r.z1,r.x1];r.axis=r.axis==='x'?'z':'x';[r.entry.x,r.entry.y]=[r.entry.y,r.entry.x];[r.exit.x,r.exit.y]=[r.exit.y,r.exit.x]}
  }
  const inside=(x,z,margin=0)=>Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=HALF-margin&&Math.abs(z)<=HALF-margin;
  const bound=(v,r=0)=>clamp(v,-HALF+r,HALF-r);
  function sectorAt(x,z){const a=swap?z:x,b=swap?x:z,j=b<zs[1]?0:b<zs[2]?1:2;return sectors[j*2+(a<splits[j]?0:1)]}
  function rampAt(x,z,sector=sectorAt(x,z)){
   return sector.ramps.find(r=>x>=r.x0&&x<=r.x1&&z>=r.z0&&z<=r.z1)||null;
  }
  function surface(x,z){const sector=sectorAt(x,z);return rampAt(x,z,sector)||sector}
  function elevation(s,x,z){return s.axis?s.low+s.rise*clamp(((s.axis==='x'?x:z)-s.foot)*s.dir/s.length,0,1):s.height}
  function at(x,z){x=bound(x);z=bound(z);return elevation(surface(x,z),x,z)}
  const slope=(x,z)=>{const r=rampAt(x,z);return r?r.rise/r.length:0};
  function normal(x,z){
   const r=rampAt(x,z);if(!r)return [0,1,0];
   const gradient=r.dir*r.rise/r.length,m=Math.hypot(1,gradient);
   return [r.axis==='x'?-gradient/m:0,1/m,r.axis==='z'?-gradient/m:0];
  }
  const offsets=[[1,0],[-1,0],[0,1],[0,-1],[.7071,.7071],[-.7071,.7071],[.7071,-.7071],[-.7071,-.7071]];
  const xx=[...new Set([...sectors.flatMap(s=>[s.x0,s.x1]),...ramps.flatMap(r=>[r.x0,r.x1])])].sort((a,b)=>a-b);
  const zz=[...new Set([...sectors.flatMap(s=>[s.z0,s.z1]),...ramps.flatMap(r=>[r.z0,r.z1])])].sort((a,b)=>a-b);
  // As faces de colisão são extraídas da mesma grade usada para desenhar
  // as plataformas. Cada segmento tem altura variável e normal para o
  // lado baixo. Assim a lateral de uma rampa não vira uma parede infinita.
  const cols=xx.length-1,rows=zz.length-1,cells=[],walls=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)cells.push(surface((xx[i]+xx[i+1])/2,(zz[j]+zz[j+1])/2));
  function addWall(a,b,x0,z0,x1,z1,axis){
   const a0=elevation(a,x0,z0),a1=elevation(a,x1,z1),b0=elevation(b,x0,z0),b1=elevation(b,x1,z1);
   const d0=a0-b0,d1=a1-b1;
   if(Math.max(Math.abs(d0),Math.abs(d1))<.001)return;
   const cuts=d0*d1<0?[0,d0/(d0-d1),1]:[0,1];
   for(let i=1;i<cuts.length;i++){
    const u=cuts[i-1],v=cuts[i],m=(u+v)/2,highA=d0+(d1-d0)*m>0;
    const h0=highA?a0:b0,h1=highA?a1:b1,l0=highA?b0:a0,l1=highA?b1:a1;
    const lerp=(a,b,t)=>a+(b-a)*t;
    walls.push({axis,x0:lerp(x0,x1,u),z0:lerp(z0,z1,u),x1:lerp(x0,x1,v),z1:lerp(z0,z1,v),
     lo0:lerp(l0,l1,u),lo1:lerp(l0,l1,v),hi0:lerp(h0,h1,u),hi1:lerp(h0,h1,v),
     nx:axis==='x'?(highA?1:-1):0,nz:axis==='z'?(highA?1:-1):0,surface:a});
   }
  }
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const k=j*cols+i,s=cells[k];
   if(i+1<cols)addWall(s,cells[k+1],xx[i+1],zz[j],xx[i+1],zz[j+1],'x');
   if(j+1<rows)addWall(s,cells[k+cols],xx[i],zz[j+1],xx[i+1],zz[j+1],'z');
  }
  // Índice espacial: somente faces próximas são visitadas por movimento
  // ou navegação (inclusive centenas de inimigos).
  const WALL_CELL=120,wallGrid=new Map();
  for(const w of walls){
   for(let ix=Math.floor(w.x0/WALL_CELL);ix<=Math.floor(w.x1/WALL_CELL);ix++)
    for(let iz=Math.floor(w.z0/WALL_CELL);iz<=Math.floor(w.z1/WALL_CELL);iz++){
     const k=ix+','+iz;if(!wallGrid.has(k))wallGrid.set(k,[]);wallGrid.get(k).push(w);
    }
  }
  function nearbyWalls(x,z,r){
   const result=new Set();
   for(let ix=Math.floor((x-r)/WALL_CELL);ix<=Math.floor((x+r)/WALL_CELL);ix++)
    for(let iz=Math.floor((z-r)/WALL_CELL);iz<=Math.floor((z+r)/WALL_CELL);iz++)
     for(const w of wallGrid.get(ix+','+iz)||[])result.add(w);
   return result;
  }
  function nearestOnWall(w,x,z,u=0,v=1){
   const dx=w.x1-w.x0,dz=w.z1-w.z0,len=dx*dx+dz*dz;
   const t=len?((x-w.x0)*dx+(z-w.z0)*dz)/len:0,q=clamp(t,u,v);
   const qx=w.x0+dx*q,qz=w.z0+dz*q;
   return {t,q,x:qx,z:qz,dx:x-qx,dz:z-qz};
  }
  // Verifica a faixa da face que está realmente acima dos pés. Ao
  // cair da plataforma, a face torna-se ativa só depois de sair do topo.
  function wallContact(w,x,z,feet,r,support,base){
   // Se o jogador está sobre uma rampa, o apoio do corpo acompanha
   // a rampa até o contato. Assim o encontro com o patamar no topo
   // não cria uma quina invisível no caminho de subida.
   const riseAt=(px,pz)=>support.axis?Math.max(0,elevation(support,px,pz)-base):0;
   const h=feet+WALL_EPS,da=w.hi0-h-riseAt(w.x0,w.z0),db=w.hi1-h-riseAt(w.x1,w.z1);
   if(da<=0&&db<=0)return null;
   let u=0,v=1;
   if(da<=0)u=da/(da-db);
   else if(db<=0)v=da/(da-db);
   const q=nearestOnWall(w,x,z,u,v),side=q.dx*w.nx+q.dz*w.nz;
   // Só a face exposta para o lado baixo bloqueia o jogador. A ponta
   // da faixa acima dos pés NÃO é uma quina sólida: numa rampa ela
   // avança junto com o piso e não deve bloquear quem já está em cima.
   // Quinas reais são cobertas pela união das faces do lado baixo.
   if(side<-.0001)return null;
   const dist=Math.hypot(q.dx,q.dz);
   if(dist>=r-.0001)return null;
   return {depth:r-dist,nx:dist>1e-6?q.dx/dist:w.nx,nz:dist>1e-6?q.dz/dist:w.nz,wall:w};
  }
  function playerContacts(x,z,feet,r=PLAYER_RADIUS){
   const hits=[],support=surface(x,z),base=elevation(support,x,z);
   for(const w of nearbyWalls(x,z,r)){
    const hit=wallContact(w,x,z,feet,r,support,base);if(hit)hits.push(hit);
   }
   return hits;
  }
  function separatePlayer(x,z,feet,r=PLAYER_RADIUS){
   x=bound(x,r);z=bound(z,r);
   // Projeta o disco para fora das faces; normal de contato permite
   // deslizar ao longo da parede, inclusive ao redor de um canto.
   for(let i=0;i<12;i++){
    let deepest=null;
    for(const h of playerContacts(x,z,feet,r))if(!deepest||h.depth>deepest.depth)deepest=h;
    if(!deepest)break;
    x=bound(x+deepest.nx*(deepest.depth+.015),r);
    z=bound(z+deepest.nz*(deepest.depth+.015),r);
   }
   return {x,y:z};
  }
  function diskTouchesCliff(x,z,r){
   for(const w of nearbyWalls(x,z,r)){
    const q=nearestOnWall(w,x,z),gap=w.hi0-w.lo0+(w.hi1-w.lo1-w.hi0+w.lo0)*q.q;
    if(gap>1.25&&q.dx*q.dx+q.dz*q.dz<r*r-1e-6)return true;
   }
   return false;
  }
  // Verifica a continuidade exatamente nos limites dos retângulos. Uma amostra
  // discreta podia saltar um pequeno degrau lateral de uma rampa e prender a IA.
  function continuous(x,z,nx,nz){
   const dx=nx-x,dz=nz-z;let cuts=null;
   if(dx)for(const v of xx){const t=(v-x)/dx;if(t>1e-9&&t<1-1e-9)(cuts||(cuts=[0,1])).push(t)}
   if(dz)for(const v of zz){const t=(v-z)/dz;if(t>1e-9&&t<1-1e-9)(cuts||(cuts=[0,1])).push(t)}
   const h0=at(x,z),h1=at(nx,nz);
   if(!cuts){
    const s=surface((x+nx)*.5,(z+nz)*.5);
    return Math.abs(elevation(s,x,z)-h0)<1.25&&Math.abs(elevation(s,nx,nz)-h1)<1.25;
   }
   cuts.sort((a,b)=>a-b);let h=h0;
   for(let i=1;i<cuts.length;i++){
    const u=cuts[i-1],v=cuts[i];if(v-u<1e-9)continue;
    const m=(u+v)*.5,s=surface(x+dx*m,z+dz*m);
    if(Math.abs(elevation(s,x+dx*u,z+dz*u)-h)>=1.25)return false;
    h=elevation(s,x+dx*v,z+dz*v);
   }
   return Math.abs(h-h1)<1.25;
  }
  // Uma escalada precisa de duas superfícies contínuas junto à quina.
  // A região é só uma validação do apoio da animação: não muda a colisão
  // de caminhada. Verifica todos os recortes exatos da malha procedural.
  function mantlePatch(ex,ez,nx,nz,back,front,width){
   const plane=sign=>{
    const x=ex+nx*sign*.01,z=ez+nz*sign*.01,s=surface(x,z);
    const h=elevation(s,ex,ez),g=s.axis?s.dir*s.rise/s.length:0;
    const gx=s.axis==='x'?g:0,gz=s.axis==='z'?g:0;
    return {h,t:gx*nz-gz*nx,n:gx*nx+gz*nz,gx,gz};
   };
   const low=plane(-1),high=plane(1);
   if(high.h-low.h<5)return null;
   function matches(a,b,pl){
    const x0=Math.min(ex+nx*a,ex+nx*b)-Math.abs(nz)*width,x1=Math.max(ex+nx*a,ex+nx*b)+Math.abs(nz)*width;
    const z0=Math.min(ez+nz*a,ez+nz*b)-Math.abs(nx)*width,z1=Math.max(ez+nz*a,ez+nz*b)+Math.abs(nx)*width;
    if(!inside(x0,z0)||!inside(x1,z1))return false;
    const xs=[x0,...xx.filter(x=>x>x0&&x<x1),x1],zs=[z0,...zz.filter(z=>z>z0&&z<z1),z1];
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
     const q=surface((xs[i]+xs[i-1])/2,(zs[j]+zs[j-1])/2);
     for(const x of [xs[i-1],xs[i]])for(const z of [zs[j-1],zs[j]]){
      if(Math.abs(elevation(q,x,z)-(pl.h+pl.gx*(x-ex)+pl.gz*(z-ez)))>.08)return false;
     }
    }
    return true;
   }
   if(!matches(-back,0,low)||!matches(0,front,high))return null;
   return {low,high};
  }
  // Busca somente faces reais da malha, pelo lado baixo e dentro do alcance.
  // O destino precisa ter apoio livre para o disco inteiro do jogador.
  function findLedge(p,dx,dz,reach=25,maxRise=2*LEVEL){
   const d=Math.hypot(dx,dz);if(!d)return null;dx/=d;dz/=d;
   const feet=p.airY,base=at(p.x,p.y);let best=null;
   for(const w of nearbyWalls(p.x,p.y,reach+PLAYER_RADIUS+6)){
    if(dx*w.nx+dz*w.nz>-.55)continue;
    const q=nearestOnWall(w,p.x,p.y),distance=q.dx*w.nx+q.dz*w.nz;
    if(distance<PLAYER_RADIUS-.5||distance>reach||q.t<0||q.t>1)continue;
    const top=w.hi0+(w.hi1-w.hi0)*q.q,low=w.lo0+(w.lo1-w.lo0)*q.q;
    if(top-low<5||top-feet<5||top-base>maxRise+.01||top-feet>maxRise+.01)continue;
    const nx=-w.nx,nz=-w.nz,depth=PLAYER_RADIUS+5,x=q.x+nx*depth,y=q.z+nz*depth,h=at(x,y);
    if(h-feet<5||h-base>maxRise+.01||!canStand(x,y,PLAYER_RADIUS)||Math.abs(h-top)>9)continue;
    if(!continuous(p.x,p.y,q.x-nx*.05,q.z-nz*.05))continue;
    if(!continuous(q.x+nx*.05,q.z+nz*.05,x,y))continue;
    if(playerContacts(x,y,h).length)continue;
    const patch=mantlePatch(q.x,q.z,nx,nz,reach+24,depth+24,22);
    if(!patch)continue;
    if(!best||distance<best.distance)best={x,y,h,nx,nz,distance,edgeX:q.x,edgeY:q.z,edgeH:top,low:patch.low,high:patch.high};
   }
   return best;
  }
  // Teste exato do segmento olho-alvo nos planos reais da malha. Não
  // amostra em intervalos: uma parede fina jamais some entre duas amostras.
  function cameraClear(x,z,h,nx,nz,nh,margin=8){
   if(!inside(x,z)||!inside(nx,nz))return false;
   const dx=nx-x,dz=nz-z,cuts=[0,1];
   if(dx)for(const v of xx){const t=(v-x)/dx;if(t>0&&t<1)cuts.push(t)}
   if(dz)for(const v of zz){const t=(v-z)/dz;if(t>0&&t<1)cuts.push(t)}
   cuts.sort((a,b)=>a-b);
   for(let i=1;i<cuts.length;i++){
    const a=cuts[i-1],b=cuts[i];if(b-a<1e-9)continue;
    const m=(a+b)*.5,s=surface(x+dx*m,z+dz*m);
    for(const t of [a,b]){
     if(h+(nh-h)*t<elevation(s,x+dx*t,z+dz*t)+margin-.001)return false;
    }
   }
   return true;
  }
  function canStand(x,z,r=0){
   if(!inside(x,z,r))return false;if(!r)return true;
   // Atalhos baratos para os pontos inteiramente contidos no mesmo plano.
   const s=surface(x,z);
   if(x-r>=s.x0&&x+r<=s.x1&&z-r>=s.z0&&z+r<=s.z1&&(s.axis||!s.ramps.some(q=>overlaps(q,{x0:x-r,x1:x+r,z0:z-r,z1:z+r}))))return true;
   if(diskTouchesCliff(x,z,r))return false;
   for(const [u,v] of offsets)if(!continuous(x,z,x+u*r,z+v*r))return false;
   return true;
  }
  function clearPath(x,z,nx,nz,r=0){
   if(!inside(nx,nz,r)||!continuous(x,z,nx,nz))return false;
   if(!r)return true;
   // Toda a trajetória da borda deve ser contínua, independentemente de
   // onde o próximo frame divide o segmento do caminho.
   for(const [u,v] of offsets)if(!continuous(x+u*r,z+v*r,nx+u*r,nz+v*r))return false;
   const d=Math.hypot(nx-x,nz-z),steps=Math.max(1,Math.ceil(d/5));
   for(let i=0;i<=steps;i++){const t=i/steps;if(!canStand(x+(nx-x)*t,z+(nz-z)*t,r))return false}
   return true;
  }
  function walk(actor,dx,dz,r=18,grounded=true){
   function attempt(x,z){
    const nx=bound(x,r),nz=bound(z,r);
    if(!clearPath(actor.x,actor.y,nx,nz,r))return false;
    let f=1;if(grounded){const d=Math.hypot(nx-actor.x,nz-actor.y),dh=at(nx,nz)-at(actor.x,actor.y);if(d)f=d/Math.hypot(d,dh)}
    actor.x+=(nx-actor.x)*f;actor.y+=(nz-actor.y)*f;return true;
   }
   if(!attempt(actor.x+dx,actor.y+dz)){
    // Desliza pela lateral da plataforma, em vez de prender o jogador no canto.
    attempt(actor.x+dx,actor.y);attempt(actor.x,actor.y+dz);
   }
  }
  // Raio compacto, próximo da largura do tronco do AnimMan; a extensão
  // de braços e pernas durante uma animação não aumenta a colisão.
  // Ao cair de uma borda, a face exposta separa o corpo da pedra.
  function walkPlayer(p,dx,dz,r=PLAYER_RADIUS){
   const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/4));
   const feet=()=>p.airborne||p.jump>0?Math.max(p.airY,at(p.x,p.y)):at(p.x,p.y);
   function separateCurrent(){
    const oldFloor=at(p.x,p.y),air=p.airborne||p.jump>0;
    const q=separatePlayer(p.x,p.y,feet(),r);
    // A projeção não pode levar o jogador para cima de uma plataforma.
    const floor=at(q.x,q.y);
    const connected=continuous(p.x,p.y,q.x,q.y);
    if(floor>feet()+.65&&!connected)return;
    p.x=q.x;p.y=q.y;
    if(!air&&!connected&&floor<oldFloor-2.5){p.airborne=true;p.airY=oldFloor;p.jumpV=0;p.fallPeak=oldFloor;p.jump=oldFloor-floor;}
    else if(air)p.jump=Math.max(0,p.airY-floor);
    else{p.airY=floor;p.jump=0;p.jumpV=0;}
   }
   separateCurrent();
   function attempt(x,z){
    const nx=bound(x,r),nz=bound(z,r),d=Math.hypot(nx-p.x,nz-p.y);
    if(d<1e-8)return true;
    const old=at(p.x,p.y),next=at(nx,nz),limit=d*.64+.2,air=p.airborne||p.jump>0;
    if(next-old>limit&&(!air||p.airY<next-WALL_EPS))return false;
    const drop=old-next>Math.max(2.5,limit)&&!continuous(p.x,p.y,nx,nz);
    const f=!air&&!drop?d/Math.hypot(d,next-old):1;
    const tx=p.x+(nx-p.x)*f,tz=p.y+(nz-p.y)*f;
    const candidateFloor=at(tx,tz);
    const candidateFeet=air?Math.max(p.airY,candidateFloor):Math.max(old,candidateFloor);
    const q=separatePlayer(tx,tz,candidateFeet,r);
    const floor=at(q.x,q.y),move=Math.hypot(q.x-p.x,q.y-p.y);
    if(floor-old>move*.64+.2&&(!air||p.airY<floor-WALL_EPS))return false;
    // Nunca aceita um contato não resolvido (por exemplo canto muito
    // estreito). O próximo eixo tenta deslizar no lugar de atravessar.
    if(playerContacts(q.x,q.y,Math.max(candidateFeet,floor),r).length)return false;
    const oldX=p.x,oldZ=p.y;
    p.x=q.x;p.y=q.y;
    if(!air){
     if(old-floor>Math.max(2.5,move*.64+.2)&&!continuous(oldX,oldZ,p.x,p.y)){p.airborne=true;p.airY=old;p.jumpV=0;p.fallPeak=old;p.jump=old-floor;}
     else{p.airY=floor;p.jump=0;p.jumpV=0;}
    }else{p.airborne=true;p.jump=Math.max(0,p.airY-floor);}
    return true;
   }
   for(let i=0;i<steps;i++){
    const x=dx/steps,z=dz/steps;
    if(!attempt(p.x+x,p.y+z)){attempt(p.x+x,p.y);attempt(p.x,p.y+z);}
   }
  }
  // Resolve o volume também quando não há entrada horizontal: a queda
  // pode ativar uma parede próxima mesmo com o jogador parado.
  function advancePlayer(p,dt,r=PLAYER_RADIUS){
   if(p.airborne||p.jump>0){
    const oldFloor=at(p.x,p.y),future=p.airY+(p.jumpV||0)*dt-341*dt*dt*.5;
    const feet=Math.max(oldFloor,future),q=separatePlayer(p.x,p.y,feet,r);
    if(at(q.x,q.y)<=feet+.65){p.x=q.x;p.y=q.y;}
   }
   const landing=advanceJump(p,dt,at(p.x,p.y));
   // Em um pouso junto à quina, garante a mesma folga no novo plano.
   // A projeção horizontal perto de uma rampa pode mudar ligeiramente
   // a altura do piso. Recalcule os contatos nessa nova altura.
   for(let i=0;i<4;i++){
    const before=at(p.x,p.y),feet=p.airborne?Math.max(p.airY,before):before;
    const q=separatePlayer(p.x,p.y,feet,r),floor=at(q.x,q.y);
    const connected=continuous(p.x,p.y,q.x,q.y);
    if((floor>feet+.65&&!connected)||Math.hypot(q.x-p.x,q.y-p.y)<1e-6)break;
    p.x=q.x;p.y=q.y;
    if(p.airborne)p.jump=Math.max(0,p.airY-floor);
    else if(!connected&&before-floor>2.5){p.airborne=true;p.airY=before;p.jump=before-floor;p.jumpV=0;p.fallPeak=before;}
    else p.airY=floor;
   }
   return landing;
  }
  // Linha verdadeiramente horizontal, usada pelos ataques que não acompanham o relevo.
  function clearAtHeight(x,z,nx,nz,h){
   const d=Math.hypot(nx-x,nz-z),steps=Math.max(1,Math.ceil(d/7));
   for(let i=0;i<=steps;i++){
    const f=i/steps,px=x+(nx-x)*f,pz=z+(nz-z)*f;
    if(!inside(px,pz)||at(px,pz)>=h-1)return false;
   }
   return true;
  }
  const spawnSafe=(x,z,margin)=>canStand(x,z,margin)&&(!nav||nearestNode(x,z,Math.min(margin,NAV_RADIUS))>=0);
  function around(x,z,min,max,random=Math.random,margin=45){
   for(let i=0;i<120;i++){
    const a=random()*Math.PI*2,d=Math.sqrt(min*min+random()*(max*max-min*min)),px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
    if(spawnSafe(px,pz,margin))return {x:px,y:pz};
   }
   for(let i=0;i<72;i++){
    const a=i*Math.PI/36,d=(min+max)/2,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
    if(spawnSafe(px,pz,margin))return {x:px,y:pz};
   }
   return {x:0,y:0}; // centro inferior sempre livre
  }
  function scatter(random,near=false){
   if(near)return around(0,0,135,740,random,45);
   for(let i=0;i<100;i++){const x=(random()*2-1)*(HALF-55),y=(random()*2-1)*(HALF-55);if(spawnSafe(x,y,35))return {x,y}}
   return {x:0,y:0};
  }
  // Uma malha ortogonal cortada nos limites exatos das plataformas e das rampas.
  // Planos independentes + faces verticais explícitas: sem interpolação entre andares.
  function geometry(){
   const positions=[],uvs=[],colors=[],indices=[];
   function quad(points,face,kind,surface){
    const n=positions.length/3;
    points.forEach(([x,h,z],i)=>{
     const tone=.84+(noise(x/260,z/260,seed^987)-.5)*.10,top=h/(6*LEVEL);
     positions.push(x,h,z);
     if(face==='x')uvs.push(z/150,h/135);else if(face==='z')uvs.push(x/150,h/135);else uvs.push((x+HALF)/185,(z+HALF)/185);
     if(kind==='wall'){
      const v=(i<2?.47:.65)+(noise(x/100,z/100,seed^85)-.5)*.12;
      colors.push(v*.97,v,v*1.05);
     }else if(surface.axis){colors.push(tone+.15,tone+.12,tone+.06)}
     else colors.push(tone+top*.10,tone+top*.055,tone-top*.02);
    });
    indices.push(n,n+1,n+2,n+2,n+1,n+3);
   }
   for(let j=0;j<zz.length-1;j++)for(let i=0;i<xx.length-1;i++){
    const x0=xx[i],x1=xx[i+1],z0=zz[j],z1=zz[j+1],s=surface((x0+x1)/2,(z0+z1)/2);
    const h=(x,z)=>elevation(s,x,z);
    quad([[x0,h(x0,z0),z0],[x0,h(x0,z1),z1],[x1,h(x1,z0),z0],[x1,h(x1,z1),z1]],'top','top',s);
   }
   for(const w of walls)quad([[w.x0,w.lo0,w.z0],[w.x1,w.lo1,w.z1],[w.x0,w.hi0,w.z0],[w.x1,w.hi1,w.z1]],w.axis,'wall',w.surface);
   return {positions:new Float32Array(positions),uvs:new Float32Array(uvs),colors:new Float32Array(colors),indices:new Uint32Array(indices)};
  }
  // Fluxo de navegação compartilhado pelos inimigos, calculado uma vez por célula do jogador.
  let nav=null,flow=null,flowCell=null;
  function navigation(){
   if(nav)return nav;
   const n=NAV_SIZE*NAV_SIZE,valid=new Uint8Array(n),links=new Int32Array(n*8);links.fill(-1);
   const point=i=>({x:-HALF+(i%NAV_SIZE+.5)*NAV_STEP,y:-HALF+(Math.floor(i/NAV_SIZE)+.5)*NAV_STEP});
   for(let i=0;i<n;i++){const p=point(i);valid[i]=canStand(p.x,p.y,NAV_RADIUS)?1:0}
   const dirs=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
   for(let i=0;i<n;i++)if(valid[i]){
    const x=i%NAV_SIZE,z=Math.floor(i/NAV_SIZE),p=point(i);
    for(let d=0;d<8;d++){
     const [dx,dz]=dirs[d],u=x+dx,v=z+dz,j=v*NAV_SIZE+u;
     if(u<0||u>=NAV_SIZE||v<0||v>=NAV_SIZE||!valid[j]||j<i)continue;
     const q=point(j);
     if(clearPath(p.x,p.y,q.x,q.y,NAV_RADIUS)&&clearPath(q.x,q.y,p.x,p.y,NAV_RADIUS)){
      links[i*8+d]=j;links[j*8+(d<4?(d+2)%4:4+(d-4+2)%4)]=i;
     }
    }
   }
   // Descarta pontos isolados da amostragem da grade (não são rotas úteis).
   for(let i=0;i<n;i++)if(valid[i]&&!links.subarray(i*8,i*8+8).some(j=>j>=0))valid[i]=0;
   nav={valid,links,point};return nav;
  }
  function nearestNode(x,z,r=18){
   const n=navigation(),ix=clamp(Math.floor((x+HALF)/NAV_STEP),0,NAV_SIZE-1),iz=clamp(Math.floor((z+HALF)/NAV_STEP),0,NAV_SIZE-1);
   let best=-1,dist=Infinity;
   for(let span=0;span<=4;span++){
    for(let j=Math.max(0,iz-span);j<=Math.min(NAV_SIZE-1,iz+span);j++)for(let i=Math.max(0,ix-span);i<=Math.min(NAV_SIZE-1,ix+span);i++){
     if(span&&Math.max(Math.abs(i-ix),Math.abs(j-iz))!==span)continue;
     const k=j*NAV_SIZE+i;if(!n.valid[k])continue;const p=n.point(k),d=Math.hypot(p.x-x,p.y-z);
     if(d<dist&&clearPath(x,z,p.x,p.y,r)){dist=d;best=k}
    }
    if(best>=0)return best;
   }
   return best;
  }
  function flowTo(x,z){
   const ix=clamp(Math.floor((x+HALF)/NAV_STEP),0,NAV_SIZE-1),iz=clamp(Math.floor((z+HALF)/NAV_STEP),0,NAV_SIZE-1),s=surface(x,z),cell=(iz*NAV_SIZE+ix)+':'+(s.axis?'r':'s')+s.id;
   if(flow&&flowCell===cell)return flow;
   const n=navigation();let target=nearestNode(x,z,18);if(target<0)target=nearestNode(x,z,0);flowCell=cell;
   const next=new Int32Array(n.valid.length),queue=new Int32Array(n.valid.length);next.fill(-1);
   if(target<0)return flow={target,next,visited:0};
   let head=0,tail=1;queue[0]=target;next[target]=target;
   while(head<tail){
    const k=queue[head++];
    for(let d=0;d<8;d++){const j=n.links[k*8+d];if(j>=0&&next[j]<0){next[j]=k;queue[tail++]=j}}
   }
   return flow={target,next,visited:tail};
  }
  function route(actor,target,r=18){
   const a=sectorAt(actor.x,actor.y),b=sectorAt(target.x,target.y);
   const rect={x0:Math.min(actor.x,target.x)-r,x1:Math.max(actor.x,target.x)+r,z0:Math.min(actor.y,target.y)-r,z1:Math.max(actor.y,target.y)+r};
   if(a===b&&!a.ramps.some(q=>overlaps(q,rect))||Math.hypot(target.x-actor.x,target.y-actor.y)<155&&clearPath(actor.x,actor.y,target.x,target.y,r)){actor.navNode=-1;return target}
   const n=navigation(),f=flowTo(target.x,target.y);
   let k=actor.navNode;
   if(!Number.isInteger(k)||k<0||f.next[k]<0||Math.hypot(n.point(k).x-actor.x,n.point(k).y-actor.y)>NAV_STEP*2||!clearPath(actor.x,actor.y,n.point(k).x,n.point(k).y,r))k=nearestNode(actor.x,actor.y,r);
   if(k<0||f.next[k]<0){actor.navNode=-1;return target}
   let p=n.point(k);
   if(Math.hypot(p.x-actor.x,p.y-actor.y)<1&&f.next[k]!==k){const j=f.next[k],q=n.point(j);if(clearPath(actor.x,actor.y,q.x,q.y,r)){k=j;p=q}}
   actor.navNode=k;
   if(f.next[k]===k&&clearPath(actor.x,actor.y,target.x,target.y,r))return target;
   return p;
  }
  // Valida a conectividade da malha antes de aceitar a semente. Se dois
  // acessos próximos criarem um corredor estreito, refaz deterministicamente
  // a distribuição até TODOS os setores e nós transitáveis terem uma rota.
  const n=navigation(),reachable=flowTo(0,0).visited,validCount=n.valid.reduce((a,b)=>a+b,0);
  if(!reachable||reachable!==validCount)return generate(attempt<15?seed:44,attempt<15?attempt+1:0);
  return {seed,sectors,ramps,at,sectorAt,rampAt,inside,bound,slope,normal,canStand,clearPath,clearAtHeight,walk,walkPlayer,advancePlayer,playerContacts,findLedge,cameraClear,around,scatter,geometry,navigation,nearestNode,flowTo,route};
 }
 // Textura de pedra contínua: ruído multifrequência, veios e fissuras irregulares.
 function rockTexture(THREE,doc=document){
  const size=256,canvas=doc.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size),data=img.data;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const u=x/size,v=y/size;
   const coarse=noise(u*5,v*5,903,5),mid=noise(u*16,v*16,2391,16),fine=noise(u*52,v*52,254,52);
   const wx=u*9+(noise(u*9,v*9,432,9)-.5)*.76,wz=v*9+(noise(u*9,v*9,832,9)-.5)*.76;
   let d1=Infinity,d2=Infinity;const ix=Math.floor(wx),iz=Math.floor(wz);
   for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
    const i=ix+a,j=iz+b,wi=(i%9+9)%9,wj=(j%9+9)%9,dx=wx-(i+.16+.68*hash(wi,wj,9)),dz=wz-(j+.16+.68*hash(wi,wj,50)),d=dx*dx+dz*dz;
    if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d;
   }
   const crack=(1-smooth((Math.sqrt(d2)-Math.sqrt(d1))/.075))*(.45+.55*mid);
   const grain=hash(x,y,519)-.5,vein=Math.pow(Math.max(0,Math.sin((u*3+v*5+coarse*.9+mid*.17)*Math.PI*2)),14);
   const c=77+(coarse-.5)*50+(mid-.5)*32+(fine-.5)*24+grain*14-crack*24+vein*10;
   const k=(y*size+x)*4;data[k]=c-5+vein*5;data[k+1]=c+1;data[k+2]=c+10-vein*3;data[k+3]=255;
  }
  ctx.putImageData(img,0,0);const tex=new THREE.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;return tex;
 }
 function buffer(THREE,data){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(data.positions,3));
  g.setAttribute('uv',new THREE.BufferAttribute(data.uvs,2));
  g.setAttribute('color',new THREE.BufferAttribute(data.colors,3));
  g.setIndex(new THREE.BufferAttribute(data.indices,1));g.computeVertexNormals();g.computeBoundingSphere();return g;
 }
 function perimeter(terrain){
  const positions=[],uvs=[],colors=[],indices=[],perSide=64,count=perSide*4,layers=7,seed=terrain.seed;
  for(let i=0;i<=count;i++){
   const k=i%count,side=Math.floor(k/perSide),t=k%perSide/perSide;
   const x=side===0?-1+2*t:side===1?1:side===2?1-2*t:-1;
   const z=side===0?-1:side===1?-1+2*t:side===2?1:1-2*t;
   const base=-4,rough=noise(k/4,0,seed,64),jag=hash(k,2,seed),top=6*LEVEL+185+rough*100+jag*32;
   for(let l=0;l<layers;l++){
    const h=[0,70+14*jag,185+22*jag,6*LEVEL+18,top*.82,top,top-26][l],out=[0,0,0,0,18+38*rough,60+70*jag,190][l],e=HALF+out;
    positions.push(x*e,base+h,z*e);uvs.push(i*2*HALF/(perSide*150),h/125);
    const v=[.45,.73,.56,.78,.61,.82,.60][l]+(jag-.5)*.22;colors.push(v*.98,v,v*1.04);
    if(i<count&&l<layers-1){const a=i*layers+l,b=a+layers;indices.push(a,b,a+1,b,b+1,a+1)}
   }
  }
  return {positions:new Float32Array(positions),uvs:new Float32Array(uvs),colors:new Float32Array(colors),indices:new Uint16Array(indices)};
 }
 function visual(THREE,terrain,texture){
  const root=new THREE.Group();
  const ground=new THREE.Mesh(buffer(THREE,terrain.geometry()),new THREE.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:4.4,roughness:1,vertexColors:true,side:THREE.DoubleSide}));
  const wall=new THREE.Mesh(buffer(THREE,perimeter(terrain)),new THREE.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:7,roughness:1,vertexColors:true,side:THREE.DoubleSide}));
  root.add(ground,wall);return root;
 }
 function dispose(root){root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})}
 function advanceJump(p,dt,newGround){
  if(!p.airborne&&!(p.jump>0)){p.airY=newGround;p.jump=0;p.jumpV=0;return null}
  p.airborne=true;
  const old=p.airY,velocity=p.jumpV||0,g=341;
  if(!Number.isFinite(p.fallPeak))p.fallPeak=old;
  const apex=clamp(velocity/g,0,dt);
  p.fallPeak=Math.max(p.fallPeak,old+velocity*apex-g*apex*apex*.5);
  p.airY=old+velocity*dt-g*dt*dt*.5;p.jumpV=velocity-g*dt;p.jump=Math.max(0,p.airY-newGround);
  if(p.airY<=newGround){
   // Métricas prontas para a futura regra de dano de queda, ainda sem alterar HP.
   const landing={drop:Math.max(0,p.fallPeak-newGround),impactSpeed:Math.max(0,-p.jumpV)};
   p.jump=0;p.jumpV=0;p.airY=newGround;p.airborne=false;p.fallPeak=null;return landing;
  }
  return null;
 }
 function startJump(p,ground){
  if(p.airborne||p.jump>0)return false;
  p.airborne=true;p.airY=ground+.55;p.fallPeak=p.airY;p.jump=.55;p.jumpV=129.25;return true;
 }
 return {HALF,LEVEL,NAV_STEP,PLAYER_RADIUS,rng,generate,rockTexture,visual,dispose,perimeter,advanceJump,startJump};
});
