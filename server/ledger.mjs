import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {analyze} from './model.mjs';
import {evaluateReceipt,RULE,validRow} from './audit.mjs';
import {official,sources} from './official.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
const encode=x=>JSON.stringify(x);
const stamp=t=>new Date(t).toISOString();
const historyFile=new URL('../data/ssq-2026.txt',import.meta.url);
const expected='cb0bfe60d0ddb3a267e26fd14d338e576030ac88acce0e36a5e2983423acfedf';
export function verifiedHistory(){
 const raw=readFileSync(historyFile);
 if(hash(raw)!==expected)throw Error('Bundled history failed integrity check');
 return raw.toString('utf8').trim();
}
export const YEAR_END=Object.freeze([17,20,22,24,27,29,31].map((day,i)=>{
 const date='2026-12-'+day;
 return Object.freeze({issue:2026145+i,date,cutoff:date+'T20:00:00+08:00',review:date+'T21:45:00+08:00'});
}));
const firstStart=Date.parse('2026-12-16T00:00:00+08:00');
const baseDir=fileURLToPath(new URL('../runtime/',import.meta.url));
const codeHash=hash(['model','audit','ledger','official'].map(f=>readFileSync(new URL('./'+f+'.mjs',import.meta.url),'utf8')).join('\n'));
const checked=(ok)=>{if(!ok)throw Error('实验记录不一致或不完整；请保留原件并检查版本。')};
const checkMatch=(slot,r)=>{
 checked(validRow(r.numbers)&&encode(r.sources)===encode(sources(slot.issue))&&Array.isArray(r.pageHashes)&&r.pageHashes.length===2&&r.pageHashes.every(s=>/^[a-f0-9]{64}$/.test(s)));
};
function packet(payload){return {payload,digest:hash(encode(payload))}}
function read(file){
 const e=JSON.parse(readFileSync(file,'utf8'));checked(e.digest===hash(encode(e.payload)));return e;
}
function writeOnce(dir,file,payload){
 mkdirSync(dir,{recursive:true});
 // No last-write-wins; a partial file fails closed instead of being regenerated with a later date.
 const e=packet(payload);
 writeFileSync(file,encode(e)+'\n',{encoding:'utf8',flag:'wx',mode:0o600,flush:true});
 return e;
}
const pushRow=(raw,values)=>raw+' '+values.map(v=>String(v).padStart(2,'0')).join('');
export function makeLedger({dir=baseDir,now=Date.now,fetchMatch=official}={}){
 let source=verifiedHistory(),index=0,previous=expected,lastTime=firstStart,active=null,inFlight=false;
 let E=1,bestE=1,deltaSum=0,n=0;
 const dates=[],records=[],pinned=[];
 const path=(slot,kind)=>join(dir,String(slot.issue)+'.'+kind+'.json');
 const checkDisk=()=>{
  // Detect updates made by another local process without accepting a stale snapshot.
  for(const f of pinned)checked(read(f.file).digest===f.digest);
  if(index<YEAR_END.length){
   const slot=YEAR_END[index];
   checked(existsSync(path(slot,'lock'))===!!active&&!existsSync(path(slot,'result')));
  }
 };
 const base=slot=>({...slot,version:RULE.version,sourceDigest:hash(source),codeHash,previous});
 const commit=(slot,when)=>({...base(slot),kind:'lock',createdAt:stamp(when),protocol:RULE,
  columns:'R01..R33,B01..B16',forecast:analyze(source,{detail:true}).audit.forecast});
 function acceptLock(slot,record){
  const p=record.payload,when=Date.parse(p.createdAt);
  checked(when>=lastTime&&when<Date.parse(slot.cutoff)&&p.forecast.issue===slot.issue);
  checked(record.digest===packet(commit(slot,when)).digest);
  pinned.push({file:path(slot,'lock'),digest:record.digest});active=record;lastTime=when;
 }
 function acceptResult(slot,record){
  const p=record.payload,when=Date.parse(p.verifiedAt);
  checked(when>=Date.parse(slot.review)&&when>=lastTime);
  checkMatch(slot,p.official);
  const expectedResult={...base(slot),kind:'result',verifiedAt:stamp(when),lock:active?.digest??null,official:p.official};
  checked(record.digest===packet(expectedResult).digest);
  let score=null;
  if(active){
   score=evaluateReceipt(active.payload.forecast,p.official.numbers);
   E*=score.factor;bestE=Math.max(E,bestE);deltaSum+=score.delta;n++;
  }
  dates.push({issue:slot.issue,locked:!!active,when:active?.payload.createdAt??null,verifiedAt:p.verifiedAt,
   delta:score?.delta??null,value:E,digest:active?.digest??null});
  records.push({commitment:active,verification:record,score});
  pinned.push({file:path(slot,'result'),digest:record.digest});
  source=pushRow(source,p.official.numbers);previous=record.digest;lastTime=when;
  index++;active=null;
 }
 for(const [i,slot] of YEAR_END.entries()){
  const l=path(slot,'lock'),r=path(slot,'result');
  if(i!==index){checked(!existsSync(l)&&!existsSync(r));continue}
  if(existsSync(l))acceptLock(slot,read(l));
  if(existsSync(r))acceptResult(slot,read(r));
 }
 function status(){
  checkDisk();
  const slot=YEAR_END[index],t=now(),clock=t<lastTime;
  const expired=!!slot&&t>=Date.parse(slot.cutoff);
  return {issue:slot?.issue??null,date:slot?.date??null,cutoff:slot?.cutoff??null,review:slot?.review??null,
   timezone:'Asia/Shanghai',version:RULE.version,source:expected,locked:!!active,
   createdAt:active?.payload.createdAt??null,digest:active?.digest??null,
   state:clock?'clock':!slot?'complete':active?'locked':expired?'skipped':'open',
   canLock:!clock&&!!slot&&!expired&&!active&&!inFlight,canVerify:!clock&&!!slot&&t>=Date.parse(slot.review)&&!inFlight,
   clock:stamp(t),n,e:E,peak:bestE,threshold:RULE.threshold,meanDelta:n?deltaSum/n:null,dates:[...dates],
   receiptAvailable:!!active||records.length>0};
 }
 function lock(){
  if(!status().canLock)throw Error('非有效锁定时间或本期已封存。');
  const slot=YEAR_END[index],p=commit(slot,now());
  // Recheck the deadline after model evaluation, not just at button press.
  const t=now();if(t<lastTime||t>=Date.parse(slot.cutoff))throw Error('已过实验截止时间。');
  p.createdAt=stamp(t);
  const record=writeOnce(dir,path(slot,'lock'),p);acceptLock(slot,record);return status();
 }
 async function verify(permission){
  permission?.throwIfAborted();
  if(!status().canVerify)throw Error('本期尚不能核验。');
  inFlight=true;
  try{
   const slot=YEAR_END[index],o=await fetchMatch(slot,permission);
   // Check again even if a stale response ignored abort. No await between this check and writeOnce.
   permission?.throwIfAborted();
   checkMatch(slot,o);checkDisk();
   const t=now();checked(t>=Date.parse(slot.review)&&t>=lastTime);
   const p={...base(slot),kind:'result',verifiedAt:stamp(t),lock:active?.digest??null,official:o};
   acceptResult(slot,writeOnce(dir,path(slot,'result'),p));
  }finally{inFlight=false}
  return status();
 }
 return {status,lock,verify,receipt(){checkDisk();return {protocol:RULE,records,current:active}}};
}
