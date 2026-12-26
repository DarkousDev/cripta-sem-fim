// Modelo low-poly próprio da cripta, articulado e renderizado em dez lotes
// instanciados. As hordas não criam dezenas de objetos/materiais por zumbi.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveZombie=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 const skin='#79926a',skinLight='#a2aa7c',skinDark='#50654a',shirt='#465968',shirtLight='#657281',pants='#584b41',pantsDark='#3a3836',boot='#2b2a2b',socket='#2a3028',eye='#eee7ad';
 const HIP=21,THIGH=9.5,FOOT=-11.35;
 function geometry(THREE,parts){
  const pos=[],normal=[],color=[];
  for(const [source,c,x,y,z,rx=0,rz=0] of parts){
   const g=source.index?source.toNonIndexed():source.clone();
   g.rotateX(rx);g.rotateZ(rz);g.translate(x,y,z);g.computeVertexNormals();
   const a=g.attributes.position,n=g.attributes.normal,k=new THREE.Color(c);
   for(let i=0;i<a.count;i++){pos.push(a.getX(i),a.getY(i),a.getZ(i));normal.push(n.getX(i),n.getY(i),n.getZ(i));color.push(k.r,k.g,k.b)}
   g.dispose();source.dispose();
  }
  const out=new THREE.BufferGeometry();
  for(const [key,values] of [['position',pos],['normal',normal],['color',color]])out.setAttribute(key,new THREE.Float32BufferAttribute(values,3));
  out.computeBoundingSphere();return out;
 }
 function model(THREE){
  const b=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const s=(x,y,z,a=8,rows=5)=>new THREE.SphereGeometry(1,a,rows).scale(x,y,z);
  const c=(top,bottom,h,depth=1,facets=7)=>new THREE.CylinderGeometry(top,bottom,h,facets).scale(1,1,depth);
  const torso=[
   [c(5.5,5.8,5,.69),pants,0,.3,0],[c(7.4,5.5,13,.64),shirt,0,9,0],
   [s(8,4.1,4.5),shirt,0,13,0],[c(2.6,3.1,4,.9),skinDark,0,17.9,0],
   [b(9,1.3,6.9),pantsDark,0,2.6,0],[b(2.3,1.6,.8),'#8b8069',0,2.6,3.8],
   [b(4.2,3.8,1.0),skin,-3.2,5.8,3.85,0,-.19],[b(3.6,1,.9),shirtLight,3.3,10.8,4.1,0,.3],
   [b(2.4,3.3,1.0),skinDark,5.0,3.8,2.8,0,-.22]
  ];
  const head=[
   [s(5.8,6.4,5.1,9,6),skin,0,5,0],[s(4.65,3.4,4.55,7,4),skinLight,0,2.2,.8],
   [s(1.25,2.05,1.5,5,4),skin,-5.1,4.9,0],[s(1.2,1.9,1.5,5,4),skinDark,5.1,4.8,0],
   [b(2.75,2.2,.7),socket,-2.5,5.8,4.38,0,-.12],[b(2.65,2.15,.7),socket,2.48,5.7,4.38,0,.12],
   [s(.85,.94,.49,6,4),eye,-2.45,5.8,4.83],[s(.85,.94,.49,6,4),eye,2.44,5.65,4.83],
   [s(.9,1.25,1.5,5,4),skinLight,0,4.0,4.66],[b(4.8,1.6,.85),socket,.1,1.92,4.65,0,.10],
   [b(.95,.65,.75),'#bdba9e',-1.1,2.3,5.0],[b(.98,.65,.75),'#bdba9e',.2,2.38,5.0],
   [s(5.45,2.45,4.75,8,4),skinDark,-.45,9.1,-.85],[b(2.5,1.2,.6),skinDark,2.9,7.6,4.35,0,.36]
  ];
  const upperArm=side=>[
   [s(3.25,3.3,3.25),shirt,0,0,0],[c(3.15,2.2,6.7,.94),shirt,0,-3.3,0],
   [c(2.35,2.05,3.5,.9),skin,0,-7.1,0],[b(1.8,2.8,1.3),side<0?shirtLight:skinDark,side*1.35,-5.6,1.4,0,side*.2]
  ];
  const lowerArm=side=>[
   [s(2.2,2.15,2.05),skinDark,0,0,0],[c(2.45,1.65,7.3,.88),skin,0,-4,0],
   [s(2.0,2.55,1.7),skinLight,0,-9,0],
   ...[-1,0,1].map((i)=>[b(.92,2.05,1.2),skinLight,i*1.02,-10.5,.2,0,i*.12]),
   [b(1.1,2,1.1),skin,side*1.75,-8.6,.4,0,-side*.42]
  ];
  const upperLeg=side=>[
   [c(3.4,2.65,9.3,.9),pants,0,-4.2,0],[s(2.75,2.8,2.55),pantsDark,0,-8.7,0],
   [b(2,3.5,.85),side<0?pantsDark:skinDark,side*.65,-5.1,2.65,0,side*.12]
  ];
  const lowerLeg=side=>[
   [s(2.45,2.35,2.2),side<0?pants:skinDark,0,0,0],
   [c(2.55,1.78,7,.88),side<0?pants:skin,0,-4.1,0],
   [b(4.2,2.5,6.2),boot,0,-10.1,1.05],[b(4.0,.8,6.45),pantsDark,0,-10.95,1.18],
   [b(3.35,1.15,1.15),'#68615a',0,-9.55,2.65]
  ];
  return {torso,head,upperArm,lowerArm,upperLeg,lowerLeg};
 }
 function create(THREE,scene,capacity=330){
  const parts=model(THREE),material=new THREE.MeshLambertMaterial({vertexColors:true});
  const root=new THREE.Object3D(),spine=new THREE.Object3D(),head=new THREE.Object3D(),batches=[],arms=[],legs=[];
  function node(parent,x,y,z,part){
   const o=new THREE.Object3D();o.position.set(x,y,z);parent.add(o);
   const mesh=new THREE.InstancedMesh(geometry(THREE,part),material,capacity);
   mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
   // Aloca as cores antes do primeiro render para a variante elite e o flash de dano.
   mesh.setColorAt(0,new THREE.Color(0xffffff));mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);mesh.count=0;scene.add(mesh);batches.push({node:o,mesh});return o;
  }
  spine.position.y=HIP;root.add(spine);
  node(spine,0,0,0,parts.torso);
  head.position.set(0,18.8,.2);spine.add(head);node(head,0,0,0,parts.head);
  for(const side of [-1,1]){
   const upper=node(spine,side*7.85,13.6,0,parts.upperArm(side)),lower=node(upper,0,-8.9,0,parts.lowerArm(side));arms.push({side,upper,lower});
   const thigh=node(root,side*3.65,HIP,0,parts.upperLeg(side)),shin=node(thigh,0,-THIGH,0,parts.lowerLeg(side));legs.push({side,thigh,shin});
  }
  const foot=new THREE.Vector3(),color=new THREE.Color();let count=0;
  function begin(){count=0}
  function draw(enemy,ground,yaw,time){
   if(count>=capacity)return;
   const scale=enemy.r/15,gait=enemy.gait||0,phase=(enemy.gaitPhase||0)+enemy.x*.001+enemy.y*.001;
   const breathe=Math.sin(time*2.1+enemy.x*.02)*.035;
   root.position.set(enemy.x,ground,enemy.y);root.rotation.set(0,yaw+Math.sin(phase)*.035*gait,0);root.scale.setScalar(scale);
   spine.rotation.set(.26+Math.sin(phase*2)*.055*gait+breathe,0,.055+Math.sin(phase)*.075*gait);
   head.rotation.set(-.16+Math.sin(phase+.5)*.09*gait,Math.sin(phase*.5)*.055*gait,-.11);
   for(const {side,upper,lower} of arms){
    const swing=Math.sin(phase+(side>0?Math.PI:0));
    upper.rotation.set((side<0?-1.32:-.83)+swing*.16*gait+breathe,0,side*.12);
    lower.rotation.set(side<0?-.20:-.44,0,side*.045);
   }
   for(const {side,thigh,shin} of legs){
    const swing=Math.sin(phase+(side>0?Math.PI:0));
    thigh.rotation.set(swing*(side<0?.43:.29)*gait,0,side*(.05+Math.cos(phase)*.025*gait));
    shin.rotation.set(.10+Math.max(0,-swing)*(side<0?.42:.18)*gait,0,0);
   }
   root.updateMatrixWorld(true);
   // Planta do pé mais baixo rente ao solo: sem saltos artificiais na caminhada.
   let minY=Infinity;
   for(const {shin} of legs){foot.set(0,FOOT,1.0).applyMatrix4(shin.matrixWorld);minY=Math.min(minY,foot.y)}
   root.position.y+=ground-minY;root.updateMatrixWorld(true);
   if(enemy.hit>0)color.setRGB(2.6,2.6,2.6);
   else if(enemy.elite)color.setRGB(1.36,.66,.58);
   else color.setRGB(1,1,1);
   for(const batch of batches){batch.mesh.setMatrixAt(count,batch.node.matrixWorld);batch.mesh.setColorAt(count,color)}
   count++;
  }
  function finish(){for(const {mesh} of batches){mesh.count=count;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true}}
  return {begin,draw,finish,get count(){return count},batches};
 }
 return {create};
});
