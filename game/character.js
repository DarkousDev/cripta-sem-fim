// Carrega um personagem opcional sem depender do Samurai provisório.
window.loadShinobi=async (THREE,loader)=>{
 const base='assets/characters/shinobi/';
 const reply=await fetch(base+'character.json');
 if(!reply.ok)throw new Error('Configuração do personagem indisponível');
 const config=await reply.json();
 if(!config.model)return null;
 function local(file){
  if(typeof file!=='string'||!file.split('/').every(s=>/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s)))throw new Error('Caminho de modelo inválido');
  return base+file;
 }
 const gltf=await loader.loadAsync(local(config.model)),model=gltf.scene;
 const root=new THREE.Group();root.add(model);
 model.rotation.y=Number(config.rotationY)||0;model.traverse(o=>{if(o.isSkinnedMesh)o.frustumCulled=false;});model.updateMatrixWorld(true);
 // Box3 ignores skin deformation in Three r128; imported centimeter rigs can
 // otherwise be scaled up 100x. Measure the actual bound vertices in world space.
 function visualBounds(){
  model.updateMatrixWorld(true);
  const bounds=new THREE.Box3(),v=new THREE.Vector3(),b=new THREE.Box3();
  model.traverse(o=>{
   if(!o.isMesh)return;
   if(o.isSkinnedMesh){
    const n=o.geometry.attributes.position.count;
    for(let i=0;i<n;i++)bounds.expandByPoint(o.boneTransform(i,v).applyMatrix4(o.matrixWorld));
   }else{
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
    bounds.union(b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
   }
  });
  return bounds;
 }
 const size=visualBounds().getSize(new THREE.Vector3());
 if(!Number.isFinite(size.y)||size.y<=0)throw new Error('Modelo sem altura válida');
 const height=Number(config.height)||1.78;
 if(height<=0||height>5)throw new Error('Altura inválida');
 model.scale.multiplyScalar(height/size.y);
 const bounds=visualBounds(),center=bounds.getCenter(new THREE.Vector3());
 model.position.x-=center.x;model.position.y-=bounds.min.y;model.position.z-=center.z;
 model.updateMatrixWorld(true);
 // Física opcional: se o arquivo ou solver falhar, mantenha o rig animado.
 let ragdoll=null,physicsFailed=false;
 if(config.physics&&window.CriptaRagdoll){
  try{
   const response=await fetch(local(config.physics));
   if(!response.ok)throw Error('PhysicsAsset indisponível');
   ragdoll=window.CriptaRagdoll.create(THREE,model,await response.json());
  }catch(e){console.warn('Física do personagem indisponível:',e);}
 }
 const mixer=new THREE.AnimationMixer(model),actions={},playback={},loaded=new Map();
 const mantleClips={};
 for(const [state,spec] of Object.entries(config.animations||{})){
  if(!spec)continue;
  let clips=gltf.animations,name=typeof spec==='string'?spec:spec.clip;
  if(typeof spec==='object'&&spec.file){
   if(!loaded.has(spec.file))loaded.set(spec.file,loader.loadAsync(local(spec.file)));
   try{clips=(await loaded.get(spec.file)).animations;}catch(err){if(state.startsWith('mantle')){console.warn('Escalada indisponível:',err);continue;}throw err;}
  }
  const source=clips.find(c=>c.name.toLowerCase()===String(name).toLowerCase())||(!name&&clips.length===1?clips[0]:null);
  if(!source||!source.tracks.length)throw new Error('Animação não encontrada: '+state);
  for(const track of source.tracks){
   const parsed=THREE.PropertyBinding.parseTrackName(track.name);
   if(!THREE.PropertyBinding.findNode(model,parsed.nodeName))throw new Error('Rig incompatível com '+state+': '+track.name);
  }
  const clip=source.clone(),additive=!!spec.additive;
  if(additive){
   // O FBX "Additive" contém poses completas (não deltas). Use a pose
   // recuperada do último frame como referência e apenas rotações do
   // tronco/cabeça/braços; pernas e raiz continuam sob a corrida.
   clip.tracks=clip.tracks.filter(t=>/^(?:head|(?:spine_|neck_|clavicle_|upperarm_|lowerarm_|hand_|index_|middle_|ring_|pinky_|thumb_)[^.]*)\.quaternion$/.test(t.name));
   if(!clip.tracks.length)throw new Error('Animação aditiva sem trilhas: '+state);
   THREE.AnimationUtils.makeClipAdditive(clip,Math.round(clip.duration*30),clip,30);
  }
  actions[state]=mixer.clipAction(clip);
  const seconds=typeof spec==='object'?Number(spec.seconds):0;
  playback[state]=Number.isFinite(seconds)&&seconds>0?clip.duration/seconds:1;
  const looping=spec.loop??['idle','run','jumpLoop','fall','fallFast','flail'].includes(state);
  if(state.startsWith('mantle')&&spec.motion)mantleClips[state]=spec;
  if(!looping){actions[state].setLoop(THREE.LoopOnce,1);actions[state].clampWhenFinished=true;}
 }
 if(!actions.idle||!actions.run)throw new Error('Configure pelo menos idle e run');
 let active=null,activeName=null,air=false,launched=false,landing=false,dead=false,moveAge=0,lastFoot='RF',overlay=null,overlayName=null,overlayTime=0,overlayDuration=0;
 const footL=model.getObjectByName('foot_l'),footR=model.getObjectByName('foot_r'),left=new THREE.Vector3(),right=new THREE.Vector3();
 const rules={walkRatio:.72,runLead:.18,apexVelocity:15,fallVelocity:-55,fastVelocity:-175,flailVelocity:-255,flailHeight:40,heavyDrop:60,heavySpeed:210,...config.airRules};
 function play(name,fade=.10){
  const resolved=actions[name]?name:'idle',next=actions[resolved];
  if(next===active)return;
  const previous=active;
  if(previous)previous.fadeOut(fade);
  next.reset().setEffectiveWeight(1).setEffectiveTimeScale(playback[resolved]);
  if(previous)next.fadeIn(fade);
  next.play();active=next;activeName=resolved;
 }
 function clearOverlay(){
  if(overlay)overlay.stop();
  overlay=null;overlayName=null;overlayTime=overlayDuration=0;
 }
 function startOverlay(name){
  clearOverlay();
  if(!actions[name])return false;
  overlay=actions[name];overlayName=name;overlayTime=0;
  overlayDuration=overlay.getClip().duration/playback[name];
  overlay.reset().setEffectiveWeight(0).setEffectiveTimeScale(playback[name]).play();
  return true;
 }
 function chooseFoot(){
  let side=lastFoot==='LF'?'RF':'LF';
  if(footL&&footR){
   footL.getWorldPosition(left);footR.getWorldPosition(right);
   // A primeira pose de LF/RF apoia respectivamente o pé esquerdo/direito.
   if(Math.abs(left.y-right.y)>.015)side=left.y<right.y?'LF':'RF';
  }
  lastFoot=side;return side;
 }
 function takeoff(moving,info){
  if(!moving)return 'jump';
  const ratio=Number.isFinite(info.speedRatio)?info.speedRatio:1;
  const gait=ratio<rules.walkRatio||moveAge<rules.runLead?'Walk':'Run';
  const name='jump'+gait+chooseFoot();
  return actions[name]?name:'jump';
 }
 function descending(v,height){
  if(actions.flail&&(activeName==='flail'||(v<=rules.flailVelocity&&height>rules.flailHeight)))return 'flail';
  if(actions.fallFast&&v<=rules.fastVelocity)return 'fallFast';
  return actions.fall?'fall':actions.jump?'jump':'idle';
 }
 // Pele real, em coordenadas do personagem (unidades do jogo).
 // As arestas permitem testar também triângulos que cruzam a quina
 // com todos os vértices aparentemente fora da pedra.
 const mantleSkin=[];
 model.traverse(o=>{
  if(!o.isSkinnedMesh)return;
  const geo=o.geometry,n=geo.attributes.position.count,idx=geo.index?.array,edges=[],seen=new Set();
  const edge=(a,b)=>{if(a===b)return;const lo=Math.min(a,b),hi=Math.max(a,b),k=lo*n+hi;if(!seen.has(k)){seen.add(k);edges.push(lo,hi)}};
  for(let i=0;i<(idx?.length||n);i+=3){const a=idx?idx[i]:i,b=idx?idx[i+1]:i+1,c=idx?idx[i+2]:i+2;edge(a,b);edge(b,c);edge(c,a);}
  mantleSkin.push({mesh:o,vertices:new Float32Array(n*3),edges:Uint32Array.from(edges),signed:new Float32Array(n)});
 });
 const invRoot=new THREE.Matrix4(),skinToRoot=new THREE.Matrix4(),skinPoint=new THREE.Vector3();
 const handBones={},ikRestore=new Map();
 function restoreMantleIK(){for(const [bone,rotation] of ikRestore)bone.quaternion.copy(rotation);ikRestore.clear();}
 for(const side of ['l','r'])handBones[side]={
  upper:model.getObjectByName('upperarm_'+side),lower:model.getObjectByName('lowerarm_'+side),
  hand:model.getObjectByName('hand_'+side),middle:model.getObjectByName('middle_01_'+side)
 };
 function prepareMatrices(){root.updateWorldMatrix(true,true);root.updateMatrixWorld(true);invRoot.copy(root.matrixWorld).invert();}
 function palm(side){
  const b=handBones[side];if(!b.hand||!b.middle)return null;
  const w=b.hand.getWorldPosition(new THREE.Vector3()).applyMatrix4(invRoot).multiplyScalar(30),
        f=b.middle.getWorldPosition(new THREE.Vector3()).applyMatrix4(invRoot).multiplyScalar(30);
  const v=w.clone().lerp(f,.52);v.y-=1.05;return v;
 }
 let mantleProgress=0;
 function readMantlePose(name){
  prepareMatrices();
  for(const q of mantleSkin){
   const {mesh,vertices}=q;skinToRoot.multiplyMatrices(invRoot,mesh.matrixWorld);
   for(let i=0;i<vertices.length/3;i++){
    mesh.boneTransform(i,skinPoint).applyMatrix4(skinToRoot).multiplyScalar(30);
    skinPoint.toArray(vertices,3*i);
   }
  }
  const sides=name==='mantleHigh'?['l','r']:name==='mantleLowLH'?['r']:['l'];
  const release=Math.max(0,Math.min(1,(mantleProgress-.43)/.075));
  // No clip alto a direita solta a borda para apoiar a perna; só
  // a esquerda permanece fixa até o fim do apoio. Não arraste o corpo
  // para trás tentando prender uma mão que já iniciou outro gesto.
  return {meshes:mantleSkin,grips:sides.map(side=>({side,point:palm(side),weight:name==='mantleHigh'&&side==='r'?1-release*release*(3-2*release):1})).filter(g=>g.point&&g.weight>.001)};
 }
 function prepareMantlePose(name,progress,dt){
  if(!actions[name])return null;
  mantleProgress=progress;restoreMantleIK();clearOverlay();air=launched=landing=false;moveAge=0;
  play(name,.085);active.setEffectiveTimeScale(0);
  active.time=active.getClip().duration*Math.max(0,Math.min(1,progress));
  mixer.update(Math.max(0,Math.min(.1,dt||0)));return readMantlePose(name);
 }
 // IK de dois segmentos somente durante o apoio: ajusta a palma para
 // o topo real sem esticar os ossos nem substituir o clip original.
 function fitMantleHands(name,targets,weight){
  if(weight<=0)return readMantlePose(name);
  prepareMatrices();
  function worldRotate(b,from,to){
   if(from.lengthSq()<1e-9||to.lengthSq()<1e-9)return;
   const delta=new THREE.Quaternion().setFromUnitVectors(from.normalize(),to.normalize());
   const q=b.getWorldQuaternion(new THREE.Quaternion()).premultiply(delta);
   const parent=b.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
   b.quaternion.copy(parent.multiply(q));b.updateWorldMatrix(true,true);
  }
  for(const {side,point,weight:handWeight=1} of targets){
   const b=handBones[side],current=palm(side);
   if(!current||!b.upper||!b.lower||!b.hand)continue;
   const shift=new THREE.Vector3(point.x,point.y,point.z).sub(current).multiplyScalar(weight*handWeight/30);
   if(shift.lengthSq()<.00015)continue;
   // Convert only the requested offset, accounting for the parent scale
   // and yaw. Preserve the authored hand orientation.
   const hand=b.hand.getWorldPosition(new THREE.Vector3()),to=hand.clone().applyMatrix4(invRoot).add(shift).applyMatrix4(root.matrixWorld);
   const shoulder=b.upper.getWorldPosition(new THREE.Vector3()),elbow=b.lower.getWorldPosition(new THREE.Vector3());
   const a=shoulder.distanceTo(elbow),c=elbow.distanceTo(hand),dir=to.clone().sub(shoulder),len=dir.length();
   if(a<.001||c<.001||len<.001)continue;
   dir.divideScalar(len);const reach=Math.max(Math.abs(a-c)+.001,Math.min(a+c-.001,len));
   const wrist=shoulder.clone().addScaledVector(dir,reach);
   const pole=elbow.clone().sub(shoulder);pole.addScaledVector(dir,-pole.dot(dir));
   if(pole.lengthSq()<1e-6)continue;
   pole.normalize();const along=(a*a-c*c+reach*reach)/(2*reach),offset=Math.sqrt(Math.max(0,a*a-along*along));
   const desiredElbow=shoulder.clone().addScaledVector(dir,along).addScaledVector(pole,offset);
   const handQ=b.hand.getWorldQuaternion(new THREE.Quaternion());
   for(const bone of [b.upper,b.lower,b.hand])if(!ikRestore.has(bone))ikRestore.set(bone,bone.quaternion.clone());
   worldRotate(b.upper,elbow.clone().sub(shoulder),desiredElbow.clone().sub(shoulder));
   const newElbow=b.lower.getWorldPosition(new THREE.Vector3()),newHand=b.hand.getWorldPosition(new THREE.Vector3());
   worldRotate(b.lower,newHand.sub(newElbow),wrist.clone().sub(newElbow));
   b.hand.quaternion.copy(b.hand.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(handQ));
   b.hand.updateWorldMatrix(true,true);
  }
  return readMantlePose(name);
 }
 mixer.addEventListener('finished',e=>{if(e.action===active&&['land','landHeavy'].includes(activeName))landing=false;});
 play('idle');mixer.update(0);
 return {root,mantleClips,prepareMantlePose,fitMantleHands,get animationState(){return ragdoll?.active?'ragdoll':activeName;},get landingOverlay(){return overlayName;},
  get physicsReady(){return !!ragdoll;},get physicsState(){return ragdoll?.stats()||null;},get physicsCenter(){return ragdoll?.center||null;},
  reset(){restoreMantleIK();ragdoll?.reset();physicsFailed=false;clearOverlay();mixer.stopAllAction();active=null;activeName=null;air=launched=landing=dead=false;moveAge=0;lastFoot='RF';play('idle');mixer.update(0);},
  update(dt,moving,jumping,died,verticalVelocity,info={}){
   const step=Math.max(0,Math.min(.1,dt||0)),v=Number.isFinite(verticalVelocity)?verticalVelocity:0,height=Number.isFinite(info.height)?info.height:0;
   if(died){
    if(ragdoll&&!physicsFailed&&info.terrain){
     try{
      if(!ragdoll.active){
       // Não pare o mixer aqui: stopAllAction restaura a pose de repouso.
       // A simulação inicia exatamente do último frame da animação.
       dead=true;landing=false;overlayName=null;
       ragdoll.begin(info.terrain,{velocity:info.velocity,impulse:info.impulse,props:info.props,unit:30});
      }
      ragdoll.update(step);return;
     }catch(e){ragdoll.reset();physicsFailed=true;dead=false;console.warn('Ragdoll interrompido:',e);}
    }
    if(!dead){clearOverlay();dead=true;landing=false;play('death');}
   }
   else{
    if(!info.mantle?.prepared)restoreMantleIK();
    if(dead){ragdoll?.reset();physicsFailed=false;clearOverlay();mixer.stopAllAction();active=null;activeName=null;dead=false;air=false;launched=false;moveAge=0;}
    // Root motion reproduzido pela física; o mixer segue exatamente o
    // mesmo relógio para não duplicar deslocamento nem reiniciar o clip.
    if(info.mantle&&actions[info.mantle.name]){
     if(info.mantle.prepared)return;
     clearOverlay();air=launched=landing=false;moveAge=0;
     play(info.mantle.name,.12);
     active.setEffectiveTimeScale(0);
     active.time=active.getClip().duration*Math.max(0,Math.min(1,info.mantle.progress));
     mixer.update(step);return;
    }
    if(!jumping&&(air||info.landing)){
     const impact=info.landing||{},heavy=(impact.drop||0)>=rules.heavyDrop||(impact.impactSpeed||0)>=rules.heavySpeed;
     const full=heavy&&actions.landHeavy?'landHeavy':'land',layer=heavy?'landHeavyAdditive':'landAdditive';
     clearOverlay();landing=false;launched=false;moveAge=0;
     // Em movimento, mantenha o ciclo das pernas; a camada aditiva
     // reage ao impacto sem fazer o personagem deslizar em pose parada.
     if(moving&&startOverlay(layer))play('run',.07);
     else if(actions[full]){landing=true;play(full,.07);}
    }
    if(jumping){
     if(!air||!active){
      clearOverlay();landing=false;launched=v>0;
      play(launched?takeoff(moving,info):descending(v,height),.08);
     }else if(launched&&v>rules.apexVelocity&&(activeName==='jump'||activeName?.startsWith('jumpWalk')||activeName?.startsWith('jumpRun'))){
      // Impulso único durante a subida, nunca reiniciado em cada frame.
     }else if(launched&&v>=rules.fallVelocity&&actions.jumpLoop)play('jumpLoop',.09);
     else play(descending(v,height),.09);
    }else{
     if(!landing)play(moving?'run':'idle');
     moveAge=moving?moveAge+step:0;
    }
    air=jumping;
   }
   if(overlay){
    overlayTime+=step;
    if(overlayTime>=overlayDuration)clearOverlay();
    else{
     const envelope=Math.min(1,overlayTime/.055,(overlayDuration-overlayTime)/.12);
     overlay.setEffectiveWeight(Math.max(0,envelope)*(overlayName==='landHeavyAdditive'?.9:.75));
    }
   }
   mixer.update(step);
  }
 };
};
