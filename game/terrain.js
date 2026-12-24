// Caverna em grandes plataformas planas; rampas específicas conectam os níveis.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveTerrain=api;
})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const HALF=1800,LEVEL=55,NAV_STEP=60,NAV_SIZE=2*HALF/NAV_STEP,NAV_RADIUS=34;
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
 function generate(seed){
  seed=seed>>>0;const random=rng(seed),flipX=random()<.5,flipZ=random()<.5;
  const split=400+Math.floor(random()*100/20)*20;
  const xs=[-HALF,flipX?-split:split,HALF],zs=[-HALF,-620+Math.floor(random()*160/20)*20,460+Math.floor(random()*180/20)*20,HALF];
  const pattern=[[2,4],[0,2],[2,6]],sectors=[],ramps=[];
  for(let j=0;j<3;j++)for(let i=0;i<2;i++){
   const tier=pattern[flipZ?2-j:j][flipX?1-i:i];
   sectors.push({id:j*2+i,x0:xs[i],x1:xs[i+1],z0:zs[j],z1:zs[j+1],x:(xs[i]+xs[i+1])/2,z:(zs[j]+zs[j+1])/2,height:tier*LEVEL,tier,ramps:[]});
  }
  const overlaps=(a,b,m=0)=>a.x0<b.x1+m&&a.x1>b.x0-m&&a.z0<b.z1+m&&a.z1>b.z0-m;
  function connect(a,b,axis){
   const low=a.height<b.height?a:b,high=low===a?b:a,dir=axis==='x'?Math.sign(high.x-low.x):Math.sign(high.z-low.z);
   const edge=axis==='x'?(dir>0?low.x1:low.x0):(dir>0?low.z1:low.z0);
   const rise=high.height-low.height,length=Math.ceil(rise/.48/20)*20,width=300+Math.floor(random()*4)*20;
   const lo=axis==='x'?low.z0:low.x0,hi=axis==='x'?low.z1:low.x1;
   const centerMin=lo+width/2+115,centerMax=hi-width/2-115;
   const make=center=>{
    const foot=edge-dir*length;
    const r={id:ramps.length,from:low.id,to:high.id,axis,dir,edge,foot,width,length,low:low.height,high:high.height,rise,center};
    if(axis==='x')Object.assign(r,{x0:Math.min(foot,edge),x1:Math.max(foot,edge),z0:center-width/2,z1:center+width/2,entry:{x:foot-dir*50,y:center},exit:{x:edge+dir*50,y:center}});
    else Object.assign(r,{z0:Math.min(foot,edge),z1:Math.max(foot,edge),x0:center-width/2,x1:center+width/2,entry:{x:center,y:foot-dir*50},exit:{x:center,y:edge+dir*50}});
    return r;
   };
   let r;
   // As rampas precisam ter largura livre e não podem se cruzar no mesmo setor.
   for(let k=0;k<30;k++){const t=make(centerMin+random()*(centerMax-centerMin));if(!low.ramps.some(q=>overlaps(q,t,65))){r=t;break}}
   if(!r)for(let center=centerMin;center<=centerMax;center+=10){const t=make(center);if(!low.ramps.some(q=>overlaps(q,t,45))){r=t;break}}
   if(!r)throw new Error('Não foi possível conectar os setores');
   ramps.push(r);low.ramps.push(r);
  }
  // Todos os sete pares de vizinhos têm conexão, inclusive caminhos alternativos em circuito.
  // Primeiro os acessos norte/sul, depois os laterais para reservar espaço nas esquinas.
  for(let j=0;j<2;j++)for(let i=0;i<2;i++)connect(sectors[j*2+i],sectors[(j+1)*2+i],'z');
  for(let j=0;j<3;j++)connect(sectors[j*2],sectors[j*2+1],'x');
  const inside=(x,z,margin=0)=>Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=HALF-margin&&Math.abs(z)<=HALF-margin;
  const bound=(v,r=0)=>clamp(v,-HALF+r,HALF-r);
  function sectorAt(x,z){return sectors[(z<zs[1]?0:z<zs[2]?1:2)*2+(x<xs[1]?0:1)]}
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
  function canStand(x,z,r=0){
   if(!inside(x,z,r))return false;if(!r)return true;
   const h=at(x,z),tol=r*.64+2;
   for(const [u,v] of offsets)if(Math.abs(at(x+u*r,z+v*r)-h)>tol)return false;
   return true;
  }
  function clearPath(x,z,nx,nz,r=0){
   const d=Math.hypot(nx-x,nz-z);
   if(!d)return canStand(nx,nz,r);
   // Testa a distância em segmentos curtos: uma face vertical nunca vira uma rampa.
   const steps=Math.max(1,Math.ceil(d/12)),maxRise=d/steps*.64+1.25;let h=at(x,z);
   for(let i=1;i<=steps;i++){
    const t=i/steps,px=x+(nx-x)*t,pz=z+(nz-z)*t,v=at(px,pz);
    if(Math.abs(v-h)>maxRise||!canStand(px,pz,r))return false;h=v;
   }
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
  function around(x,z,min,max,random=Math.random,margin=45){
   for(let i=0;i<120;i++){
    const a=random()*Math.PI*2,d=Math.sqrt(min*min+random()*(max*max-min*min)),px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
    if(canStand(px,pz,margin))return {x:px,y:pz};
   }
   for(let i=0;i<72;i++){
    const a=i*Math.PI/36,d=(min+max)/2,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
    if(canStand(px,pz,margin))return {x:px,y:pz};
   }
   return {x:0,y:0}; // centro inferior sempre livre
  }
  function scatter(random,near=false){
   if(near)return around(0,0,135,740,random,45);
   for(let i=0;i<100;i++){const x=(random()*2-1)*(HALF-55),y=(random()*2-1)*(HALF-55);if(canStand(x,y,35))return {x,y}}
   return {x:0,y:0};
  }
  // Uma malha ortogonal cortada nos limites exatos das plataformas e das rampas.
  // Planos independentes + faces verticais explícitas: sem interpolação entre andares.
  function geometry(){
   const xx=[...new Set([...xs,...ramps.flatMap(r=>[r.x0,r.x1])])].sort((a,b)=>a-b);
   const zz=[...new Set([...zs,...ramps.flatMap(r=>[r.z0,r.z1])])].sort((a,b)=>a-b);
   const positions=[],uvs=[],colors=[],indices=[],cells=[];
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
    cells[j*(xx.length-1)+i]=s;
    quad([[x0,h(x0,z0),z0],[x0,h(x0,z1),z1],[x1,h(x1,z0),z0],[x1,h(x1,z1),z1]],'top','top',s);
   }
   function cliff(a,b,x0,z0,x1,z1,face){
    const a0=elevation(a,x0,z0),b0=elevation(b,x0,z0),a1=elevation(a,x1,z1),b1=elevation(b,x1,z1);
    if(Math.max(Math.abs(a0-b0),Math.abs(a1-b1))<.001)return;
    const lo0=Math.min(a0,b0),hi0=Math.max(a0,b0),lo1=Math.min(a1,b1),hi1=Math.max(a1,b1);
    quad([[x0,lo0,z0],[x1,lo1,z1],[x0,hi0,z0],[x1,hi1,z1]],face,'wall',a);
   }
   const cols=xx.length-1,rows=zz.length-1;
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const k=j*cols+i,s=cells[k];
    if(i+1<cols)cliff(s,cells[k+1],xx[i+1],zz[j],xx[i+1],zz[j+1],'x');
    if(j+1<rows)cliff(s,cells[k+cols],xx[i],zz[j+1],xx[i+1],zz[j+1],'z');
   }
   return {positions:new Float32Array(positions),uvs:new Float32Array(uvs),colors:new Float32Array(colors),indices:new Uint32Array(indices)};
  }
  // Fluxo de navegação compartilhado pelos inimigos, calculado uma vez por célula do jogador.
  let nav=null,flow=null,flowCell=-1;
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
   const ix=clamp(Math.floor((x+HALF)/NAV_STEP),0,NAV_SIZE-1),iz=clamp(Math.floor((z+HALF)/NAV_STEP),0,NAV_SIZE-1),cell=iz*NAV_SIZE+ix;
   if(flow&&flowCell===cell)return flow;
   const n=navigation(),target=nearestNode(x,z,18);flowCell=cell;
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
   if(!Number.isInteger(k)||k<0||f.next[k]<0||Math.hypot(n.point(k).x-actor.x,n.point(k).y-actor.y)>NAV_STEP*2)k=nearestNode(actor.x,actor.y,r);
   if(k<0||f.next[k]<0){actor.navNode=-1;return target}
   let p=n.point(k);
   if(Math.hypot(p.x-actor.x,p.y-actor.y)<12&&f.next[k]!==k){k=f.next[k];p=n.point(k)}
   actor.navNode=k;
   if(f.next[k]===k&&clearPath(actor.x,actor.y,target.x,target.y,r))return target;
   return p;
  }
  return {seed,sectors,ramps,at,sectorAt,rampAt,inside,bound,slope,normal,canStand,clearPath,walk,around,scatter,geometry,navigation,nearestNode,flowTo,route};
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
    const h=[0,18+14*jag,48+22*jag,top*.49,top*.75,top,top-26][l],out=[0,10+32*jag,10+55*rough,35+35*jag,12+68*rough,60+70*jag,190][l],e=HALF+out;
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
  if(p.jump>0){p.jumpV-=341*dt;p.airY+=p.jumpV*dt;p.jump=Math.max(0,p.airY-newGround);if(p.jump<=0){p.jumpV=0;p.airY=newGround}}
  else p.airY=newGround;
 }
 function startJump(p,ground){if(p.jump>0)return false;p.airY=ground+.55;p.jump=.55;p.jumpV=129.25;return true}
 return {HALF,LEVEL,NAV_STEP,rng,generate,rockTexture,visual,dispose,perimeter,advanceJump,startJump};
});
