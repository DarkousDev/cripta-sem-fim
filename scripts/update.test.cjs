const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {sha,validPath,validMeta,assetName,checkUpdate,currentGame}=require('../update.cjs');
const repo='example/game';
const manifest=(version,contents)=>({schema:2,repository:repo,version,files:Object.entries(contents).map(([path,data])=>({path,sha256:sha(data),size:Buffer.byteLength(data)}))});
const response=(url,data,status=200)=>{const r=new Response(data,{status});Object.defineProperty(r,'url',{value:url});return r;};
test('valida caminhos, versão, pastas e hashes',()=>{
 const base=manifest(1,{'index.html':'base','assets/model.glb':'glb'});
 assert.equal(validMeta(base),true);
 for(const p of ['../index.html','/index.html','assets/../../x','assets\\model.glb','assets/con.glb','assets/a.','assets/%2e%2e/x','assets/','assets/model teste.glb'])assert.equal(validPath(p),false,p);
 for(const p of ['INDEX.HTML','index.html/extra','assets/Model.glb'])assert.equal(validMeta({...base,files:[...base.files,{...base.files[0],path:p}]}),false,p);
 assert.equal(validMeta({...base,schema:1}),false);
 assert.equal(validMeta({...base,files:base.files.slice(1)}),false);
});
test('baixa somente arquivos novos/alterados e preserva versão anterior em caso de falha',async()=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cripta-'));
 try{
  const bundled=path.join(temp,'bundle'),cache=path.join(temp,'cache');
  const first={'index.html':'base','vendor/three.min.js':'vendor','assets/props/jar.glb':'jar','assets/obsolete.png':'old'};
  for(const [name,data] of Object.entries(first)){const file=path.join(bundled,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,data);}
  const base=manifest(1,first),contents={...first,'index.html':'new','assets/characters/shinobi/animations/run.glb':'run'};
  delete contents['assets/obsolete.png'];
  const meta=manifest(2,contents),downloads=[];
  function mock(meta,contents,corrupt=false){return async url=>{
   if(url.endsWith('/latest'))return response(url,JSON.stringify({tag_name:'game-'+meta.version}));
   if(url.endsWith('/manifest-v2.json'))return response(url,JSON.stringify(meta));
   const f=meta.files.find(f=>url.endsWith('/'+assetName(f.sha256)));assert.ok(f);
   downloads.push(f.path);
   return response(url,corrupt?'broken':contents[f.path]);
  };}
  const opts={cache,bundled,base};
  const installed=await checkUpdate({...opts,fetcher:mock(meta,contents)});
  assert.equal(installed.meta.version,2);
  assert.deepEqual(downloads,['index.html','assets/characters/shinobi/animations/run.glb']);
  for(const [name,data] of Object.entries(contents))assert.equal(await fs.readFile(path.join(installed.dir,name),'utf8'),data);
  await assert.rejects(fs.stat(path.join(installed.dir,'assets/obsolete.png')));
  const offline=await checkUpdate({...opts,fetcher:async()=>{throw Error('offline')}});
  assert.equal(offline.dir,installed.dir);
  const next={...contents,'assets/props/jar.glb':'new jar'};
  const rejected=await checkUpdate({...opts,fetcher:mock(manifest(3,next),next,true)});
  assert.equal(rejected.dir,installed.dir);
  assert.equal((await currentGame(cache,bundled,base)).meta.version,2);
  const third=await checkUpdate({...opts,fetcher:mock(manifest(3,next),next)});
  assert.equal(third.meta.version,3);
  assert.equal(await fs.readFile(path.join(third.dir,'assets/props/jar.glb'),'utf8'),'new jar');
  await fs.writeFile(path.join(third.dir,'index.html'),'corrupt');
  assert.equal((await currentGame(cache,bundled,base)).dir,bundled);
 }finally{await fs.rm(temp,{recursive:true,force:true});}
});
test('launcher v2 não aplica release antiga ou incompleta',async()=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cripta-'));
 try{
  const bundled=path.join(temp,'bundle'),base=manifest(1,{'index.html':'base'});
  const result=await checkUpdate({cache:path.join(temp,'cache'),bundled,base,fetcher:async url=>url.endsWith('/latest')?response(url,JSON.stringify({tag_name:'game-2'})):response(url,'Not Found',404)});
  assert.equal(result.dir,bundled);
 }finally{await fs.rm(temp,{recursive:true,force:true});}
});
test('modelos externos conservam GLB válido e HTML usa os arquivos externos',async()=>{
 const root=path.resolve(__dirname,'../game'),html=await fs.readFile(path.join(root,'index.html'),'utf8');
 for(const name of ['chest','jar']){
  const data=await fs.readFile(path.join(root,'assets/props',name+'.glb'));
  assert.equal(data.toString('ascii',0,4),'glTF');assert.equal(data.readUInt32LE(8),data.length);
  assert.ok(html.includes('assets/props/'+name+'.glb'));assert.ok(!html.includes(name+'ModelData'));
 }
 assert.ok(html.includes('assets/characters/shinobi/placeholder.js'));
 const config=JSON.parse(await fs.readFile(path.join(root,'assets/characters/shinobi/character.json'),'utf8'));
 assert.ok(config && Object.hasOwn(config,'model'));
});

