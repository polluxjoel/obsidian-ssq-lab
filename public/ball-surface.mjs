import * as T from './three.mjs';
import {RADIUS,ballProfile,poseSample} from './outlet-roll.mjs?v=4.4.2-r2';
let geo,projection;
const mats=new Map(),width=512,height=256,tangent=Math.tan(.444);
const basis=[];
const worldUp=new T.Vector3(0,1,0);
for(const direction of [-1,1])for(const elevation of [-1,1])for(const side of [-1,1]){
 const forward=new T.Vector3(side,elevation,direction).normalize();
 const right=new T.Vector3().crossVectors(worldUp,forward).normalize();
 const up=new T.Vector3().crossVectors(forward,right);
 const a=.43*Math.sin((1+basis.length)*2.15)+basis.length*.57;
 const r=right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
 const u=up.clone().multiplyScalar(Math.cos(a)).addScaledVector(right,-Math.sin(a));
 basis.push([forward.toArray(),r.toArray(),u.toArray()]);
}
const axis=new T.Vector3(),left=new T.Quaternion(),right=new T.Quaternion(),turn=new T.Quaternion(),delta=new T.Quaternion();
const dot=(x,y,z,a)=>x*a[0]+y*a[1]+z*a[2];
function projectInk(){
 if(projection)return projection;
 projection=new Int32Array(width*height).fill(-1);
 for(let y=0;y<height;y++){
  const th=Math.PI*(y+.5)/height,sy=Math.cos(th),r=Math.sin(th);
  for(let x=0;x<width;x++){
   const ph=2*Math.PI*(x+.5)/width,sx=-r*Math.cos(ph),sz=r*Math.sin(ph);
   for(let face=0;face<basis.length;face++){
    const [f,right,up]=basis[face],n=dot(sx,sy,sz,f);
    if(n<.89)continue;
    const u=dot(sx,sy,sz,right)/n/tangent,v=dot(sx,sy,sz,up)/n/tangent;
    if(u*u+v*v>1.032)continue;
    const ix=Math.round((u+1)*63.5),iy=Math.round((1-v)*63.5);
    if(ix>=0&&ix<128&&iy>=0&&iy<128)projection[y*width+x]=face*65536+(iy*128+ix)*4;
    break;
   }
  }
 }
 return projection;
}
export function ballSurface(chamber,number){
 const key=chamber*100+number;
 if(!geo)geo=new T.SphereGeometry(RADIUS,40,28);
 if(!mats.has(key)){
  const stamp=document.createElement('canvas');stamp.width=stamp.height=128;
  const a=stamp.getContext('2d',{willReadFrequently:true});
  const marks=basis.map((_,i)=>{
   a.clearRect(0,0,128,128);
   a.fillStyle='#f7f7f1';a.beginPath();a.arc(64,64,61.5,0,Math.PI*2);a.fill();
   a.fillStyle='#182029';a.font='800 66px Arial,sans-serif';a.textAlign='center';a.textBaseline='middle';
   a.fillText(String(number).padStart(2,'0'),64,67);
   const stripe=(i%4+3)*3;a.fillRect(64-stripe/2,99,stripe,2.7);
   if(i>=4){a.beginPath();a.arc(64,22,2.35,0,Math.PI*2);a.fill()}
   return a.getImageData(0,0,128,128).data;
  });
  const skin=document.createElement('canvas');skin.width=width;skin.height=height;
  const g=skin.getContext('2d'),image=g.createImageData(width,height),samples=projectInk();
  const [r,v,b]=chamber?[37,100,213]:[215,57,69];
  for(let i=0,j=0;i<samples.length;i++,j+=4){
   const n=samples[i],mark=n<0?null:marks[n>>>16],at=n&65535,alpha=mark?mark[at+3]/255:0;
   image.data[j]=alpha?(mark[at]-r)*alpha+r:r;
   image.data[j+1]=alpha?(mark[at+1]-v)*alpha+v:v;
   image.data[j+2]=alpha?(mark[at+2]-b)*alpha+b:b;
   image.data[j+3]=255;
  }
  g.putImageData(image,0,0);
  const map=new T.CanvasTexture(skin);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const material=new T.MeshPhysicalMaterial({color:0xffffff,map,metalness:.10,roughness:.286,clearcoat:.57,clearcoatRoughness:.17});
  mats.set(key,material);
 }
 const mesh=new T.Mesh(geo,mats.get(key));mesh.name='painted-ball-'+chamber+'-'+number;
 return mesh;
}
export function chamberInk(mesh,time,profile){
 const t=Math.max(0,time||0),w=profile.mixSpeed*t+profile.wobble*Math.sin(t*1.7);
 // Cosmetic in the chamber: saved positions do not encode angular momentum.
 // Identity and uniformly drawn start pose remain fixed for a single record.
 mesh.quaternion.fromArray(profile.orientation);
 mesh.quaternion.premultiply(turn.setFromAxisAngle(axis.fromArray(profile.axis),w));
}
export function exitInk(mesh,p,localTime,chamber){
 const ink=p.profile??ballProfile(0, chamber, p.number);
 chamberInk(mesh,p.captureClock??Math.max(0,localTime-p.age),ink);
 if(!p.motion)return;
 const {buffer,a,b,blend}=poseSample(p.motion,p.age);
 delta.copy(left.fromArray(buffer,a)).slerp(right.fromArray(buffer,b),blend);
 mesh.quaternion.premultiply(delta);
}
