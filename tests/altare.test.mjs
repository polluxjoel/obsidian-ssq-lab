import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
const origin='https://obsidian-ssq-lab.go.altare.global',host=new URL(origin).host;
async function portFree(){
 const s=net.createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const port=s.address().port;
 await new Promise(r=>s.close(r));return port;
}
function request(port,path,hostHeader,options={}){
 return new Promise((resolve,reject)=>{
  const req=http.request({host:'127.0.0.1',port,path,method:options.method||'GET',headers:{Host:hostHeader,...options.headers},timeout:35000},res=>{
   const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode,body:Buffer.concat(chunks).toString()}));});
  req.on('timeout',()=>req.destroy(Error('timeout')));req.on('error',reject);req.end();
 });
}
async function run(cloud,fn){
 const port=await portFree(),env={...process.env,PORT:String(port),OBSIDIAN_LOCAL_ONLY:cloud?'0':'1',OBSIDIAN_PUBLIC_ORIGIN:cloud?origin:''};
 const p=spawn(process.execPath,['server/index.mjs','--altare'],{env,stdio:['ignore','pipe','pipe'],windowsHide:true});
 let log='';p.stdout.on('data',x=>log+=x);p.stderr.on('data',x=>log+=x);
 try{
  let ready=false;for(let x=0;x<120;x++){
   if(p.exitCode!==null)throw Error(log);
   try{const h=await request(port,'/healthz',cloud?host:'localhost:'+port);ready=h.status===200&&JSON.parse(h.body).ready;if(ready)break;}catch{}
   await new Promise(r=>setTimeout(r,250));
  }
  assert.ok(ready,log);await fn(port,log);
 }finally{const exited=once(p,'exit');if(p.exitCode===null){p.kill();await exited;}}
}
test('Altare HTTPS host, functional draw, rejects foreign host and local-only writes',async()=>{
 await run(true,async(port,log)=>{
  assert.match(log,/Altare public demo/);
  const get=(path,h=host,opts={})=>request(port,path,h,opts);
  assert.equal((await get('/')).status,200);
  assert.equal((await get('/app.mjs')).status,200);
  assert.equal((await get('/api/analysis')).status,200);
  assert.equal((await get('/api/motion')).status,200);
  assert.equal((await get('/','evil.example')).status,403);
  assert.equal((await get('/','upstream.internal:32189',{headers:{'X-Forwarded-Host':host,'X-Forwarded-Proto':'https'}})).status,200);
  assert.equal((await get('/','upstream.internal:32189',{headers:{'X-Forwarded-Host':host,'X-Forwarded-Proto':'http'}})).status,200);
  assert.equal((await get('/','upstream.internal:32189',{headers:{'X-Forwarded-Host':host}})).status,403);
  assert.equal((await get('/','evil.example',{headers:{'X-Forwarded-Host':host,'X-Forwarded-Proto':'http'}})).status,403);
  assert.equal((await get('/api/draw','upstream.internal:32189',{method:'POST',headers:{'X-Forwarded-Host':host,'X-Forwarded-Proto':'http',Origin:'http://obsidian-ssq-lab.go.altare.global','Content-Length':0}})).status,403);
  assert.equal((await get('/','upstream.internal:32189',{headers:{'X-Forwarded-Host':'evil.example','X-Forwarded-Proto':'https'}})).status,403);
  assert.equal((await get('/api/github-star/intent','upstream.internal:32189',{method:'POST',headers:{'X-Forwarded-Host':host,'X-Forwarded-Proto':'https',Origin:origin,'Content-Length':0}})).status,403);
  assert.equal((await get('/','localhost:'+port)).status,403);
  assert.equal(JSON.parse((await get('/api/network')).body).cloud,true);
  for(const path of ['/api/network','/api/audit/lock','/api/audit/verify','/api/github-star/intent','/api/github-star']){
   assert.equal((await get(path,host,{method:'POST',headers:{Origin:origin,'Content-Length':0}})).status,403);
  }
  assert.equal((await get('/api/draw',host,{method:'POST',headers:{Origin:'https://evil.example','Content-Length':0}})).status,403);
  const draw=await get('/api/draw',host,{method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':'same-origin','Content-Length':0}});
  assert.equal(draw.status,200);const m=JSON.parse(draw.body);assert.equal(m.fps,120);assert.equal(new Set(m.out[0]).size,6);assert.equal(m.out[1].length,1);
 });
});
test('desktop remains loopback only and network/audit status preserved',async()=>{
 await run(false,async port=>{
  const local='localhost:'+port;
  assert.equal((await request(port,'/',local)).status,200);
  assert.equal((await request(port,'/',host)).status,403);
  const state=JSON.parse((await request(port,'/api/network',local)).body);assert.equal(state.online,false);assert.equal(state.cloud,undefined);
  assert.equal((await request(port,'/api/audit/status',local)).status,200);
 });
});
