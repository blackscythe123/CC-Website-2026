import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** The local AXL-03 studio dancer, matching the AR Studio robot without a model download. */
export function axl03() {
  const root = new T.Group();
  const armor = new T.MeshStandardMaterial({ color: 0x1a2b34, roughness: .42, metalness: .25 });
  const cream = new T.MeshStandardMaterial({ color: 0xf6ead7, roughness: .6, metalness: .05 });
  const mint = new T.MeshStandardMaterial({ color: 0x9ccdc1, roughness: .48, metalness: .15 });
  const pink = new T.MeshStandardMaterial({ color: 0xdf4085, emissive: 0xdf4085, emissiveIntensity: .45, roughness: .3 });
  const brass = new T.MeshStandardMaterial({ color: 0xe6b555, roughness: .35, metalness: .65 });
  const visor = new T.MeshStandardMaterial({ color: 0x0b141a, roughness: .18, metalness: .5 });
  const eye = new T.MeshStandardMaterial({ color: 0x9ccdc1, emissive: 0x9ccdc1, emissiveIntensity: .85, roughness: .2 });
  const add = (parent:T.Object3D, geometry:T.BufferGeometry, material:T.Material, x=0,y=0,z=0) => {
    const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  };
  const pelvis=new T.Group();pelvis.position.y=.86;root.add(pelvis);
  add(pelvis,new T.BoxGeometry(.38,.15,.24),mint);
  const hip=add(pelvis,new T.CylinderGeometry(.08,.08,.42,16),brass);hip.rotation.z=Math.PI/2;
  const torso=new T.Group();torso.position.y=.09;pelvis.add(torso);
  add(torso,new T.BoxGeometry(.46,.48,.28),armor,0,.27);
  add(torso,new T.BoxGeometry(.34,.32,.04),cream,0,.29,.14);
  const core=add(torso,new T.CylinderGeometry(.075,.075,.05,24),pink,0,.31,.16);core.rotation.x=Math.PI/2;
  add(torso,new T.BoxGeometry(.3,.34,.14),mint,0,.28,-.18);
  const head=new T.Group();head.position.y=.56;torso.add(head);
  add(head,new T.CylinderGeometry(.06,.07,.1,14),brass,0,.03);
  add(head,new T.BoxGeometry(.42,.32,.34),cream,0,.22);
  add(head,new T.BoxGeometry(.34,.18,.04),visor,0,.23,.165);
  add(head,new T.SphereGeometry(.034,14,14),eye,-.08,.23,.185);
  add(head,new T.SphereGeometry(.034,14,14),eye,.08,.23,.185);
  for(const side of [-1,1]){
    const ear=add(head,new T.CylinderGeometry(.075,.075,.06,16),pink,side*.23,.22);ear.rotation.z=Math.PI/2;
    const antenna=new T.Group();antenna.position.set(side*.13,.38,0);head.add(antenna);
    add(antenna,new T.CylinderGeometry(.012,.016,.15,10),brass,0,.075);
    add(antenna,new T.SphereGeometry(.035,12,12),pink,0,.16);
    const shoulder=new T.Group();shoulder.position.set(side*.32,.45,0);torso.add(shoulder);
    add(shoulder,new T.SphereGeometry(.068,14,14),brass);
    add(shoulder,new T.CylinderGeometry(.052,.046,.26,14),armor,0,-.14);
    const elbow=new T.Group();elbow.position.y=-.28;shoulder.add(elbow);
    add(elbow,new T.SphereGeometry(.052,12,12),mint);
    add(elbow,new T.CylinderGeometry(.044,.038,.24,14),cream,0,-.13);
    add(elbow,new T.SphereGeometry(.062,14,14),pink,0,-.27);
    const leg=new T.Group();leg.position.set(side*.135,-.05,0);pelvis.add(leg);
    add(leg,new T.SphereGeometry(.065,12,12),brass);
    add(leg,new T.CylinderGeometry(.065,.055,.34,14),armor,0,-.19);
    const knee=new T.Group();knee.position.y=-.37;leg.add(knee);
    add(knee,new T.SphereGeometry(.058,12,12),mint);
    add(knee,new T.CylinderGeometry(.052,.045,.33,14),cream,0,-.18);
    add(knee,new T.BoxGeometry(.13,.09,.23),armor,0,-.39,.045);
    add(knee,new T.BoxGeometry(.136,.03,.236),pink,0,-.425,.045);
  }
  root.scale.setScalar(.36);
  return root;
}

