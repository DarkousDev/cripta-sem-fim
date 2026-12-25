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

test('AnimMan GLB toca corrida e JumpWalk externo, sincronizado com as fases do pulo',async()=>{
 const THREE=require('three'),game=path.resolve(__dirname,'../game');
 // The same Three r128 GLTFLoader used in the Electron renderer, with no GPU required.
 global.THREE=THREE;global.window=global;global.self=global;
 const previousFetch=global.fetch;
 try{
  require('three/examples/js/loaders/GLTFLoader.js');
  require('../game/character.js');
  const assetDir=path.join(game,'assets/characters/shinobi');
  const config=JSON.parse(await fs.readFile(path.join(assetDir,'character.json'),'utf8'));
  const data=await fs.readFile(path.join(assetDir,config.model));
  assert.equal(data.toString('ascii',0,4),'glTF');
  assert.equal(data.readUInt32LE(8),data.length);
  const loader=new THREE.GLTFLoader();
  const gltf=await new Promise((resolve,reject)=>loader.parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'',resolve,reject));
  const run=gltf.animations.find(c=>c.name===config.animations.run);
  assert.ok(run?.duration>.5&&run.duration<.75);
  assert.ok(run.tracks.some(t=>t.name==='thigh_l.quaternion'));
  const rootTrack=run.tracks.find(t=>t.name==='root.position');
  if(rootTrack)assert.ok(rootTrack.values.every((x,i)=>Math.abs(x-rootTrack.values[i%3])<1e-5),'clip em seu lugar');
  global.fetch=async()=>({ok:true,json:async()=>config});
  const external=await fs.readFile(path.join(assetDir,config.animations.jump.file));
  assert.equal(external.toString('ascii',0,4),'glTF');
  const jumpGltf=await new Promise((resolve,reject)=>loader.parse(external.buffer.slice(external.byteOffset,external.byteOffset+external.byteLength),'',resolve,reject));
  const clips={};for(const name of ['jump','fall','land']){
   const spec=config.animations[name],clip=jumpGltf.animations.find(c=>c.name===spec.clip);
   assert.ok(clip&&clip.tracks.length>190);
   assert.ok(clip.tracks.some(t=>t.name==='thigh_l.quaternion'));
   const root=clip.tracks.find(t=>t.name==='root.position');
   assert.ok(!root||root.values.every((x,i)=>Math.abs(x-root.values[i%3])<1e-5),'animação sem deslocamento da raiz');
   clips[name]=clip;
  }
  assert.ok(Math.abs(clips.jump.duration-1)<.02&&Math.abs(clips.land.duration-.7)<.02);
  const loads=[];
  const rig=await global.loadShinobi(THREE,{loadAsync:async file=>{
   loads.push(file);
   return file.endsWith('/'+config.model)?gltf:jumpGltf;
  }});
  assert.equal(loads.length,2,'arquivos de animação compartilhados são carregados uma única vez');
  function expectedPose(state,time,bone){
   const clip=clips[state],track=clip.tracks.find(t=>t.name===bone+'.quaternion');
   return new THREE.Quaternion().fromArray(track.createInterpolant().evaluate(time*clip.duration/config.animations[state].seconds));
  }
  const bone=n=>rig.root.getObjectByName(n);
  function skinnedBounds(){
   rig.root.updateMatrixWorld(true);
   const bounds=new THREE.Box3(),v=new THREE.Vector3();
   rig.root.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.geometry.attributes.position.count;i++)bounds.expandByPoint(o.boneTransform(i,v).applyMatrix4(o.matrixWorld));});
   return bounds;
  }
  const idle=skinnedBounds();
  assert.ok(Math.abs(idle.min.y)<.035,'pés próximos do chão');
  assert.ok(idle.max.y>1.65&&idle.max.y<1.85,'altura humana, não 100x');
  const neutral=bone('thigh_l').quaternion.clone();
  for(let i=0;i<19;i++)rig.update(1/60,true,false,false);
  const first=bone('thigh_l').quaternion.clone();
  for(let i=0;i<10;i++)rig.update(1/60,true,false,false);
  const second=bone('thigh_l').quaternion.clone();
  assert.ok(first.angleTo(neutral)>.15&&first.angleTo(second)>.15,'corrida realmente move os ossos');
  const r=skinnedBounds();assert.ok(r.max.y<1.85&&r.min.y>-.08,'escala estável na corrida');
  for(let i=0;i<18;i++)rig.update(1/60,true,true,false,100);
  const j=skinnedBounds();assert.ok(j.min.y>-.06&&j.max.y<2.08,'pose aérea sem perda de escala ou atravessar chão');
  assert.ok(bone('thigh_l').quaternion.angleTo(expectedPose('jump',.3,'thigh_l'))<.03,'usa o clip JumpWalk, não a pose provisória');
  for(let i=0;i<9;i++)rig.update(1/60,false,false,false,0);
  assert.ok(bone('thigh_l').quaternion.angleTo(expectedPose('land',.15,'thigh_l'))<.03,'aterrissagem começa após contato físico');
  const l=skinnedBounds();assert.ok(l.min.y>-.06&&l.max.y<2.08);
  for(let i=0;i<36;i++)rig.update(1/60,false,false,false,0);
  assert.ok(bone('thigh_l').quaternion.angleTo(neutral)<.015,'retorna à pose neutra ao pousar');
  rig.reset();
  for(let i=0;i<15;i++)rig.update(1/60,true,true,false,-100);
  assert.ok(bone('thigh_l').quaternion.angleTo(expectedPose('fall',.25,'thigh_l'))<.03,'ao sair da borda usa a fase de queda');
  rig.reset();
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
