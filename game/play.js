'use strict';
(async function play(T){
 const $=id=>document.getElementById(id),canvas=$('scene'),panel=$('panel'),button=$('resume'),guide=$('guide');
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 renderer.outputEncoding=T.sRGBEncoding;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,3,8500);
 function resize(){
  camera.aspect=innerWidth/innerHeight;
  camera.fov=2*Math.atan(1/camera.aspect)*180/Math.PI;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(1.6,devicePixelRatio));renderer.setSize(innerWidth,innerHeight,false);
 }
 resize();addEventListener('resize',resize);
 const lighting=makeHall(T,scene);
 const file=await new T.GLTFLoader().loadAsync('assets/als.glb');
 const hero=file.scene;hero.scale.setScalar(100);scene.add(hero);
 const palette=[0x233445,0xede8db,0xdce3e2,0x65778a,0xcf9644,0xe5e8e5,0x49576b,0xdce3e0,0x202d3b,0x233345,0x152330,0x65778a,0xcf9644,0xe5e8e5,0x233345];
 hero.getObjectByName('AnimMan').children.forEach((o,i)=>{
  o.material=new T.MeshStandardMaterial({skinning:true,color:palette[i],roughness:.47,metalness:.24});
  o.castShadow=true;o.frustumCulled=false;
 });
 const mixer=new T.AnimationMixer(hero),actions={},bank={};
 for(const clip of file.animations){
  const id=clip.name.slice(4),action=actions[id]=mixer.clipAction(clip);
  const points=file.userData.motion[clip.name];
  if(points)bank[id]={seconds:clip.duration,points};
  if(points||/Land_|JumpRun|JumpWalk|_to_/.test(id)){action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true}
 }
 let lastAction=null,lastName='',p=ALS.start(),yaw=0,pitch=.16,shoulder=1,viewYaw=0,viewPitch=pitch;
 const pivot=new T.Vector3(0,90,0),offset=new T.Vector3(250,55,35);
 function animate(dt){
  const name=ALS.pose(p),a=actions[name];
  if(lastAction!==a){
   const fade=p.action ? .07 : .13;
   const gait=/Walk_|Run_|Sprint_/;
   const phase=lastAction&&gait.test(lastName)&&gait.test(name)?lastAction.time/lastAction.getClip().duration:0;
   if(lastAction)lastAction.fadeOut(fade);
   a.reset().setEffectiveWeight(1).play();if(lastAction)a.fadeIn(fade);
   a.time=phase*a.getClip().duration;lastAction=a;lastName=name;
  }
  if(p.action){a.time=p.action.t*a.getClip().duration;a.setEffectiveTimeScale(0)}
  else if(/Walk_|Run_|Sprint_/.test(name)){
   const nominal=name.startsWith('CLF')?150:name.includes('Sprint')?600:name.includes('Run')?350:150;
   a.setEffectiveTimeScale(ALS.clamp(p.speed/nominal,.55,1.42));
  }else a.setEffectiveTimeScale(name.includes('_to_')?1.8:1);
  mixer.update(dt);hero.position.set(p.x,p.y,p.z);hero.rotation.y=p.face;
 }
 const solids=ALS.blocks.map(b=>new T.Box3(new T.Vector3(b.x-b.w/2-12,-10,b.z-b.d/2-12),new T.Vector3(b.x+b.w/2+12,b.h+12,b.z+b.d/2+12)));
 const ray=new T.Ray(),hit=new T.Vector3(),goal=new T.Vector3(),forward=new T.Vector3(),side=new T.Vector3(),eye=new T.Vector3();
 function follow(dt){
  const f=k=>Math.min(1,dt*k);
  viewYaw+=ALS.angle(yaw-viewYaw)*f(20);viewPitch+=(pitch-viewPitch)*f(20);
  shoulder+=(p.shoulder-shoulder)*f(10);
  const sin=Math.sin(viewYaw),cos=Math.cos(viewYaw),cp=Math.cos(viewPitch),sp=Math.sin(viewPitch);
  forward.set(sin*cp,-sp,cos*cp);side.set(-cos,0,sin);
  const air=p.air||p.action?.target,fast=p.sprinting,run=p.speed>190;
  const lagX=air?5:fast?4:run?8:5,lagY=fast?6:lagX;
  const dx=p.x-pivot.x,dz=p.z-pivot.z;
  const along=(dx*sin+dz*cos)*f(lagX),across=(-dx*cos+dz*sin)*f(lagY);
  pivot.x+=sin*along-cos*across;pivot.z+=cos*along+sin*across;
  pivot.y+=(p.y+(p.crouch?60:90)-pivot.y)*f(air?5:15);
  offset.lerp(goal.set(fast?275:run?280:250,fast?75:run?70:55,p.crouch?5:35),f(7));
  goal.copy(pivot).addScaledVector(forward,-offset.x).addScaledVector(side,offset.y*shoulder);
  goal.y+=offset.z;goal.y=Math.max(14,goal.y);
  eye.set(p.x,p.y+(p.crouch?75:110),p.z);
  ray.origin.copy(eye);ray.direction.subVectors(goal,eye).normalize();
  let safe=eye.distanceTo(goal);
  for(const b of solids)if(!b.containsPoint(eye)&&ray.intersectBox(b,hit))safe=Math.min(safe,Math.max(4,eye.distanceTo(hit)-3));
  ray.at(safe,camera.position);
  for(const axis of ['x','z'])camera.position[axis]=ALS.clamp(camera.position[axis],-2186,2186);
  camera.lookAt(goal.copy(camera.position).add(forward));
 }
 const keys=new Set(),taps={};
 let paused=false,drag=null,timer;
 function help(){clearTimeout(timer);guide.style.opacity=1;timer=setTimeout(()=>guide.style.opacity=0,10000)}
 function pause(value){
  paused=value;panel.hidden=!value;button.hidden=!value;
  $('message').textContent='Pausa';keys.clear();drag=null;
  for(const key in taps)delete taps[key];
  if(value){document.exitPointerLock?.();help()}
 }
 function lock(){try{canvas.requestPointerLock?.()?.catch(()=>{})}catch{}}
 button.onclick=()=>{pause(false);lock()};
 addEventListener('blur',()=>pause(true));
 addEventListener('keydown',e=>{
  const k=e.code;
  if(k==='Escape'){if(!e.repeat)pause(!paused);return}
  if(k==='F1'){e.preventDefault();help();return}
  if(paused)return;
  if(['ControlLeft','AltLeft','Space','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(k))e.preventDefault();
  if(e.repeat)return;
  keys.add(k);
  const bind={ControlLeft:'walk',AltLeft:'stance',Space:'jump',KeyC:'shoulder',KeyV:'mode'};
  if(bind[k])taps[bind[k]]=true;
  if(k==='KeyR'){p=ALS.start();viewYaw=yaw=0;pitch=viewPitch=.16;shoulder=1;pivot.set(0,90,0);mixer.stopAllAction();lastAction=null;lastName=''}
 });
 addEventListener('keyup',e=>keys.delete(e.code));
 canvas.onpointerdown=e=>{if(!paused){drag=e.pointerId;canvas.setPointerCapture(e.pointerId);if(e.pointerType==='mouse')lock()}};
 canvas.onlostpointercapture=canvas.onpointerup=()=>drag=null;
 addEventListener('mousemove',e=>{
  if(!paused&&(document.pointerLockElement===canvas||drag!==null)){
   const rate=.07*1.25*Math.PI/180;
   yaw-=e.movementX*rate;pitch=ALS.clamp(pitch+e.movementY*rate,-.95,1.15)
  }
 });
 function simulate(dt){
  const down=k=>Number(keys.has(k));
  yaw+=(down('ArrowLeft')-down('ArrowRight'))*2.15*dt;
  pitch=ALS.clamp(pitch+(down('ArrowDown')-down('ArrowUp'))*dt*1.5,-.95,1.15);
  ALS.step(p,{...taps,yaw,forward:down('KeyW')-down('KeyS'),right:down('KeyD')-down('KeyA'),sprint:down('ShiftLeft')},dt,bank);
  for(const key in taps)delete taps[key];
 }
 let last=performance.now(),acc=0;
 function frame(now){
  const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now;
  if(!paused){
   acc+=dt;
   while(acc>=1/120){simulate(1/120);acc-=1/120}
   animate(dt);follow(dt);lighting(p);
  }
  renderer.render(scene,camera);
  requestAnimationFrame(frame)
 }
 panel.hidden=true;help();frame(last);
})(window.THREE).catch(err=>{
 console.error(err);document.getElementById('message').textContent='Falha ao abrir o salão. '+err.message;
});