test('DEV aplica somente pushes aprovados de develop, baixa só arquivos alterados e não consulta releases',async()=>{
 const {channelOf,gitSha,findDevRun}=require('../update.cjs');
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cripta-dev-'));
 try{
  const bundled=path.join(temp,'base'),cache=path.join(temp,'cache');
  const files={'index.html':'base','assets/model.glb':'model','assets/obsolete.bin':'old','vendor/three.min.js':'vendor'};
  for(const [name,data] of Object.entries(files)){const p=path.join(bundled,name);await fs.mkdir(path.dirname(p),{recursive:true});await fs.writeFile(p,data)}
  const base={...manifest(3,files),channel:'dev'};
  base.files.forEach(f=>f.gitSha=gitSha(Buffer.from(files[f.path])));
  assert.equal(channelOf(manifest(1,files)),'stable');assert.equal(validMeta({...base,channel:'unknown'}),false);
  const commit='a'.repeat(40),treeSha='b'.repeat(40);
  const good={head_branch:'develop',event:'push',status:'completed',conclusion:'success',head_sha:commit,run_number:5,head_repository:{full_name:repo}};
  const rows=[{...good,run_number:99,head_branch:'main'},{...good,run_number:98,event:'pull_request'},{...good,run_number:97,conclusion:'failure'},{...good,run_number:96,status:'in_progress'},{...good,run_number:95,head_repository:{full_name:'wrong/repo'}},{...good,run_number:4},good];
  const next={'index.html':'new dev','assets/model.glb':'model','assets/run.glb':'animation'};
  const requests=[];
  function mock(contents,runs=rows,bad=false){
   return async url=>{
    requests.push(url);
    if(url.includes('/actions/workflows/validate-develop.yml/runs?'))return response(url,JSON.stringify({workflow_runs:runs}));
    if(url.includes('/git/commits/'))return response(url,JSON.stringify({sha:commit,tree:{sha:treeSha}}));
    if(url.includes('/git/trees/'))return response(url,JSON.stringify({sha:treeSha,truncated:false,tree:Object.entries(contents).map(([p,v])=>({path:'game/'+p,mode:'100644',type:'blob',size:Buffer.byteLength(v),sha:gitSha(Buffer.from(v))})).concat([{path:'AGENTS.md',type:'blob',mode:'100644',sha:commit,size:2},{path:'game/vendor/three.min.js',type:'blob',mode:'100644',sha:commit,size:2}])}));
    const prefix='https://raw.githubusercontent.com/'+repo+'/'+commit+'/game/';
    assert.ok(url.startsWith(prefix),url);
    return response(url,bad?'bad':contents[url.slice(prefix.length)]);
   }
  }
  const opts={cache,bundled,base};
  const installed=await checkUpdate({...opts,fetcher:mock(next)});
  assert.equal(installed.meta.channel,'dev');assert.equal(installed.meta.version,5);
  assert.equal(installed.meta.commit,commit);
  assert.ok(requests[0].includes('branch=develop&event=push&status=success'));
  assert.deepEqual(requests.filter(u=>u.startsWith('https://raw.')).map(u=>u.split('/game/').at(-1)),['index.html','assets/run.glb']);
  assert.ok(!requests.some(r=>r.includes('/releases/')));
  assert.equal(await fs.readFile(path.join(installed.dir,'vendor/three.min.js'),'utf8'),'vendor');
  await assert.rejects(fs.stat(path.join(installed.dir,'assets/obsolete.bin')));
  assert.equal((await currentGame(cache,bundled,manifest(1,files))).dir,bundled);
  const newer=[{...good,run_number:6}],later={...next,'assets/run.glb':'new animation'};
  assert.equal((await checkUpdate({...opts,fetcher:mock(later,newer,true)})).meta.version,5);
  assert.equal((await checkUpdate({...opts,fetcher:async()=>{throw Error('offline')}})).meta.version,5);
  assert.equal((await checkUpdate({...opts,fetcher:mock(later,newer)})).meta.version,6);
  const unsafe={...later,'../bad.js':'x'};
  assert.equal((await checkUpdate({...opts,fetcher:mock(unsafe,[{...good,run_number:7}])})).meta.version,6);
  assert.equal((await findDevRun(base,mock(next))).run_number,5);
  const prodRequests=[];
  const prod=await checkUpdate({cache:path.join(temp,'prod'),bundled,base:manifest(1,files),fetcher:async url=>{prodRequests.push(url);return response(url,JSON.stringify({tag_name:'dev-100',prerelease:true}))}});
  assert.equal(prod.meta.version,1);assert.equal(prodRequests.length,1);assert.ok(prodRequests[0].endsWith('/releases/latest'));
 }finally{await fs.rm(temp,{recursive:true,force:true})}
});
test('instalador DEV usa ID, nome, artefato, atalho e diretório separados da edição estável',()=>{
 const {devConfig}=require('./build-dev.cjs'),{build:stable}=require('../package.json'),dev=devConfig();
 assert.notEqual(dev.appId,stable.appId);assert.notEqual(dev.productName,stable.productName);
 assert.match(dev.artifactName,/DEV/);assert.equal(dev.directories.output,'dist-dev');
 assert.equal(dev.nsis.shortcutName,'Cripta sem Fim DEV');assert.equal(stable.appId,'br.criptasemfim.desktop');
});

