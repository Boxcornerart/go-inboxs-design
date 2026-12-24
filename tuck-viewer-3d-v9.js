import * as THREE from 'three';
import {OrbitControls} from './vendor/three-0.188.0/examples/jsm/controls/OrbitControls.js';

// Local on-demand viewer. Geometry is supplied by the SAME nominal template as
// the dieline; the viewer never chooses an A-size or computes a selling price.
export function createTuckViewer({container,onStatus=()=>{}}){
  let active=false,inViewport=true,lost=false,disposed=false,frame=0,frames=0;
  let model=null,modelKey='',openness=0,root=null,fitDistance=0;
  const parts=new Map(),bodyMeshes=[],ownedGeometry=new Set();
  const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'low-power'});
  const canvas=renderer.domElement;
  canvas.className='carton-3d-canvas';canvas.tabIndex=0;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','กล่องฝาเสียบสามมิติ ลากเพื่อหมุน ใช้ลูกศรเมื่อเลือกภาพ หรือกด Home เพื่อคืนมุมมอง');
  renderer.setClearColor(0xf4f4f4,1);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(32,1,.01,30);
  camera.position.set(1.8,1.1,2.5);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.enableDamping=false;controls.autoRotate=false;
  controls.minPolarAngle=.1;controls.maxPolarAngle=Math.PI*.485;
  controls.rotateSpeed=.65;controls.zoomSpeed=.8;
  scene.add(new THREE.HemisphereLight(0xffffff,0xb8b5ae,2.1));
  const key=new THREE.DirectionalLight(0xffffff,3.1);key.position.set(-3,5,4);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);key.shadow.camera.left=-3;key.shadow.camera.right=3;
  key.shadow.camera.top=4;key.shadow.camera.bottom=-3;key.shadow.camera.near=.1;key.shadow.camera.far=14;
  key.shadow.bias=-.00012;key.shadow.normalBias=.008;key.shadow.radius=4;
  scene.add(key);scene.add(key.target);
  const fill=new THREE.DirectionalLight(0xf0f1ff,.65);fill.position.set(4,2,-3);scene.add(fill);
  const board=new THREE.MeshStandardMaterial({color:0xf5f3ee,roughness:.86,metalness:0,side:THREE.DoubleSide});
  const edge=new THREE.MeshStandardMaterial({color:0xe2ded3,roughness:.95,metalness:0});
  const seam=new THREE.LineBasicMaterial({color:0xa5a59f,transparent:true,opacity:.18});
  const floorGeometry=new THREE.PlaneGeometry(30,30),floorMaterial=new THREE.ShadowMaterial({color:0x3b3b35,opacity:.16});
  const floor=new THREE.Mesh(floorGeometry,floorMaterial);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  container.appendChild(canvas);

  function requestRender(){
    if(disposed||!active||!inViewport||lost||frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0;
      if(disposed||!active||!inViewport||lost||!model)return;
      renderer.render(scene,camera);frames++;
    });
  }
  function pause(){if(frame){cancelAnimationFrame(frame);frame=0;}}
  function clearCarton(){
    if(root)scene.remove(root);
    for(const geometry of ownedGeometry)geometry.dispose();
    ownedGeometry.clear();parts.clear();bodyMeshes.length=0;root=null;
  }
  function addFace(face,node,thickness){
    const shape=new THREE.Shape();
    face.points.forEach((point,i)=>{if(i)shape.lineTo(point.x,point.y);else shape.moveTo(point.x,point.y);});
    shape.closePath();
    const geometry=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false,steps:1,curveSegments:1});
    geometry.translate(0,0,-thickness/2);ownedGeometry.add(geometry);
    const mesh=new THREE.Mesh(geometry,[board,edge]);mesh.castShadow=true;mesh.receiveShadow=true;
    mesh.userData.faceId=face.id;mesh.userData.kind=face.kind;node.add(mesh);
    const borderGeometry=new THREE.EdgesGeometry(geometry,25);ownedGeometry.add(borderGeometry);
    node.add(new THREE.LineSegments(borderGeometry,seam));
    if(face.kind==='body')bodyMeshes.push(mesh);
    return mesh;
  }
  function group(id,parent,x,y,z,rotationY=0){
    const node=new THREE.Group();node.name=id;node.position.set(x,y,z);node.rotation.y=rotationY;
    parent.add(node);parts.set(id,node);return node;
  }
  const stage=(value,start,end)=>THREE.MathUtils.smoothstep(value,start,end);
  function applyPose(){
    if(!root)return;
    // The main lid clears first; the two dust flaps follow with a slight stagger.
    parts.get('top-main').rotation.x=THREE.MathUtils.lerp(Math.PI/2,-Math.PI/12,stage(openness,0,.8));
    parts.get('top-tab').rotation.x=THREE.MathUtils.lerp(Math.PI/2,0,stage(openness,0,.45));
    parts.get('top-dust-2').rotation.x=THREE.MathUtils.lerp(Math.PI/2,-Math.PI/10,stage(openness,.26,1));
    parts.get('top-dust-4').rotation.x=THREE.MathUtils.lerp(Math.PI/2,-Math.PI/10,stage(openness,.33,1));
    scene.updateMatrixWorld(true);
  }
  function fitCamera(reset=false){
    if(!root)return;
    const bounds=new THREE.Box3().setFromObject(root),sphere=bounds.getBoundingSphere(new THREE.Sphere());
    const direction=reset||!fitDistance?new THREE.Vector3(1.8,1.1,2.5):camera.position.clone().sub(controls.target);
    const zoom=reset||!fitDistance?1:THREE.MathUtils.clamp(direction.length()/fitDistance,.65,2.4);
    direction.normalize();
    const distance=sphere.radius/Math.sin(THREE.MathUtils.degToRad(camera.fov/2))/Math.min(1,camera.aspect)*1.14;
    fitDistance=distance;controls.target.copy(sphere.center);
    camera.position.copy(sphere.center).addScaledVector(direction,distance*zoom);
    camera.near=Math.max(.001,distance/100);camera.far=Math.max(30,distance*12);camera.updateProjectionMatrix();
    controls.minDistance=distance*.6;controls.maxDistance=distance*3;
    controls.update();
  }
  function resize(){
    if(disposed||!active)return;
    const width=container.clientWidth,height=container.clientHeight;if(width<4||height<4)return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,width<700?1.5:1.75));
    renderer.setSize(width,height,false);camera.aspect=width/height;
    if(model)fitCamera();else camera.updateProjectionMatrix();requestRender();
  }
  function setModel(next){
    if(disposed)return;
    const valid=next&&next.id==='go-tuck-v2'&&Array.isArray(next.faces);
    const nextKey=valid?next.id+'/'+next.version+'/'+JSON.stringify(next.dimensions):'';
    if(nextKey===modelKey)return;
    clearCarton();modelKey=nextKey;model=valid?next:null;
    if(!model){pause();renderer.clear();return;}
    const m=model.dimensions,w=m.widthMm,d=m.depthMm,h=m.heightMm;
    // Visual edge thickness only: not a claim about the owner's board caliper.
    const thickness=THREE.MathUtils.clamp(Math.min(w,d,h)*.008,.16,.65);
    root=new THREE.Group();root.name='tuck-carton';root.scale.setScalar(1/Math.max(w,d,h));scene.add(root);
    const p1=group('panel-1',root,-w/2,0,-d/2);
    const p2=group('panel-2',p1,w,0,0,-Math.PI/2);
    const p3=group('panel-3',p2,d,0,0,-Math.PI/2);
    const p4=group('panel-4',p3,w,0,0,-Math.PI/2);
    const top=group('top-main',p1,0,h+thickness*.7,0);
    group('top-tab',top,0,d,0);
    group('top-dust-2',p2,0,h-thickness*.7,0);
    group('top-dust-4',p4,0,h-thickness*1.8,0);
    const bottom=group('bottom-main',p3,0,-thickness*.45,0);bottom.rotation.x=-Math.PI/2;
    const bottomTab=group('bottom-tab',bottom,0,-d,0);bottomTab.rotation.x=-Math.PI/2;
    group('bottom-dust-2',p2,0,thickness*.7,0).rotation.x=-Math.PI/2;
    group('bottom-dust-4',p4,0,thickness*1.8,0).rotation.x=-Math.PI/2;
    // The glued seam is internal; its nominal outline is retained in the data,
    // while the assembled viewer shows the four walls and actual closure faces.
    for(const face of model.faces){if(face.kind!=='glue')addFace(face,parts.get(face.id),thickness);}
    floor.position.y=-thickness/Math.max(w,d,h)*1.15;
    key.target.position.set(0,h/Math.max(w,d,h)/2,0);
    applyPose();resize();fitCamera(!fitDistance);requestRender();
  }
  function setOpenness(value){
    if(disposed)return;
    const number=Number(value);if(!Number.isFinite(number))return;
    openness=THREE.MathUtils.clamp(number,0,1);applyPose();fitCamera();requestRender();
  }
  function setActive(value){
    if(disposed||active===!!value)return;
    active=!!value;controls.enabled=active&&!lost;
    if(active){resize();requestRender();}else pause();
  }
  function reset(){fitCamera(true);requestRender();}
  function keydown(event){
    const actions={ArrowLeft:()=>controls.rotateLeft(Math.PI/12),ArrowRight:()=>controls.rotateLeft(-Math.PI/12),ArrowUp:()=>controls.rotateUp(Math.PI/18),ArrowDown:()=>controls.rotateUp(-Math.PI/18),Home:reset};
    if(!actions[event.key]||!active)return;event.preventDefault();actions[event.key]();controls.update();requestRender();
  }
  function contextLost(event){event.preventDefault();lost=true;pause();controls.enabled=false;onStatus('paused');}
  function contextRestored(){lost=false;controls.enabled=active;onStatus('ready');resize();requestRender();}
  controls.addEventListener('change',requestRender);canvas.addEventListener('keydown',keydown);
  canvas.addEventListener('webglcontextlost',contextLost);canvas.addEventListener('webglcontextrestored',contextRestored);
  const observer=new ResizeObserver(resize);observer.observe(container);
  const visibility=new IntersectionObserver(entries=>{inViewport=entries[0].isIntersecting;if(inViewport)requestRender();else pause();});visibility.observe(container);
  function getSnapshot(){
    const bodyBounds=new THREE.Box3();scene.updateMatrixWorld(true);
    for(const mesh of bodyMeshes)bodyBounds.union(new THREE.Box3().setFromObject(mesh));
    return{ready:!disposed&&!lost,active,openness,frames,templateId:model?.id||null,templateVersion:model?.version||null,
      dimensionsMm:model?{width:model.dimensions.widthMm,depth:model.dimensions.depthMm,height:model.dimensions.heightMm}:null,
      bodyBounds:model?bodyBounds.getSize(new THREE.Vector3()).toArray():null,
      camera:camera.position.toArray(),target:controls.target.toArray(),faceCount:parts.size,
      geometryCount:renderer.info.memory.geometries,partAngles:Object.fromEntries(['top-main','top-tab','top-dust-2','top-dust-4'].map(id=>[id,parts.get(id)?.rotation.x??null])),
      canvas:{width:canvas.width,height:canvas.height},productionValidated:false};
  }
  function dispose(){
    if(disposed)return;disposed=true;pause();observer.disconnect();visibility.disconnect();
    controls.removeEventListener('change',requestRender);controls.dispose();
    canvas.removeEventListener('keydown',keydown);canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('webglcontextrestored',contextRestored);
    clearCarton();board.dispose();edge.dispose();seam.dispose();floorGeometry.dispose();floorMaterial.dispose();
    key.shadow.map?.dispose();renderer.dispose();canvas.remove();
  }
  return Object.freeze({setModel,setOpenness,setActive,reset,getSnapshot,dispose});
}
