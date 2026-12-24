// Terreno original de caverna: o mesmo heightfield alimenta a malha e a física.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveTerrain=api;
})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const HALF=1800,SEGMENTS=144,STEP=2*HALF/SEGMENTS,STRIDE=SEGMENTS+1;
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
 function mesaDistance(x,z,m){
  const dx=x-m.x,dz=z-m.z,u=dx*m.cos+dz*m.sin,v=-dx*m.sin+dz*m.cos;
  const qx=Math.abs(u)-m.rx+m.corner,qz=Math.abs(v)-m.rz+m.corner;
  return Math.hypot(Math.max(qx,0),Math.max(qz,0))+Math.min(Math.max(qx,qz),0)-m.corner;
 }
 function generate(seed){
  seed=seed>>>0;const random=rng(seed),locations=[];
  for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++)if(x||z)locations.push([x,z]);
  for(let i=locations.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[locations[i],locations[j]]=[locations[j],locations[i]]}
  const chosen=locations.slice(0,6);if(!chosen.some(([x,z])=>x===0&&z===-1))chosen[5]=[0,-1];
  const mesas=chosen.map(([x,z],i)=>{
   const angle=random()*Math.PI*2;
   return {x:x*(z===0?860:1030)+(random()-.5)*145,z:z*(x===0?860:1030)+(random()-.5)*145,rx:180+random()*85,rz:160+random()*70,corner:70+random()*35,
    cos:Math.cos(angle),sin:Math.sin(angle),height:105+i*9+random()*13,ramp:340+random()*80,phase:random()*Math.PI*2};
  });
  const heights=new Float32Array(STRIDE*STRIDE);
  for(let j=0;j<=SEGMENTS;j++)for(let i=0;i<=SEGMENTS;i++){
   const x=-HALF+i*STEP,z=-HALF+j*STEP;
   let elevation=0;
   for(const m of mesas){
    const d=mesaDistance(x,z,m),a=Math.atan2(z-m.z,x-m.x);
    // Uma aproximação mais comprida de cada mesa (rampa), sem penhasco em nenhuma direção.
    const width=m.ramp+55*(1+Math.cos(a-m.phase));
    elevation=Math.max(elevation,m.height*(1-smooth(d/width)));
   }
   const natural=(noise(x/165,z/165,seed)-.5)*8+(noise(x/63,z/63,seed^2917)-.5)*2.5;
   const center=smooth((Math.hypot(x,z)-130)/140);
   heights[j*STRIDE+i]=(elevation+natural)*center;
  }
  function at(x,z){
   const gx=clamp((x+HALF)/STEP,0,SEGMENTS),gz=clamp((z+HALF)/STEP,0,SEGMENTS);
   const i=Math.min(SEGMENTS-1,Math.floor(gx)),j=Math.min(SEGMENTS-1,Math.floor(gz)),u=gx-i,v=gz-j,k=j*STRIDE+i;
   const a=heights[k],b=heights[k+1],c=heights[k+STRIDE],d=heights[k+STRIDE+1];
   // Interpolação das mesmas duas faces criadas em geometry(), sem desnível entre malha e colisão.
   return u+v<=1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v);
  }
  const inside=(x,z,margin=0)=>Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=HALF-margin&&Math.abs(z)<=HALF-margin;
  const bound=(n,r=0)=>clamp(n,-HALF+r,HALF-r);
  const slope=(x,z,r=14)=>Math.hypot((at(x+r,z)-at(x-r,z))/(2*r),(at(x,z+r)-at(x,z-r))/(2*r));
  const normal=(x,z,r=12)=>{const a=(at(x-r,z)-at(x+r,z))/(2*r),b=(at(x,z-r)-at(x,z+r))/(2*r),m=Math.hypot(a,1,b);return [a/m,1/m,b/m]};
  function around(x,z,min,max,random=Math.random,margin=45){
   for(let i=0;i<48;i++){
    const a=random()*Math.PI*2,d=Math.sqrt(min*min+random()*(max*max-min*min));
    const px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
    if(inside(px,pz,margin))return {x:px,y:pz};
   }
   // Backup para cantos: escolhe uma direção voltada para dentro, sem amontoar na parede.
   const a=Math.atan2(-z,-x)+(random()-.5)*.35,d=(min+max)/2;
   return {x:bound(x+Math.cos(a)*d,margin),y:bound(z+Math.sin(a)*d,margin)};
  }
  function scatter(random,near=false){
   if(near)return around(0,0,135,740,random,45);
   return {x:(random()*2-1)*(HALF-55),y:(random()*2-1)*(HALF-55)};
  }
  function geometry(){
   const positions=new Float32Array(heights.length*3),uvs=new Float32Array(heights.length*2),colors=new Float32Array(heights.length*3);
   const indices=new Uint16Array(SEGMENTS*SEGMENTS*6);let n=0;
   for(let j=0;j<=SEGMENTS;j++)for(let i=0;i<=SEGMENTS;i++){
    const k=j*STRIDE+i,x=-HALF+i*STEP,z=-HALF+j*STEP,h=heights[k],s=slope(x,z);
    const tone=.86+(noise(x/260,z/260,seed^987)-.5)*.10;
    const top=smooth((h-18)/110),side=smooth(s/.5),bands=(.5+.5*Math.sin(h*.18+noise(x/115,z/115,seed)*2))*side;
    positions.set([x,h,z],k*3);uvs.set([(x+HALF)/190,(z+HALF)/190],k*2);
    colors.set([tone+top*.09+side*.04-bands*.05,tone+top*.045-bands*.09,tone+top*.005-side*.065-bands*.08],k*3);
    if(i<SEGMENTS&&j<SEGMENTS){indices.set([k,k+STRIDE,k+1,k+1,k+STRIDE,k+STRIDE+1],n);n+=6}
   }
   return {positions,uvs,colors,indices};
  }
  return {seed,heights,mesas,at,inside,bound,slope,normal,around,scatter,geometry};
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
   const base=terrain.at(x*HALF,z*HALF)-4,rough=noise(k/4,0,seed,64),jag=hash(k,2,seed),top=185+rough*100+jag*32;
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
  const ground=new THREE.Mesh(buffer(THREE,terrain.geometry()),new THREE.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:4.4,roughness:1,vertexColors:true}));
  const wall=new THREE.Mesh(buffer(THREE,perimeter(terrain)),new THREE.MeshStandardMaterial({map:texture,bumpMap:texture,bumpScale:7,roughness:1,vertexColors:true,side:THREE.DoubleSide}));
  root.add(ground,wall);return root;
 }
 function dispose(root){root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})}
 function advanceJump(p,dt,newGround){
  if(p.jump>0){p.jumpV-=341*dt;p.airY+=p.jumpV*dt;p.jump=Math.max(0,p.airY-newGround);if(p.jump<=0){p.jumpV=0;p.airY=newGround}}
  else p.airY=newGround;
 }
 function startJump(p,ground){if(p.jump>0)return false;p.airY=ground+.55;p.jump=.55;p.jumpV=129.25;return true}
 return {HALF,SEGMENTS,STEP,rng,generate,rockTexture,visual,dispose,perimeter,advanceJump,startJump};
});
