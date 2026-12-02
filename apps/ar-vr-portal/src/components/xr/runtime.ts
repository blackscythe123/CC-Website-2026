import * as T from 'three';
import { axl03, forest } from './scenes';

export function createViewer(host:HTMLDivElement, overlay:HTMLDivElement, mode:'ar'|'vr', ended:()=>void) {
  const ar=mode==='ar';
  // AR uses the original transparent canvas over the device passthrough; VR stays opaque.
  const renderer=new T.WebGLRenderer({alpha:ar,antialias:true});
  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(ar?36:78,1,.025,180);
  const model=new T.Group();
  const robot=ar?axl03():new T.Group();
  model.add(robot);
  let uploaded:T.Group|null=null;
  function release(root:T.Group){
    const owned=new Set<{dispose():void}>();
    root.traverse(node=>{
      if(!(node instanceof T.Mesh))return;
      owned.add(node.geometry);
      for(const material of Array.isArray(node.material)?node.material:[node.material]){
        owned.add(material);
        for(const value of Object.values(material))if(value instanceof T.Texture)owned.add(value);
      }
      if(node instanceof T.SkinnedMesh)owned.add(node.skeleton);
    });
    owned.forEach(resource=>resource.dispose());
  }
  function useRobot(){
    if(uploaded){model.remove(uploaded);release(uploaded);uploaded=null}
    robot.visible=true;
  }
  async function loadModel(file:File){
    const bytes=await file.arrayBuffer();
    if(new DataView(bytes).getUint32(0,true)!==0x46546c67)throw Error('Choose a binary GLB file.');
    const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js');
    const manager=new T.LoadingManager();
    manager.setURLModifier(url=>{
      if(/^(blob:|data:)/i.test(url))return url;
      throw Error('Export the GLB with embedded textures and buffers.');
    });
    const {scene:asset}=await new GLTFLoader(manager).parseAsync(bytes,'');
    if(disposed){release(asset);return}
    const bounds=new T.Box3().setFromObject(asset);
    const size=bounds.getSize(new T.Vector3());
    const extent=Math.max(size.x,size.y,size.z);
    if(!Number.isFinite(extent)||extent<=0){release(asset);throw Error('The model has no visible geometry.')}
    const center=bounds.getCenter(new T.Vector3());
    const normalized=new T.Group();
    const pivot=new T.Group();
    pivot.add(asset);pivot.position.set(-center.x,-bounds.min.y,-center.z);
    normalized.add(pivot);normalized.scale.setScalar(.5/extent);
    useRobot();uploaded=normalized;robot.visible=false;model.add(normalized);
  }
  const grid=new T.GridHelper(1.4,14,0x9b9a97,0xc6c5c1);
  const reticle=new T.Mesh(new T.RingGeometry(.07,.08,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0x47c5ad}));
  reticle.visible=false;
  scene.add(model,grid,reticle);
  grid.visible=ar;
  if(ar) {
    scene.add(new T.HemisphereLight(0xfff8ec,0x767e97,2.4));
    const sun=new T.DirectionalLight(0xfff3db,3);sun.position.set(-2,4,3);scene.add(sun);
    const rim=new T.DirectionalLight(0x9fcffa,2);rim.position.set(2,1,-1);scene.add(rim);
  }
  const game=ar?null:forest(scene);
  let previous=0;
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  renderer.xr.enabled=true;
  renderer.xr.setReferenceSpaceType('local');
  host.appendChild(renderer.domElement);
  let session:XRSession|null=null, hits:XRHitTestSource|null=null;
  let disposed=false,visible=false,yaw=0,pitch=0;
  function reset() {
    yaw=0; pitch=0; model.position.set(0,0,0); model.rotation.set(0,0,0);
    model.visible=!(session&&ar);
    if(ar) { camera.position.set(.12,.37,.96);camera.lookAt(0,.25,0); }
    else { camera.position.set(0,1.55,0);camera.rotation.set(-.08,0,0,'YXZ'); }
  }
  reset();
  function draw(_:number, frame?:XRFrame) {
    if(!visible&&!session)return;
    if(game && overlay.classList.contains('xr-open'))game.step(Math.min((_-previous)/1000,.05),_/1000);
    previous=_;
    if(frame && hits) {
      const space=renderer.xr.getReferenceSpace();
      const pose=space && frame.getHitTestResults(hits)[0]?.getPose(space);
      reticle.visible=!!pose;
      if(pose) {
        const p=pose.transform.position;
        reticle.position.set(p.x,p.y,p.z);
        reticle.quaternion.copy(pose.transform.orientation);
      }
    }
    renderer.render(scene,camera);
  }
  renderer.setAnimationLoop(draw);
  const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting});
  visibility.observe(host);
  const size=new ResizeObserver(()=>{
    if(renderer.xr.isPresenting || !host.clientHeight)return;
    renderer.setSize(host.clientWidth,host.clientHeight,false);
    camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();
  });size.observe(host);
  function turn(x:number,y:number) {
    if(session)return;
    yaw+=x;pitch=T.MathUtils.clamp(pitch+y,-1.35,1.35);
    if(ar)model.rotation.set(pitch,yaw,0);
    else camera.rotation.set(pitch,yaw,0,'YXZ');
  }
  let pointer:number|null=null,lastX=0,lastY=0;
  host.onpointerdown=e=>{pointer=e.pointerId;lastX=e.clientX;lastY=e.clientY;host.setPointerCapture(pointer)};
  host.onpointermove=e=>{
    if(e.pointerId!==pointer)return;
    turn((e.clientX-lastX)*.008,(e.clientY-lastY)*.006);lastX=e.clientX;lastY=e.clientY;
  };
  host.onlostpointercapture=()=>{pointer=null};
  const tilt=new T.Euler(), upright=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
  const screenRotation=new T.Quaternion(),zAxis=new T.Vector3(0,0,1);
  function orient(e:DeviceOrientationEvent) {
    if(e.alpha===null || e.beta===null || e.gamma===null || session)return;
    const rad=T.MathUtils.degToRad;
    tilt.set(rad(e.beta),rad(e.alpha)+yaw,-rad(e.gamma),'YXZ');
    screenRotation.setFromAxisAngle(zAxis,-rad(window.screen.orientation?.angle||0));
    camera.quaternion.setFromEuler(tilt).multiply(upright).multiply(screenRotation);
  }
  const place=()=>{if(reticle.visible){model.position.copy(reticle.position);model.visible=true}};
  function restore() {
    delete overlay.dataset.immersive;
    hits?.cancel();hits=null;session=null;reticle.visible=false;grid.visible=ar;
    window.removeEventListener('deviceorientation',orient);
    reset(); if(!disposed)ended();
  }
  async function enterXR() {
    const next=await navigator.xr!.requestSession(ar?'immersive-ar':'immersive-vr',ar?{
      requiredFeatures:['hit-test']
    }:{});
    if(disposed){await next.end();return}
    session=next;
    next.addEventListener('end',restore,{once:true});
    try {
      grid.visible=false;model.visible=!ar;
      // Preview orbit can tilt the model. A detected floor uses world-Y as up.
      if(ar)model.rotation.set(0,0,0);
      await renderer.xr.setSession(next);
      if(ar){
        const viewer=await next.requestReferenceSpace('viewer');
        const source=await next.requestHitTestSource?.({space:viewer});
        if(!source)throw Error('Surface tracking is unavailable.');
        if(next!==session){source.cancel();return}
        hits=source; next.addEventListener('select',place);
      }
    } catch(error){if(session===next)await next.end();throw error}
  }
  return {
    fire:()=>game?.fire(camera),turn,reset,enterXR,loadModel,useRobot,scale:(factor:number)=>model.scale.setScalar(factor),
    setCameraPreview:(active:boolean)=>{grid.visible=ar&&!active;},
    moveOnScreen:(x:number,y:number)=>{ if(ar&&!session) model.position.set(x*.7,-y*.7,0); },
    enableMotion:()=>window.addEventListener('deviceorientation',orient),
    exit:async()=>{if(session)await session.end();else restore()},
    dispose(){
      disposed=true;void session?.end().catch(()=>{});hits?.cancel();hits=null;
      visibility.disconnect();size.disconnect();renderer.setAnimationLoop(null);
      window.removeEventListener('deviceorientation',orient);
      host.onpointerdown=host.onpointermove=host.onlostpointercapture=null;
      useRobot();
      const resources=new Set<{dispose():void}>();
      scene.traverse(obj=>{
        if(!(obj instanceof T.Mesh || obj instanceof T.LineSegments))return;
        resources.add(obj.geometry);
        for(const mat of Array.isArray(obj.material)?obj.material:[obj.material]){
          resources.add(mat);if(mat.map)resources.add(mat.map);
        }
      });
      resources.forEach(r=>r.dispose());renderer.dispose();renderer.domElement.remove();
    }
  };
}
