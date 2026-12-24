const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {sha,checkUpdate,installUpdate,currentGame}=require('../update.cjs');
test('atualiza somente o HTML, valida integridade e conserva a versão se o download falhar',async()=>{
 const temp=await fs.mkdtemp(path.join(os.tmpdir(),'cripta-'));
 try{
  const bundled=path.join(temp,'bundled','index.html'),cache=path.join(temp,'cache');
  await fs.mkdir(path.join(path.dirname(bundled),'vendor'),{recursive:true});
  for(const name of ['three.min.js','GLTFLoader.js','THREE-LICENSE.txt'])await fs.writeFile(path.join(path.dirname(bundled),'vendor',name),'vendor');
  await fs.writeFile(bundled,'<!doctype html>base');
  const base={repository:'example/game',version:1,sha256:sha(await fs.readFile(bundled))};
  const next=Buffer.from('<!doctype html>new');
  const meta={repository:base.repository,version:2,sha256:sha(next)};
  assert.equal((await currentGame(cache,bundled,base)).file,bundled);
  await assert.rejects(installUpdate(cache,bundled,{...meta,sha256:'0'.repeat(64)},next));
  const mock=async(url)=>{const data=url.endsWith('/latest')?JSON.stringify({tag_name:'game-2'}):url.endsWith('manifest.json')?JSON.stringify(meta):next;const r=new Response(data);Object.defineProperty(r,'url',{value:url});return r;};
  const installed=await checkUpdate({cache,bundled,base,fetcher:mock});
  assert.equal(installed.meta.version,2);
  assert.equal(await fs.readFile(installed.file,'utf8'),next.toString());
  assert.equal(await fs.readFile(path.join(path.dirname(installed.file),'vendor','three.min.js'),'utf8'),'vendor');
  const offline=await checkUpdate({cache,bundled,base,fetcher:async()=>{throw Error('offline')}});
  assert.equal(offline.file,installed.file);
  await fs.writeFile(installed.file,'bad');
  assert.equal((await currentGame(cache,bundled,base)).file,bundled);
 }finally{await fs.rm(temp,{recursive:true,force:true});}
});
