// One immutable recording per completed run. This module cannot request a draw.
export const SCHEMA = 'OB-MOTION/1'; // Includes the outlet animation and timing convention.
const DB = 'obsidian-replay-v1', STORE = 'runs';
const memory = new Map();
let database;

function open(){
 if(!database)database=new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(STORE);
  req.onblocked=req.onerror=()=>reject(Error('storage unavailable'));
  req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db)};
 });
 return database;
}
const timeout=job=>new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error('storage timeout')),3000);
 job.then(resolve,reject).finally(()=>clearTimeout(timer));
});
async function use(mode,action){
 const db=await open();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE,mode),request=action(tx.objectStore(STORE));
  tx.oncomplete=()=>resolve(request?.result);
  tx.onabort=tx.onerror=()=>reject(Error('recording storage unavailable'));
 });
}
async function digest(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function listRecordings(){
 try{return new Set(await timeout(use('readonly',store=>store.getAllKeys())))}
 catch{return new Set()}
}
export async function saveRecording(raw,time,previous,allowDisk=true){
 const payload=JSON.stringify({version:SCHEMA,time,raw});
 const record={time,red:[...raw.out[0]],blue:raw.out[1][0]};
 try{record.id=await digest(payload)}catch{record.id='local/'+time;allowDisk=false}
 memory.set(record.id,payload);
 const keep=new Set([record.id,...previous.slice(0,4).map(row=>row.id).filter(Boolean)]);
 for(const k of memory.keys())if(!keep.has(k))memory.delete(k);
 if(allowDisk){
  try{
   await timeout(use('readwrite',store=>{
    const keys=store.getAllKeys();
    keys.onsuccess=()=>{for(const key of keys.result)if(!keep.has(key))store.delete(key)};
    store.put(payload,record.id);
   }));
   return {record,durable:true};
  }catch{/* Browsers may deny local storage. Keep the original recording in this tab. */}
 }
 return {record,durable:false};
}
export async function loadRecording(record){
 if(!record.id)throw Error('no recording');
 const cached=memory.get(record.id);
 const payload=cached??await timeout(use('readonly',store=>store.get(record.id)));
 if(typeof payload!=='string'||payload.length>3000000)throw Error('missing recording');
 if(cached===undefined||!record.id.startsWith('local/')){
  if(await digest(payload)!==record.id)throw Error('checksum mismatch');
 }
 const {version,time,raw}=JSON.parse(payload);
 if(version!==SCHEMA||time!==record.time||record.blue!==raw?.out?.[1]?.[0]||
    JSON.stringify(record.red)!==JSON.stringify(raw?.out?.[0]))throw Error('wrong recording');
 return raw;
}
// Rebuild captures from the recorded counter stream. Reject gaps or out-of-order captures.
export function readEvents(steps,n,fps,travel){
 const captures=[],landed=[];
 let red=0,blue=0;
 for(let i=0;i<n;i++){
  const r=steps[2*i],b=steps[2*i+1];
  if(r===red&&b===blue)continue;
  if((r===red+1&&r<=6&&blue===0&&b===blue)||(red===6&&r===red&&blue===0&&b===1)){
   const t=i/fps;
   if(t<(landed.at(-1)??0))throw Error('overlapping outlets');
   captures.push(t);landed.push(t+travel);red=r;blue=b;
  }else throw Error('invalid capture sequence');
 }
 if(landed.length!==7||landed[6]>=(n-1)/fps)throw Error('invalid result timing');
 return {captures,landed};
}
