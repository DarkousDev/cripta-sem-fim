// Advanced Locomotion V4. Coordinates in cm, Y up, +Z forward.
(function (host) {
 'use strict';
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const lerp=(a,b,t)=>a+(b-a)*t;
 const angle=x=>Math.atan2(Math.sin(x),Math.cos(x));
 const normal={walk:175,run:375,sprint:650,gravity:980,jump:420,terminal:4000,airControl:.15,radius:35,halfHeight:90};
 const arena=2200;
 const blocks=[
  {x:420,z:620,w:420,d:340,h:100},
  {x:-490,z:790,w:430,d:360,h:200},
 ];
 // MovementModelTable.Normal and NormalMovement vector curve.
 function curve(v){
  const s=Math.max(0,v),m=s<175?s/175:s<375?1+(s-175)/200:2+Math.min(1,(s-375)/275);
  const i=Math.min(2,Math.floor(m)),t=m-i;
  const r=[.5,4,5,20],k=[6.489353,0,3.792662,26.585165];
  return {
   acceleration:m<2.1?2000:750,
   brake:m<1?1500:m<2?lerp(1500,1250,m-1):lerp(1250,500,m-2),
   friction:m<1?5:m<2?lerp(5,4,m-1):lerp(4,.5,m-2),
   rotation:lerp(r[i],r[i+1],t*t*(3-2*t))+t*(1-t)*((1-t)*k[i]-t*k[i+1])
  }
 }
 function start(){
  return {x:0,y:0,z:0,vx:0,vz:0,vy:0,face:0,speed:0,air:false,walk:false,crouch:false,
   shoulder:1,strafe:true,time:0,land:0,action:null,airTime:0,stanceTime:0,lastAlt:-10,side:false};
 }
 function near(b,x,z,r=0){
  const dx=Math.max(0,Math.abs(x-b.x)-b.w/2),dz=Math.max(0,Math.abs(z-b.z)-b.d/2);
  return dx*dx+dz*dz<=r*r;
 }
 function floor(x,z){
  return blocks.reduce((h,b)=>near(b,x,z,12)?Math.max(h,b.h):h,0);
 }
 function slide(p,dx,dz){
  const limit=arena-normal.radius;
  p.x=clamp(p.x+dx,-limit,limit);p.z=clamp(p.z+dz,-limit,limit);
  for(const b of blocks){
   if(p.y>=b.h-.001)continue;
   const x=p.x-clamp(p.x,b.x-b.w/2,b.x+b.w/2),z=p.z-clamp(p.z,b.z-b.d/2,b.z+b.d/2);
   const d=Math.hypot(x,z);
   if(d>0&&d<normal.radius){p.x+=x*(normal.radius/d-1);p.z+=z*(normal.radius/d-1)}
  }
 }
 function edge(p,yaw){
  for(const b of blocks){
   if(b.h-p.y<50||b.h-p.y>250)continue;
   for(const [nx,nz] of [[0,1],[0,-1],[1,0],[-1,0]]){
    if(nx*Math.sin(yaw)+nz*Math.cos(yaw)<.65)continue;
    const gap=(b.x-p.x)*nx+(b.z-p.z)*nz-(nx?b.w:b.d)/2;
    if(gap<0||gap>80||Math.abs((b.x-p.x)*nz-(b.z-p.z)*nx)>(nx?b.d:b.w)/2-36)continue;
    return {gap,nx,nz,h:b.h}
   }
  }
 }
 function begin(p,name,bank,yaw,target){
  const motion=bank[name];
  if(!motion)return false;
  p.face=yaw;p.land=p.stanceTime=0;p.crouch=false;
  p.vx=p.vz=p.vy=p.speed=0;
  p.action={name,motion,t:0,x:p.x,y:p.y,z:p.z,target,rate:name==='N_Mantle_2m'?1.2:1,last:0};
  return true;
 }
 function rootStep(p,dt){
  const a=p.action,{points,seconds}=a.motion;
  a.t=Math.min(1,a.t+dt*a.rate/seconds);
  const u=a.t*(points.length-1),i=Math.min(points.length-2,Math.floor(u));
  const sample=k=>lerp(points[i][k],points[i+1][k],u-i),d=sample(1);
  if(a.target){
   const {gap,nx,nz,h}=a.target;
   // Align the hand contact with the lip before transferring weight.
   const travel=d+(gap-40)*Math.min(1,a.t*5);
   p.x=a.x+nx*travel;p.z=a.z+nz*travel;p.y=a.y+sample(2)*(h-a.y)/points.at(-1)[2];
   if(a.t===1)p.y=h;
  }else{
   slide(p,(d-a.last)*Math.sin(p.face),(d-a.last)*Math.cos(p.face));
   if(floor(p.x,p.z)<p.y){p.air=true;p.airTime=0;p.action=null;return}
  }
  a.last=d;
  if(a.t>=1)p.action=null;
 }
 function step(p,input,dt,bank={}){
  p.time+=dt;p.land=Math.max(0,p.land-dt);p.stanceTime=Math.max(0,p.stanceTime-dt);
  const {yaw=0,forward=0,right=0}=input;
  if(input.shoulder)p.shoulder*=-1;
  if(input.mode)p.strafe=!p.strafe;
  if(input.walk)p.walk=!p.walk;
  if(p.action)return rootStep(p,dt);
  const mag=Math.hypot(forward,right),dir=mag?yaw-Math.atan2(right,forward):p.face;
  const ux=mag?Math.sin(dir):0,uz=mag?Math.cos(dir):0;
  if(input.stance&&!p.air){
   if(p.time-p.lastAlt<.3&&begin(p,'N_LandRoll_F',bank,dir)){p.lastAlt=-10;return}
   p.crouch=!p.crouch;p.stanceTime=.45;p.lastAlt=p.time;
  }
  if(input.jump&&!p.air){
   const target=edge(p,dir);
   if(target){
    const name=target.h-p.y>125?'N_Mantle_2m':(p.side?'N_Mantle_1m_RH':'N_Mantle_1m_LH');
    if(begin(p,name,bank,Math.atan2(target.nx,target.nz),target)){p.side=!p.side;return}
   }
   if(p.crouch){p.crouch=false;p.stanceTime=.45}
   else{p.vy=normal.jump;p.air=true;p.airTime=0;p.land=0;p.fastTakeoff=p.speed>200}
  }
  const sprint=!!input.sprint&&!p.crouch&&mag>0&&(!p.strafe||forward/mag>.65);
  const cap=p.crouch?(p.walk?150:200):sprint?normal.sprint:p.walk?normal.walk:normal.run;
  const speed=Math.hypot(p.vx,p.vz),c=curve(speed);
  if(!p.air&&(!mag||speed>cap+.00001)){
   const v=Math.max(mag?cap:0,speed-c.brake*dt);
   p.vx*=v/(speed||1);p.vz*=v/(speed||1);
  }else if(mag){
   if(!p.air){
    const friction=Math.min(1,dt*c.friction);
    p.vx=lerp(p.vx,speed*ux,friction);p.vz=lerp(p.vz,speed*uz,friction);
   }
   const dv=c.acceleration*dt*(p.air?normal.airControl:1);
   p.vx+=dv*ux;p.vz+=dv*uz;
   const scale=Math.min(1,Math.max(cap,speed)/(Math.hypot(p.vx,p.vz)||1));
   p.vx*=scale;p.vz*=scale;
  }
  const x=p.x,z=p.z;slide(p,p.vx*dt,p.vz*dt);
  p.vx=(p.x-x)/dt;p.vz=(p.z-z)/dt;p.speed=Math.hypot(p.vx,p.vz);
  const ground=floor(p.x,p.z);
  if(p.y>ground&&!p.air){p.air=true;p.airTime=0;p.fastTakeoff=false}
  if(p.air){
   p.airTime+=dt;
   const old=p.vy;p.vy=Math.max(-normal.terminal,p.vy-normal.gravity*dt);p.y+=(old+p.vy)*dt/2;
   if(p.y<=ground&&p.vy<=0){
    p.heavy=p.vy<-600;p.land=p.heavy ? .57 : .34;p.vy=0;p.air=false;p.y=ground;
   }
  }else p.y=ground;
  p.sprinting=sprint&&p.speed>385;
  if(p.speed>2){
   const heading=Math.atan2(p.vx,p.vz);
   let desired=heading;
   if(p.strafe&&!p.sprinting){
    const turn=angle(heading-yaw);
    const base=Math.round(turn/(Math.PI/2))*Math.PI/2;
    desired=heading-base;
   }
   p.face+=angle(desired-p.face)*Math.min(1,dt*(p.air?5:c.rotation));
  }
 }
 function pose(p){
  if(p.action)return p.action.name;
  if(p.air){
   if(p.vy>80&&p.airTime<.24)return p.fastTakeoff?'N_JumpRun_LF':'N_JumpWalk_RF';
   if(p.vy>=-100)return 'N_JumpLoop';
   return p.vy<-550?'N_FallLoop_Fast':'N_FallLoop';
  }
  if(p.land>0&&(p.speed<40||p.land>(p.heavy ? .36 : .22)))return p.heavy?'N_Land_Heavy':'N_Land_Light';
  if(p.speed<8){
   if(p.stanceTime>0)return p.crouch?'N_to_CLF':'CLF_to_N';
   return p.crouch?'CLF_Pose':'N_Pose';
  }
  if(p.sprinting)return 'N_Sprint_F';
  const diff=angle(Math.atan2(p.vx,p.vz)-p.face);
  const side=Math.abs(diff)<Math.PI/4?'F':Math.abs(diff)>Math.PI*.75?'B':diff>0?'L':'R';
  if(p.crouch)return 'CLF_Walk_'+side;
  return (p.speed<190?'N_Walk_':'N_Run_')+side+(side==='L'||side==='R'?'F':'');
 }
 const api={normal,blocks,arena,curve,start,step,pose,angle,clamp,floor,edge};
 if(typeof module==='object')module.exports=api;else host.ALS=api;
})(globalThis);
