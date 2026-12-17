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
export function makeGallery(canvas,gl,palette="marble"){
 const olive=palette==="olive";
 const scene=new T.Scene(), camera=new T.PerspectiveCamera(30,1,.1,16);
 const root=new T.Group();scene.add(root);
 const gen=new T.PMREMGenerator(gl), env=new T.Scene();env.background=new T.Color(0x55514d);
 function panel(w,h,x,y,z,strength,c,target=[0,0,0]){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:c,side:T.DoubleSide}));
  mesh.material.color.multiplyScalar(strength);mesh.position.set(x,y,z);mesh.lookAt(...target);env.add(mesh);
 }
 for(const fill of [[4.35,2.8,0.42,4.2,1.15,4.6,0xfff9f3],[0.28,3.1,-2.22,1.45,2.1,2.8,0xe7f2fb],[3.25,0.45,0.5,2.63,-2.25,4.4,0xfaf8f3],[1.75,0.64,2.22,1.49,1.85,1.2,0xfef2e5],[2.8,0.22,-0.82,-0.35,2.9,1.5,0xe4eaf1]])panel(...fill);
 panel(4.2,1.46,-.36,-.58,3.12,1.24,0xf8f9fc,[0,-.35,.465]);
 const reflection=gen.fromScene(env,.04,.1,20);
 scene.environment=reflection.texture;
 gen.dispose();env.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});
 scene.add(new T.HemisphereLight(...[0xf4f1eb,0x67635c,1.14]));
