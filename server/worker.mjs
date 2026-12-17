import {parentPort,workerData} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {analyze} from './model.mjs';
import {round,DT} from './physics.mjs';
const defaults={rh:37,temp:20,height:40,motor:112,mass:0,elastic:.75};
function makeMotion(seed,cfg){
  const W=round(seed,cfg), [r,b]=W, ids=W.map(c=>c.balls.map(p=>p.number));
  const fps=[60,120,240].includes(workerData.fps)?workerData.fps:30;
  const step=Math.round(1/(DT*fps)),stop=40*fps,stride=208;
  const phase=Buffer.alloc(stop*2),buf=Buffer.alloc(stop*stride*2);
  let n=0,ptr=0,finish=-1;
  const put=x=>{buf.writeInt16LE(Math.round(x),ptr);ptr+=2};
  for(let i=0;i<stop;i++){
    // Frame zero is the actual unpowered resting pose. Red keeps settling
    // after its last exit, so its last-ball age never freezes in the chute.
    if(i)for(let j=0;j<step;j++){
      r.step();
      if(r.done && r.t-r.last.t>=.90)b.step();
    }
    if(b.done && finish<0)finish=i;
    phase[2*i]=r.out.length;phase[2*i+1]=b.out.length;
    for(const c of W){
      for(const v of c.balls){put(v.x*10000);put(v.y*10000);put(v.z*10000);put(v.alive?1:0);}
      const p=c.last;
      put(c.t*100);put(p?Math.min(32767,(c.t-p.t)*1000):10000);
      put(p?p.x*10000:0);put(p?p.y*10000:0);put(p?p.z*10000:0);put(p?.number??0);
    }
    n++;
    if(finish>=0&&i-finish>=fps*2)break;
  }
  return {fps,stride,n,ids,steps:phase.subarray(0,n*2).toString('base64'),
    frames:buf.subarray(0,ptr).toString('base64'),complete:r.done&&b.done,out:W.map(c=>c.out)};
}
if(workerData.kind==='analysis'){
  const raw=workerData.raw??readFileSync(new URL('../data/ssq-2026.txt',import.meta.url),'utf8').trim();
  parentPort.postMessage(analyze(raw,{detail:!!workerData.detail}));
} else {
  const x=workerData.cfg;
  const cfg=x&&Number.isFinite(x.rh)&&Number.isFinite(x.pressure)?{...defaults,rh:x.rh,pressure:x.pressure}:defaults;
  // A single physical simulation per seed. No substituting fallback numbers.
  parentPort.postMessage(makeMotion(workerData.seed>>>0,cfg));
}
