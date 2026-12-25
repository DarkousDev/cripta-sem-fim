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
 for(const [state,spec] of Object.entries(config.animations||{})){
  if(!spec)continue;
  let clips=gltf.animations,name=typeof spec==='string'?spec:spec.clip;
  if(typeof spec==='object'&&spec.file){
   if(!loaded.has(spec.file))loaded.set(spec.file,loader.loadAsync(local(spec.file)));
   clips=(await loaded.get(spec.file)).animations;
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
  if(!looping){actions[state].setLoop(THREE.LoopOnce,1);actions[state].clampWhenFinished=true;}
 }
 if(!actions.idle||!actions.run)throw new Error('Configure pelo menos idle e run');
 let active=null,activeName=null,air=false,launched=false,landing=false,recovery=null,recoverPending=false,dead=false,moveAge=0,lastFoot='RF',overlay=null,overlayName=null,overlayTime=0,overlayDuration=0;
 const footL=model.getObjectByName('foot_l'),footR=model.getObjectByName('foot_r'),left=new THREE.Vector3(),right=new THREE.Vector3();
 const rules={walkRatio:.72,runLead:.18,apexVelocity:15,fallVelocity:-55,fastVelocity:-175,flailVelocity:-255,flailHeight:40,heavyDrop:60,heavySpeed:210,movingLandingRate:1.3,...config.airRules};
 function play(name,fade=.10,rate=1){
  const resolved=actions[name]?name:'idle',next=actions[resolved];
  if(next===active)return;
  const previous=active;
  if(previous)previous.fadeOut(fade);
  next.reset().setEffectiveWeight(1).setEffectiveTimeScale(playback[resolved]*rate);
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
 // Cada impacto inicia uma flexão e só ao terminar libera a recuperação.
 // Um novo salto interrompe a sequência; controles e gravidade são externos.
 function clearLanding(){landing=false;recovery=null;recoverPending=false;}
 function landingRate(moving){return moving?Math.max(1,Number(rules.movingLandingRate)||1):1;}
 mixer.addEventListener('finished',e=>{
  if(e.action!==active||!landing)return;
  if(recovery)recoverPending=true;
  else clearLanding();
 });
 play('idle');mixer.update(0);
 return {root,get animationState(){return ragdoll?.active?'ragdoll':activeName;},get landingOverlay(){return overlayName;},
  get physicsReady(){return !!ragdoll;},get physicsState(){return ragdoll?.stats()||null;},get physicsCenter(){return ragdoll?.center||null;},
  reset(){ragdoll?.reset();physicsFailed=false;clearOverlay();mixer.stopAllAction();active=null;activeName=null;air=launched=dead=false;clearLanding();moveAge=0;lastFoot='RF';play('idle');mixer.update(0);},
  update(dt,moving,jumping,died,verticalVelocity,info={}){
   const step=Math.max(0,Math.min(.1,dt||0)),v=Number.isFinite(verticalVelocity)?verticalVelocity:0,height=Number.isFinite(info.height)?info.height:0;
   if(died){
    if(ragdoll&&!physicsFailed&&info.terrain){
     try{
      if(!ragdoll.active){
       // Não pare o mixer aqui: stopAllAction restaura a pose de repouso.
       // A simulação inicia exatamente do último frame da animação.
       dead=true;clearLanding();overlayName=null;
       ragdoll.begin(info.terrain,{velocity:info.velocity,impulse:info.impulse,props:info.props,unit:30});
      }
      ragdoll.update(step);return;
     }catch(e){ragdoll.reset();physicsFailed=true;dead=false;console.warn('Ragdoll interrompido:',e);}
    }
    if(!dead){clearOverlay();dead=true;clearLanding();play('death');}
   }
   else{
    if(dead){ragdoll?.reset();physicsFailed=false;clearOverlay();mixer.stopAllAction();active=null;activeName=null;dead=false;air=false;launched=false;clearLanding();moveAge=0;}
    if(!jumping&&(air||info.landing)){
     const impact=info.landing||{},heavy=(impact.drop||0)>=rules.heavyDrop||(impact.impactSpeed||0)>=rules.heavySpeed;
     const full=heavy&&actions.landHeavy?'landHeavy':'land',layer=heavy?'landHeavyAdditive':'landAdditive';
     clearOverlay();clearLanding();launched=false;moveAge=0;
     const down=heavy?'crouchDown':'crouchLightDown',up=heavy?'crouchUp':'crouchLightUp';
     if(actions[down]&&actions[up]){
      // Impacto visível no corpo inteiro e nos joelhos, mesmo correndo.
      // Ao continuar em movimento, encurte a reação visual, sem frear
      // o controle. As duas poses coincidem no ponto mais baixo.
      landing=true;recovery=up;play(down,.055,landingRate(moving));
     }else if(moving&&startOverlay(layer))play('run',.07);
     else if(actions[full]){landing=true;play(full,.07);}
    }else if(!jumping&&recoverPending){
     const next=recovery;recovery=null;recoverPending=false;
     play(next,.035,landingRate(moving));
    }
    if(jumping){
     if(!air||!active){
      clearOverlay();clearLanding();launched=v>0;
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
