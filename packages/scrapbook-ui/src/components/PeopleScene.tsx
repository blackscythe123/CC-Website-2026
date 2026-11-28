'use client';
import {useEffect,useRef,useState,type RefObject} from 'react';
import * as THREE from 'three';
export type TeamPose={progress:number[];arrival:number;talking:boolean;wave:number};
const outfits=[['#b96084','#334b66','#ede2c7','#70472c'],['#87a27e','#c0aa86','#6d493b','#8c5836'],['#d9ad53','#546e59','#f7e9d0','#292421'],['#a294b7','#4d526c','#282f3e','#3e2924'],['#699b98','#9c776a','#f3e7cb','#694632']];
const skin=['#bd805e','#edcba4','#a66d4d','#d8a17d','#edc7a6'];
export default function PeopleScene({pose}:{pose:RefObject<TeamPose>}){
 const canvas=useRef<HTMLCanvasElement>(null);const [error,setError]=useState(false);
 useEffect(()=>{if(!canvas.current)return;const element=canvas.current;let renderer:THREE.WebGLRenderer;
 try{renderer=new THREE.WebGLRenderer({canvas:element,alpha:true,antialias:true});}catch{setError(true);return;}
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setClearColor(0,0);
 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-5,5,3.1,-.25,.1,60);camera.position.set(0,4.1,15);camera.lookAt(0,1.4,0);
 scene.add(new THREE.HemisphereLight(0xfff7e5,0x637868,3));const key=new THREE.DirectionalLight(0xfff1da,4);key.position.set(-4,7,6);scene.add(key);const rim=new THREE.DirectionalLight(0xffffff,2);rim.position.set(5,4,-4);scene.add(rim);
 const mat=(color:string,roughness=.65)=>new THREE.MeshStandardMaterial({color,roughness});
 const sphere=new THREE.SphereGeometry(1,24,16),cylinder=new THREE.CylinderGeometry(1,1,1,14),capsule=new THREE.CapsuleGeometry(1,1,5,14);
 function ball(parent:THREE.Object3D,material:THREE.Material,x:number,y:number,z:number,sx:number,sy=sx,sz=sx){const mesh=new THREE.Mesh(sphere,material);mesh.position.set(x,y,z);mesh.scale.set(sx,sy,sz);parent.add(mesh);return mesh;}
 function limb(parent:THREE.Object3D,material:THREE.Material,a:THREE.Vector3,b:THREE.Vector3,r:number){const mesh=new THREE.Mesh(cylinder,material);parent.add(mesh);const set=(from:THREE.Vector3,to:THREE.Vector3)=>{mesh.position.copy(from).add(to).multiplyScalar(.5);mesh.scale.set(r,from.distanceTo(to),r);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),to.clone().sub(from).normalize());};set(a,b);return {mesh,set};}
 const figures=outfits.map((colors,i)=>{
  const root=new THREE.Group();root.position.x=(i-2)*1.85;scene.add(root);const shirt=mat(colors[0]),pants=mat(colors[1]),shoe=mat(colors[2]),hair=mat(colors[3]),face=mat(skin[i]),dark=mat('#302a27');
  const torso=new THREE.Group();root.add(torso);ball(torso,shirt,0,1.45,0,.33,.47,.24);ball(torso,face,0,1.97,0,.12,.2,.12);
  const head=new THREE.Group();head.position.set(0,2.26,0);torso.add(head);ball(head,face,0,0,0,.33,.4,.31);ball(head,face,-.33,-.02,0,.07,.1,.07);ball(head,face,.33,-.02,0,.07,.1,.07);
  [-.12,.12].forEach(x=>{ball(head,dark,x,.035,.29,.035,.045,.025);ball(head,mat('#fff8ea'),x-.009,.047,.312,.009);});ball(head,face,0,-.045,.34,.065,.07,.07);
  const smileCurve=new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.075,-.15,.285),new THREE.Vector3(0,-.205,.325),new THREE.Vector3(.075,-.15,.285));const smile=new THREE.Mesh(new THREE.TubeGeometry(smileCurve,12,.012,6,false),mat('#794b42'));head.add(smile);
  const cap=new THREE.Mesh(new THREE.SphereGeometry(.36,24,16,0,Math.PI*2,0,1.34),hair);cap.position.y=.10;cap.scale.z=.95;head.add(cap);
  if(i===0){for(let row=0;row<3;row++)for(let j=0;j<7;j++){const a=Math.PI*.05+j/6*Math.PI*.9;ball(head,hair,Math.cos(a)*.32,.1-row*.19,-Math.sin(a)*.26,.115,.15,.12);}}
  if(i===2){ball(head,hair,.24,.12,-.31,.15,.2,.14);ball(head,hair,.3,-.16,-.33,.13,.32,.13);ball(head,mat('#bc6388'),.25,.08,-.38,.15,.045,.045);}
  if(i===4){const back=new THREE.Mesh(new THREE.SphereGeometry(.36,24,16,Math.PI,Math.PI,0,Math.PI*.85),hair);back.scale.set(1,1.35,1);back.position.y=.02;head.add(back);}
  if(i===3){for(let j=0;j<8;j++){const a=j/8*Math.PI*2;ball(head,hair,Math.cos(a)*.22,.37+Math.sin(j)*.025,Math.sin(a)*.19,.12,.09,.12);}}
  if(i===1){[-.13,.13].forEach(x=>{const ring=new THREE.Mesh(new THREE.TorusGeometry(.088,.012,8,24),mat('#5b4834'));ring.position.set(x,.035,.32);head.add(ring)});limb(head,mat('#5b4834'),new THREE.Vector3(-.04,.04,.33),new THREE.Vector3(.04,.04,.33),.01);}
  // Visible waistband, separate trouser legs, cuffs, soles and laces.
  ball(root,pants,0,1.04,0,.3,.19,.22);
  [-1,1].forEach(side=>{const leg=new THREE.Mesh(capsule,pants);leg.position.set(side*.17,.64,0);leg.scale.set(.135,.26,.14);root.add(leg);ball(root,shoe,side*.18,.13,.09,.17,.12,.28);ball(root,mat(i===1?'#d6c09f':'#d8d7c9'),side*.18,.065,.1,.18,.04,.28);if(i!==1)for(let lace=0;lace<3;lace++)limb(root,mat('#fff8e8'),new THREE.Vector3(side*.18-.08,.205,.13+lace*.05),new THREE.Vector3(side*.18+.08,.205,.13+lace*.05),.009);});
  const arms=[-1,1].map(side=>{const sleeve=limb(root,shirt,new THREE.Vector3(side*.28,1.7,0),new THREE.Vector3(side*.52,1.53,0),.115);const forearm=limb(root,face,new THREE.Vector3(side*.52,1.53,0),new THREE.Vector3(side*.91,1.47,0),.075);const hand=ball(root,face,side*.91,1.47,0,.105,.09,.09);return {sleeve,forearm,hand,side};});
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(.55,32),new THREE.MeshBasicMaterial({color:'#5c604d',transparent:true,opacity:.12,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.scale.y=.6;shadow.position.y=.005;root.add(shadow);
  return {root,torso,head,smile,arms};
 });
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const resize=()=>{const width=element.clientWidth,height=element.clientHeight;renderer.setSize(width,height,false);const aspect=width/height;camera.left=-5;camera.right=5;camera.top=5/aspect;camera.bottom=-5/aspect;camera.updateProjectionMatrix();};const observer=new ResizeObserver(resize);observer.observe(element);resize();
 let visible=true;const visibilityObserver=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting});visibilityObserver.observe(element);
 const clock=new THREE.Clock();let frame=0;const draw=()=>{frame=requestAnimationFrame(draw);if(document.hidden||!visible)return;const t=clock.getElapsedTime(),state=pose.current;
 figures.forEach((f,i)=>{const p=state.progress[i]||0;f.root.visible=p>.005;f.root.position.y=(1-p)*-1.7;f.root.scale.setScalar(.6+.4*p);
  const pair=i===4?-1:i%2===0?1:-1;const exchange=reduced?1:(.5+.5*Math.sin(t*.85+i*.5));const yaw=state.talking?pair*(.15+exchange*.95):0;const waving=state.wave===i||(state.arrival===i);
  f.head.rotation.y=THREE.MathUtils.lerp(f.head.rotation.y,waving?0:yaw,.065);f.head.rotation.z=reduced?0:Math.sin(t*1.5+i)*.035;f.torso.rotation.y=THREE.MathUtils.lerp(f.torso.rotation.y,state.talking?yaw*.25:0,.05);f.smile.scale.y=state.talking&&!reduced?.85+Math.sin(t*7+i)*.15:1;
  f.arms.forEach(({sleeve,forearm,hand,side})=>{const a=new THREE.Vector3(side*.27,1.69,0),b=new THREE.Vector3(side*.55,1.53,.01),c=new THREE.Vector3(side*.925,1.48,.01);if(side===1&&waving){b.set(.48,1.96,.08);c.set(.57+(reduced?0:Math.sin(t*12)*.1),2.28,.12);}else if((i===0&&side===-1)||(i===4&&side===1)){b.y=1.4;c.set(side*.64,1.13,.05);}sleeve.set(a,b);forearm.set(b,c);hand.position.copy(c);});
 });renderer.render(scene,camera);};draw();return()=>{cancelAnimationFrame(frame);observer.disconnect();visibilityObserver.disconnect();scene.traverse(object=>{if(object instanceof THREE.Mesh){object.geometry.dispose();(Array.isArray(object.material)?object.material:[object.material]).forEach(m=>m.dispose())}});renderer.dispose();};
 },[pose]);
 return <><canvas className="fyp-webgl" ref={canvas} aria-hidden="true"/>{error&&<p className="fyp-webgl-error">Meet your next team on Collabicx. The animated preview needs WebGL.</p>}</>;
}
