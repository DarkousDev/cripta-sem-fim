// Minimap is a read-only view of game state. The static terrain is cached;
// props and the player's actual world-facing direction are drawn on top.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveMinimap=api;
})(typeof window==='object'?window:globalThis,()=>{
 'use strict';
 const SIZE=240,PAD=9,DENSITY=2,GOLD='#f4c94e',BLUE='#43a9ff',WHITE='#fff';
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function project(v,half){return PAD+clamp((v+half)/(half*2),0,1)*(SIZE-2*PAD);}
 function heightColor(h,max){
  const v=Math.round(90*clamp(h/Math.max(1,max),0,1));
  return 'rgb('+v+','+v+','+v+')';
 }
 function arrowPoints(x,y,face){
  const dx=Math.sin(face),dy=Math.cos(face),rx=dy,ry=-dx;
  return [[x+dx*7.6,y+dy*7.6],[x-dx*4.9+rx*5.2,y-dy*4.9+ry*5.2],
   [x-dx*1.6,y-dy*1.6],[x-dx*4.9-rx*5.2,y-dy*4.9-ry*5.2]];
 }
 function create(canvas,half,level,makeCanvas=()=>document.createElement('canvas')){
  const base=makeCanvas();
  canvas.width=canvas.height=base.width=base.height=SIZE*DENSITY;
  const ctx=canvas.getContext('2d'),bg=base.getContext('2d'),mp=v=>project(v,half);
  ctx.scale(DENSITY,DENSITY);bg.scale(DENSITY,DENSITY);
  let previous=null;
  function line(c,x0,y0,x1,y1){
   c.beginPath();c.moveTo(x0,y0);c.lineTo(x1,y1);c.stroke();
  }
  function paintTerrain(terrain){
   const max=Math.max(1,...terrain.sectors.map(s=>s.height));
   bg.fillStyle='#000';bg.fillRect(0,0,SIZE,SIZE);
   // No artificial grid: only separate floors of different elevations.
   for(const a of terrain.sectors){
    bg.fillStyle=heightColor(a.height,max);
    bg.fillRect(mp(a.x0),mp(a.z0),mp(a.x1)-mp(a.x0),mp(a.z1)-mp(a.z0));
   }
   bg.strokeStyle='#818181';bg.lineWidth=.75;
   for(let i=0;i<terrain.sectors.length;i++)for(let j=i+1;j<terrain.sectors.length;j++){
    const a=terrain.sectors[i],b=terrain.sectors[j];if(a.height===b.height)continue;
    if(a.x1===b.x0||b.x1===a.x0){
     const z0=Math.max(a.z0,b.z0),z1=Math.min(a.z1,b.z1),x=a.x1===b.x0?a.x1:b.x1;
     if(z1>z0)line(bg,mp(x),mp(z0),mp(x),mp(z1));
    }
    if(a.z1===b.z0||b.z1===a.z0){
     const x0=Math.max(a.x0,b.x0),x1=Math.min(a.x1,b.x1),z=a.z1===b.z0?a.z1:b.z1;
     if(x1>x0)line(bg,mp(x0),mp(z),mp(x1),mp(z));
    }
   }
   // Ramp tones follow real elevation from foot to crest, irrespective
   // of the procedural rotation or direction. Thin contours mark 1 m.
   for(const r of terrain.ramps){
    const x=mp(r.x0),y=mp(r.z0),w=mp(r.x1)-x,h=mp(r.z1)-y;
    const foot=mp(r.foot),edge=mp(r.edge),alongX=r.axis==='x';
    const color=bg.createLinearGradient(alongX?foot:x,alongX?y:foot,alongX?edge:x,alongX?y:edge);
    color.addColorStop(0,heightColor(r.low,max));color.addColorStop(1,heightColor(r.high,max));
    bg.fillStyle=color;bg.fillRect(x,y,w,h);
    bg.strokeStyle='#777';bg.lineWidth=.7;
    if(alongX){line(bg,x,y,x+w,y);line(bg,x,y+h,x+w,y+h);}
    else{line(bg,x,y,x,y+h);line(bg,x+w,y,x+w,y+h);}
    bg.strokeStyle='rgba(255,255,255,.24)';bg.lineWidth=.6;
    for(let elevation=r.low+level;elevation<r.high;elevation+=level){
     const p=foot+(edge-foot)*(elevation-r.low)/(r.high-r.low);
     if(alongX)line(bg,p,y,p,y+h);else line(bg,x,p,x+w,p);
    }
   }
  }
  function draw(terrain,player,face,chests,jars){
   if(terrain!==previous){paintTerrain(terrain);previous=terrain;}
   ctx.drawImage(base,0,0,SIZE,SIZE);
   // Distinct sizes and silhouettes keep the markers readable even
   // when zoomed out; collected/broken objects disappear immediately.
   ctx.fillStyle=BLUE;ctx.strokeStyle='#07131e';ctx.lineWidth=.65;
   ctx.beginPath();
   for(const j of jars)if(!j.broken){
    const x=mp(j.x),y=mp(j.y);ctx.moveTo(x+1.9,y);ctx.arc(x,y,1.9,0,Math.PI*2);
   }
   ctx.fill();ctx.stroke();
   ctx.fillStyle=GOLD;ctx.strokeStyle='#1c1300';ctx.lineWidth=.8;
   for(const c of chests)if(!c.opened){
    const x=mp(c.x)-2.5,y=mp(c.y)-2;ctx.fillRect(x,y,5,4);ctx.strokeRect(x,y,5,4);
   }
   const points=arrowPoints(mp(player.x),mp(player.y),face);
   ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();
   ctx.lineJoin='round';ctx.strokeStyle='#000';ctx.lineWidth=2.4;ctx.stroke();
   ctx.fillStyle=WHITE;ctx.fill();
  }
  return {draw};
 }
 return {create,project,arrowPoints,heightColor,SIZE,PAD,GOLD,BLUE};
});
