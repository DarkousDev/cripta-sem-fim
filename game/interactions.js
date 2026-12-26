(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.CaveInteractions=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const JAR_COUNT=45,JARS_NEAR_START=8,JAR_SPACING=85;
 const JAR_REACH=48,CHEST_REACH=75;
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
 return {JAR_COUNT,JARS_NEAR_START,JAR_SPACING,JAR_REACH,CHEST_REACH,nearest,breakJar};
});
