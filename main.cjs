const {app,BrowserWindow,Menu,shell,protocol,nativeImage}=require('electron');
const path=require('node:path');
const fs=require('node:fs');
const {checkUpdate,validPath,fileAt,channelOf}=require('./update.cjs');
const root=app.getAppPath();
const base=JSON.parse(fs.readFileSync(path.join(root,'release.json'),'utf8'));
const dev=channelOf(base)==='dev';
const title=dev?'Cripta sem Fim DEV':'Cripta sem Fim';
const iconPath='assets/branding/icon.png';
const bundledIcon=path.join(root,'game',iconPath);
if(process.platform==='win32')app.setAppUserModelId(dev?'br.criptasemfim.desktop.dev':'br.criptasemfim.desktop');
// Perfis separados antes do bloqueio de instância: DEV não toca no cache nem nas preferências estáveis.
if(dev){
 const data=path.join(app.getPath('appData'),'Cripta sem Fim DEV');
 fs.mkdirSync(data,{recursive:true});app.setName(title);app.setPath('userData',data);app.setPath('sessionData',data);
}
protocol.registerSchemesAsPrivileged([{scheme:'cripta',privileges:{standard:true,secure:true,supportFetchAPI:true,codeCache:true}}]);
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ktx2':'image/ktx2','.txt':'text/plain','.woff2':'font/woff2','.ogg':'audio/ogg','.mp3':'audio/mpeg','.wav':'audio/wav'};
function serveGame(result) {
 const allowed=new Set(result.meta.files.map(f=>f.path));
 protocol.handle('cripta',async req=>{
  try{
   const u=new URL(req.url),name=decodeURIComponent(u.pathname.slice(1));
   if(u.hostname!=='game'||u.port||u.username||u.password||!['GET','HEAD'].includes(req.method)||!validPath(name)||!allowed.has(name))return new Response(null,{status:404});
   const data=req.method==='HEAD'?null:await fs.promises.readFile(fileAt(result.dir,name));
   return new Response(data,{headers:{'Content-Type':types[path.extname(name).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }catch{return new Response(null,{status:404});}
 });
}
const gotLock=app.requestSingleInstanceLock();
if(!gotLock)app.quit();
let win;
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
app.whenReady().then(async()=>{
 if(!gotLock)return;
 Menu.setApplicationMenu(null);
 win=new BrowserWindow({width:1280,height:800,minWidth:640,minHeight:480,backgroundColor:'#10171c',title,icon:bundledIcon,webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
 win.webContents.setWindowOpenHandler(({url})=>{
  try{const u=new URL(url);if(u.protocol==='https:'&&['sketchfab.com','creativecommons.org','threejs.org'].includes(u.hostname))void shell.openExternal(url);}catch{}
  return {action:'deny'};
 });
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 await win.loadFile(path.join(root,'loading.html'));
 if(!win.isDestroyed())await win.webContents.executeJavaScript('document.querySelector("h1").textContent='+JSON.stringify(title));
 const result=await checkUpdate({cache:path.join(app.getPath('userData'),dev?'dev-game-updates-v2':'game-updates-v2'),bundled:path.join(root,'game'),base,onStatus:status=>{if(!win.isDestroyed()){win.setTitle(title+' — '+status);void win.webContents.executeJavaScript('document.querySelector("p").textContent='+JSON.stringify(status)).catch(()=>{});}}});
 serveGame(result);
 if(!win.isDestroyed()){
  // O ícone da janela também pode acompanhar futuras atualizações de conteúdo.
  // O ícone embutido do executável e dos atalhos ainda é definido na compilação.
  if(process.platform!=='darwin'&&result.meta.files.some(f=>f.path===iconPath)){
   try{const icon=nativeImage.createFromPath(fileAt(result.dir,iconPath));if(!icon.isEmpty())win.setIcon(icon)}
   catch(err){console.warn('Usando o ícone incluído no instalador:',err.message)}
  }
  await win.loadURL('cripta://game/index.html');win.setTitle(title+' — versão '+result.meta.version);
 }
}).catch(err=>{console.error(err);app.quit();});
app.on('window-all-closed',()=>app.quit());
