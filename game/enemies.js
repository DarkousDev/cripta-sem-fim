// Regras dos inimigos: o relógio da partida é a única fonte de progressão.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveEnemies=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 const ZOMBIE_START=180,ZOMBIE_CHANCE=.30,HORDE_ZOMBIE_CHANCE=.40,ZOMBIE_RADIUS=15;
 function kindAt(seconds,horde=false,random=Math.random){
  return seconds>=ZOMBIE_START&&random()<(horde?HORDE_ZOMBIE_CHANCE:ZOMBIE_CHANCE)?'zombie':'skeleton';
 }
 function hordeKinds(seconds,count=30){
  // Garante a participação do novo inimigo na chegada de toda horda.
  const zombies=seconds>=ZOMBIE_START?Math.floor(count*HORDE_ZOMBIE_CHANCE):0;
  return Array.from({length:count},(_,i)=>i<zombies?'zombie':'skeleton');
 }
 function create(seconds,{boss,kind,horde=false}={},random=Math.random){
  kind=boss?'boss':kind==='zombie'&&seconds>=ZOMBIE_START?'zombie':kind==='skeleton'?'skeleton':kindAt(seconds,horde,random);
  const zombie=kind==='zombie',fast=!boss&&!zombie&&seconds>30&&random()<.2,m=1+seconds/90;
  let hp=boss?(boss==='BOCARRINHA'?2000:6000):(zombie?44:fast?12:22)*m;
  let r=boss?32:zombie?ZOMBIE_RADIUS:fast?9:13;
  const v=boss?55:zombie?44+Math.min(22,seconds/12):fast?110:58+Math.min(30,seconds/8);
  const elite=!boss&&seconds>60&&random()<.08;
  if(elite){hp*=2;r*=1.25}
  return {kind,boss,elite:elite?1:0,hp,max:hp,r,v,hit:0,c:boss?'#b84a62':zombie?'#73946c':fast?'#e9b44c':'#8fa86b',gait:0,gaitPhase:0};
 }
 function damage(enemy){
  const base=enemy.boss?25:enemy.kind==='zombie'?15:9;
  return !enemy.boss&&enemy.elite?base*1.3:base;
 }
 function zombieScale(enemy){return enemy.r/ZOMBIE_RADIUS}
 function height(enemy){return enemy.kind==='zombie'?53*zombieScale(enemy):49*(enemy.boss?2.8:enemy.r/13*(enemy.elite?1.05:1))}
 function rewards(enemy,random=Math.random){
  if(enemy.boss)return {xp:25,gold:18+Math.floor(random()*12)};
  if(enemy.elite)return {xp:3,gold:8+Math.floor(random()*8)};
  return enemy.kind==='zombie'?{xp:2,gold:2+Math.floor(random()*3)}:{xp:1,gold:1+Math.floor(random()*3)};
 }
 function advanceGait(enemy,distance,dt){
  if(!(dt>0))return;
  enemy.gaitPhase=(enemy.gaitPhase||0)+distance*.12;
  const target=Math.min(1,Math.max(0,distance/Math.max(.001,enemy.v*dt)));
  enemy.gait=(enemy.gait||0)+(target-(enemy.gait||0))*(1-Math.exp(-dt*13));
 }
 return {ZOMBIE_START,ZOMBIE_CHANCE,HORDE_ZOMBIE_CHANCE,ZOMBIE_RADIUS,kindAt,hordeKinds,create,damage,height,zombieScale,rewards,advanceGait};
});
