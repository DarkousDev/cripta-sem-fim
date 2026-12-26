(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CaveInteractions=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const JAR_COUNT=45,JARS_NEAR_START=8,JAR_SPACING=85;
 const JAR_REACH=48,CHEST_REACH=75,FREE_MAP_CHESTS=6,MASTER_KEY_MAX=9;
 // Só compras com ouro entram nessa progressão: 30, 50, 75, 105...
 function chestPrice(paidCount){
  return 30+20*paidCount+5*paidCount*(paidCount-1)/2;
 }
 function masterKeyChance(level){
  return level>0?Math.min(1,.10*Math.pow(1.3,level-1)):0;
 }
 function masterKeyLabel(level){
  return (masterKeyChance(level)*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%';
 }
 function payChest(player,chest,random=Math.random){
  if(chest.opened)return {ok:false,reason:'opened'};
  let masterKey=false;
  const chance=masterKeyChance(player.it.masterKey||0);
  // Sorteio permanente por baú: não dá para apertar E repetidamente até sair grátis.
  // Se a chave subir de nível, a chance maior vale também para os baús ainda fechados.
  if(!chest.free&&chance>0){
   if(chest.keyRoll===undefined)chest.keyRoll=random();
   masterKey=chest.keyRoll<chance;
  }
  const free=chest.free||masterKey;
  if(!free&&player.gold<player.chestCost)return {ok:false,reason:'gold'};
  const paid=free?0:player.chestCost;
  if(!free){
   player.gold-=paid;
   player.paidChests=(player.paidChests||0)+1;
   player.chestCost=chestPrice(player.paidChests);
  }
  chest.opened=true;
  return {ok:true,free:!!free,masterKey,paid};
 }
 function dropsChest(enemy,random=Math.random){
  return !!enemy.boss||!!enemy.elite&&random()<.20;
 }
 function scatterFreeChests(chests,random=Math.random){
  const remaining=chests.slice();
  for(let i=0;i<FREE_MAP_CHESTS&&remaining.length;i++){
   const [chest]=remaining.splice(Math.floor(random()*remaining.length),1);
   chest.free=true;
  }
 }
 function nearest(terrain,player,chests,jars){
  if(!player||player.hp<=0||player.mantle)return null;
  let best=null;
  function consider(object,kind,reach){
   const distance=Math.hypot(object.x-player.x,object.y-player.y,terrain.at(object.x,object.y)-player.airY);
   if(distance>=reach||(best&&distance>=best.distance))return;
   if(!terrain.clearPath(player.x,player.y,object.x,object.y))return;
   best={object,kind,distance};
  }
  for(const chest of chests)if(!chest.opened)consider(chest,'chest',CHEST_REACH);
  for(const jar of jars)if(!jar.broken)consider(jar,'jar',JAR_REACH);
  return best;
 }
 function breakJar(player,jar,random=Math.random){
  if(jar.broken)return null;
  const kind=random()<.5?'gold':'xp',amount=20+Math.floor(random()*31);
  jar.broken=true;player[kind]+=amount;
  return {kind,amount};
 }
 return {JAR_COUNT,JARS_NEAR_START,JAR_SPACING,JAR_REACH,CHEST_REACH,FREE_MAP_CHESTS,MASTER_KEY_MAX,chestPrice,masterKeyChance,masterKeyLabel,payChest,dropsChest,scatterFreeChests,nearest,breakJar};
});
