import {auditHandler} from './audit-http.mjs';
import {verifiedHistory} from './ledger.mjs';
import {createNetwork,handleNetwork} from './network.mjs';
import http from 'node:http';
import {createStarHttp,STAR_INTENT,STAR_COMMIT} from './github-star-http.mjs';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { Worker } from 'node:worker_threads';
import {createHash,randomInt} from 'node:crypto';
const port=Number(process.env.PORT||4192);
const starApi=createStarHttp({port});
const network=createNetwork({changed:()=>{
 outdoorMotion=null;
 if(network.status().reference)void updateMotion();
}});
const validated=verifiedHistory(),auditApi=auditHandler(network);
const routes={'/outlet-roll.mjs':['outlet-roll.mjs','text/javascript; charset=utf-8'],'/ball-surface.mjs':['ball-surface.mjs','text/javascript; charset=utf-8'],'/support.css':['support.css','text/css; charset=utf-8'],'/support-prompt.mjs':['support-prompt.mjs','text/javascript; charset=utf-8'],"/appearance.css":["appearance.css","text/css; charset=utf-8"],"/scene-gallery.mjs":["scene-gallery.mjs","text/javascript; charset=utf-8"],"/scene-titanium.mjs":["scene-titanium.mjs","text/javascript; charset=utf-8"],"/history-ui.mjs":["history-ui.mjs","text/javascript; charset=utf-8"],"/history-compare.mjs":["history-compare.mjs","text/javascript; charset=utf-8"],"/data/history-draws-2024-2026.json":["data/history-draws-2024-2026.json","application/json; charset=utf-8"],'/network.mjs':['network.mjs','text/javascript; charset=utf-8'],'/network.css':['network.css','text/css; charset=utf-8'],'/replay.mjs':['replay.mjs','text/javascript; charset=utf-8'],'/replay.css':['replay.css','text/css; charset=utf-8'],'/audit.mjs':['audit.mjs','text/javascript; charset=utf-8'],'/audit.css':['audit.css','text/css; charset=utf-8'],'/':['index.html','text/html; charset=utf-8'],'/style.css':['style.css','text/css; charset=utf-8'],'/instrument.css':['instrument.css','text/css; charset=utf-8'],'/gallery.css':['gallery.css','text/css; charset=utf-8'],'/app.mjs':['app.mjs','text/javascript; charset=utf-8'],'/render.mjs':['render.mjs','text/javascript; charset=utf-8'],'/mark.svg':['mark.svg','image/svg+xml'],'/favicon.ico':['mark.svg','image/svg+xml'],'/three.mjs':['three.mjs','text/javascript; charset=utf-8']};
const enc=x=>gzipSync(JSON.stringify(x));
let analysis=null,localMotion=null,outdoorMotion=null,busy=false,drawJobs=0;
const work=(kind,more={})=>new Promise((res,rej)=>{
 const w=new Worker(new URL('./worker.mjs',import.meta.url),{workerData:{kind,...more}});
 const timeout=setTimeout(()=>{w.terminate();rej(new Error('后台计算超时'));},30000);
 w.once('message',v=>{clearTimeout(timeout);res(v);});w.once('error',e=>{clearTimeout(timeout);rej(e);});w.once('exit',c=>{if(c){clearTimeout(timeout);rej(new Error('后台任务失败'));}});
});
// Keep the offline preview isolated. A late worker can never repopulate a revoked reference.
async function updateMotion(){
 if(busy)return;
 const snapshot=network.status();
 busy=true;
 try{
  const seed=(Math.floor(Date.now()/60000)+902311)>>>0;
  const x=await work('motion',{seed,cfg:snapshot.reference});
  if(!x.complete)return;
  const bundle={plain:Buffer.from(JSON.stringify(x)),zip:enc(x)};
  if(!snapshot.reference)localMotion=bundle;
  else if(network.current(snapshot))outdoorMotion={...bundle,snapshot};
 }catch(e){console.error('motion:',e.message)}finally{
  busy=false;
  if(!network.current(snapshot)&&!cachedMotion())void updateMotion();
 }
}
function cachedMotion(){
 if(!network.status().reference)return localMotion;
 return outdoorMotion&&network.current(outdoorMotion.snapshot)?outdoorMotion:null;
}
function api(req,res,data){
 if(!data){res.writeHead(503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Retry-After':'2'});return res.end('{"loading":true}');}
 const zipped=/\bgzip\b/i.test(req.headers['accept-encoding']||'');const payload=zipped?data.zip:data.plain;
 res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Accept-Encoding','Content-Length':payload.length,...(zipped?{'Content-Encoding':'gzip'}:{})});
 return res.end(req.method==='HEAD'?undefined:payload);
}
async function handler(req,res){
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){res.writeHead(403);return res.end()}
 if(!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);return res.end()}
 const pathname=req.url.split('?')[0];
 if(pathname===STAR_INTENT||pathname===STAR_COMMIT)return starApi(req,res,pathname);
 if(pathname==='/api/network')return handleNetwork(network,req,res);
 if(pathname.startsWith('/api/audit/'))return auditApi(req,res,pathname);

 if(pathname==='/api/draw'){
  if(req.method!=='POST'){res.writeHead(405,{'Allow':'POST'});return res.end();}
  if(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site'])){res.writeHead(403);return res.end();}
  if(drawJobs>=3){res.writeHead(429,{'Retry-After':'2'});return res.end();}
  drawJobs++;
  try{
   const snapshot=network.status();
   const x=await work('motion',{seed:randomInt(1,0x100000000),cfg:snapshot.reference,fps:120});
   if(!network.current(snapshot)){
    res.writeHead(409,{'Cache-Control':'no-store'});return res.end();
   }
   if(!x.complete){res.writeHead(503);return res.end();}
   return api(req,res,{plain:Buffer.from(JSON.stringify(x)),zip:enc(x)});
  }catch(e){console.error('draw:',e.message);res.writeHead(503);return res.end();}
  finally{drawJobs--;}
 }
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'});return res.end();}
 if(pathname==='/api/analysis')return api(req,res,analysis);
 if(pathname==='/api/motion'||pathname==='/healthz'){
  const motion=cachedMotion();
  if(!motion)void updateMotion();
  if(pathname==='/api/motion')return api(req,res,motion);
  const {weather,online}=network.status();
  res.writeHead(analysis&&motion?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});
  return res.end(JSON.stringify({ready:!!(analysis&&motion),weather,online,version:"4.4.2-r2"}));
 }
 const file=Object.hasOwn(routes,pathname)?routes[pathname]:undefined; if(!file){res.writeHead(404);return res.end('Not found');}
 try{
  const z=await readFile(new URL('../public/'+file[0],import.meta.url));
  res.writeHead(200,{'Content-Type':file[1],'Cache-Control':pathname==='/'?'no-cache':'public,max-age=300',
   'ETag':'"'+createHash('sha256').update(z).digest('hex').slice(0,24)+'"'});
  res.end(req.method==='HEAD'?undefined:z);
 }catch{res.writeHead(500);res.end('Unavailable');}
}
http.createServer(handler).listen(port,'127.0.0.1',()=>console.log('Draw Lab server on '+port));
await Promise.allSettled([updateMotion(),work('analysis',{raw:validated}).then(x=>{analysis={plain:Buffer.from(JSON.stringify(x)),zip:enc(x)};}).catch(e=>console.error('analysis:',e.message))]);
setInterval(()=>{void updateMotion()},45_000).unref();
