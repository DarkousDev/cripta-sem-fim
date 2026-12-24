const fs = require('node:fs');
const path = require('node:path');
const {sha,gitSha,validMeta,assetName}=require('../update.cjs');
const root = path.resolve(__dirname, '..'), game=path.join(root,'game'), out=path.join(game,'vendor');
fs.mkdirSync(out, {recursive:true});
for (const [src,dest] of [['build/three.min.js','three.min.js'],['examples/js/loaders/GLTFLoader.js','GLTFLoader.js'],['LICENSE','THREE-LICENSE.txt']])
 fs.copyFileSync(path.join(root,'node_modules','three',src),path.join(out,dest));
const releaseDir=path.join(root,'release-assets');
fs.rmSync(releaseDir,{recursive:true,force:true});fs.mkdirSync(releaseDir);
const files=[];
function walk(dir,prefix=''){
 for(const item of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
  const name=prefix+item.name;if(item.name.startsWith('.')||item.name.toLowerCase()==='readme.md')continue;
  const local=path.join(dir,item.name);
  if(item.isDirectory()){walk(local,name+'/');continue;}
  if(!item.isFile())throw new Error('Arquivo não suportado: '+name);
  const bytes=fs.readFileSync(local),hash=sha(bytes);
  files.push({path:name,sha256:hash,gitSha:gitSha(bytes),size:bytes.length});fs.writeFileSync(path.join(releaseDir,assetName(hash)),bytes);
 }
}
walk(game);
const preview=process.env.CRIPTA_PREVIEW==='1';
const channel=process.env.CRIPTA_CHANNEL||'stable';
const meta={schema:2,channel,repository:preview?'':process.env.GITHUB_REPOSITORY||'',version:preview?0:Number(process.env.GITHUB_RUN_NUMBER||0),...(channel==='dev'&&!preview&&process.env.GITHUB_SHA?{commit:process.env.GITHUB_SHA}:{}),files};
if(!validMeta(meta))throw new Error('Manifesto inválido');
const json=JSON.stringify(meta,null,2)+'\n';
fs.writeFileSync(path.join(root,'release.json'),json);
fs.writeFileSync(path.join(releaseDir,'manifest-v2.json'),json);
