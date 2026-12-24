const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const MAX_FILE = 128 * 1024 * 1024, MAX_TOTAL = 1024 * 1024 * 1024, MAX_MANIFEST = 2 * 1024 * 1024;
const validRepo = r => typeof r === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r);
function validPath(p) {
 return typeof p === 'string' && p.length <= 240 && p.split('/').every(s =>
  /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith('.') &&
  !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s));
}
function validMeta(m) {
 if (!m || m.schema !== 2 || !Number.isSafeInteger(m.version) || m.version < 0 ||
  !(m.repository === '' || validRepo(m.repository)) || !Array.isArray(m.files) || !m.files.length || m.files.length > 5000) return false;
 const names = new Set(); let total = 0;
 for (const f of m.files) {
  if (!f || !validPath(f.path) || !/^[a-f0-9]{64}$/.test(f.sha256) ||
   !Number.isSafeInteger(f.size) || f.size < 0 || f.size > MAX_FILE || names.has(f.path.toLowerCase())) return false;
  names.add(f.path.toLowerCase()); total += f.size;
 }
 for (const n of names) { const parts = n.split('/'); while(parts.length > 1) { parts.pop(); if(names.has(parts.join('/'))) return false; } }
 return names.has('index.html') && m.files.some(f => f.path === 'index.html') && total <= MAX_TOTAL;
}
const fileAt = (dir, name) => path.join(dir, ...name.split('/'));
const assetName = hash => 'file-' + hash + '.bin';
async function verifiedFile(dir, f) {
 const file = fileAt(dir, f.path);
 const st = await fs.stat(file);
 if (!st.isFile() || st.size !== f.size) throw new Error('Tamanho inválido: '+f.path);
 const data = await fs.readFile(file);
 if (sha(data) !== f.sha256) throw new Error('Integridade inválida: '+f.path);
 return data;
}
async function readLimited(response, limit) {
 if(!response.ok) throw new Error('HTTP '+response.status);
 if(Number(response.headers.get('content-length')||0)>limit) throw new Error('Arquivo grande demais');
 const reader=response.body.getReader(); let size=0; const chunks=[];
 try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw new Error('Arquivo grande demais');chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
 return Buffer.concat(chunks);
}
async function get(url,limit,timeout,fetcher,accept='application/octet-stream') {
 const r=await fetcher(url,{headers:{'User-Agent':'Cripta-sem-Fim-Updater','Accept':accept},signal:AbortSignal.timeout(timeout)});
 if(!r.url.startsWith('https://'))throw new Error('Conexão insegura');
 return readLimited(r,limit);
}
async function currentGame(cache,bundled,base) {
 try {
  const meta=JSON.parse(await fs.readFile(path.join(cache,'current.json'),'utf8'));
  if(!validMeta(meta)||meta.repository!==base.repository||meta.version<=base.version)throw new Error('Versão local inválida');
  const dir=path.join(cache,'version-'+meta.version);
  for(const f of meta.files) await verifiedFile(dir,f);
  return {dir,meta};
 } catch { return {dir:bundled,meta:base}; }
}
async function installUpdate(cache,current,bundled,base,meta,download,onStatus=()=>{}) {
 if(!validMeta(meta)||meta.repository!==base.repository||meta.version<=current.meta.version)throw new Error('Manifesto inválido');
 await fs.mkdir(cache,{recursive:true});
 const stage=await fs.mkdtemp(path.join(cache,'stage-'));
 const target=path.join(cache,'version-'+meta.version);
 const pointer=path.join(cache,'current.json.tmp');
 const reusable=new Map();
 for (const source of [{dir:bundled,meta:base},current]) {
  for(const f of source.meta.files) reusable.set(f.sha256,{dir:source.dir,f});
 }
 try {
  let i=0;
  for(const f of meta.files) {
   let data; const old=reusable.get(f.sha256);
   if(old)try{data=await verifiedFile(old.dir,old.f);}catch{}
   if(!data){onStatus('Baixando '+f.path+' ('+(i+1)+'/'+meta.files.length+')…');data=await download(f);}
   if(data.length!==f.size || sha(data)!==f.sha256)throw new Error('Integridade inválida: '+f.path);
   const dest=fileAt(stage,f.path);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,data);
   reusable.set(f.sha256,{dir:stage,f});i++;
  }
  // Nunca troca a versão ativa antes de todos os arquivos estarem completos.
  await fs.rm(target,{recursive:true,force:true});
  await fs.rename(stage,target);
  await fs.writeFile(pointer,JSON.stringify(meta));
  await fs.rename(pointer,path.join(cache,'current.json'));
  // Limita o uso de disco: a versão atual, a anterior e a versão do instalador.
  try{for(const name of await fs.readdir(cache))if(/^version-\d+$/.test(name)&&name!=='version-'+meta.version&&name!=='version-'+current.meta.version)await fs.rm(path.join(cache,name),{recursive:true,force:true});}catch{}
  return {dir:target,meta};
 } finally { await fs.rm(stage,{recursive:true,force:true}).catch(()=>{});await fs.rm(pointer,{force:true}).catch(()=>{}); }
}
async function checkUpdate({cache,bundled,base,fetcher=fetch,onStatus=()=>{}}) {
 if(!validMeta(base))throw new Error('Manifesto do instalador inválido');
 const current=await currentGame(cache,bundled,base);
 if(!validRepo(base.repository))return current;
 try {
  const release=JSON.parse(await get('https://api.github.com/repos/'+base.repository+'/releases/latest',2*1024*1024,7000,fetcher,'application/vnd.github+json'));
  const m=/^game-(\d+)$/.exec(release.tag_name||'');
  if(!m||release.draft||release.prerelease||Number(m[1])<=current.meta.version)return current;
  const prefix='https://github.com/'+base.repository+'/releases/download/'+release.tag_name+'/';
  const meta=JSON.parse(await get(prefix+'manifest-v2.json',MAX_MANIFEST,10000,fetcher));
  if(!validMeta(meta)||meta.repository!==base.repository||meta.version!==Number(m[1]))throw new Error('Manifesto inválido');
  return await installUpdate(cache,current,bundled,base,meta,f=>get(prefix+assetName(f.sha256),f.size,120000,fetcher),onStatus);
 } catch(err) { console.warn('Atualização indisponível:',err.message);return current; }
}
module.exports={sha,validPath,validMeta,fileAt,assetName,checkUpdate,installUpdate,currentGame};
