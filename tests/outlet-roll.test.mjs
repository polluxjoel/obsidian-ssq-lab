import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/three.mjs';
import {RADIUS,TRAVEL,REST_HOLD,RING_AT,PASS_TIME,RAIL_START,RAIL_END,RAIL_LENGTH,RAIL_NORMAL,CHANNEL_WIDTH,
 GUIDE_RADIUS,railBall,runnerCenter,channelSurface,traceSeed,ballProfile,lateral,trajectory,supportOmega,supportVelocity,prepareOutlet,poseSample} from '../public/outlet-roll.mjs';
const near=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const v=a=>new T.Vector3(...a);
const p=(seed=343,number=18)=>{const profile=ballProfile(seed,0,number);return {x:.138,y:-.2,z:.249,profile,motion:prepareOutlet(profile,.138)};};
const pose=(profile,age)=>{
 const {buffer,a,b,blend}=poseSample(profile,age);
 return new T.Quaternion().fromArray(buffer,a).slerp(new T.Quaternion().fromArray(buffer,b),blend);
};
test('raw replay remains authoritative: same y/z, ring/slot timing and genuine smooth lateral variance',()=>{
 near(TRAVEL-PASS_TIME,.159936);
 const a=p(343),b=p(51),c=p(343,4);
 const horizontal=[[],[],[]];
 for(let i=0;i<=100;i++){
  const age=i*.01,ref=trajectory({...a,age,motion:undefined});
  for(const [j,k] of [a,b,c].entries()){
   const x=trajectory({...k,age});
   assert.deepEqual(x.slice(1),ref.slice(1));
   assert.ok(Math.abs(x[0]-ref[0])<.018);
   horizontal[j].push(x[0]);
  }
 }
 assert.notDeepEqual(horizontal[0],horizontal[1]);assert.notDeepEqual(horizontal[0],horizontal[2]);
 near(trajectory({...a,age:0})[0],a.x);
 for(const bd of [RAIL_START,RAIL_END,TRAVEL]){
  near(trajectory({...a,age:bd-1e-9})[0],trajectory({...a,age:bd+1e-9})[0]);
  const h=1e-6,at=age=>trajectory({...a,age})[0];
  near((at(bd+h)-at(bd))/h,(at(bd)-at(bd-h))/h,.000001);
 }
});
test('each visible center contacts the sloped floor without slip and clears side rails and opening',()=>{
 const n=v(RAIL_NORMAL);
 for(let seed=1;seed<=36;seed++){
  const a=p(seed,seed%33+1);
  for(let i=0;i<=144;i++){
   const f=i/144,age=RAIL_START+f*(RAIL_END-RAIL_START),off=lateral(a.motion,age);
   const center=v(trajectory({...a,age})),base=v(channelSurface(f,off));
   near(center.clone().sub(base).dot(n),RADIUS);
   assert.ok(Math.abs(off)+.003<CHANNEL_WIDTH/2);
   for(const side of [-1,1])assert.ok(center.distanceTo(v(runnerCenter(f,side)))>RADIUS+GUIDE_RADIUS+.001);
   const point=n.clone().multiplyScalar(-RADIUS);
   near(v(supportVelocity(a.motion,age)).add(v(supportOmega(a.motion,age)).cross(point)).length(),0);
   for(const [major,tube,shift] of [[.042,.008,0],[.04,.005,.006],[.034,.0021,.010],[.035,.0032,.012]]){
    const sep=Math.hypot(major-Math.abs(off),(f-RING_AT)*RAIL_LENGTH-shift);
    assert.ok(sep>RADIUS+tube-.0001,'physical aperture overlap');
   }
  }
 }
});
test('uniform seeded SO(3) independent of camera and per-recording appearance',()=>{
 const raw=new Uint8Array([30,154,89,221,2]),seed=traceSeed(raw);
 assert.equal(seed,traceSeed(raw.slice()));assert.notEqual(seed,traceSeed(new Uint8Array([30,154,89,229,2])));
 const a=ballProfile(seed,0,18),b=ballProfile(seed+1,0,18);assert.deepEqual(a,ballProfile(seed,0,18));assert.notDeepEqual(a,b);
 assert.notDeepEqual(a,ballProfile(seed,0,23));
 const avg=[0,0,0,0],squares=[0,0,0,0];
 for(let i=0;i<8192;i++)for(const [j,q] of ballProfile(i,1,15).orientation.entries()){avg[j]+=q/8192;squares[j]+=q*q/8192;}
 for(let i=0;i<4;i++){near(avg[i],0,.02);near(squares[i],.25,.017);}
});
test('random-access quaternion stays deterministic, fluid through contacts, and still after seating',()=>{
 const profile=p().motion,ages=[0,.031,.101,RAIL_START,.399,PASS_TIME,RAIL_END,.79,.84,.84+REST_HOLD];
 const q=ages.map(t=>pose(profile,t).toArray());
 assert.deepEqual([...ages].reverse().map(t=>pose(profile,t).toArray()).reverse(),q);
 assert.ok(pose(profile,.5).angleTo(pose(profile,.51))>.12);
 for(const b of [RAIL_START,RAIL_END]) assert.ok(pose(profile,b-.001).angleTo(pose(profile,b+.001))<.1);
 assert.deepEqual(q[8],q[9]);
 assert.deepEqual(trajectory({...p(),age:TRAVEL}),trajectory({...p(),age:TRAVEL+.1}));
});
