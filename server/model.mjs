import {parseRows,bits,audit} from './audit.mjs';
export function analyze(raw,{detail=false}={}){

const D=49,H=8,L=8,CUT=96,EPOCHS=36;
const seq=n=>Array.from({length:n},(_,i)=>i);const sum=a=>a.reduce((v,x)=>v+x,0);
const arr=(n,v=0)=>Array(n).fill(v);
const dot=(a,b)=>sum(a.map((v,i)=>v*b[i]));
const p0=seq(D).map(i=>i<33?6/33:1/16);
const sd=p0.map(p=>Math.sqrt(p*(1-p)));
const disks=parseRows(raw);
const y=disks.map(bits);
const xx=y.map(a=>a.map((v,j)=>(v-p0[j])/sd[j]));
const context=i=>seq(D).map(j=>sum(xx.slice(i-L,i).map(a=>a[j]))/Math.sqrt(L));
const matrix=(n,m,f)=>seq(n).map(i=>seq(m).map(j=>f(i,j)));
let state;
function rnd(){state^=state<<13;state^=state>>>17;state^=state<<5;return(state>>>0)/2**32;}
function gaussian(){return Math.sqrt(-2*Math.log(1-rnd()))*Math.cos(2*Math.PI*rnd());}
const encode=(w,x)=>w.map(v=>Math.tanh(dot(v,x)));
const mult=(w,x)=>w.map(v=>dot(v,x));
function ridge(A,Y,lambda){
 let G=matrix(H,H+D,(i,j)=>j<H?sum(A.map(a=>a[i]*a[j]))+(i===j?lambda:0):sum(A.map((a,k)=>a[i]*Y[k][j-H])));
 for(let i=0;i<H;i++){
  const z=G[i][i];G[i]=G[i].map(x=>x/z);
  for(let j=0;j<H;j++)if(i!==j){const f=G[j][i];G[j]=G[j].map((x,k)=>x-f*G[i][k]);}
 }
 return G.map(a=>a.slice(H));
}
function normalGroup(score,N){
 let lo=-2,hi=2;
 for(let t=0;t<40;t++){const m=(lo+hi)/2;
 if(sum(score.map(q=>Math.min(1,Math.max(0,q+m))))>N)hi=m;else lo=m;}
 return score.map(q=>Math.min(1,Math.max(0,q+(lo+hi)/2)));
}
function train(end){
 state=20261216;
 const A=matrix(H,D,()=>gaussian()*.45/Math.sqrt(D));
 const W=A.map(a=>a.slice()), U=A.map(a=>a.slice());
 const P=matrix(H,H,(i,j)=>i===j?.10:0);
 const bx=seq(end-L).map(i=>context(i+L)), tr=seq(end-L).map(i=>i+L);
 const anchor=xx.slice(0,end).map(a=>encode(A,a));
 for(let ep=0;ep<EPOCHS;ep++){
  const order=seq(tr.length);
  for(let i=order.length-1;i>0;i--){let j=Math.floor(rnd()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
  for(const k of order){
   const j=tr[k],x=bx[k], z=encode(W,x), u=encode(U,xx[j]), what=mult(P,z);
   const err=what.map((v,h)=>v-u[h]), root=seq(H).map(h=>sum(err.map((e,l)=>e*P[l][h]))*(1-z[h]**2));
   const same=encode(W,xx[j]);
   for(let h=0;h<H;h++){
    for(let b=0;b<H;b++)P[h][b]-=.025*(err[h]*z[b]+.025*P[h][b]);
    const s=.30*(same[h]-anchor[j][h])*(1-same[h]**2);
    for(let b=0;b<D;b++){
     W[h][b]-=.011*(root[h]*x[b]+s*xx[j][b]+.015*(W[h][b]-A[h][b]));
     U[h][b]=.99*U[h][b]+.01*W[h][b];
    }
   }
  }
 }
 let Z=xx.slice(0,end).map(a=>encode(U,a));const zm=seq(H).map(i=>sum(Z.map(a=>a[i]))/end);
 const zh=Z.map(a=>a.map((z,i)=>z-zm[i]));
 const Y=y.slice(0,end).map(a=>a.map((q,i)=>q-p0[i]));
 const read=ridge(zh,Y,14);
 const predict=(i)=>{
  const z=mult(P,encode(W,context(i))).map((q,h)=>q-zm[h]);
  const q=p0.map((p,j)=>p+.45*sum(z.map((v,h)=>v*read[h][j])));
  return [...normalGroup(q.slice(0,33),6),...normalGroup(q.slice(33),1)];
 };
 return {predict};
}
const model=train(CUT);
const metrics=audit(y,model.predict,detail);
const close=(i)=>{
 const [a,b,c]=disks.slice(i-3,i).map(row=>sum(row.slice(0,6)));
 return b>a&&b>c?-1:b<a&&b<c?1:0;
};
const points=[];
for(let i=CUT;i<y.length;i++){
 const prob=model.predict(i), expected=sum(prob.slice(0,33).map((p,j)=>p*(j+1)));
 const observed=sum(disks[i].slice(0,6)), direction=Math.sign(expected-102), signal=close(i);
 points.push({issue:2026001+i,s:observed,p:+expected.toFixed(2),c:signal,actual:Math.sign(observed-102),joint:signal!==0&&signal===direction});
}
const common=points.filter(p=>p.c!==0), matched=points.filter(p=>p.joint);
const right=(s,t)=>s!==0&&s===t;
return {cut:2026000+CUT,start:2026001,last:2026000+y.length,night:'2026-12-15',points,
 comparison:[
 {id:'jepa',name:'JEPA',hits:common.filter(p=>right(Math.sign(p.p-102),p.actual)).length,total:common.length},
 {id:'chan',name:'缠论分型',hits:common.filter(p=>right(p.c,p.actual)).length,total:common.length},
 {id:'both',name:'同向才发信号',hits:matched.filter(p=>right(p.c,p.actual)).length,total:matched.length}
 ],
 audit:metrics,brier:{jepa:[metrics.scores.jepa.red,metrics.scores.jepa.blue],fair:[metrics.scores.fair.red,metrics.scores.fair.blue]},fairDirection:0.4909369};
}
