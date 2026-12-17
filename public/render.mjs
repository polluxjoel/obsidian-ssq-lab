import * as T from './three.mjs';

export const CENTER=[-.393,.393];
export const TRAVEL=.84, gate=[.15,-.20,.23], exit=[.15,-.452,.59];
// Crossing time of the illuminated outlet, as a fraction of the recorded post-capture motion.
export const RING_AT=.89, PASS_TIME=TRAVEL*(.24+.64*RING_AT);
const colors=[0xd93d36,0x2371ec], signals=[0xff805d,0x76b8ff];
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
export function renderer(canvas){
 const gl=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
 gl.setClearColor(0x000000,0);gl.toneMapping=T.ACESFilmicToneMapping;gl.toneMappingExposure=1.28;
 gl.transmissionResolutionScale=.6;
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(31,1,.1,16);
 const root=new T.Group();scene.add(root);
 const gen=new T.PMREMGenerator(gl), env=new T.Scene();env.background=new T.Color(0x293a46);
 function panel(w,h,x,y,z,strength,c,target=[0,0,0]){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:c,side:T.DoubleSide}));
  mesh.material.color.multiplyScalar(strength);mesh.position.set(x,y,z);mesh.lookAt(...target);env.add(mesh);
 }
 panel(2.8,1.2,-2.2,3.2,2.4,4.7,0xe3fff2);
 panel(.32,3.7,2.25,1.25,2.35,5.0,0xb8d8ff);
 panel(4,.42,0,2.1,-2.6,5.6,0x8bdcd3);
 panel(3.1,.25,-.7,-.5,2.9,1.6,0xd8ebf2);
 panel(.30,2.8,-2.35,.9,1.7,2.3,0xf7d2a7);
 const reflection=gen.fromScene(env,.04,.1,20);
 scene.environment=reflection.texture;
 gen.dispose();env.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
 scene.add(new T.HemisphereLight(0xd9f3ff,0x253640,1.75));
 for(const [x,y,z,i,c] of [[-2,3,2,3.25,0xffefe1],[2,.8,1,1.4,0x8baeff],[0,2,-2,2.2,0x86f5d1]]){
  const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);
 }
 const mat=(color,metalness=.7,roughness=.3,o={})=>new T.MeshStandardMaterial({color,metalness,roughness,...o});
 const emit=(color,intensity=1)=>mat(color,.23,.30,{emissive:color,emissiveIntensity:intensity});
 const dark=mat(0x1e2528,.87,.36), graphite=mat(0x39434a,.83,.39), titanium=mat(0x87949a,.87,.23), steel=mat(0xd5ddda,.81,.24), obs=mat(0x10191b,.54,.42), gasket=mat(0x172225,.12,.62), jade=emit(0x81ecbf,.75);
 const silver=mat(0xc2ece6,.34,.15);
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
 function sign(parent,txt,sub,x,y,z,w,h,c='#bde8da'){
  const image=document.createElement('canvas');image.width=420;image.height=115;const a=image.getContext('2d');
  a.fillStyle=c;a.font='bold 47px Consolas, monospace';a.fillText(txt,20,57);
  a.globalAlpha=.68;a.font='25px Consolas, monospace';a.fillText(sub,21,94);
  const tx=new T.CanvasTexture(image);tx.colorSpace=T.SRGBColorSpace;
  const m=new T.MeshBasicMaterial({map:tx,transparent:true,depthWrite:false});return mount(parent,new T.PlaneGeometry(w,h),m,x,y,z);
 }
 const shadowMap=(()=>{const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
 const r=g.createRadialGradient(48,48,2,48,48,47);r.addColorStop(0,'rgba(0,3,5,.94)');r.addColorStop(.45,'rgba(0,4,8,.72)');r.addColorStop(1,'rgba(0,4,8,0)');g.fillStyle=r;g.fillRect(0,0,96,96);return new T.CanvasTexture(c)})();
 function shadow(parent,x,y,z,rx,rz,opacity){const m=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,opacity});const o=mount(parent,new T.PlaneGeometry(rx,rz),m,x,y,z);o.rotation.x=-Math.PI/2;return o}
 shadow(root,0,-.564,.07,2.33,1.36,.95);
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
 box(root,titanium,1.62,.035,.85,0,-.480,.008,.014);
 box(root,dark,1.60,.176,.57,0,-.374,-.11,.03);
 const holes=CENTER.map(x=>x+.15);
 deck(root,titanium,1.62,.038,.887,-.270,.041,holes);
 deck(root,gasket,1.55,.031,.843,-.249,.041,holes);
 for(const [x,w] of [[-.584,.40],[.147,.56],[.746,.073]])box(root,obs,w,.120,.032,x,-.367,.474,.010);
 for(const [x,w] of [[-.587,.35],[.147,.51],[.746,.05]])box(root,jade,w,.005,.009,x,-.314,.496,.001);
 box(root,graphite,.333,.084,.022,0,-.401,.49,.007);
 box(root,obs,.298,.062,.011,0,-.401,.505,.004);
 sign(root,'OBSIDIAN','DUAL EXTRACTION / 02',.006,-.400,.512,.248,.068);
 for(const x of [-.66,.66]){
  for(let i=0;i<9;i++)box(root,titanium,.010,.047,.012,x+(i-4)*.015,-.396,.485,.002);
  for(const z of [-.30,.38]){disk(root,obs,.061,.052,x,-.537,z);disk(root,titanium,.047,.015,x,-.558,z);}
 }
 const glass=new T.MeshPhysicalMaterial({color:0x92c5c3,metalness:.22,roughness:.15,transparent:true,opacity:.15,depthWrite:false,
   ior:1.46,clearcoat:1,clearcoatRoughness:.065,envMapIntensity:1.39});
 const glassEdge=new T.MeshPhysicalMaterial({color:0x9cdbd5,metalness:.18,roughness:.18,transparent:true,opacity:.53,depthWrite:false,clearcoat:1,envMapIntensity:1.3});
 const glint=new T.MeshBasicMaterial({color:0xdffcf8,transparent:true,opacity:.56,depthWrite:false});
 const pale=new T.MeshBasicMaterial({color:0x8debdc,transparent:true,opacity:.20,depthWrite:false});
 const ballGeo=new T.SphereGeometry(.025,24,16), decalGeo=new T.CircleGeometry(.0145,32);
 const chambers=CENTER.map((x,i)=>{
  const g=new T.Group();g.position.x=x;root.add(g);
  const led=emit(signals[i],.85), alloy=mat(i?0x526273:0x635b53,.8,.27);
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
  for(const z of [-.312,.312])box(g,glass,.650,.535,.024,0,.0425,z,.005);
  for(const x of [-.312,.312])box(g,glass,.024,.535,.600,x,.0425,0,.005);
  box(g,glass,.648,.024,.648,0,.322,0,.006);
  for(const y of [-.223,.333])for(const q of [-.322,.322]){
   box(g,glassEdge,.650,.009,.012,0,y,q,.003);
   box(g,glassEdge,.012,.009,.650,q,y,0,.003);
  }
  for(const x of [-.321,.321])for(const z of [-.321,.321]){
   box(g,glassEdge,.012,.544,.011,x,.052,z,.003);
   box(g,glint,.0018,.478,.002,x,.077,z+.008,.0005);
  }
  box(g,glint,.605,.002,.002,0,.336,.322,.0005);
  box(g,pale,.003,.365,.002,-.287,.091,.326,.0005);
  box(g,pale,.0016,.365,.002,-.276,.091,.326,.0005);
  for(let n=0;n<9;n++){box(g,pale,n%4===0?.024:.012,.002,.002,.267,-.116+n*.039,.325,.0005)}
  box(g,alloy,.29,.040,.03,-.12,.327,.281,.006);
  sign(g,i?'B / 16':'A / 33','BOROSILICATE',-.107,.325,.299,.202,.058,i?'#b8dbff':'#ffe3d3');
  box(g,led,.026,.004,.003,-.238,.336,.300,.001);
  torus(g,titanium,.061,.006,.15,-.215,.23,true);
  const gateLight=torus(g,led,.052,.0028,.15,-.214,.23,true);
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
  torus(g,led,.034,.002,.15,lip.y,lip.z+.010);
  box(g,dark,.171,.027,.154,.15,-.494,.562,.008);
  box(g,titanium,.145,.007,.144,.15,-.481,.562,.003);
  box(g,gasket,.092,.003,.074,.15,-.478,.596,.001);
  box(g,led,.108,.003,.005,.15,-.490,.641,.001);
  for(const dx of [-.060,.060])box(g,alloy,.013,.021,.127,.15+dx,-.469,.57,.005);
  return {g,rotors,gateLight,balls:[],last:null,led};
 });
 function ball(parent,i,num){
  const m=new T.MeshPhysicalMaterial({color:colors[i],metalness:.10,roughness:.26,clearcoat:.66,clearcoatRoughness:.13});
  const o=mount(parent,ballGeo,m,0,0,0);
  const texture=document.createElement('canvas');texture.width=56;texture.height=56;
  const a=texture.getContext('2d');a.fillStyle='#fff4df';a.beginPath();a.arc(28,28,26.5,0,Math.PI*2);a.fill();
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
 let cw,ch,focus=-2;
 function render(world,active,stage,close=false){
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const next=close?stage:-1;
  if(w!==cw||h!==ch||focus!==next){
   if(w!==cw||h!==ch){
    cw=w;ch=h;gl.setPixelRatio(Math.min(devicePixelRatio||1,1.55));gl.setSize(w,h,false);camera.aspect=w/h;
   }
   focus=next;
   if(close){
    const x=CENTER[stage]+.15,d=Math.max(.85,.66/(w/h));
    camera.position.set(x+.32*d,-.350+.14*d,.414+.95*d);
    camera.lookAt(x,-.35,.414);
   }else{
    const d=Math.max(2.76,3.30/(w/h));camera.position.set(.79*d/3,.93*d/3,2.86*d/3);
    camera.lookAt(-.006,-.112,.025);
   }
   camera.updateProjectionMatrix();
  }
  for(let k=0;k<2;k++){
   const C=chambers[k],W=world[k],on=active&&stage===k;
   C.rotors.forEach((r,i)=>r.rotation.y=W.t*(i?-7.4:7.4));
   C.led.emissiveIntensity=on?1.65:.65;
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
 return render;
}
export function fallback(canvas){
 const g=canvas.getContext('2d');
 return (W,active,stage=0,close=false)=>{
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const d=Math.min(devicePixelRatio||1,2);if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){canvas.width=Math.round(w*d);canvas.height=Math.round(h*d)}
  g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);
  const u=close?Math.min(w/.63,h/.47):Math.min(w/1.93,h/1.12);
  const p=close?(x,y,z)=>[w*.50+(x-CENTER[stage]-.15+(z-.414)*.22)*u,h*.48-(y+.35-(z-.414)*.29)*u]:(x,y,z)=>[w*.50+(x+z*.22)*u,h*.47-(y-z*.29)*u];
  const region=(v,fill,stroke)=>{g.beginPath();v.forEach(([x,y],j)=>j?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.stroke()};
  const row=(x,y,z)=>[p(x-.33,y,z),p(x+.33,y,z),p(x+.33,y-.56,z),p(x-.33,y-.56,z)];
  for(let k=0;k<2;k++){
   if(close&&k!==stage)continue;
   const x=CENTER[k],o=W[k],front=row(x,.325,.32),back=row(x,.325,-.32),col=k?'#8ecaed':'#f78573';
   region(back,'#213b4166','#8dcbc873');
   region([front[0],front[1],back[1],back[0]],'#b3dbd92b','#cff9f0a8');
   const A=p(x-.36,-.24,.4),B=p(x+.36,-.54,.4);const m=g.createLinearGradient(0,A[1],0,B[1]);m.addColorStop(0,'#acbdbb');m.addColorStop(.08,'#33444a');m.addColorStop(.28,'#152326');m.addColorStop(.9,'#344546');m.addColorStop(1,'#0d191e');g.fillStyle=m;g.fillRect(A[0],A[1],B[0]-A[0],B[1]-A[1]);g.fillStyle=col;g.fillRect(A[0]+7,A[1]+8,B[0]-A[0]-14,2);
   function draw(q){
    const [a,b]=p(x+q.x,q.y,q.z),r=.024*u;const rg=g.createRadialGradient(a-r*.32,b-r*.40,r*.10,a,b,r);rg.addColorStop(0,'#fff1e0');rg.addColorStop(.31,col);rg.addColorStop(1,k?'#315487':'#702923');
    g.fillStyle=rg;g.beginPath();g.arc(a,b,r,0,Math.PI*2);g.fill();g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='bold '+Math.max(6,r*.78)+'px Consolas';g.fillText(String(q.number).padStart(2,'0'),a,b);
   }
   o.balls.filter(q=>q.alive).sort((a,b)=>a.z-b.z).forEach(draw);
   region(front,'#a5eee61b','#cef9f3a8');
   const ray=(a,b,color,thick)=>{
    g.beginPath();g.moveTo(...a);g.lineTo(...b);g.lineWidth=thick*u;
    g.strokeStyle=color;g.stroke();g.lineWidth=1;
   };
   const outlet=p(x+.15,-.435,.55);
   g.fillStyle='#0b171f';g.beginPath();g.arc(...outlet,.046*u,0,Math.PI*2);g.fill();
   for(const dx of [-.036,.036]){
    const pt=(y,z)=>p(x+.15+dx,y,z);
    ray(pt(-.21,.23),pt(-.30,.23),'#aabbc3',.006);
    ray(pt(-.30,.23),pt(-.452,.59),'#afc0c9',.006);
   }
   g.beginPath();g.arc(...outlet,.041*u,0,Math.PI*2);g.lineWidth=.005*u;g.strokeStyle=col;g.stroke();g.lineWidth=1;
   ray(p(x+.08,-.48,.59),p(x+.22,-.48,.59),'#97a8af',.012);
   ray(p(x+.10,-.492,.59),p(x+.20,-.492,.59),col,.003);
   if(o.last&&o.last.age<TRAVEL){const [x,y,z]=trajectory(o.last);draw({x,y,z,number:o.last.number})}
  }
 };
}
