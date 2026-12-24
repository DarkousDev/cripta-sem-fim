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