test('AnimMan GLB usa animações ALS de impulso, fase aérea, impacto e escalada',async()=>{
 const THREE=require('three'),game=path.resolve(__dirname,'../game');
 global.THREE=THREE;global.window=global;global.self=global;
 const previousFetch=global.fetch;
 try{
  require('three/examples/js/loaders/GLTFLoader.js');
  require('../game/character.js');
  const assetDir=path.join(game,'assets/characters/shinobi');
  const config=JSON.parse(await fs.readFile(path.join(assetDir,'character.json'),'utf8'));
  const loader=new THREE.GLTFLoader(),parsed=new Map(),loads=[];
  async function loadAsset(file){
   if(!parsed.has(file)){
    const data=await fs.readFile(path.join(assetDir,file));
    assert.equal(data.toString('ascii',0,4),'glTF');
    assert.equal(data.readUInt32LE(8),data.length);
    parsed.set(file,await new Promise((resolve,reject)=>loader.parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'',resolve,reject)));
   }
   return parsed.get(file);
  }
  const gltf=await loadAsset(config.model),run=gltf.animations.find(c=>c.name===config.animations.run);
  assert.ok(run?.duration>.5&&run.duration<.75);
  const rootTrack=run.tracks.find(t=>t.name==='root.position');
  if(rootTrack)assert.ok(rootTrack.values.every((x,i)=>Math.abs(x-rootTrack.values[i%3])<1e-5));
  const clips={};
  for(const [name,spec] of Object.entries(config.animations)){
   const g=await loadAsset(spec.file||config.model),clip=g.animations.find(c=>c.name===(spec.clip||spec));
   assert.ok(clip&&clip.tracks.length>190,name);
   assert.ok(clip.tracks.some(t=>t.name==='thigh_l.quaternion'));
   const root=clip.tracks.find(t=>t.name==='root.position');
   assert.ok(!root||root.values.every((x,i)=>Math.abs(x-root.values[i%3])<1e-5),'raiz imóvel '+name);
   clips[name]=clip;
   if(spec.file){let meshes=0;g.scene.traverse(o=>{if(o.isMesh)meshes++});assert.equal(meshes,0,'GLB sem cópia da malha');}
   if(spec.loop){
    for(const track of clip.tracks){
     const n=track.getValueSize(),v=track.values;
     if(n===4){
      const qa=new THREE.Quaternion().fromArray(v),qb=new THREE.Quaternion().fromArray(v,v.length-n);
      assert.ok(qa.angleTo(qb)<.035,name+' loop '+track.name);
     }else assert.ok(Array.from(v.slice(0,n)).every((x,i)=>Math.abs(x-v[v.length-n+i])<.08),name+' loop '+track.name);
    }
   }
  }
  assert.equal(Object.keys(clips).length,18);
  global.fetch=async()=>({ok:true,json:async()=>config});
  const rig=await global.loadShinobi(THREE,{loadAsync:async file=>{loads.push(file);return loadAsset(file.replace('assets/characters/shinobi/',''));}});
  assert.equal(loads.length,8,'cada arquivo de animação é carregado apenas uma vez');
  const bone=n=>rig.root.getObjectByName(n),seen=new Set();
  const pose=(name,time,n)=>{
   const clip=clips[name],track=clip.tracks.find(t=>t.name===n+'.quaternion'),sec=config.animations[name]?.seconds||clip.duration;
   return new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(time*clip.duration/sec%clip.duration));
  };
  function tick(n,moving,air,v=0,info={}){
   for(let i=0;i<n;i++){rig.update(1/60,moving,air,false,v,i===0?info:{...info,landing:undefined});seen.add(rig.animationState);if(rig.landingOverlay)seen.add(rig.landingOverlay);}
  }
  const Cave=require('../game/terrain.js');
  function bounds(){
   rig.root.updateMatrixWorld(true);
   const b=new THREE.Box3(),v=new THREE.Vector3();let radius=0;
   rig.root.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.geometry.attributes.position.count;i++){
    b.expandByPoint(o.boneTransform(i,v).applyMatrix4(o.matrixWorld));radius=Math.max(radius,Math.hypot(v.x,v.z)*30);
   }});
   if(rig.animationState==='idle'&&!rig.landingOverlay)assert.ok(radius<=Cave.PLAYER_RADIUS,'colisão menor que a pose neutra: '+radius);
   assert.ok(b.min.y>-.10&&b.max.y<2.25&&b.max.y>1.2,'bounds '+JSON.stringify([b.min.y,b.max.y,rig.animationState,rig.landingOverlay]));
   return b;
  }
  const idle=bounds();assert.ok(Math.abs(idle.min.y)<.035&&idle.max.y>1.65&&idle.max.y<1.85);
  const neutral=bone('thigh_l').quaternion.clone();
  tick(18,true,false);const first=bone('thigh_l').quaternion.clone();tick(10,true,false);
  assert.ok(first.angleTo(neutral)>.15&&bone('thigh_l').quaternion.angleTo(first)>.15,'corrida original');
  bounds();
  // Variantes direita/esquerda do mesmo movimento: o pé mais baixo define
  // o impulso; em empate, o estado alterna a escolha determinísticamente.
  for(const [gait,lead,ratio] of [['Walk',5,.4],['Run',20,1]]){
   for(const side of ['LF','RF']){
    rig.reset();tick(lead,true,false,0,{speedRatio:ratio});
    // Controla a posição local do pé para reproduzir as duas fases da passada.
    const foot=bone(side==='LF'?'foot_l':'foot_r'),other=bone(side==='LF'?'foot_r':'foot_l');
    rig.root.updateMatrixWorld(true);
    const old=foot.position.clone(),target=other.getWorldPosition(new THREE.Vector3());target.y-=.08;
    foot.parent.worldToLocal(target);foot.position.copy(target);rig.root.updateMatrixWorld(true);
    tick(9,true,true,95,{speedRatio:ratio,height:10});
    // Mixer restaura os canais animados; usa a variante e a pose do asset real.
    const expected='jump'+gait+side;
    assert.equal(rig.animationState,expected);
    assert.ok(bone('thigh_l').quaternion.angleTo(pose(expected,.15,'thigh_l'))<.035,expected);
    foot.position.copy(old);bounds();rig.reset();
   }
  }
  // Salto normal usando a física real; continua no ar sem repetir impulso,
  // troca para os loops e não seleciona impacto pesado em um salto comum.
  const player={jump:0,jumpV:0,airborne:false,airY:0};
  assert.ok(Cave.startJump(player,0));
  const phases=[];
  for(let i=0;i<60;i++){
   const landing=Cave.advanceJump(player,1/60,0);
   tick(1,false,player.airborne,player.jumpV,{height:player.jump,landing});
   if(phases.at(-1)!==rig.animationState)phases.push(rig.animationState);
  }
  assert.deepEqual(phases,['jump','jumpLoop','fall','land']);
  tick(35,false,false);assert.equal(rig.animationState,'idle');assert.ok(bone('thigh_l').quaternion.angleTo(neutral)<.015);
  // Queda da borda: loop normal, rápido, flail; continua animando
  // mesmo depois da duração de um ciclo e aterrissa com impacto pesado.
  rig.reset();tick(8,false,true,-40,{height:300});assert.equal(rig.animationState,'fall');
  tick(15,false,true,-190,{height:230});assert.equal(rig.animationState,'fallFast');bounds();
  tick(10,false,true,-280,{height:140});assert.equal(rig.animationState,'flail');
  const flail=bone('lowerarm_l').quaternion.clone();tick(46,false,true,-310,{height:90});assert.ok(bone('lowerarm_l').quaternion.angleTo(flail)>.06,'loop de queda continua vivo');bounds();
  tick(10,false,false,0,{landing:{drop:330,impactSpeed:400}});assert.equal(rig.animationState,'landHeavy');
  assert.ok(bone('thigh_l').quaternion.angleTo(pose('landHeavy',10/60,'thigh_l'))<.035);bounds();
  tick(55,false,false);assert.equal(rig.animationState,'idle');
  // Aterrissagem em movimento: os ADDITIVE afetam o tronco mas não
  // substituem as pernas; ambas as variantes terminam e liberam o salto.
  for(const [heavy,name] of [[false,'landAdditive'],[true,'landHeavyAdditive']]){
   rig.reset();tick(10,true,true,-120,{height:20});
   tick(12,true,false,0,{landing:{drop:heavy?110:25,impactSpeed:heavy?270:132}});
   assert.equal(rig.animationState,'run');assert.equal(rig.landingOverlay,name);
   const runPose=pose('run',.2,'thigh_l');
   assert.ok(bone('thigh_l').quaternion.angleTo(runPose)<.035,'pernas permanecem na corrida');
   assert.ok(bone('spine_01').quaternion.angleTo(pose('run',.2,'spine_01'))>.015,'camada realmente altera tronco');
   bounds();tick(63,true,false);assert.equal(rig.landingOverlay,null);assert.equal(rig.animationState,'run');
  }
  // A escalada usa o mesmo relógio do deslocamento, sem deslocar a raiz
  // do arquivo nem deixar disparar pousos falsos no final do movimento.
  for(const name of ['mantleLowLH','mantleLowRH','mantleHigh']){
   const spec=config.animations[name],clip=clips[name];
   assert.ok(spec.motion[0].every(v=>v===0));
   assert.deepEqual(spec.motion.at(-1),[1,1]);
   assert.ok(Math.abs(clip.duration-(spec.motion.length-1)/30)<.04);
   rig.reset();tick(8,true,true,-30,{height:15});
   tick(12,false,false,0,{mantle:{name,progress:.4}});
   assert.equal(rig.animationState,name);assert.equal(rig.landingOverlay,null);
   assert.ok(bone('thigh_l').quaternion.angleTo(pose(name,spec.seconds*.4,'thigh_l'))<.035,'pose sincronizada '+name);
   tick(4,false,false,0,{mantle:{name,progress:1}});
   tick(10,true,false);assert.equal(rig.animationState,'run');assert.equal(rig.landingOverlay,null);
  }
  // Regressão: testa a pele real e as interseções de triângulos
  // durante TODA a escalada, não apenas a posição final do personagem.
  const Mantle=require('../game/mantle.js'),hero=new THREE.Group();hero.scale.setScalar(30);hero.add(rig.root);
  let actualPose;
  const provider={
   prepareMantlePose(...args){return actualPose=rig.prepareMantlePose(...args)},
   fitMantleHands(...args){return actualPose=rig.fitMantleHands(...args)}
  };
  for(const [height,slope,distance,side,angle] of [[20,0,22,false,0],[34,0,12,true,Math.PI],[55,0,25,false,Math.PI/2],[85,0,12,false,-Math.PI/2],[110,0,25,true,0],[86,.44,12,false,Math.PI/2],[34,-.44,25,true,Math.PI]]){
   rig.reset();
   const nx=Math.round(Math.sin(angle)),nz=Math.round(Math.cos(angle)),edge={x:nx*17,y:nz*17,h:height,nx,nz,edgeX:0,edgeY:0,high:{h:height,t:slope,n:0},low:{h:0,t:0,n:0}};
   const p={x:-nx*distance,y:-nz*distance,airY:0,jump:0,jumpV:0,airborne:false,mantleSide:side};
   hero.position.set(p.x,0,p.y);hero.rotation.y=angle;hero.updateMatrixWorld(true);
   assert.ok(Mantle.begin(p,edge,rig.mantleClips,55,provider));
   let n=0,grips=0,prev=-distance;
   while(p.mantle&&n++<200){
    Mantle.advance(p,1/60);
    const d=p.x*nx+p.y*nz,h=p.airY+(p.mantleVisualLift||0);
    assert.ok(d-prev<=2.501,'sem salto horizontal para dentro do patamar');prev=d;
    const req=Mantle.requiredUpper(actualPose,edge.high,0,d);
    assert.ok(req<=h+.075,'triângulo dentro da parede: '+JSON.stringify({height,slope,n,d,h,req}));
    assert.ok(Mantle.requiredLower(actualPose,edge.low,0,d)<=h+.075,'pele abaixo do piso inferior');
    if(p.mantleFrame.progress>.30&&p.mantleFrame.progress<(height>55?.65:.50)){
     const g=actualPose.grips[0].point;
     const gap=Math.hypot(d+g.z-.85,h+g.y-height-slope*g.x-.35);
     assert.ok(gap<4,'a mão de apoio deve permanecer na quina: '+JSON.stringify({height,slope,n,gap}));
     grips++;
    }
    hero.position.set(p.x,h,p.y);hero.updateMatrixWorld(true);
   }
   assert.ok(n<200&&!p.mantle&&grips>0,'escalada deve terminar e apoiar a mão');
   assert.equal(p.airY,height);assert.ok(Math.hypot(p.x-edge.x,p.y-edge.y)<.001);
   assert.ok(!p.airborne);
  }
  hero.remove(rig.root);
  assert.ok(Object.keys(clips).every(k=>seen.has(k)),[...seen].join(','));
  rig.reset();assert.equal(rig.animationState,'idle');assert.equal(rig.landingOverlay,null);
  assert.ok(bone('thigh_l').quaternion.angleTo(neutral)<.015);
 }finally{global.fetch=previousFetch;delete global.THREE;delete global.window;delete global.self;delete global.loadShinobi;}
});

