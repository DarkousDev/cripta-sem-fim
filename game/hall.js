// The practice hall shares its two solid ledges with the movement controller.
function makeHall(T,scene){
 scene.background=new T.Color(0x0b1d28);scene.fog=new T.FogExp2(0x102531,.00052);
 const stone=new T.MeshStandardMaterial({color:0x24303a,roughness:.88});
 const trim=new T.MeshStandardMaterial({color:0x91754a,metalness:.42,roughness:.48});
 const dark=new T.MeshStandardMaterial({color:0x111920,roughness:.84});
 const flame=new T.MeshBasicMaterial({color:0xffac4c});
 const cube=new T.BoxGeometry(),cylinder=new T.CylinderGeometry(1,1,1,12);
 const batches=new Map();
 function part(geo,mat,x,y,z,w,h,d,rot=0){
  const key=geo.id+'_'+mat.id;
  if(!batches.has(key))batches.set(key,{geo,mat,matrices:[]});
  const o=new T.Object3D();o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.y=rot;o.updateMatrix();
  batches.get(key).matrices.push(o.matrix);
 }
 const block=(...args)=>part(cube,...args);
 let seed=152;function rand(){seed=16807*seed%2147483647;return seed/2147483647}
 const canvas=document.createElement('canvas');canvas.width=canvas.height=1024;
 const ctx=canvas.getContext('2d');
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){
  const a=x*128,b=y*128,c=52+Math.round(rand()*13);
  ctx.fillStyle='#29383f';ctx.fillRect(a,b,128,128);
  ctx.fillStyle='#869293';ctx.fillRect(a+1,b+1,126,126);
  ctx.fillStyle='rgb('+c+','+(c+14)+','+(c+23)+')';ctx.fillRect(a+2,b+2,125,125);
 }
 const pixels=ctx.getImageData(0,0,1024,1024);
 for(let i=0;i<pixels.data.length;i+=4){
  const v=(rand()-.5)*22;for(let j=0;j<3;j++)pixels.data[i+j]+=v;
 }
 ctx.putImageData(pixels,0,0);
 const tex=new T.CanvasTexture(canvas);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(5,5);tex.anisotropy=8;tex.encoding=T.sRGBEncoding;
 const floor=new T.Mesh(new T.PlaneGeometry(4400,4400),new T.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:1.6,roughness:.74}));
 floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
 const brass=new T.MeshBasicMaterial({color:0xb99a61});
 for(const radius of [245,254,970,985]){
  const ring=new T.Mesh(new T.RingGeometry(radius,radius+1.5,160),brass);ring.position.y=.25;ring.rotation.x=-Math.PI/2;scene.add(ring);
 }
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24;
  block(trim,263*Math.sin(a),.2,263*Math.cos(a),i%6?2:5,.4,i%6?8:24,a);
 }
 for(const {x,z,w,d,h} of ALS.blocks){
  block(stone,x,h/2,z,w,h,d);
  block(dark,x,6,z,w+2,12,d+2);
  block(trim,x,h-9,z,w+1,3,d+1);
  block(dark,x,h-3,z,w+2,6,d+2);
  for(const sign of [-1,1]){
   block(trim,x+sign*(w/2-9),h/2,z,3,h,d+1);
   block(trim,x,h+.3,z+sign*(d/2-16),w-26,.6,2);
  }
 }
 const glow=document.createElement('canvas');glow.width=glow.height=128;
 const g=glow.getContext('2d'),gradient=g.createRadialGradient(64,64,0,64,64,64);
 gradient.addColorStop(0,'#fff8e1');gradient.addColorStop(.22,'#ffac4a77');gradient.addColorStop(1,'#ff962300');
 g.fillStyle=gradient;g.fillRect(0,0,128,128);
 const glowMat=new T.SpriteMaterial({fog:false,map:new T.CanvasTexture(glow),blending:T.AdditiveBlending,depthWrite:false});
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2,s=Math.sin(a),c=Math.cos(a);
  block(dark,2250*s,260,2250*c,4550,560,100,a);
  block(trim,2198*s,18,2198*c,4400,3,6,a);
  for(let k=-3;k<=3;k++){
   const x=2300*s+k*640*c,z=2300*c-k*640*s;
   for(const [y,r,h,m] of [[55,145,110,stone],[118,128,16,trim],[650,106,1060,stone],[1070,131,60,dark],[1110,149,20,trim],[1190,170,140,stone]])
    part(cylinder,m,x,y,z,r,h,r,a);
   const lx=x-175*s,lz=z-175*c;
   block(dark,lx,206,lz,50,160,40,a);block(flame,lx-24*s,210,lz-24*c,19,92,10,a);
   const lamp=new T.Sprite(glowMat);lamp.position.set(lx-44*s,210,lz-44*c);lamp.scale.set(290,380,1);scene.add(lamp);
   block(stone,x,1170,z,660,155,210,a);
  }
 }
 for(const {geo,mat,matrices} of batches.values()){
  const m=new T.InstancedMesh(geo,mat,matrices.length);
  matrices.forEach((v,i)=>m.setMatrixAt(i,v));m.receiveShadow=true;m.castShadow=mat!==trim;scene.add(m)
 }
 scene.add(new T.HemisphereLight(0xe0f6ff,0x8c817a,.65));
 const key=new T.DirectionalLight(0xffeed6,1.05);
 key.position.set(-600,1100,-450);key.castShadow=true;key.shadow.mapSize.set(2048,2048);
 Object.assign(key.shadow.camera,{left:-1150,right:1150,bottom:-1150,top:1150,near:5,far:3200});
 key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=1.3;key.shadow.bias=-.0002;scene.add(key,key.target);
 const rim=new T.DirectionalLight(0x8cddff,.7);rim.position.set(400,500,900);scene.add(rim);
 return p=>{key.target.position.set(p.x,0,p.z);key.position.set(p.x-600,1100,p.z-450)};
}
