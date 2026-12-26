// Variantes do baú fornecido pelo projeto: a madeira e sua textura permanecem.
// O GLB contém a tampa, a fechadura e as tiras de ferro em malhas separadas.
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CaveChestModel=api;
})(typeof globalThis!=='undefined'?globalThis:this,()=>{
 const LID='Object_7',TOP=['Object_27','Object_33'];
 const BRACES=['Object_25','Object_35','Object_41','Object_43'];
 const METAL=new Set([...TOP,...BRACES,'Object_37','Object_39','Object_45','Object_47','Object_15','Object_17','Object_19','Object_21','Object_23']);
 const OPEN_ANGLE=104*Math.PI/180;
 function goldMaterial(THREE){
  return new THREE.MeshStandardMaterial({name:'Ferragens douradas',color:0xe7b841,metalness:.36,roughness:.43,emissive:0x694508,emissiveIntensity:.20});
 }
 function metalBox(THREE,group,box,material){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(...box.getSize(new THREE.Vector3()).toArray()),material);
  mesh.position.copy(box.getCenter(new THREE.Vector3()));mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;
 }
 function variants(THREE,model){
  const gold=goldMaterial(THREE),closed=model.clone();
  closed.traverse(o=>{if(o.isMesh&&METAL.has(o.name))o.material=gold});
  const opened=closed.clone(),lid=opened.getObjectByName(LID);
  if(!lid||!TOP.every(name=>opened.getObjectByName(name))||!BRACES.every(name=>opened.getObjectByName(name))){
   return {closed,opened:fallback(THREE,true,true,gold)};
  }
  opened.updateMatrixWorld(true);
  const lidBox=new THREE.Box3().setFromObject(lid),hingeY=lidBox.min.y;
  const hinge=new THREE.Group();hinge.name='Tampa articulada';hinge.position.set(0,hingeY,lidBox.max.z);opened.add(hinge);
  // Divida as ferragens que cruzam a linha da tampa. A parte inferior fica
  // no corpo e a superior roda com a tampa, sem barras atravessando o ar.
  for(const name of BRACES){
   const part=opened.getObjectByName(name),box=new THREE.Box3().setFromObject(part);
   part.visible=false;
   const low=box.clone(),high=box.clone();low.max.y=hingeY;high.min.y=hingeY;
   if(low.max.y>low.min.y)metalBox(THREE,opened,low,gold);
   if(high.max.y>high.min.y)hinge.attach(metalBox(THREE,opened,high,gold));
  }
  for(const name of [LID,...TOP])hinge.attach(opened.getObjectByName(name));
  hinge.rotation.x=OPEN_ANGLE;opened.updateMatrixWorld(true);
  return {closed,opened};
 }
 // Mesma silhueta e abertura física mesmo antes do carregamento do GLB.
 function fallback(THREE,free=false,lidOpen=false,gold=goldMaterial(THREE)){
  const root=new THREE.Group(),wood=new THREE.MeshStandardMaterial({color:0x9a5b2b,roughness:.88});
  const iron=free?gold:new THREE.MeshStandardMaterial({color:0x4d4a43,roughness:.67,metalness:.3});
  function box(group,w,h,d,x,y,z,mat){
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  box(root,27,8,19,0,4,0,wood);
  for(const z of [-8.5,8.5])box(root,29,5,2,0,10.5,z,wood);
  for(const x of [-13.5,13.5])box(root,2,5,15,x,10.5,0,wood);
  const hinge=new THREE.Group();hinge.position.set(0,13,9.5);root.add(hinge);hinge.name='Tampa articulada';
  box(hinge,30,3.5,20,0,1.75,-9.5,wood);
  for(const x of [-10,10]){
   for(const z of [-9.8,9.8])box(root,2.2,13,1.6,x,6.5,z,iron);
   box(hinge,2.2,1.3,22,x,3.7,-9.5,iron);
  }
  box(root,5,5,1.8,0,10,-10.1,iron);
  if(lidOpen)hinge.rotation.x=OPEN_ANGLE;
  return root;
 }
 return {variants,fallback,OPEN_ANGLE};
});
