import test from 'node:test';
import assert from 'node:assert/strict';
import { readEvents, saveRecording, loadRecording } from '../public/replay.mjs';
import { journalRows } from '../public/audit.mjs';
import { trajectory, gate, exit, TRAVEL, PASS_TIME, RING_AT } from '../public/render.mjs';
const fake={out:[[30,11,29,25,7,1],[4]],frames:'encoded original',steps:'original',fps:120};
test('replay preserves original data without storage and rejects reordered metadata or evicted data',async()=>{
 const runs=[];
 for(let i=0;i<6;i++){
  const t=new Date(1700000000000+i*1000).toISOString();
  const {record,durable}=await saveRecording(fake,t,runs,false);
  assert.equal(durable,false);runs.unshift(record);
  assert.deepEqual(await loadRecording(record),fake);
 }
 const sorted={...runs[0],red:[...runs[0].red].sort((a,b)=>a-b)};
 await assert.rejects(loadRecording(sorted));
 await assert.rejects(loadRecording(runs[5]));
 for(const r of runs.slice(0,5))assert.deepEqual(await loadRecording(r),fake);
});
test('recorded counter stream rejects missing or overlapping events',()=>{
 const n=880,fps=120,steps=new Uint8Array(n*2);
 for(let i=0;i<n;i++){
  steps[2*i]=Math.min(6,Math.floor(i/fps)+1);
  steps[2*i+1]=i>=720?1:0;
 }
 const {captures,landed}=readEvents(steps,n,fps,TRAVEL);
 assert.deepEqual(captures,[0,1,2,3,4,5,6]);
 assert.deepEqual(landed,captures.map(t=>t+TRAVEL));
 for(const i of [1,30,100,1441]){
  const bad=steps.slice();bad[i]=2;assert.throws(()=>readEvents(bad,n,fps,TRAVEL));
 }
});
test('outlet guide is continuous, clears the opening, and cues align with the ring',()=>{
 const at=age=>trajectory({age,x:gate[0],y:gate[1],z:gate[2]});
 assert.deepEqual(at(0),gate);
 assert.deepEqual(at(TRAVEL),exit);
 const ring=at(PASS_TIME);
 assert.ok(Math.abs(ring[2]-(.230+.36*RING_AT))<1e-9);
 for(const t of [.24,.88]){
  const a=at((t-.000001)*TRAVEL),b=at((t+.000001)*TRAVEL);
  assert.ok(a.every((x,i)=>Math.abs(x-b[i])<.00001));
 }
});
test('single-period scores include losses; pending and skipped issues never appear as zero',()=>{
 const series=[.09,.12].map((overall,issue)=>({issue,loss:{fair:{overall:.1},mix:{overall}}}));
 const status={issue:4,state:'locked',dates:[{issue:2,locked:true,delta:-.02},{issue:3,locked:false,delta:null}]};
 const {past,future}=journalRows(series,status);
 assert.ok(past[0].delta<0&&past[1].delta>0);
 assert.deepEqual(future.map(d=>d.delta),[null,null,-.02]);
 assert.equal(journalRows(series,null).future.length,0);
});
