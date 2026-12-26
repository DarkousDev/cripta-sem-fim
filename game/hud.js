// Interface em coordenadas de tela, independente da câmera e da escala 3D.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveHUD=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 const format=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:0});
 function percentage(current,max){
  if(!Number.isFinite(current)||!Number.isFinite(max)||max<=0)return 0;
  return Math.min(100,Math.max(0,100*(current/max)));
 }
 function number(value,round=Math.ceil){return format.format(Math.max(0,round(Number.isFinite(value)?value:0)))}
 function paint(track,fill,current,max,label){
  const percent=percentage(current,max);
  fill.style.width=percent+'%';
  track.setAttribute('aria-valuenow',String(percent));
  if(label!==undefined)track.setAttribute('aria-valuetext',label);
 }
 function create(doc){
  const playerHud=doc.getElementById('player-hud'),bossHud=doc.getElementById('boss-hud');
  const hp=doc.getElementById('hp'),xp=doc.getElementById('xp'),hpText=doc.getElementById('hp-text'),xpText=doc.getElementById('xp-text');
  const hpTrack=doc.getElementById('hp-track'),xpTrack=doc.getElementById('xp-track');
  const entries=new Map();
  function bossEntry(boss){
   const row=doc.createElement('div'),name=doc.createElement('div'),track=doc.createElement('div'),fill=doc.createElement('i');
   row.className='boss-row';name.className='boss-name';name.textContent=boss.boss;
   track.className='hud-track boss-track';fill.className='boss-fill';
   track.setAttribute('role','progressbar');track.setAttribute('aria-label','Vida de '+boss.boss);
   track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');
   track.appendChild(fill);row.appendChild(name);row.appendChild(track);bossHud.appendChild(row);
   const entry={row,track,fill};entries.set(boss,entry);return entry;
  }
  function draw(player,foes=[],showBosses=true){
   playerHud.hidden=!player;
   if(player){
    const health=number(player.hp)+' / '+number(player.max),experience='XP '+number(player.xp,Math.floor)+' / '+number(player.need,Math.floor);
    hpText.textContent=health;xpText.textContent=experience;
    paint(hpTrack,hp,player.hp,player.max,health);paint(xpTrack,xp,player.xp,player.need,experience);
   }
   // Cada chefe tem a própria barra, caso o anterior ainda esteja vivo.
   const active=new Set(player&&showBosses&&player.hp>0?foes.filter(e=>e.boss&&e.hp>0):[]);
   for(const [boss,entry] of entries)if(!active.has(boss)){entry.row.remove();entries.delete(boss)}
   for(const boss of active){
    const entry=entries.get(boss)||bossEntry(boss);
    paint(entry.track,entry.fill,boss.hp,boss.max,number(boss.hp)+' / '+number(boss.max));
   }
   bossHud.hidden=active.size===0;
  }
  return {draw};
 }
 return {create,percentage};
});
