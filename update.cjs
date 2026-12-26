const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const gitSha = data => crypto.createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex');
const validGitSha = value => typeof value==='string'&&/^[a-f0-9]{40}$/.test(value);
const MAX_FILE = 128 * 1024 * 1024, MAX_TOTAL = 1024 * 1024 * 1024, MAX_MANIFEST = 2 * 1024 * 1024;
const channelOf = meta => meta?.channel === undefined ? 'stable' : meta.channel;
const validChannel = meta => ['stable','dev'].includes(channelOf(meta));
const validRepo = r => typeof r === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r);
function validPath(p) {
 return typeof p === 'string' && p.length <= 240 && p.split('/').every(s =>
  /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(s) && !s.endsWith('.') &&
  !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s));
}
function validMeta(m) {
 if (!m || m.schema !== 2 || !validChannel(m) || !Number.isSafeInteger(m.version) || m.version < 0 ||
  !(m.repository === '' || validRepo(m.repository)) || !Array.isArray(m.files) || !m.files.length || m.files.length > 5000) return false;
 const names = new Set(); let total = 0;
 for (const f of m.files) {
  if (!f || !validPath(f.path) || !/^[a-f0-9]{64}$/.test(f.sha256) ||
   (f.gitSha!==undefined&&!validGitSha(f.gitSha)) || !Number.isSafeInteger(f.size) || f.size < 0 || f.size > MAX_FILE || names.has(f.path.toLowerCase())) return false;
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
  if(!validMeta(meta)||meta.repository!==base.repository||channelOf(meta)!==channelOf(base)||meta.version<=base.version)throw new Error('Versão local inválida');
  const dir=path.join(cache,'version-'+meta.version);
  for(const f of meta.files) await verifiedFile(dir,f);
  return {dir,meta};
 } catch { return {dir:bundled,meta:base}; }
}
// Monta tudo em uma pasta temporária. Só ativa após verificar integralmente cada arquivo.
async function stageUpdate(cache,current,meta,acquire,onStatus=()=>{}) {
 await fs.mkdir(cache,{recursive:true});
 const stage=await fs.mkdtemp(path.join(cache,'stage-'));
 const target=path.join(cache,'version-'+meta.version),pointer=path.join(cache,'current.json.tmp');
 const checked=[];
 try {
  let i=0;
  for(const f of meta.files){
   const data=await acquire(f,++i,stage);
   if(data.length!==f.size||(f.sha256&&sha(data)!==f.sha256)||(f.gitSha&&gitSha(data)!==f.gitSha))throw new Error('Integridade inválida: '+f.path);
   const dest=fileAt(stage,f.path);await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,data);
   checked.push({...f,sha256:sha(data)});
  }
  const final={...meta,files:checked};
  if(!validMeta(final))throw new Error('Manifesto final inválido');
  await fs.rm(target,{recursive:true,force:true});await fs.rename(stage,target);
  await fs.writeFile(pointer,JSON.stringify(final));await fs.rename(pointer,path.join(cache,'current.json'));
  try{for(const name of await fs.readdir(cache))if(/^version-\d+$/.test(name)&&name!=='version-'+meta.version&&name!=='version-'+current.meta.version)await fs.rm(path.join(cache,name),{recursive:true,force:true});}catch{}
  return {dir:target,meta:final};
 }finally{await fs.rm(stage,{recursive:true,force:true}).catch(()=>{});await fs.rm(pointer,{force:true}).catch(()=>{});}
}
async function installUpdate(cache,current,bundled,base,meta,download,onStatus=()=>{}) {
 if(!validMeta(meta)||meta.repository!==base.repository||channelOf(meta)!==channelOf(base)||meta.version<=current.meta.version)throw new Error('Manifesto inválido');
 const reusable=new Map();
 for(const source of [{dir:bundled,meta:base},current])for(const f of source.meta.files)reusable.set(f.sha256,{dir:source.dir,f});
 return stageUpdate(cache,current,meta,async(f,i,stage)=>{
  let data;const old=reusable.get(f.sha256);if(old)try{data=await verifiedFile(old.dir,old.f)}catch{}
  if(!data){onStatus('Baixando '+f.path+' ('+i+'/'+meta.files.length+')…');data=await download(f)}
  // Reaproveita também arquivos repetidos dentro da nova versão.
  reusable.set(f.sha256,{dir:stage,f});return data;
 },onStatus);
}
// DEV segue somente commits aprovados pelo workflow da develop. Nenhuma release é criada.
const API_ACCEPT='application/vnd.github+json';
const apiJson=async(url,limit,fetcher)=>JSON.parse(await get(url,limit,10000,fetcher,API_ACCEPT));
async function findDevRun(base,fetcher){
 const api='https://api.github.com/repos/'+base.repository;
 const payload=await apiJson(api+'/actions/workflows/validate-develop.yml/runs?branch=develop&event=push&status=success&per_page=20',4*1024*1024,fetcher);
 if(!Array.isArray(payload.workflow_runs))throw new Error('Lista de builds inválida');
 const runs=payload.workflow_runs.filter(r=>r.head_branch==='develop'&&r.event==='push'&&r.status==='completed'&&r.conclusion==='success'&&validGitSha(r.head_sha)&&Number.isSafeInteger(r.run_number)&&r.run_number>0&&(!r.head_repository?.full_name||r.head_repository.full_name.toLowerCase()===base.repository.toLowerCase()));
 return runs.sort((a,b)=>b.run_number-a.run_number)[0]||null;
}
function gamePath(name){
 if(typeof name!=='string'||!name.startsWith('game/'))return null;
 const p=name.slice(5);
 if(!p||p.split('/').some(part=>!part||part==='.'||part==='..'||part.includes('\\')))throw new Error('Caminho DEV inválido: '+p);
 if(p.split('/').some(part=>part.startsWith('.')||part.toLowerCase()==='readme.md')||p.toLowerCase().startsWith('vendor/'))return null;
 return p;
}
async function installDevRun(cache,current,bundled,base,run,fetcher,onStatus){
 const api='https://api.github.com/repos/'+base.repository,commit=await apiJson(api+'/git/commits/'+run.head_sha,512*1024,fetcher);
 if(commit.sha!==run.head_sha||!validGitSha(commit.tree?.sha))throw new Error('Commit DEV inválido');
 const tree=await apiJson(api+'/git/trees/'+commit.tree.sha+'?recursive=1',8*1024*1024,fetcher);
 if(tree.sha!==commit.tree.sha||tree.truncated!==false||!Array.isArray(tree.tree))throw new Error('Árvore DEV incompleta');
 const files=base.files.filter(f=>f.path.startsWith('vendor/')).map(f=>({...f}));
 for(const item of tree.tree){
  const p=gamePath(item.path);if(!p||item.type==='tree')continue;
  if(item.type!=='blob'||!['100644','100755'].includes(item.mode)||!validPath(p)||!validGitSha(item.sha))throw new Error('Arquivo DEV inválido: '+p);
  files.push({path:p,size:item.size,gitSha:item.sha});
 }
 const meta={schema:2,channel:'dev',repository:base.repository,version:run.run_number,commit:run.head_sha,files};
 // SHA-256 será calculado durante a cópia; antes dela, os metadados e o total de bytes são validados.
 if(!validMeta({...meta,files:files.map(f=>({...f,sha256:f.sha256||'0'.repeat(64)}))}))throw new Error('Manifesto DEV inválido');
 const reused=new Map();
 for(const source of [{dir:bundled,meta:base},current])for(const f of source.meta.files)if(f.gitSha)reused.set(f.gitSha,{dir:source.dir,f});
 return stageUpdate(cache,current,meta,async(f,i,stage)=>{
  let data;
  if(f.sha256){data=await verifiedFile(bundled,f);} // bibliotecas empacotadas, não baixadas da branch.
  else{
   const old=reused.get(f.gitSha);if(old)try{data=await verifiedFile(old.dir,old.f)}catch{}
   if(!data){
    onStatus('Baixando DEV: '+f.path+' ('+i+'/'+files.length+')…');
    // URL fixada no SHA, nunca na ref mutável develop. Validação usa o ID Git do blob real.
    data=await get('https://raw.githubusercontent.com/'+base.repository+'/'+run.head_sha+'/game/'+f.path.split('/').map(encodeURIComponent).join('/'),f.size,120000,fetcher);
   }
  }
  if(f.gitSha)reused.set(f.gitSha,{dir:stage,f:{...f,sha256:sha(data)}});
  return data;
 },onStatus);
}
async function checkUpdate({cache,bundled,base,fetcher=fetch,onStatus=()=>{}}) {
 if(!validMeta(base))throw new Error('Manifesto do instalador inválido');
 const current=await currentGame(cache,bundled,base);
 if(!validRepo(base.repository))return current;
 try {
  onStatus('Verificando atualização '+(channelOf(base)==='dev'?'DEV':'estável')+'…');
  if(channelOf(base)==='dev'){
   const run=await findDevRun(base,fetcher);
   if(!run||run.run_number<=current.meta.version)return current;
   return await installDevRun(cache,current,bundled,base,run,fetcher,onStatus);
  }
  const release=await apiJson('https://api.github.com/repos/'+base.repository+'/releases/latest',2*1024*1024,fetcher);
  const m=/^game-(\d+)$/.exec(release.tag_name||'');
  if(!m||release.draft||release.prerelease||Number(m[1])<=current.meta.version)return current;
  const prefix='https://github.com/'+base.repository+'/releases/download/'+release.tag_name+'/';
  const meta=JSON.parse(await get(prefix+'manifest-v2.json',MAX_MANIFEST,10000,fetcher));
  if(!validMeta(meta)||meta.repository!==base.repository||channelOf(meta)!=='stable'||meta.version!==Number(m[1]))throw new Error('Manifesto inválido ou de outro canal');
  return await installUpdate(cache,current,bundled,base,meta,f=>get(prefix+assetName(f.sha256),f.size,120000,fetcher),onStatus);
 } catch(err) { console.warn('Atualização indisponível:',err.message);return current; }
}
module.exports={sha,gitSha,validPath,validMeta,channelOf,findDevRun,fileAt,assetName,checkUpdate,installUpdate,currentGame};
