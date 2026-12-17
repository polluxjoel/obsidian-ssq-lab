import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
const run=seed=>new Promise((resolve,reject)=>{
 const w=new Worker(new URL('../server/worker.mjs',import.meta.url),{workerData:{kind:'motion',seed,fps:120}});
 w.once('message',resolve);w.once('error',reject);w.once('exit',c=>{if(c)reject(Error('worker exit '+c))});
});
test('square chamber: bounded samples, six red then one blue, room for sequential reveals',async()=>{
 for(const seed of [13,20261217,3333337,269700]){
  const m=await run(seed);assert.ok(m.complete);assert.equal(m.fps,120);assert.equal(m.stride,208);
  assert.equal(new Set(m.out[0]).size,6);assert.equal(m.out[1].length,1);
  const v=Buffer.from(m.frames,'base64'),steps=Buffer.from(m.steps,'base64');
  let previous=[0,0],last=-Infinity,count=0;
  for(let j=0;j<m.n;j++){
   const b=j*416;
   for(let k=0;k<2;k++){
    const marks=steps[j*2+k];
    if(marks!==previous[k]){
     assert.equal(marks-previous[k],1);assert.ok(j-last>=.96*m.fps);
     if(k===1)assert.equal(previous[0],6);count++;last=j;previous[k]=marks;
    }
    const start=k?138:0;
    for(let h=0;h<(k?16:33);h++){
     const p=b+(start+h*4)*2;
     if(v.readInt16LE(p+6)){
      assert.ok(Math.abs(v.readInt16LE(p))<=2752);
      assert.ok(v.readInt16LE(p+2)>=-2002&&v.readInt16LE(p+2)<=2852);
      assert.ok(Math.abs(v.readInt16LE(p+4))<=2752);
     }
    }
   }
  }
  assert.equal(count,7);assert.ok(m.n-last>m.fps*.84);
 }
});