test('ícone oficial em PNG e ICO multirresolução nos instaladores DEV e estável',async()=>{
 const root=path.resolve(__dirname,'..'),{build}=require('../package.json'),{devConfig}=require('./build-dev.cjs');
 const png=await fs.readFile(path.join(root,'game/assets/branding/icon.png'));
 const ico=await fs.readFile(path.join(root,build.win.icon));
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(png.readUInt32BE(16),256);assert.equal(png.readUInt32BE(20),256);
 assert.equal(ico.readUInt16LE(0),0);assert.equal(ico.readUInt16LE(2),1);
 const count=ico.readUInt16LE(4),sizes=[];assert.equal(count,7);
 for(let i=0;i<count;i++){
  const at=6+16*i,w=ico[at]||256,h=ico[at+1]||256,length=ico.readUInt32LE(at+8),offset=ico.readUInt32LE(at+12);
  assert.equal(w,h);assert.ok(offset>=6+16*count&&length>0&&offset+length<=ico.length);sizes.push(w);
  if(w===256)assert.deepEqual(ico.subarray(offset,offset+length),png);
 }
 assert.deepEqual(sizes.sort((a,b)=>a-b),[16,24,32,48,64,128,256]);
 const d=devConfig();for(const cfg of [build,d]){
  assert.equal(cfg.win.icon,'build/icon.ico');assert.equal(cfg.nsis.installerIcon,cfg.win.icon);assert.equal(cfg.nsis.uninstallerIcon,cfg.win.icon);
 }
 const main=await fs.readFile(path.join(root,'main.cjs'),'utf8'),html=await fs.readFile(path.join(root,'game/index.html'),'utf8');
 assert.match(main,/icon:bundledIcon/);assert.match(main,/win\.setIcon\(icon\)/);
 assert.match(html,/<link rel="icon" type="image\/png" href="assets\/branding\/icon\.png">/);
});