export function forest(scene:T.Scene) {
  scene.background=new T.Color(0xf2dcb6);
  scene.fog=new T.FogExp2(0xd6d7b8,.038);
  scene.add(new T.HemisphereLight(0xfff1ce,0x66845b,2));
  const sun=new T.DirectionalLight(0xffdd9e,2);
  sun.position.set(-8,12,-6);scene.add(sun);
  const clay=new T.MeshStandardMaterial({flatShading:true});
  const ground=new T.Mesh(new T.CircleGeometry(85,48),new T.MeshStandardMaterial({color:0x8d9f60}));
  ground.rotation.x=-Math.PI/2;scene.add(ground);
  const trunks=new T.InstancedMesh(new T.CylinderGeometry(.22,.38,1,6),clay,100);
  const needles=new T.InstancedMesh(new T.ConeGeometry(1,1,7),clay,300);
  const pose=new T.Object3D();
  for(let i=0;i<100;i++){
    const a=i*2.39996,r=14+(i*37%54),h=5+(i*13%7);
    pose.position.set(Math.sin(a)*r,h/2,Math.cos(a)*r);
    pose.scale.set(1,h,1);pose.updateMatrix();
    trunks.setMatrixAt(i,pose.matrix);trunks.setColorAt(i,new T.Color(0x655540));
    for(let j=0;j<3;j++){
      pose.position.y=h*(.4+j*.23);pose.scale.setScalar(h*(.32-j*.065));pose.scale.y=h*.55;
      pose.updateMatrix();needles.setMatrixAt(i*3+j,pose.matrix);
      needles.setColorAt(i*3+j,new T.Color([0x345e50,0x467762,0x609574][j]));
    }
  }
  scene.add(trunks,needles);
  const fur=new T.MeshStandardMaterial({color:0xcb7840,flatShading:true});
  const cream=new T.MeshStandardMaterial({color:0xf5dfbe,flatShading:true});
  const dark=new T.MeshStandardMaterial({color:0x46392f});
  const round=new T.IcosahedronGeometry(1,0),ear=new T.ConeGeometry(1,1,3);
  const prototype=new T.Group();
  {
    const fox=prototype;
    function part(g:T.BufferGeometry,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
      const mesh=new T.Mesh(g,m);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);fox.add(mesh);return mesh;
    }
    part(round,fur,0,.65,0,.42,.48,.8);
    part(round,fur,0,1.08,.53,.46,.44,.44);
    part(round,cream,0,.97,.86,.28,.19,.29);
    part(round,dark,0,.98,1.07,.1,.09,.08);
    for(const side of [-1,1]){
      part(ear,fur,.24*side,1.47,.46,.15,.38,.15);
      part(round,dark,.21*side,1.16,.85,.052,.052,.04);
      for(const z of [-.43,.41])part(round,dark,.23*side,.29,z,.12,.31,.14);
    }
    part(round,fur,0,.79,-.95,.24,.25,.61).rotation.x=.32;
    part(round,cream,0,.95,-1.38,.17,.19,.25);
  }
  // Bake fur colours and local transforms once so each fox uses one draw call.
  const pieces=prototype.children.map(child=>{
    const mesh=child as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    mesh.updateMatrix();
    const geometry=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrix);
    const colors=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<colors.length;i+=3)mesh.material.color.toArray(colors,i);
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
    return geometry;
  });
  const shape=mergeGeometries(pieces)!;
  pieces.forEach(g=>g.dispose());
  for(const resource of [round,ear,fur,cream,dark])resource.dispose();
  const coat=new T.MeshStandardMaterial({vertexColors:true,flatShading:true});
  const animals=Array.from({length:8},(_,i)=>{
    const fox=new T.Group();
    fox.add(new T.Mesh(shape,coat));
    scene.add(fox);
    return {fox,angle:Math.PI+i*Math.PI/4,radius:8+i,delay:0};
  });
  const ray=new T.Raycaster(),center=new T.Vector2();
  function step(dt:number,time:number){
    for(const animal of animals){
      if(animal.delay>0){animal.delay-=dt;continue}
      animal.fox.visible=true;animal.radius-=dt*.85;
      if(animal.radius<2){animal.radius=16;animal.angle+=2.4}
      const a=animal.angle+.06*Math.sin(time+animal.angle);
      animal.fox.position.set(Math.sin(a)*animal.radius,.06*Math.abs(Math.sin(time*5+a)),Math.cos(a)*animal.radius);
      animal.fox.rotation.y=a+Math.PI;
    }
  }
  step(0,0);
  return {step,fire(camera:T.Camera){
    camera.updateMatrixWorld();scene.updateMatrixWorld();
    ray.setFromCamera(center,camera);
    const hit=ray.intersectObjects(animals.filter(a=>a.fox.visible).map(a=>a.fox),true)[0];
    const animal=animals.find(a=>a.fox===hit?.object.parent);
    if(!animal)return false;
    animal.fox.visible=false;animal.delay=2;animal.angle+=2.4;animal.radius=16;return true;
  }};
}
