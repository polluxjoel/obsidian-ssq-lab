import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {analyze} from '../server/model.mjs';
import {RULE,FAIR,bits,brier,checkProbs,prospectiveFactor,parseRows} from '../server/audit.mjs';
import {makeLedger,verifiedHistory,YEAR_END} from '../server/ledger.mjs';
import {readOfficial,sources} from '../server/official.mjs';

const raw=verifiedHistory(),rows=parseRows(raw),a=analyze(raw,{detail:true}).audit;
const approx=(x,y,epsilon=1e-10)=>assert.ok(Math.abs(x-y)<epsilon,[x,y]);
const temporary=t=>{
 const dir=mkdtempSync(join(tmpdir(),'obsidian-tests-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;
};
const fakeMatch=async slot=>({numbers:[1,2,3,4,5,6,2],sources:sources(slot.issue),pageHashes:['a'.repeat(64),'b'.repeat(64)]});
test('historical model: proper 49 marginal probabilities and causal Bayesian posterior / online weights',()=>{
 assert.equal(a.series.length,48);assert.equal(a.forecast.issue,2026145);assert.ok(a.historical);
 const cumulative=[0,0,0];
 for(const [idx,row] of a.series.entries()){
  const i=96+idx,truth=bits(rows[i]),context=rows.slice(i-20,i).map(bits);
  const wm=cumulative.map(l=>Math.exp(-8*l)),s=wm.reduce((x,y)=>x+y);
  for(const [k,who] of ['fair','bayes','jepa'].entries()){
   approx(row.weights[who],(k===0?.25:0)+.75*wm[k]/s);
   cumulative[k]+=row.loss[who].overall;
  }
  assert.ok(row.weights.fair>=.25);assert.equal(row.issue,2026001+i);
  for(const [k,p] of Object.entries(row.prob)){
   checkProbs(p);assert.deepEqual(brier(p,truth),row.loss[k]);
  }
  for(let j=0;j<49;j++){
   approx(row.prob.bayes[j],(40*FAIR[j]+context.reduce((c,h)=>c+h[j],0))/60);
   approx(row.prob.mix[j],['fair','bayes','jepa'].reduce((s,x)=>s+row.weights[x]*row.prob[x][j],0));
  }
 }
 approx(a.scores.fair.overall,.10367704028925608);
 approx(a.scores.mix.overall,.1037282327544539);
 assert.equal(a.delta,a.scores.fair.overall-a.scores.mix.overall);
 assert.ok(!('forecast' in analyze(raw).audit));assert.ok(!('prob' in analyze(raw).audit.series[0]));
});
test('changing present and future results never changes the forecast at the cut',()=>{
 for(const j of [96,100,121,143]){
  const r=raw.split(/\s+/);r.fill('01020304050601',j);
  const b=analyze(r.join(' '),{detail:true}).audit;
  assert.deepEqual(b.series[j-96].prob,a.series[j-96].prob);
  assert.deepEqual(b.series[j-96].weights,a.series[j-96].weights);
  if(j>96)assert.deepEqual(analyze(raw.split(/\s+/).slice(0,j).join(' '),{detail:true}).audit.forecast.prob,a.series[j-96].prob);
 }
 assert.throws(()=>parseRows(raw.replace(/^\d{14}/,'01010102030405')));
});
test('e-factors positive; under balanced marginal outcomes their mean cannot exceed one',()=>{
 for(const p of [FAIR,a.series[0].prob.mix,a.forecast.prob.mix]){
  let v=0;
  for(let j=0;j<33;j++)for(let k=1;k<=16;k++){
   const reds=Array.from({length:6},(_,l)=>(j+l)%33+1).sort((a,b)=>a-b);
   const factor=prospectiveFactor(p,bits([...reds,k]));assert.ok(factor>=1-RULE.stake);v+=factor;
  }
  assert.ok(v/(33*16)<=1+1e-12);
 }
});
test('a prospective commitment survives restart; lock, verify and skipped cases are time-gated',async t=>{
 const dir=temporary(t);let clock=Date.parse('2026-12-17T19:59:59+08:00');
 const open=()=>makeLedger({dir,now:()=>clock,fetchMatch:fakeMatch});
 let store=open();const s=store.lock();assert.ok(s.locked);assert.throws(()=>store.lock());
 const rec=store.receipt().current;
 assert.equal(rec.payload.forecast.issue,2026145);
 assert.deepEqual(rec.payload.forecast,a.forecast);
 assert.equal(open().status().digest,rec.digest);await assert.rejects(store.verify());
 clock=Date.parse(YEAR_END[0].review);
 const done=await store.verify();assert.equal(done.n,1);assert.equal(done.issue,2026146);
 assert.deepEqual(open().status(),done);
 clock=Date.parse(YEAR_END[1].cutoff);assert.throws(()=>store.lock());
 assert.equal(store.status().state,'skipped');clock=Date.parse(YEAR_END[1].review);
 const later=await store.verify();assert.equal(later.n,1);assert.equal(later.e,done.e);
 assert.equal(later.dates[1].locked,false);assert.equal(later.issue,2026147);
 const path=join(dir,'2026145.lock.json'),before=readFileSync(path,'utf8');
 writeFileSync(path,before.replace('2026145','2026146'));
 assert.throws(()=>open());assert.throws(()=>store.status());
});
test('network mismatch never accepted, no gap-skipping or retroactive timestamps',async t=>{
 const dir=temporary(t);let tick=Date.parse(YEAR_END[0].review);
 const ledger=makeLedger({dir,now:()=>tick,fetchMatch:async()=>{throw Error('unverified')}});
 assert.throws(()=>ledger.lock());await assert.rejects(ledger.verify());assert.equal(ledger.status().issue,2026145);
 const gx='<main><h1>“双色球” 第2026144期开奖公告</h1><time datetime="2026-12-15">2026-12-15</time><div class="balls balls-ssq" aria-label="双色球第2026144期开奖结果">'+[10,13,27,30,31,32].map(n=>'<span class="ball red">'+n+'</span>').join('')+'<span class="ball blue">8</span></div></main>';
 const sh='<table><tr><td>2026144</td><td>2026-12-15(二)</td><td><span class="lottery-history-balls--red"><i>10</i><i>13</i><i>27</i><i>30</i><i>31</i><i>32</i></span></td><td><span class="lottery-history-balls--blue"><i>08</i></span></td></tr></table>';
 const slot={issue:2026144,date:'2026-12-15'};
 assert.deepEqual(readOfficial(gx,sh,slot).numbers,rows.at(-1));
 assert.throws(()=>readOfficial(gx,sh.replace('08','09'),slot));
 assert.throws(()=>readOfficial(gx,sh,{...slot,date:'2026-12-16'}));
 assert.throws(()=>readOfficial(gx,sh+sh,slot));
});