let keyId=0;for(const [x,y,z,i,c] of [[1.45,4.02,1.69,3.16,0xfff9f3],[-2.4,1.06,1.72,1.15,0xe6f0fa],[0.2,2.32,-2.4,1.95,0xe5eff9]]){
  const l=new T.DirectionalLight(c,i);l.position.set(x,y,z);scene.add(l);
  if(keyId++===0){l.castShadow=true;l.shadow.mapSize.set(2048,2048);l.shadow.camera.left=-2.55;l.shadow.camera.right=2.55;l.shadow.camera.top=2.38;l.shadow.camera.bottom=-2.25;l.shadow.camera.near=.10;l.shadow.camera.far=9.75;l.shadow.bias=-.00028;l.shadow.normalBias=.019;l.target.position.set(-.06,-.40,.18);scene.add(l.target)}
 }
 const mat=(color,metalness=.7,roughness=.3,o={})=>new T.MeshStandardMaterial({color,metalness,roughness,...o});
 const emit=(color,intensity=1)=>mat(color,.23,.30,{emissive:color,emissiveIntensity:intensity});
 // Micro-brushing varies only roughness, preserving a restrained neutral finish.
 const brush=(()=>{const c=document.createElement("canvas");c.width=128;c.height=64;const a=c.getContext("2d");
 for(let y=0;y<64;y++){const v=Math.round(200+7*Math.sin(y*2.39996)+5*Math.cos(y*1.1606));a.fillStyle="rgb("+v+","+v+","+v+")";a.fillRect(0,y,128,1)}
 const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(1,2);tex.anisotropy=4;return tex})();
 const workingFinish=()=>{ const field=brush; return {carriage:new T.MeshPhysicalMaterial({color:0x3e4244,metalness:.57,roughness:.41,roughnessMap:field,clearcoat:.20,clearcoatRoughness:.31,envMapIntensity:.77}), bed:new T.MeshPhysicalMaterial({color:0x4b4f51,metalness:.57,roughness:.43,roughnessMap:field,clearcoat:.11,envMapIntensity:.70}), shoulders:new T.MeshPhysicalMaterial({color:0x666b69,metalness:.79,roughness:.345,roughnessMap:brush,anisotropy:.26,clearcoat:.12,clearcoatRoughness:.35,envMapIntensity:.82}), runners:new T.MeshPhysicalMaterial({color:0x727775,metalness:.86,roughness:.275,roughnessMap:brush,anisotropy:.36,clearcoat:.17,clearcoatRoughness:.259,envMapIntensity:.88})}; };
 // Experimental finishes apply to the device only. D quartz stage and scene light untouched.
 const satinRoughness=(()=>{const c=document.createElement("canvas");c.width=384;c.height=128;const g=c.getContext("2d");
  const img=g.createImageData(c.width,c.height);
  for(let y=0;y<c.height;y++){const streak=194+17*Math.sin(y*2.39996)+6*Math.sin(y*.8252);for(let x=0;x<c.width;x++){
   const j=(y*c.width+x)*4,v=Math.max(160,Math.min(225,Math.round(streak+Math.sin(x/39+y*2.8)*3)));img.data.set([v,v,v,255],j);
  }}g.putImageData(img,0,0);const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(.88,1.16);tex.anisotropy=4;return tex;})();

 // Procedural surface height and roughness in UV space; no image-space tint.
 function finishTexture(type){
 const side=256,c=document.createElement('canvas');c.width=c.height=side;const g=c.getContext('2d'),im=g.createImageData(side,side);
 function hash(x,y){let n=Math.imul(x+197,0x1b873593)^Math.imul(y+51,0x85ebca6b);n=Math.imul(n^(n>>>15),0x3d20adea);return ((n^(n>>>16))>>>0)*2.3283064365386963e-10}
 function smooth(t){return t*t*(3-2*t)}
 function grid(x,y,s){const gx=x*s/side,gy=y*s/side,X=Math.floor(gx),Y=Math.floor(gy),a=smooth(gx-X),b=smooth(gy-Y),i=(X+1)%s,j=(Y+1)%s;const p=hash(X,Y)*(1-a)+hash(i,Y)*a,q=hash(X,j)*(1-a)+hash(i,j)*a;return p*(1-b)+q*b;}
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const broad=grid(x,y,22),fine=grid(x,y,62),micro=hash(x,y),base=type==='glaze'?215:188;
  const v=Math.min(255,Math.max(0,Math.round(base+(broad-.5)*(type==='glaze'?26:47)+(fine-.5)*(type==='glaze'?12:31)+(micro-.5)*(type==='glaze'?3:9))));
  const j=4*(y*side+x);im.data[j]=im.data[j+1]=im.data[j+2]=v;im.data[j+3]=255;
 }
 g.putImageData(im,0,0);const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(type==='glaze'?2.1:2.5,type==='glaze'?2.4:3.1);tex.anisotropy=4;return tex;
}
 const glaze=finishTexture('glaze'),fire=finishTexture('fire');
 const housing=olive?new T.MeshPhysicalMaterial({color:0x758b42,metalness:.58,roughness:.385,roughnessMap:satinRoughness,anisotropy:.30,clearcoat:.28,clearcoatRoughness:.33,envMapIntensity:.88}):new T.MeshPhysicalMaterial({color:0xb8b2a7,metalness:.02,roughness:.35,roughnessMap:glaze,clearcoat:.66,clearcoatRoughness:.25,anisotropy:0,envMapIntensity:.61,bumpMap:glaze,bumpScale:.00155,ior:1.48});
 const chamfer=olive?new T.MeshPhysicalMaterial({color:0x899660,metalness:.56,roughness:.355,roughnessMap:satinRoughness,anisotropy:.23,clearcoat:.25,clearcoatRoughness:.31,envMapIntensity:.85}):new T.MeshPhysicalMaterial({color:0xc7bfb1,metalness:.03,roughness:.32,roughnessMap:glaze,clearcoat:.72,clearcoatRoughness:.20,anisotropy:0,envMapIntensity:.73,bumpMap:glaze,bumpScale:.00075,ior:1.48});
 const stampAlloy=new T.MeshPhysicalMaterial({color:0x444749,metalness:.43,roughness:.43,roughnessMap:brush,clearcoat:.13,clearcoatRoughness:.30,anisotropy:.13,envMapIntensity:.70,ior:1.48});
 const {carriage:dark,bed:plate,shoulders:titanium,runners:steel}=workingFinish();
 const graphite=mat(0x3e4242,.49,.44,{roughnessMap:brush,envMapIntensity:.71}), obs=mat(0x222424,.17,.57), gasket=mat(0x2a2d2e,.085,.65), indicator=emit(0x92a6b7,.08);
 const shell=[housing,chamfer];
 // Secondary cladding only: broad dress panels, skirt and catch carrier. Contact, apertures, tray inlay and split lines stay dark.
 function trimCoating(color,r=.48,sheen=.21,env=.78){return new T.MeshPhysicalMaterial({color,metalness:olive?.085:.18,roughness:olive?r+.05:r,roughnessMap:olive?fire:glaze,clearcoat:olive?sheen*.56:sheen,clearcoatRoughness:.33,anisotropy:0,envMapIntensity:env,bumpMap:olive?fire:glaze,bumpScale:olive?.00143:.00068})}
 const accentFront=trimCoating(olive?0xad9c81:0x887a6a),accentEdge=trimCoating(olive?0x8d7e66:0x6e6457,.52,.11,.69),accentApron=trimCoating(olive?0x978973:0x827667,.545,.09,.68),accentBearingBed=trimCoating(olive?0x837963:0x797068,.57,.07,.72);
 const accentTrayEdge=trimCoating(olive?0x96866e:0x766a5a,.46,.19,.77),accentTrayWalls=trimCoating(olive?0x96866e:0x766a5a,.54,.115,.67),accentTrayTop=trimCoating(olive?0x9c8b71:0x7b6c5f,.43,.18,.75);
 const accentCarrier=trimCoating(olive?0xab997d:0x918170,.44,.19,.78), accentTag=trimCoating(olive?0xab9c84:0x9c8e7d,.45,.12,.76);
 const frontCoatings=[accentFront,accentEdge],trayCoatings=[accentTrayEdge,accentTrayWalls],carrierCoatings=[accentCarrier,accentEdge];
 const screw=mat(0x9a9c97,.86,.286,{envMapIntensity:.90});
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
 box(root,accentApron,1.65,.065,.93,0,-.524,.04,.026);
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
 box(root,housing,1.63,.038,.863,0,-.484,.012,.010);
 box(root,chamfer,1.628,.019,.853,0,-.459,.015,.005);
 box(root,shell,1.60,.176,.59,0,-.374,-.108,.02);
 box(root,gasket,1.545,.009,.858,0,-.442,.012,.003);
 const holes=CENTER.map(x=>x+.15);
 deck(root,housing,1.62,.038,.887,-.270,.041,holes);
 // White marble carrier surrounding both raised insert decks; same geometry and holes. Thin original joints, chamber seals and bearing surfaces remain.
 const sandstone=(color,bump=.00118)=>new T.MeshPhysicalMaterial({color,metalness:0,roughness:.66,roughnessMap:fire,bumpMap:fire,bumpScale:bump,clearcoat:.065,clearcoatRoughness:.54,envMapIntensity:.40});
 const marbleCarrier=olive?sandstone(0xa99b80):carrara(32);marbleCarrier.color.setHex(olive?0xa99b80:0xa9a9a3);marbleCarrier.roughness=.49;marbleCarrier.clearcoat=.225;marbleCarrier.clearcoatRoughness=.32;marbleCarrier.envMapIntensity=.43;
 if(!olive)for(const t of [marbleCarrier.map,marbleCarrier.roughnessMap])t.repeat.set(1/1.55,1/.843);
 const marbleCarrierEdge=marbleCarrier.clone();marbleCarrierEdge.color.setHex(olive?0xada084:0xaaaba5);marbleCarrierEdge.roughness=.52;marbleCarrierEdge.clearcoat=.19;marbleCarrierEdge.envMapIntensity=.40;
 const carrierMesh=deck(root,[marbleCarrier,marbleCarrierEdge,gasket],1.55,.031,.843,-.249,.041,holes);carrierMesh.receiveShadow=true;
 // Change only material groups: preserve the original dark gasket on the cylindrical cutout walls. Position/index/UV/normals are untouched.
 const carrierGeo=carrierMesh.geometry, pCarrier=carrierGeo.getAttribute('position'), groupsCarrier=carrierGeo.groups.map(g=>({...g}));carrierGeo.clearGroups();
 for(const g of groupsCarrier){if(g.materialIndex!==1){carrierGeo.addGroup(g.start,g.count,g.materialIndex);continue}let matId=-1,start=g.start;
  for(let v=g.start;v<g.start+g.count;v+=3){const rim=Math.abs(pCarrier.getX(v))>.77498||Math.abs(pCarrier.getZ(v))>.42148,next=rim?1:2; if(next!==matId){if(matId>=0)carrierGeo.addGroup(start,v-start,matId);matId=next;start=v;}}
  carrierGeo.addGroup(start,g.start+g.count-start,matId); }
 // Three separate jackets leave two open corridors: the original post-capture rail paths pass between them.
 for(const [x,w] of [[-.580,.431],[.142,.549],[.742,.108]]){
  box(root,shell,w,.157,.060,x,-.365,.459,.011);
  box(root,frontCoatings,w-.025,.115,.024,x,-.370,.492,.008);
 }
 for(const [x,w] of [[-.585,.35],[.141,.48],[.742,.05]]){
  box(root,steel,w,.003,.008,x,-.319,.504,.001);
  box(root,gasket,w,.004,.008,x,-.425,.495,.001);
 }
 for(const x of [-.759,-.447,.427,.758]){
  const fastener=disk(root,screw,.010,.006,x,-.350,.506,18);fastener.rotation.x=Math.PI/2;
  box(root,obs,.011,.0017,.001,x,-.350,.510,0).rotation.z=.58;
 }
 box(root,accentEdge,.333,.084,.022,0,-.401,.503,.007);
 box(root,accentTag,.298,.062,.011,0,-.401,.517,.004);
 sign(root,'OBSIDIAN','DUAL CHAMBER / 02',.006,-.400,.524,.248,.068,'#22201a');
 for(const x of [-.66,.66]){
  for(let i=0;i<9;i++){
   const xx=x+(i-4)*.015;
   box(root,gasket,.010,.053,.012,xx,-.396,.487,.002);
   box(root,titanium,.006,.044,.012,xx,-.394,.497,.001);
  }
  for(let i=0;i<3;i++)box(root,indicator,.006,.004,.002,x+(i-1)*.015,-.432,.502,.00065);
  for(const z of [-.30,.38]){disk(root,obs,.061,.052,x,-.537,z);disk(root,titanium,.047,.015,x,-.558,z);}
 }
 // The transparent panels have volume and polished bevels. Do not move the inner faces (±.300 m).
 const face=new T.MeshPhysicalMaterial({color:0xe9f6f7,metalness:0,roughness:.070,transmission:0,thickness:.051,attenuationDistance:1.65,attenuationColor:new T.Color(0xcee2e8),transparent:true,opacity:0.075,depthWrite:false,ior:1.46,clearcoat:1,clearcoatRoughness:.052,envMapIntensity:1.18});
 const facet=new T.MeshPhysicalMaterial({color:0xcee2e8,metalness:0,roughness:.085,transmission:0,thickness:.044,attenuationDistance:1.6,attenuationColor:new T.Color(0xe9f6f7),transparent:true,opacity:0.48,depthWrite:false,ior:1.46,clearcoat:1,clearcoatRoughness:.049,envMapIntensity:1.24});
 const glass=[face,facet];
 // Polished yellow-gold plating only on the existing eight glass-to-carrier corner feet; dark gaskets and structural screw geometry stay in place.
 const goldClampFace=new T.MeshPhysicalMaterial({color:0xe7ad42,metalness:.88,roughness:.283,roughnessMap:brush,anisotropy:.22,clearcoat:.12,clearcoatRoughness:.345,envMapIntensity:1.04});
 const goldClampCut=new T.MeshPhysicalMaterial({color:0xeec269,metalness:.90,roughness:.247,roughnessMap:brush,anisotropy:.21,clearcoat:.16,clearcoatRoughness:.285,envMapIntensity:1.13});
 const glassGoldFoot=[goldClampFace,goldClampCut];
 // Polished Carrara finish only on the two original ball-loading deck faces. Original sidewalls, seals and working discs do not change.
 function carrara(seed){
 const side=384, canvas=()=>{const c=document.createElement('canvas');c.width=c.height=side;return c};
 const col=canvas(),sur=canvas(),gc=col.getContext('2d'),gs=sur.getContext('2d'),rgb=gc.createImageData(side,side),micro=gs.createImageData(side,side);
 const sat=(a)=>Math.min(1,Math.max(0,a)),mix=(a,b,t)=>a+(b-a)*t;
 function rand(x,y){let q=Math.imul(x+194+seed*3683,0x45d9f3b)^Math.imul(y+156,0x1b873593);q=Math.imul(q^(q>>>16),0x85ebca6b);return ((q^(q>>>15))>>>0)/4294967296}
 function noise(x,y){const X=Math.floor(x),Y=Math.floor(y),sx=x-X,sy=y-Y,u=sx*sx*(3-2*sx),v=sy*sy*(3-2*sy);return mix(mix(rand(X,Y),rand(X+1,Y),u),mix(rand(X,Y+1),rand(X+1,Y+1),u),v);}
 const sm=(x,w)=>Math.exp(-.5*(x/w)*(x/w));
 for(let n=0;n<side;n++)for(let j=0;j<side;j++){
  const x=(j+.5)/side,y=(n+.5)/side,cloud=noise(x*4+13.4,y*4+9.7),detail=noise(x*38+2,y*38+8),freckle=noise(x*117,y*122+17);
  const body=y-.38*x+.097*(noise(y*3+14,x*5+3)-.52)+.038*(noise(x*12+1,y*11-4)-.50)+.014*(noise(x*26+5,y*22+8)-.5);
  const fade=.56+.44*noise(x*5+19,y*5+9);
  const lead=sm(body-(seed%2?.286:.379),.0115)*(.4+.55*detail)+sm(body-(seed%2?.286:.379),.0046)*.63;
  const plume=sm(body-(seed%2?.307:.402)+.042*noise(y*4.1+10,x*5.1+9),.017)*.49;
  const meander=sm(body-(seed%2?.653:.705)+.034*Math.sin(6.5*x+seed*2),.0092)*.39+.25*sm(body-(seed%2?.656:.710)+.030*Math.sin(6*x+seed*2),.024);
  const wisps=sm(body-(seed%2?.324:.418)-.021*Math.sin(x*8+y*7+seed),.005)*.27*sat(3.5*(.78-x));
  const darkness=fade*(23.5*lead+18*plume+29*meander+24*wisps);
  const k=(n*side+j)*4,z=237+7*(cloud-.45)+2.7*(detail-.5)+1.4*(freckle-.5)-2.85*darkness;
  rgb.data[k]=z+.3;rgb.data[k+1]=z+1.0;rgb.data[k+2]=z+1.65;rgb.data[k+3]=255;
  const r=193+12*(cloud-.5)+3.6*(freckle-.5)+.27*darkness;
  micro.data[k]=micro.data[k+1]=micro.data[k+2]=r;micro.data[k+3]=255;
 }
 gc.putImageData(rgb,0,0);gs.putImageData(micro,0,0);
 function texture(c){const t=new T.CanvasTexture(c);t.minFilter=T.LinearMipmapLinearFilter;t.repeat.set(1/.649,1/.650);t.offset.set(.5,.5);t.anisotropy=8;return t}
 const albedo=texture(col),finish=texture(sur);albedo.colorSpace=T.SRGBColorSpace;
 return new T.MeshPhysicalMaterial({color:0xbdbdb8,map:albedo,metalness:0,roughness:.465,roughnessMap:finish,clearcoat:.29,clearcoatRoughness:.28,bumpMap:finish,bumpScale:.00010,envMapIntensity:.49,ior:1.52});
}
 const whiteMarble=olive?[sandstone(0xbdb096,.00092),sandstone(0xc0b197,.00092)]:[carrara(17),carrara(28)];
 const ballGeo=new T.SphereGeometry(.025,24,16), decalGeo=new T.CircleGeometry(.0145,32);
 const chambers=CENTER.map((x,i)=>{
  const g=new T.Group();g.position.x=x;root.add(g);
  const led=emit(0x9ba9bc,.12), pulse=emit(signal,0), alloy=dark;
  deck(g,accentEdge,.659,.029,.660,-.239,0,[.15]);
  deck(g,graphite,.630,.018,.630,-.228,0,[.15]);
  deck(g,[whiteMarble[i],plate],.649,.012,.650,-.223,0,[.15]).receiveShadow=true;
  deck(g,accentBearingBed,.588,.006,.588,-.225,0,[.15]);
  for(const xx of [-.328,.328])for(const zz of [-.328,.328]){
   box(g,olive?titanium:glassGoldFoot,.058,.05,.058,xx,-.230,zz,.010);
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
  sign(g,i?'B / 16':'A / 33','BOROSILICATE',-.104,.325,.301,.202,.057,'#dce5ec');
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
   box(g,carrierCoatings,.024,.091,.078,.15+sign*.058,-.437,.52,.008);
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
  box(g,trayCoatings,.171,.027,.154,.15,-.494,.562,.008);
  box(g,accentTrayTop,.145,.007,.144,.15,-.481,.562,.003);
  box(g,gasket,.092,.003,.074,.15,-.478,.596,.001);
  box(g,led,.108,.003,.005,.15,-.490,.641,.001);
  for(const dx of [-.060,.060])box(g,accentTrayEdge,.013,.021,.127,.15+dx,-.469,.57,.005);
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


 const ground=new T.MeshPhysicalMaterial({color:0x9b9387,metalness:0,roughness:.88,clearcoat:.025,envMapIntensity:.24});
 reduceFloor(ground,false);
 finishGround([[-.756,7],[-.756,-1.27],...Array.from({length:15},(_,i)=>{const a=(i+1)*Math.PI/30;return [-.756+1.19*(1-Math.cos(a)),-1.27-1.19*Math.sin(a)]}),[4,-2.46]],scene,ground);
 const quartz=new T.MeshPhysicalMaterial({color:0xc9c6be,metalness:0,roughness:.86,clearcoat:.021,clearcoatRoughness:.8,envMapIntensity:.21});
 const slab=quartzBridge(quartz,1.95,1.105,.094,-.570,.040,.070);slab.receiveShadow=true;slab.castShadow=true;
 // A genuinely supported carrier: the foot sits well inside the stone silhouette, revealing a real 50 mm black undercut.
 const recessed=quartzBridge(mat(0x22272b,.15,.70),1.23,.884,.099,-.658,.035,.040);recessed.castShadow=true;recessed.receiveShadow=true;
 const underside=quartzBridge(mat(0x383631,.05,.81),1.77,.94,.017,-.651,.043,.054);underside.receiveShadow=true;
 shadow(scene,0,-.753,.047,2.48,1.44,.72);
 const plaster=mat(0xb9b0a2,0,.94,{envMapIntensity:.24});
 const follow=mat(0x9e9587,0,.92);
 // Architectural return and shallow cove, not a visible luminaire or graphical surround.
 const cove=cavityRing(plaster,-.13,-2.13,[8.0,3.59],[4.29,2.28],.61,.25,.038);cove.receiveShadow=true;
 const wall=cavityRing(follow,-.13,-2.42,[8.0,3.74],[4.60,2.47],.60,.24,.027);wall.receiveShadow=true;
 const hidden=new T.SpotLight(0xfff2df,34,8,.71,.99,2.1);hidden.position.set(1.5,2.9,.53);hidden.target.position.set(-.42,.62,-2.1);scene.add(hidden,hidden.target);
 // Localised operation light changes the ring material only, not the apparent lighting of the room.
 const guideSteel=accentTag;
 const applique=polygonProfile([[-.145,.026],[.133,.026],[.15,.010],[.127,-.027],[-.145,-.027],[-.159,-.010]],.008,.003,guideSteel,-.558,-.351,.519);applique.receiveShadow=true;
 sign(root,'01','OPTICS',-.558,-.352,.529,.157,.045,'#22201a');

 root.traverse(o=>{if(o.isMesh){const mats=Array.isArray(o.material)?o.material:[o.material];if(mats.every(m=>!m.transparent)){o.castShadow=true; if(mats.every(m=>!m.map))o.receiveShadow=true;}}});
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
 return {render,scene,camera,exposure:1.07};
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
   const x=CENTER[k],o=W[k],front=row(x,.325,.32),back=row(x,.325,-.32),col=k?'#78aeff':'#f16e7a';
   region(back,'#242f3d32','#a2b3c269');
   region([front[0],front[1],back[1],back[0]],'#b7c6d72a','#ecf5ffa8');
   const A=p(x-.36,-.24,.4),B=p(x+.36,-.54,.4);const m=g.createLinearGradient(0,A[1],0,B[1]);m.addColorStop(0,'#acbdbb');m.addColorStop(.08,'#33444a');m.addColorStop(.28,'#152326');m.addColorStop(.9,'#344546');m.addColorStop(1,'#0d191e');g.fillStyle=m;g.fillRect(A[0],A[1],B[0]-A[0],B[1]-A[1]);g.fillStyle=col;g.fillRect(A[0]+7,A[1]+8,B[0]-A[0]-14,2);
   function draw(q){
    const [a,b]=p(x+q.x,q.y,q.z),r=.024*u;const rg=g.createRadialGradient(a-r*.32,b-r*.40,r*.10,a,b,r);rg.addColorStop(0,'#fff1e0');rg.addColorStop(.31,col);rg.addColorStop(1,k?'#315487':'#702923');
    g.fillStyle=rg;g.beginPath();g.arc(a,b,r,0,Math.PI*2);g.fill();g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='bold '+Math.max(6,r*.78)+'px Consolas';g.fillText(String(q.number).padStart(2,'0'),a,b);
   }
   o.balls.filter(q=>q.alive).sort((a,b)=>a.z-b.z).forEach(draw);
   region(front,'#c5d7eb18','#dfedffa8');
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

