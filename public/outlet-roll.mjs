// Reach the same ring and tray at the recorded times. Only the post-capture
// lateral path and sphere pose vary per raw recording, never the draw.
export const CENTER=[-.393,.393];
export const RADIUS=.025, TRAVEL=.84, REST_HOLD=.145;
export const gate=[.15,-.20,.23], exit=[.15,-.452,.59];
export const RING_AT=.89, PASS_TIME=TRAVEL*(.24+.64*RING_AT);
export const RAIL_START=TRAVEL*.24, RAIL_END=TRAVEL*.88;
export const CHANNEL_WIDTH=.074, GUIDE_SIDE=.038, GUIDE_RADIUS=.003;
const run=.36,drop=.152,travelContact=RAIL_END-RAIL_START,stepHz=960;
export const RAIL_LENGTH=Math.hypot(run,drop);
export const RAIL_TANGENT=Object.freeze([0,-drop/RAIL_LENGTH,run/RAIL_LENGTH]);
export const RAIL_NORMAL=Object.freeze([0,run/RAIL_LENGTH,drop/RAIL_LENGTH]);
const [,ny,nz]=RAIL_NORMAL, tau=Math.PI*2, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const sm=u=>u*u*u*(10+u*(6*u-15)),dsm=u=>30*u*u*(1-u)*(1-u);
export function railBall(f){return [.15,-.30-.152*f,.23+.36*f];}
export function channelSurface(f,xOff=0){
 const [x,y,z]=railBall(f);
 return [x+xOff,y-RADIUS*ny,z-RADIUS*nz];
}
export function runnerCenter(f,side){
 const [x,y,z]=channelSurface(f,Math.sign(side)*GUIDE_SIDE);
 return [x,y+.004*ny,z+.004*nz];
}
export function traceSeed(bytes){
 let s=0x811c9dc5;
 for(let i=0;i<bytes.length;i++)s=Math.imul(s^bytes[i],0x01000193);
 return s>>>0;
}
function mix(x){
 x=Math.imul(x^(x>>>16),0x7feb352d);
 x=Math.imul(x^(x>>>15),0x846ca68b);
 return (x^(x>>>16))>>>0;
}
export function ballProfile(seed,chamber,number){
 let s=mix(seed^Math.imul(chamber+1,0xca5ca1a5)^Math.imul(number,0x9e3779b9));
 const next=()=>{s=(s+0x9e3779b9)>>>0;return (mix(s)+.5)/4294967296;};
 // Shoemake's uniform SO(3), with no correction from camera, label or stage.
 const u=next(),a=tau*next(),b=tau*next(),root=Math.sqrt(u),corner=Math.sqrt(1-u);
 const orientation=[corner*Math.sin(a),corner*Math.cos(a),root*Math.sin(b),root*Math.cos(b)];
 const ay=next()*2-1,phi=tau*next(),flat=Math.sqrt(1-ay*ay);
 return {orientation,axis:[flat*Math.cos(phi),ay,flat*Math.sin(phi)],
  mixSpeed:1.1+next()*2.2, wobble:.28+next()*.37, fallSpeed:.8+next()*4,
  twist:(next()*2-1)*6.6, entry:(next()*2-1)*.0045,
  curve:(next()<.5?-1:1)*(.0037+next()*.0038), skew:(next()*2-1)*.73,
  seat:(next()*2-1)*.0044};
}
export function lateral(p,age){
 if(!p)return 0;
 if(age<RAIL_START){
  const f=clamp(age/RAIL_START,0,1);
  // Bring the captured location into its actual groove entry gently.
  return p.enter*sm(f) + (p.sourceX-gate[0])*(f-sm(f));
 }
 if(age<RAIL_END){
  const u=(age-RAIL_START)/travelContact;
  const bell=Math.sin(Math.PI*u)**2, shape=1+p.skew*(2*u-1);
  return p.enter+(p.leave-p.enter)*sm(u)+p.curve*bell*shape;
 }
 const tail=clamp((age-RAIL_END)/(TRAVEL-RAIL_END),0,1);
 return p.leave*(1-.16*sm(tail));
}
export function lateralVelocity(p,age){
 if(age<=RAIL_START||age>=RAIL_END)return 0;
 const u=(age-RAIL_START)/travelContact;
 const bell=Math.sin(Math.PI*u)**2, db=Math.PI*Math.sin(2*Math.PI*u);
 return ((p.leave-p.enter)*dsm(u)+p.curve*(db*(1+p.skew*(2*u-1))+2*p.skew*bell))/travelContact;
}
export function trajectory(p){
 const m=clamp(p.age/TRAVEL,0,1),dx=lateral(p.motion,p.age);
 if(m<.24){const f=m/.24;return [p.x+(gate[0]-p.x)*f+dx,p.y+(-.300-p.y)*f*f,p.z+(gate[2]-p.z)*f];}
 if(m<.88){const f=(m-.24)/.64;return [.15+dx,-.30-.152*f,.23+.36*f];}
 const f=(m-.88)/.12;return [.15+dx,exit[1]+Math.sin(f*Math.PI)*.012,exit[2]+.015*Math.sin(f*Math.PI)];
}
export function supportVelocity(p,age){
 return [lateralVelocity(p,age),-drop/travelContact,run/travelContact];
}
export function supportOmega(p,age){
 const [vx,vy,vz]=supportVelocity(p,age),twist=p.twist*Math.exp(-Math.max(0,age-RAIL_START)/.177);
 // No-slip at the point contact: omega = (n×v)/R + twist*n.
 return [(ny*vz-nz*vy)/RADIUS,nz*vx/RADIUS+twist*ny,-ny*vx/RADIUS+twist*nz];
}
function angular(p,age,end){
 if(age<RAIL_START){
  const f=age/RAIL_START,r=(1-.14*f)*p.fallSpeed;
  return p.axis.map(x=>x*r);
 }
 if(age<RAIL_END)return supportOmega(p,age);
 const u=clamp((age-RAIL_END)/.040,0,1),fade=1-sm(u);
 return end.map(x=>x*fade);
}
export function prepareOutlet(profile,initialX){
 const p={sourceX:initialX,enter:clamp((initialX-gate[0])*.17+profile.entry,-.007,.007),
  leave:profile.seat,curve:profile.curve,skew:profile.skew,twist:profile.twist,axis:profile.axis,fallSpeed:profile.fallSpeed};
 const spans=Math.ceil(TRAVEL*stepHz),q=new Float64Array((spans+1)*4),end=supportOmega(p,RAIL_END);
 let w=1,x=0,y=0,z=0;q[3]=1;
 for(let i=1;i<=spans;i++){
  const t=(i-.5)/stepHz,omega=angular(p,t,end);
  const speed=Math.hypot(...omega),half=speed/(stepHz*2),s=speed?Math.sin(half)/speed:0;
  const [a,b,c]=omega.map(v=>v*s),d=Math.cos(half);
  let xp=d*x+a*w+b*z-c*y,yp=d*y-a*z+b*w+c*x,zp=d*z+a*y-b*x+c*w,wp=d*w-a*x-b*y-c*z;
  const norm=Math.hypot(xp,yp,zp,wp);
  x=xp/norm;y=yp/norm;z=zp/norm;w=wp/norm;
  q.set([x,y,z,w],4*i);
 }
 p.q=q;p.spans=spans;
 return p;
}
export function poseSample(motion,age){
 const f=clamp(age>=RAIL_END+.041?Math.ceil((RAIL_END+.041)*stepHz):age*stepHz,0,motion.spans),a=Math.floor(f),b=Math.min(motion.spans,a+1);
 return {buffer:motion.q,a:a*4,b:b*4,blend:f-a};
}
