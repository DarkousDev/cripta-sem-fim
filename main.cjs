const {app,BrowserWindow,Menu,shell}=require('electron');
const path=require('node:path');
const fs=require('node:fs');
const {checkUpdate}=require('./update.cjs');
const gotLock=app.requestSingleInstanceLock();
if(!gotLock)app.quit();
let win;
app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
app.whenReady().then(async()=>{
 if(!gotLock)return;
 Menu.setApplicationMenu(null);
 const root=app.getAppPath();
 const base=JSON.parse(fs.readFileSync(path.join(root,'release.json'),'utf8'));
 const bundled=path.join(root,'game','index.html');
 win=new BrowserWindow({width:1280,height:800,minWidth:640,minHeight:480,backgroundColor:'#10171c',title:'Cripta sem Fim',webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true}});
 win.webContents.setWindowOpenHandler(({url})=>{
  try{const u=new URL(url);if(u.protocol==='https:'&&['sketchfab.com','creativecommons.org','threejs.org'].includes(u.hostname))void shell.openExternal(url);}catch{}
  return {action:'deny'};
 });
 win.webContents.on('will-navigate',e=>e.preventDefault());
 win.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
 await win.loadFile(path.join(root,'loading.html'));
 const result=await checkUpdate({cache:path.join(app.getPath('userData'),'game-updates'),bundled,base,onStatus:status=>{if(!win.isDestroyed())win.setTitle('Cripta sem Fim — '+status);}});
 if(!win.isDestroyed()){await win.loadFile(result.file);win.setTitle('Cripta sem Fim — versão '+result.meta.version);}
}).catch(err=>{console.error(err);app.quit();});
app.on('window-all-closed',()=>app.quit());
