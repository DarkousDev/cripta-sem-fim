const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const validMeta = m => m && Number.isSafeInteger(m.version) && m.version >= 0 && typeof m.sha256==='string' && /^[a-f0-9]{64}$/.test(m.sha256);
const validRepo = r => typeof r==='string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r);
const maxBytes=12*1024*1024;
async function readLimited(response,limit) {
 if(!response.ok) throw new Error('HTTP '+response.status);
 if(Number(response.headers.get('content-length')||0)>limit) throw new Error('Arquivo grande demais');
 const reader=response.body.getReader(); let size=0;const chunks=[];
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw new Error('Arquivo grande demais');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(chunks);
}
async function get(url, limit, timeout=8000, fetcher=fetch, accept='application/octet-stream') {
 const r=await fetcher(url,{headers:{'User-Agent':'Cripta-sem-Fim-Updater','Accept':accept},signal:AbortSignal.timeout(timeout)});
 if(!r.url.startsWith('https://'))throw new Error('Conexão insegura');
 return readLimited(r,limit);
}
async function currentGame(cache,bundled,base) {
 try{
  const meta=JSON.parse(await fs.readFile(path.join(cache,'current.json'),'utf8'));
  if(!validMeta(meta)||meta.version<=base.version)throw new Error('Versão local antiga');
  const file=path.join(cache,String(meta.version),'index.html');
  if(sha(await fs.readFile(file))!==meta.sha256)throw new Error('Arquivo local inválido');
  return {file,meta};
 }catch{return {file:bundled,meta:base};}
}
async function installUpdate(cache,bundled,meta,data) {
 if(!validMeta(meta)||sha(data)!==meta.sha256||data.length>maxBytes)throw new Error('Verificação de integridade falhou');
 if(!data.toString('utf8',0,150).toLowerCase().includes('<!doctype html>'))throw new Error('Conteúdo inválido');
 const dir=path.join(cache,String(meta.version));await fs.mkdir(dir,{recursive:true});
 const vendor=path.join(dir,'vendor');await fs.mkdir(vendor,{recursive:true});
 for(const name of ['three.min.js','GLTFLoader.js','THREE-LICENSE.txt']){
  const src=path.join(path.dirname(bundled),'vendor',name);
  await fs.writeFile(path.join(vendor,name),await fs.readFile(src));
 }
 const partial=path.join(dir,'index.html.tmp'), target=path.join(dir,'index.html');
 await fs.writeFile(partial,data);await fs.rename(partial,target);
 const pointer=path.join(cache,'current.json.tmp');
 await fs.writeFile(pointer,JSON.stringify(meta));await fs.rename(pointer,path.join(cache,'current.json'));
 return {file:target,meta};
}
async function checkUpdate({cache,bundled,base,fetcher=fetch,onStatus=()=>{}}) {
 const current=await currentGame(cache,bundled,base);
 if(!validRepo(base.repository))return current;
 try{
  const url='https://api.github.com/repos/'+base.repository+'/releases/latest';
  const release=JSON.parse(await get(url,512*1024,7000,fetcher,'application/vnd.github+json'));
  const m=/^game-(\d+)$/.exec(release.tag_name||'');
  if(!m||release.draft||release.prerelease||Number(m[1])<=current.meta.version)return current;
  const prefix='https://github.com/'+base.repository+'/releases/download/'+release.tag_name+'/';
  const meta=JSON.parse(await get(prefix+'manifest.json',8192,7000,fetcher));
  if(!validMeta(meta)||meta.repository!==base.repository||meta.version!==Number(m[1]))throw new Error('Manifesto inválido');
  onStatus('Baixando nova versão do jogo…');
  const data=await get(prefix+'game.html',maxBytes,12000,fetcher);
  return await installUpdate(cache,bundled,meta,data);
 }catch(err){console.warn('Atualização indisponível:',err.message);return current;}
}
module.exports={sha,validMeta,checkUpdate,installUpdate,currentGame};
