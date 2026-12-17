import * as T from './three.mjs';

export const CENTER=[-.393,.393];
export const TRAVEL=.84, gate=[.15,-.20,.23], exit=[.15,-.452,.59];
// Crossing time of the illuminated outlet, as a fraction of the recorded post-capture motion.
export const RING_AT=.89, PASS_TIME=TRAVEL*(.24+.64*RING_AT);
const colors=[0xd73945,0x2564d5], signal=0xe7c48e;
const pos=(x,y,z)=>new T.Vector3(x,y,z);
const cap=(x,a,b)=>Math.min(b,Math.max(a,x));
function bevelBox(w,h,d,r=.012){
 const x=w/2-r, y=h/2-r, sh=new T.Shape();
 sh.moveTo(-x,-y);sh.lineTo(x,-y);sh.lineTo(x,y);sh.lineTo(-x,y);sh.closePath();
 const g=new T.ExtrudeGeometry(sh,{depth:d-2*r,steps:1,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelSegments:2,curveSegments:1});
 g.translate(0,0,-d/2+r);return g;
}
export function trajectory(p){
 const m=cap(p.age/TRAVEL,0,1);
 if(m<.24){const f=m/.24;return [p.x+(gate[0]-p.x)*f,p.y+(-.300-p.y)*f*f,p.z+(gate[2]-p.z)*f];}
 if(m<.88){const f=(m-.24)/.64;return [.15,-.30-.152*f,.23+.36*f];}
 const f=(m-.88)/.12;return [.15,exit[1]+Math.sin(f*Math.PI)*.012,exit[2]+.015*Math.sin(f*Math.PI)]; 
}
export function makeTitanium(canvas,gl){
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(30,1,.1,16);
 const root=new T.Group();scene.add(root);
 const gen=new T.PMREMGenerator(gl), env=new T.Scene();env.background=new T.Color(0x202530);
 function panel(w,h,x,y,z,strength,c,target=[0,0,0]){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:c,side:T.DoubleSide}));
  mesh.material.color.multiplyScalar(strength);mesh.position.set(x,y,z);mesh.lookAt(...target);env.add(mesh);
 }
 for(const fill of [[1.35,0.62,-1.85,3.1,2.21,3.5,0xf3f6fb],[0.19,3.72,2.23,1.35,1.28,6.2,0xdbe9fb],[3.56,0.23,0.17,1.91,-2.52,5.2,0xe8effa],[2.3,0.18,-1.09,-0.53,2.78,1.35,0xdedcec],[0.2,0.4,0.26,-0.73,2.1,0.45,0xfae8d7]])panel(...fill);
 const reflection=gen.fromScene(env,.04,.1,20);
 scene.environment=reflection.texture;
 gen.dispose();env.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
 scene.add(new T.HemisphereLight(...[0xe3ecfa,0x30303b,1.21]));
