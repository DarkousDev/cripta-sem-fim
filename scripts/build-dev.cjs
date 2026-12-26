const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {build:stableBuild}=require('../package.json');
const root=path.resolve(__dirname,'..');
function devConfig(){
 return {...stableBuild,
  appId:'br.criptasemfim.desktop.dev',
  productName:'Cripta sem Fim DEV',
  artifactName:'Cripta-sem-Fim-DEV-Setup-${version}.${ext}',
  directories:{output:'dist-dev'},
  nsis:{...stableBuild.nsis,shortcutName:'Cripta sem Fim DEV'}
 };
}
async function main(){
 execFileSync(process.execPath,[path.join(__dirname,'prepare.cjs')],{cwd:root,env:{...process.env,CRIPTA_CHANNEL:'dev'},stdio:'inherit'});
 const {build,Platform,Arch}=require('electron-builder');
 await build({projectDir:root,targets:Platform.WINDOWS.createTarget('nsis',Arch.x64),config:devConfig(),publish:'never'});
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={devConfig};
