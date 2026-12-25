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
 const mixer=new THREE.AnimationMixer(model),actions={},playback={},loaded=new Map();
 for(const state of ['idle','run','jump','fall','land','death']){
  const spec=config.animations?.[state];
  if(!spec)continue;
  let clips=gltf.animations,name=typeof spec==='string'?spec:spec.clip;
  if(typeof spec==='object'&&spec.file){
   if(!loaded.has(spec.file))loaded.set(spec.file,loader.loadAsync(local(spec.file)));
   clips=(await loaded.get(spec.file)).animations;
  }
  const clip=clips.find(c=>c.name.toLowerCase()===String(name).toLowerCase())||(!name&&clips.length===1?clips[0]:null);
  if(!clip||!clip.tracks.length)throw new Error('Animação não encontrada: '+state);
  for(const track of clip.tracks){
   const parsed=THREE.PropertyBinding.parseTrackName(track.name);
   if(!THREE.PropertyBinding.findNode(model,parsed.nodeName))throw new Error('Rig incompatível com '+state+': '+track.name);
  }
  actions[state]=mixer.clipAction(clip.clone());
  const seconds=typeof spec==='object'?Number(spec.seconds):0;
  playback[state]=Number.isFinite(seconds)&&seconds>0?clip.duration/seconds:1;
  if(['jump','fall','land','death'].includes(state)){actions[state].setLoop(THREE.LoopOnce,1);actions[state].clampWhenFinished=true;}
 }
 if(!actions.idle||!actions.run)throw new Error('Configure pelo menos idle e run');
 let active=null,air=false,landing=false,dead=false;
 function play(name){
  const resolved=actions[name]?name:'idle',next=actions[resolved];
  if(next===active)return;
  const previous=active;
  if(previous)previous.fadeOut(.12);
  next.reset().setEffectiveWeight(1).setEffectiveTimeScale(playback[resolved]);
  if(previous)next.fadeIn(.12);
  next.play();active=next;
 }
 mixer.addEventListener('finished',e=>{if(e.action===actions.land)landing=false;});
 play('idle');mixer.update(0);
 return {root,reset(){mixer.stopAllAction();active=null;air=landing=dead=false;play('idle');mixer.update(0);},update(dt,moving,jumping,died,verticalVelocity){
  if(died){if(!dead){dead=true;landing=false;play('death');}}
  else{
   if(dead){mixer.stopAllAction();active=null;dead=false;air=false;}
   if(air&&!jumping&&actions.land){landing=true;play('land');}
   if(jumping){
    landing=false;
    // Escolhe a fase aérea na entrada: pulo iniciado pelo jogador ou queda
    // da borda. Mantém a ação até o contato real com o chão.
    if(!air||!active)play(actions.fall&&Number.isFinite(verticalVelocity)&&verticalVelocity<=0?'fall':actions.jump?'jump':moving?'run':'idle');
   }
   else if(!landing)play(moving?'run':'idle');
   air=jumping;
  }
  mixer.update(Math.max(0,Math.min(.1,dt||0)));
 }};
};