let keyId=0;for(const [x,y,z,i,c] of [[2.55,2.42,-0.5,3.55,0xdfeefa],[-1.72,1.97,2.33,1.42,0xe4e6ee],[0.2,2.12,-2.49,2.6,0xdbebfa]]){
  const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);
  if(keyId++===0){l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.camera.left=-2.55;l.shadow.camera.right=2.55;l.shadow.camera.top=2.38;l.shadow.camera.bottom=-2.25;l.shadow.camera.near=.10;l.shadow.camera.far=9.75;l.shadow.bias=-.00028;l.shadow.normalBias=.019;l.target.position.set(-.06,-.40,.18);scene.add(l.target)}
 }
 const mat=(color,metalness=.7,roughness=.3,o={})=>new T.MeshStandardMaterial({color,metalness,roughness,...o});
 const emit=(color,intensity=1)=>mat(color,.23,.30,{emissive:color,emissiveIntensity:intensity});
 // Micro-brushing varies only roughness, preserving a restrained neutral finish.
 const brush=(()=>{const c=document.createElement("canvas");c.width=128;c.height=64;const a=c.getContext("2d");
 for(let y=0;y<64;y++){const v=Math.round(200+7*Math.sin(y*2.39996)+5*Math.cos(y*1.1606));a.fillStyle="rgb("+v+","+v+","+v+")";a.fillRect(0,y,128,1)}
 const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(1,2);tex.anisotropy=4;return tex})();
 const dark=mat(0x151b25,0.28,.40), graphite=mat(0x3b4652,.77,.37,{roughnessMap:brush}), titanium=mat(0x939dad,.82,0.26,{roughnessMap:brush}), steel=mat(0xcdd9ea,.85,.21), obs=mat(0x10151e,.41,.51), gasket=mat(0x1a232f,.11,.66), indicator=emit(0x9fa9b8,.08);
 const screw=mat(0xa7b3c2,.82,.27);
 const boxCache=new Map();
 function mount(parent,geo,m,x,y,z){const p=new T.Mesh(geo,m);p.position.set(x,y,z);parent.add(p);return p;}
 function box(parent,m,w,h,d,x,y,z,r=0){
  const key=[w,h,d,r].join();
  if(!boxCache.has(key))boxCache.set(key,r?bevelBox(w,h,d,r):new T.BoxGeometry(w,h,d));
  return mount(parent,boxCache.get(key),m,x,y,z);
 }
 function disk(parent,m,r,h,x,y,z,n=40){return mount(parent,new T.CylinderGeometry(r,r,h,n),m,x,y,z);}
 function torus(parent,m,r,rad,x,y,z,horizontal=false){
  const o=mount(parent,new T.TorusGeometry(r,rad,8,50),m,x,y,z);if(horizontal)o.rotation.x=Math.PI/2;return o;
 }
 function sign(parent,txt,sub,x,y,z,w,h,c='#e4ecf6'){
  const image=document.createElement('canvas');image.width=420;image.height=115;const a=image.getContext('2d');
  a.fillStyle=c;a.font='bold 47px Consolas, monospace';a.fillText(txt,20,57);
  a.globalAlpha=.68;a.font='25px Consolas, monospace';a.fillText(sub,21,94);
  const tx=new T.CanvasTexture(image);tx.colorSpace=T.SRGBColorSpace;
  const m=new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false});return mount(parent,new T.PlaneGeometry(w,h),m,x,y,z);
 }
 const shadowMap=(()=>{const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
 const r=g.createRadialGradient(48,48,2,48,48,47);r.addColorStop(0,'rgba(0,2,6,.94)');r.addColorStop(.45,'rgba(0,2,6,.78)');r.addColorStop(1,'rgba(0,2,6,0)');g.fillStyle=r;g.fillRect(0,0,96,96);return new T.CanvasTexture(c)})();
 function shadow(parent,x,y,z,rx,rz,opacity){const m=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,opacity});const o=mount(parent,new T.PlaneGeometry(rx,rz),m,x,y,z);o.rotation.x=-Math.PI/2;return o}
 shadow(root,0,-.565,.045,1.95,1.21,.72);
 shadow(root,0,-.562,.05,1.755,1.04,.66);
 box(root,obs,1.65,.065,.93,0,-.524,.04,.026);
 // The bearing decks have real openings. A dark decal over a solid plate
 // would occlude the captured ball when inspected from the outlet camera.
 function deck(parent,material,w,h,d,y,z,holes){
  const face=new T.Shape();
  face.moveTo(-w/2,-d/2);face.lineTo(w/2,-d/2);face.lineTo(w/2,d/2);face.lineTo(-w/2,d/2);face.closePath();
  for(const x of holes){
   const cut=new T.Path();cut.absarc(x,z-.23,.055,0,Math.PI*2,true);face.holes.push(cut);
  }
  const mesh=new T.ExtrudeGeometry(face,{depth:h,bevelEnabled:false,curveSegments:24});
  mesh.rotateX(-Math.PI/2);return mount(parent,mesh,material,0,y-h/2,z);
 }
 box(root,graphite,1.63,.038,.863,0,-.484,.012,.014);
 box(root,titanium,1.628,.019,.853,0,-.459,.015,.006);
 box(root,dark,1.60,.176,.59,0,-.374,-.108,.03);
 box(root,gasket,1.545,.009,.858,0,-.442,.012,.003);
 const holes=CENTER.map(x=>x+.15);
 deck(root,titanium,1.62,.038,.887,-.270,.041,holes);
 deck(root,gasket,1.55,.031,.843,-.249,.041,holes);
 for(const [x,w] of [[-.584,.40],[.147,.56],[.746,.073]])box(root,obs,w,.120,.032,x,-.367,.474,.010);
 for(const [x,w] of [[-.587,.35],[.147,.51],[.746,.05]]){
  box(root,steel,w,.004,.008,x,-.317,.496,.001);
  box(root,gasket,w,.004,.008,x,-.425,.495,.001);
 }
 for(const x of [-.759,-.447,.427,.758]){
  const fastener=disk(root,screw,.010,.006,x,-.350,.498,18);fastener.rotation.x=Math.PI/2;
  box(root,obs,.011,.0017,.001,x,-.350,.502,0).rotation.z=.58;
 }
 box(root,graphite,.333,.084,.022,0,-.401,.49,.007);
 box(root,obs,.298,.062,.011,0,-.401,.505,.004);
 sign(root,'OBSIDIAN','DUAL CHAMBER / 02',.006,-.400,.512,.248,.068);
 for(const x of [-.66,.66]){
  for(let i=0;i<5;i++){
   const xx=x+(i-4)*.015;
   box(root,gasket,.010,.053,.012,xx,-.396,.487,.002);
   box(root,titanium,.006,.044,.012,xx,-.394,.497,.001);
  }
  for(let i=0;i<3;i++)box(root,indicator,.006,.004,.002,x+(i-1)*.015,-.432,.502,.00065);
  for(const z of [-.30,.38]){disk(root,obs,.061,.052,x,-.537,z);disk(root,titanium,.047,.015,x,-.558,z);}
 }
 // The transparent panels have volume and polished bevels. Do not move the inner faces (±.300 m).
 const face=new T.MeshPhysicalMaterial({color:0xe6edf9,metalness:0,roughness:.070,transmission:0,thickness:.051,attenuationDistance:1.65,attenuationColor:new T.Color(0xd6e8f8),transparent:true,opacity:0.079,depthWrite:false,ior:1.46,clearcoat:1,clearcoatRoughness:.052,envMapIntensity:1.18});
 const facet=new T.MeshPhysicalMaterial({color:0xd6e8f8,metalness:0,roughness:.085,transmission:0,thickness:.044,attenuationDistance:1.6,attenuationColor:new T.Color(0xe6edf9),transparent:true,opacity:0.47,depthWrite:false,ior:1.46,clearcoat:1,clearcoatRoughness:.049,envMapIntensity:1.24});
 const glass=[face,facet];
 const ballGeo=new T.SphereGeometry(.025,24,16), decalGeo=new T.CircleGeometry(.0145,32);
 const chambers=CENTER.map((x,i)=>{
  const g=new T.Group();g.position.x=x;root.add(g);
  const led=emit(0x9ba9bc,.12), pulse=emit(signal,0), alloy=mat(0x65707d,.80,.29,{roughnessMap:brush});
  deck(g,gasket,.659,.029,.660,-.239,0,[.15]);
  deck(g,graphite,.630,.018,.630,-.228,0,[.15]);
  deck(g,titanium,.649,.012,.650,-.223,0,[.15]);
  deck(g,obs,.588,.006,.588,-.225,0,[.15]);
  for(const xx of [-.328,.328])for(const zz of [-.328,.328]){
   box(g,titanium,.058,.05,.058,xx,-.230,zz,.010);
   disk(g,steel,.012,.006,xx,-.198,zz,8);
  }
  const rotors=[];
  for(const sign of [-1,1]){
   const x=sign*.136,z=-.055;
   disk(g,gasket,.112,.012,x,-.222,z);disk(g,alloy,.105,.010,x,-.214,z);
   torus(g,titanium,.091,.002,x,-.205,z,true);
   const wheel=new T.Group();wheel.position.set(x,-.203,z);g.add(wheel);rotors.push(wheel);
   for(let j=0;j<6;j++){const a=j*Math.PI/3,o=box(wheel,titanium,.047,.003,.006,.063*Math.sin(a),0,.063*Math.cos(a),.001);o.rotation.y=a+Math.PI/2}
   disk(wheel,steel,.024,.007,0,.001,0);
  }
  const low=-.218,top=.310;
  for(const z of [-.326,.326])box(g,glass,.704,top-low,.052,0,(top+low)/2,z,.009);
  for(const x of [-.326,.326])box(g,glass,.600,top-low,.052,x,(top+low)/2,0,.0085).rotation.y=Math.PI/2;
  box(g,glass,.700,.700,.048,0,.334,0,.011).rotation.x=-Math.PI/2;
  for(const x of [-.325,.325])box(g,gasket,.030,.005,.601,x,-.220,0,.0014);
  for(const z of [-.327,.327])box(g,gasket,.679,.005,.024,0,-.220,z,.0014);
  box(g,alloy,.29,.040,.03,-.12,.327,.281,.006);
  sign(g,i?'B / 16':'A / 33','BOROSILICATE',-.104,.325,.301,.202,.057,'#e4ecf4');
  box(g,led,.026,.004,.003,-.238,.336,.300,.001);
  torus(g,titanium,.061,.006,.15,-.215,.23,true);
  torus(g,led,.052,.0028,.15,-.214,.23,true);
  // The two runners are physically separated at the front. No opaque cap or inset.
  const slope=t=>pos(.15,-.300-.152*t,.230+.360*t);
  for(const sign of [-1,1]){
   const path=new T.CatmullRomCurve3([pos(.15+sign*.035,-.248,.23),...[0,.12,.5,.88,1].map(t=>slope(t).add(pos(sign*.035,-.005,0)))]);
   mount(g,new T.TubeGeometry(path,32,.005,10,false),steel,0,0,0);
   const strip=new T.CatmullRomCurve3([0,.5,1].map(t=>slope(t).add(pos(sign*.042,-.007,0))));
   mount(g,new T.TubeGeometry(strip,16,.0018,8,false),led,0,0,0);
   box(g,alloy,.024,.091,.078,.15+sign*.058,-.437,.52,.008);
   box(g,steel,.011,.020,.014,.15+sign*.058,-.435,.561,.003);
   box(g,led,.0035,.011,.003,.15+sign*.058,-.435,.569,.001);
  }
  for(let n=0;n<10;n++){
   const v=slope(.08+n*.092);
   box(g,graphite,.075,.005,.012,.15,v.y-.031,v.z,.002).rotation.x=.40;
  }
  const lip=slope(RING_AT);
  torus(g,dark,.042,.008,.15,lip.y,lip.z);
  torus(g,titanium,.040,.005,.15,lip.y,lip.z+.006);
  torus(g,led,.034,.0021,.15,lip.y,lip.z+.010);
  const outletSignal=torus(g,pulse,.035,.0032,.15,lip.y,lip.z+.012);outletSignal.visible=false;
  box(g,dark,.171,.027,.154,.15,-.494,.562,.008);
  box(g,titanium,.145,.007,.144,.15,-.481,.562,.003);
  box(g,gasket,.092,.003,.074,.15,-.478,.596,.001);
  box(g,led,.108,.003,.005,.15,-.490,.641,.001);
  for(const dx of [-.060,.060])box(g,alloy,.013,.021,.127,.15+dx,-.469,.57,.005);
  return {g,rotors,outletSignal,balls:[],last:null,led,pulse};
 });
 function ball(parent,i,num){
  const m=new T.MeshPhysicalMaterial({color:colors[i],metalness:.10,roughness:.26,clearcoat:.66,clearcoatRoughness:.13});
  const o=mount(parent,ballGeo,m,0,0,0);
  const texture=document.createElement('canvas');texture.width=56;texture.height=56;
  const a=texture.getContext('2d');a.fillStyle='#f8fafc';a.beginPath();a.arc(28,28,26.5,0,Math.PI*2);a.fill();
  a.fillStyle='#14191f';a.font='bold 31px Arial';a.textAlign='center';a.textBaseline='middle';a.fillText(String(num).padStart(2,'0'),28,29);
  const t=new T.CanvasTexture(texture);t.colorSpace=T.SRGBColorSpace;
  const lab=mount(o,decalGeo,new T.MeshBasicMaterial({map:t,alphaTest:.33,transparent:false,depthWrite:true,toneMapped:false}),0,0,.0218);
  const stamp=shadow(parent,0,-.219,0,.083,.083,0.6);
  return {o,lab,stamp};
 }
 function coordinates(obj,p,twist,cameraQ){
  obj.o.position.set(p.x,p.y,p.z);
  obj.lab.quaternion.copy(cameraQ);
  obj.lab.position.copy(pos(0,0,.02512).applyQuaternion(cameraQ));
  obj.lab.rotateZ(twist);
  obj.stamp.position.x=p.x;obj.stamp.position.z=p.z;
  obj.stamp.material.opacity=cap(.62-(p.y+.2)*3,0,.62);
 }
 for(let k=0;k<2;k++){
  const c=chambers[k];c.balls=Array.from({length:k?16:33},(_,i)=>ball(c.g,k,i+1));c.last=c.balls.map(b=>({o:ball(c.g,k,c.balls.indexOf(b)+1).o}));c.last.forEach(e=>{const stamp=c.g.children[c.g.children.indexOf(e.o)+1];stamp.visible=false;e.o.visible=false});
 }

 function polygonProfile(points,depth,bevel,m,x,y,z){
  const sh=new T.Shape();points.forEach(([u,v],i)=>i?sh.lineTo(u,v):sh.moveTo(u,v));sh.closePath();
  const geo=new T.ExtrudeGeometry(sh,{depth,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:1,steps:1});
  geo.translate(0,0,-depth/2);return mount(root,geo,m,x,y,z);
 }
 function quartzBridge(m,w,d,h,top,z,r){
  const sh=new T.Shape(),x=w*.5,q=d*.5;
  sh.moveTo(-x+r,-q);sh.lineTo(x-r,-q);sh.quadraticCurveTo(x,-q,x,-q+r);sh.lineTo(x,q-r);
  sh.quadraticCurveTo(x,q,x-r,q);sh.lineTo(-x+r,q);sh.quadraticCurveTo(-x,q,-x,q-r);
  sh.lineTo(-x,-q+r);sh.quadraticCurveTo(-x,-q,-x+r,-q);sh.closePath();
  const bevel=.009,geo=new T.ExtrudeGeometry(sh,{depth:h-2*bevel,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:4,curveSegments:12,steps:1});
  geo.rotateX(-Math.PI/2);return mount(scene,geo,m,0,top-h+bevel,z);
 }
 function finishGround(p, set, material){
  const g=[];
  const gg=new T.BufferGeometry(),idx=[];
  p.forEach(([y,z],i)=>{g.push(-8.5,y,z,8.5,y,z);if(i){const x=2*(i-1),q=2*i;idx.push(x,x+1,q,q,x+1,q+1)}});
  gg.setAttribute('position',new T.Float32BufferAttribute(g,3));gg.setIndex(idx);gg.computeVertexNormals();
  const mesh=mount(set,gg,material,0,0,0);mesh.receiveShadow=true;return mesh;
 }
 function reduceFloor(material,night){
  material.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRoom;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRoom=vec3(modelMatrix*vec4(transformed,1.));');
   const desc=night?
    'float halo=exp(-pow((vRoom.x-1.2)*.76,2.)-pow((vRoom.y-.06)*.64,2.));diffuseColor.rgb*=mix(.37,.68,halo);':
    'float halo=exp(-pow((vRoom.x-.94)*.49,2.)-pow((vRoom.y-.17)*.52,2.));diffuseColor.rgb*=mix(.68,1.,halo);';
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vRoom;').replace('#include <color_fragment>','#include <color_fragment>\n'+desc);
  };
 }
 function cavityRing(m, x,z,outer, inner,y,dep,rim){
  const w=outer[0]*.5,h=outer[1]*.5,iw=inner[0]*.5,ih=inner[1]*.5,ir=.105;
  const sh=new T.Shape();sh.moveTo(-w,-h);sh.lineTo(w,-h);sh.lineTo(w,h);sh.lineTo(-w,h);sh.closePath();
  const hole=new T.Path();hole.moveTo(-iw+ir,-ih);hole.quadraticCurveTo(-iw,-ih,-iw,-ih+ir);hole.lineTo(-iw,ih-ir);
  hole.quadraticCurveTo(-iw,ih,-iw+ir,ih);hole.lineTo(iw-ir,ih);hole.quadraticCurveTo(iw,ih,iw,ih-ir);
  hole.lineTo(iw,-ih+ir);hole.quadraticCurveTo(iw,-ih,iw-ir,-ih);hole.closePath();
  sh.holes.push(hole);const geo=new T.ExtrudeGeometry(sh,{depth:dep,bevelEnabled:true,bevelThickness:rim,bevelSize:rim,bevelSegments:3,curveSegments:12});
  return mount(scene,geo,m,x,y,z);
 }


 const floorMat=new T.MeshPhysicalMaterial({color:0x151b26,metalness:.085,roughness:.71,clearcoat:.017,clearcoatRoughness:.59,envMapIntensity:.19});
 reduceFloor(floorMat,true);
 finishGround([[-.571,7],[-.571,-1.74],[-.50,-1.92],[-.32,-2.04],[3.34,-2.04]],scene,floorMat);
 const ceramic=new T.MeshPhysicalMaterial({color:0x10141c,metalness:.04,roughness:.46,clearcoat:.27,clearcoatRoughness:.24,envMapIntensity:.60});
 const ink=mat(0x161d27,.05,.73);
 const rim=mat(0x242f40,.14,.77,{envMapIntensity:.22});
 // Thick recess in two pieces. The deep rear reads as one dark plane; no LED pictogram or painted outline.
 const space=cavityRing(ceramic,-.13,-1.47,[7.50,3.77],[3.48,2.50],.67,.41,.032);space.receiveShadow=true;
 const shade=cavityRing(rim,-.03,-2.04,[7.0,3.40],[3.21,2.31],.55,.14,.025);shade.receiveShadow=true;
 const barrier=box(scene,ink,6.70,3.07,.055,0,.78,-2.22,.013);barrier.receiveShadow=true;
 const under=box(scene,mat(0x17191e,.06,.72),1.73,.038,.90,0,-.552,.027,.014);under.castShadow=true;under.receiveShadow=true;
 // One darker ceramic front shell, countersunk around a solid bevelled titanium insert.
 const tm=new T.MeshPhysicalMaterial({color:0x8f9bab,metalness:.86,roughness:.32,roughnessMap:brush,clearcoat:.19,clearcoatRoughness:.22,envMapIntensity:1.18});
 const inside=mat(0x202936,.62,.37,{roughnessMap:brush});
 const outerC=[[-.226,.066],[.194,.066],[.227,.038],[.216,-.047],[.190,-.066],[-.209,-.066],[-.235,-.041],[-.235,.041]];
 const insideC=[[-.195,.045],[.178,.045],[.198,.028],[.192,-.039],[-.183,-.044],[-.200,-.033]];
 polygonProfile(outerC,.022,.008,ceramic,-.566,-.367,.491);
 polygonProfile(insideC,.018,.007,tm,-.561,-.363,.508);
 polygonProfile([[-.171,.031],[.153,.031],[.175,.019],[.162,-.026],[-.168,-.027]],.005,.002,inside,-.563,-.363,.523);
 for(let j=0;j<14;j++){
  const x=-.708+j*.0215;const slot=box(root,obs,.010,.037,.006,x,-.364,.528,.0019);slot.rotation.z=-.34;
  const lit=box(root,tm,.0023,.028,.004,x-.003,-.362,.531,.0006);lit.rotation.z=-.34;
 }
 box(root,emit(0xeac28e,.29),.013,.002,.002,-.728,-.414,.532,.0004);
 const spot=new T.SpotLight(0xe2ecf8,24,8,.34,.96,2);spot.position.set(2.44,1.55,.65);spot.target.position.set(.48,-.18,.12);scene.add(spot,spot.target);

 root.traverse(o=>{if(o.isMesh&&!Array.isArray(o.material)&&!o.material.transparent){o.castShadow=true;if(!o.material.map)o.receiveShadow=true}});
 let cw,ch,focus=-2;
 function render(world,active,stage,close=false){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const next=close?stage:-1;
  if(w!==cw||h!==ch||focus!==next){
   if(w!==cw||h!==ch){
    cw=w;ch=h;gl.setPixelRatio(Math.min(devicePixelRatio||1,1.75));gl.setSize(w,h,false);camera.aspect=w/h;
   }
   focus=next;
   if(close){
    const x=CENTER[stage]+.15,d=Math.max(.85,.66/(w/h));
    camera.position.set(x+.32*d,-.350+.14*d,.414+.95*d);
    camera.lookAt(x,-.35,.414);
   }else{
    const d=Math.max(3.14,3.86/(w/h)); camera.fov=30;camera.position.set(.61*d/3.14,.596*d/3.14,d);
    camera.lookAt(-.012,-.239,.045);
   }
   camera.updateProjectionMatrix();
  }
  for(let k=0;k<2;k++){
   const C=chambers[k],W=world[k],on=active&&stage===k;
   C.rotors.forEach((r,i)=>r.rotation.y=W.t*(i?-7.4:7.4));
   C.led.emissiveIntensity=on?.30:.09;
   const age=W.last?.age, ring=Number.isFinite(age)?cap(1-Math.abs(age-PASS_TIME-.024)/.105,0,1):0;
   C.outletSignal.visible=ring>.10;C.pulse.emissiveIntensity=ring*2.2;
   for(const p of W.balls){
    const b=C.balls[p.number-1];b.o.visible=b.stamp.visible=p.alive;
    if(p.alive)coordinates(b,p,Math.sin(W.t*6+p.number)*.73,camera.quaternion);
   }
   for(const e of C.last)e.o.visible=false;
   if(W.last&&W.last.age<TRAVEL){
    const e=C.last[W.last.number-1].o;e.visible=true;e.position.set(...trajectory(W.last));
    e.children[0].quaternion.copy(camera.quaternion);e.children[0].position.copy(pos(0,0,.02512).applyQuaternion(camera.quaternion));e.children[0].rotateZ(Math.sin(W.last.age*14)*.85*Math.max(0,1-W.last.age/TRAVEL));
   }
  }
  gl.render(scene,camera);
 }
 return {render,scene,camera,exposure:1.135};
}
