// SI units. Square glass enclosure and a pulsed, twin-vortex air deck.
// The two chambers use identical physics; labels do not affect the forces.
export const DT=1/240, R=.300, radius=.025, floor=-.225, ceiling=.310;
// Match the first section of the visible chute in public/render.mjs.
const THROAT_TIME=.84*.24, THROAT_DROP=.100, GUIDE=2*radius+.00065;
const SIDE=R-radius, BOTTOM=floor+radius, TOP=ceiling-radius;
// A 0.20 mm combined contact skin covers 0.1 mm wire quantization on all axes.
const DIAM=2*radius+.00020, HOLE=.055, CLEAR=HOLE-radius-.0002;
export const gate=[.150,BOTTOM,.230];

export function density({rh,temp,height,pressure}){
  const K=temp+273.15, p=Number.isFinite(pressure)?pressure*100:101325*(1-2.25577e-5*height)**5.25588;
  const vap=rh/100*610.94*Math.exp(17.625*temp/(temp+243.04));
  return (p-vap)/(287.05*K)+vap/(461.495*K);
}
export function rng(seed){
  let s=(seed>>>0)||1;
  return ()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296};
}
function bounds(p) {
  if(p.x> SIDE){p.x= SIDE;if(p.u>0)p.u*=-.79;}
  if(p.x<-SIDE){p.x=-SIDE;if(p.u<0)p.u*=-.79;}
  if(p.z> SIDE){p.z= SIDE;if(p.w>0)p.w*=-.79;}
  if(p.z<-SIDE){p.z=-SIDE;if(p.w<0)p.w*=-.79;}
  if(p.y> TOP){p.y=TOP;if(p.v>0)p.v*=-.77;}
  if(p.y<BOTTOM)p.y=BOTTOM;
}
export class Chamber {
  constructor(count,need,seed,cfg) {
    this.balls=[];this.out=[];this.need=need;this.t=0;
    this.ready=need===1?1.18:1.85;this.last=null;this.collisions=0;this.cfg=cfg;
    const random=rng(seed),labels=rng(seed^0x4d21ba9);
    const numbers=Array.from({length:count},(_,i)=>i+1);
    for(let i=count-1;i>0;i--){const j=Math.floor(labels()*(i+1));[numbers[i],numbers[j]]=[numbers[j],numbers[i]]}
    this.phase=2*Math.PI*random();
    const rho=density(cfg),g=9.80162-3.086e-6*cfg.height;
    this.motor=cfg.motor/100;
    for(let i=0;i<count;i++) {
      let x,z,tries=0;
      do {
        if(++tries>4000)throw Error('Chamber packing exhausted');
        x=.535*(random()-.5);z=.535*(random()-.5);
      }while(this.balls.some(p=>(p.x-x)**2+(p.z-z)**2<.055**2));
      const m=.025+(2*random()-1)*cfg.mass/1000;
      this.balls.push({x,y:BOTTOM,z,u:0,v:0,w:0,inv:1/m,drag:.5*rho*.47*Math.PI*radius*radius/m,
        g:g*(1-rho*(4/3)*Math.PI*radius**3/m),number:numbers[i],alive:true});
    }
  }
  get done(){return this.out.length===this.need}
  capture(p){
    p.alive=false;
    this.out.push(p.number);
    this.last={x:p.x,y:BOTTOM,z:p.z,number:p.number,t:this.t};
    this.ready=this.t+1.03; // close immediately; let the previous ball clear the chute
  }
  deck(p,open,range) {
    const dx=p.x-gate[0],dz=p.z-gate[2],d2=dx*dx+dz*dz;
    if(open && d2<=CLEAR*CLEAR){this.capture(p);return}
    if(this.done){
      // Cut the blower on the last hit. Keep integrating until the other balls settle.
      p.v=p.v<-.14?-.48*p.v:0;
      p.u*=.88;p.w*=.88;
      return;
    }
    if(open && d2<range*range){
      // Air return at the lip: damp vertical rebound and entrain everything
      // in the same local field. No number or nearest-eligible-ball selection.
      const flow=.59/Math.sqrt(d2);
      p.u=.27*p.u-dx*flow;p.w=.27*p.w-dz*flow;
      p.v=p.v<-.22?-.083*p.v:0;
      return;
    }
    const spin=p.x<0?-1:1;
    const phase=this.phase, t=this.t, speed=this.motor;
    const omega=spin*speed*(9.3+2.8*Math.sin(13*t+phase));
    const pulse=Math.sin(16.8*t+phase+11*p.x-9*p.z)**2;
    p.u=.57*p.u-.43*omega*p.z;
    p.w=.57*p.w+.43*omega*(p.x-.127*spin);
    // Modulated impulses from the two air jets, not continuous levitation.
    p.v=Math.min(3.66,-.38*p.v+speed*((t<.08?1.66:1.04)+1.08*pulse));
  }
  step(dt=DT){
    this.t+=dt;
    const P=this.balls, t=this.t, age=t-this.ready;
    let open=!this.done && age>=0;
    const range=.139+Math.min(.22,Math.max(0,age-.36)*.16);
    for(const p of P)if(p.alive){
      const drag=Math.max(0,1-p.drag*Math.sqrt(p.u*p.u+p.v*p.v+p.w*p.w)*dt);
      p.u*=drag;p.v=p.v*drag-p.g*dt;p.w*=drag;
      if(open && p.y<BOTTOM+.155) {
        const dx=gate[0]-p.x,dz=gate[2]-p.z,d=Math.sqrt(dx*dx+dz*dz);
        if(d<range){
          const k=dt*(1-(p.y-BOTTOM)/.155)*(1-d/range);
          const f=26*k/Math.max(.026,d);
          p.u+=(dx*f-6*k*p.u);p.w+=(dz*f-6*k*p.w);
          p.v-=8*k;
        }
      }
      p.x+=p.u*dt;p.y+=p.v*dt;p.z+=p.w*dt;
      bounds(p);
      if(p.y<=BOTTOM && p.v<=0){
        this.deck(p,open,range);
        if(!p.alive)open=false;
      }
    }
    // The selected ball is still solid as it passes through the neck. The
    // guide constrains its path, so adjacent balls take the reaction impulse.
    const picked=this.last;
    const f=picked?(t-picked.t)/THROAT_TIME:2;
    const guarded=f*f*THROAT_DROP<GUIDE;
    const vx=guarded?(gate[0]-picked.x)/THROAT_TIME:0;
    const vz=guarded?(gate[2]-picked.z)/THROAT_TIME:0;
    const vy=-2*f*THROAT_DROP/THROAT_TIME;
    const sx=guarded?picked.x+vx*f*THROAT_TIME:0;
    const sz=guarded?picked.z+vz*f*THROAT_TIME:0;
    const sy=BOTTOM-THROAT_DROP*f*f;
    // Sphere contact impulse plus mass-weighted depenetration. A second pass
    // resolves chains against corners without letting a ball leave the box.
    for(let pass=0;pass<(guarded?64:20);pass++){
      let moved=false;
      for(let i=1;i<P.length;i++){
        const a=P[i];if(!a.alive)continue;
        for(let j=0;j<i;j++){
          const b=P[j];if(!b.alive)continue;
          let x=a.x-b.x;if(x>DIAM||x<-DIAM)continue;
          let y=a.y-b.y;if(y>DIAM||y<-DIAM)continue;
          let z=a.z-b.z;
          const d2=x*x+y*y+z*z;
          if(d2>=DIAM*DIAM||d2<=1e-20)continue;
          const d=Math.sqrt(d2),inv=1/(a.inv+b.inv),delta=DIAM-d;
          x/=d;y/=d;z/=d;
          const sep=delta*inv,sa=sep*a.inv,sb=sep*b.inv;
          a.x+=x*sa;a.y+=y*sa;a.z+=z*sa;b.x-=x*sb;b.y-=y*sb;b.z-=z*sb;
          const vn=(a.u-b.u)*x+(a.v-b.v)*y+(a.w-b.w)*z;
          if(vn<0){
            const impulse=-(1+this.cfg.elastic)*vn*inv,ia=impulse*a.inv,ib=impulse*b.inv;
            a.u+=x*ia;a.v+=y*ia;a.w+=z*ia;b.u-=x*ib;b.v-=y*ib;b.w-=z*ib;
            if(vn<-.001)this.collisions++;
          }
          bounds(a);bounds(b);
          if(delta>1e-6)moved=true;
        }
      }
      if(guarded)for(const p of P)if(p.alive&&p.y<sy+GUIDE){
        let x=p.x-sx,y=p.y-sy,z=p.z-sz;
        const d2=x*x+y*y+z*z;
        if(d2>=GUIDE*GUIDE||d2<=1e-20)continue;
        const d=Math.sqrt(d2),delta=GUIDE-d;
        x/=d;y/=d;z/=d;
        p.x+=x*delta;p.y+=y*delta;p.z+=z*delta;
        const vn=(p.u-vx)*x+(p.v-vy)*y+(p.w-vz)*z;
        if(vn<0){
          const impulse=-(1+this.cfg.elastic)*vn;
          p.u+=x*impulse;p.v+=y*impulse;p.w+=z*impulse;
          if(vn<-.001)this.collisions++;
        }
        bounds(p);
        if(delta>1e-6)moved=true;
      }
      if(!moved)break;
    }
  }
}
export function round(seed,cfg){
  return [new Chamber(33,6,seed,cfg),new Chamber(16,1,(seed^0x9e3779b9)>>>0,cfg)];
}
