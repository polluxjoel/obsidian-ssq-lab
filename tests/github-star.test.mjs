import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createGitHubStar, githubArguments, githubEnvironment, interpretCli} from '../server/github-star.mjs';
import {createStarHttp,STAR_INTENT,STAR_COMMIT} from '../server/github-star-http.mjs';
import {nextSupportUsage} from '../public/replay.mjs';

test('the durable usage state has exactly one optional offer at 20; decisions do not count or reverse success',()=>{
 let s=nextSupportUsage(undefined);
 for(let i=1;i<=19;i++){s=nextSupportUsage(s,'record');assert.deepEqual(nextSupportUsage(s,'offer'),s);}
 s=nextSupportUsage(s,'record');assert.deepEqual(s,{count:20,prompt:'new'});
 s=nextSupportUsage(s,'offer');assert.deepEqual(s,{count:20,prompt:'offered'});
 assert.deepEqual(nextSupportUsage(s,'offer'),s);
 const n=nextSupportUsage(s,'dismissed');assert.equal(nextSupportUsage(n,'offer').prompt,'dismissed');
 const x=nextSupportUsage(nextSupportUsage(n,'record'),'starred');assert.deepEqual(x,{count:21,prompt:'starred'});
 assert.equal(nextSupportUsage(x,'dismissed').prompt,'starred');
 assert.equal(nextSupportUsage({count:0,prompt:'new'},'starred').prompt,'new');
});
test('fixed CLI argv and authentic account: do not use ambient tokens, alternate CLI configuration or forwarded proxy',()=>{
 assert.deepEqual(githubArguments('GET').slice(0,6),['api','--hostname','github.com','--include','--silent','--method']);
 assert.equal(githubArguments('GET').at(-1),'https://api.github.com/user/starred/polluxjoel/obsidian-ssq-lab');
 assert.ok(githubArguments('PUT').includes('Content-Length: 0'));
 assert.throws(()=>githubArguments('DELETE'));
 const e=githubEnvironment({SystemRoot:'/os',HOME:'/person',GH_TOKEN:'owned',GITHUB_TOKEN:'other',GH_HOST:'elsewhere',
  gh_config_dir:'/unexpected',GITHUB_API_URL:'http://example.invalid',GH_DEBUG:'api',HTTPS_PROXY:'http://proxy.invalid',SSL_CERT_FILE:'/bad',OTHER:'hidden'});
 assert.equal(e.HOME,'/person');assert.equal(e.GH_PROMPT_DISABLED,'1');
 for(const k of ['GH_TOKEN','GITHUB_TOKEN','GH_HOST','gh_config_dir','GITHUB_API_URL','GH_DEBUG','HTTPS_PROXY','SSL_CERT_FILE','OTHER'])assert.equal(e[k],undefined);
 assert.deepEqual(interpretCli({code:'ENOENT'}),{kind:'missing-cli'});
 assert.deepEqual(interpretCli({code:4}),{kind:'auth-required'});
 assert.deepEqual(interpretCli({code:1,killed:true},'HTTP/2.0 404 Not Found'),{kind:'connection'});
 assert.deepEqual(interpretCli({code:'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'},'HTTP/2.0 204 No Content'),{kind:'connection'});
 assert.deepEqual(interpretCli({code:1},'HTTP/2.0 204 No Content'),{kind:'connection'});
 assert.deepEqual(interpretCli({code:1},'','Please run gh auth login'),{kind:'auth-required'});
 assert.deepEqual(interpretCli(null,'HTTP/2.0 204 No Content\r\nAuthorization: not public\n',''),{kind:'http',status:204});
});
test('no real GitHub writes: mocked CLI distinguishes one authorized write, already starred, auth, unavailable and uncertain',async()=>{
 const scenarios=[
  {status:[404,204],expected:'starred',calls:['GET','PUT']},{status:[204],expected:'already-starred',calls:['GET']},
  {status:[401],expected:'auth-required',calls:['GET']},{status:[403],expected:'blocked',calls:['GET']},
  {status:[429],expected:'blocked',calls:['GET']},{status:[404,404],expected:'repo-unavailable',calls:['GET','PUT']},
  {status:[404,401],expected:'auth-required',calls:['GET','PUT']},{status:[404,500],expected:'connection',calls:['GET','PUT']},
  {status:[404,304],expected:'connection',calls:['GET','PUT']},
 ];
 for(const s of scenarios){
  const calls=[];
  const run=createGitHubStar({findBinary:async()=>'/verified/gh',env:{GH_TOKEN:'fake-secret',HOME:'/test'},invoke:(exe,args,opts,cb)=>{
   assert.equal(exe,'/verified/gh');assert.equal(opts.shell,false);assert.equal(opts.windowsHide,true);assert.ok(opts.timeout>=25000);assert.equal(opts.env.GH_TOKEN,undefined);
   const status=s.status[calls.length];calls.push(args[args.indexOf('--method')+1]);cb(null,'HTTP/2 '+status+' Fake\r\nX-CLI: diagnostic-value','do-not-publish');
  }});
  assert.equal(await run(),s.expected);assert.deepEqual(calls,s.calls);
 }
 assert.equal(await createGitHubStar({findBinary:async()=>null,invoke:()=>{throw Error('must not run');}})(),'missing-cli');
});
async function serverOf(fn,now=Date.now){
 let handler,port;
 const server=http.createServer((req,res)=>void handler(req,res,req.url.split('?')[0]));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));port=server.address().port;
 const host='127.0.0.1:'+port;handler=createStarHttp({port,perform:fn,now});
 function req(path,{data={},headers={},method='POST'}={}){
  const body=JSON.stringify(data),h={host,origin:'http://'+host,'sec-fetch-site':'same-origin','sec-fetch-mode':'same-origin',
   'sec-fetch-dest':'empty','content-type':'application/json','content-length':Buffer.byteLength(body),'x-obsidian-star':'confirm-v4',...headers};
  return new Promise((resolve,reject)=>{
   const r=http.request({host:'127.0.0.1',port,path,method,headers:h},res=>{let s='';res.on('data',c=>s+=c);res.on('end',()=>resolve({code:res.statusCode,body:JSON.parse(s),headers:res.headers}));});r.on('error',reject);r.end(body);
  });
 }
 return {req,close:()=>new Promise(resolve=>server.close(resolve))};
}
function token(a){return {data:{nonce:a.body.nonce},headers:{cookie:a.headers['set-cookie'][0].split(';')[0]}};}
test('HTTP only accepts a fresh same-origin explicit challenge and the matching HttpOnly cookie, never forwards diagnostics',async()=>{
 let writes=0;
 const s=await serverOf(async()=>{writes++;return 'starred';});
 try{
  const no=await s.req(STAR_INTENT);assert.equal(no.code,400);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true},headers:{origin:'https://other.invalid'}})).code,403);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true},headers:{host:'other.invalid'}})).code,403);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true},headers:{'x-forwarded-for':'127.0.0.1'}})).code,403);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true},headers:{'content-type':'text/plain'}})).code,403);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true},headers:{'sec-fetch-mode':'cors'}})).code,403);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true},headers:{'sec-fetch-dest':'iframe'}})).code,403);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true},headers:{'x-obsidian-star':'unspecified'}})).code,403);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true},headers:{'x-obsidian-star':'confirm-v1'}})).code,403);
  assert.equal((await s.req(STAR_INTENT,{method:'OPTIONS'})).code,405);
  assert.equal((await s.req(STAR_INTENT,{method:'GET'})).code,405);
  assert.equal((await s.req(STAR_INTENT+'?x=1',{data:{confirm:true}})).code,400);
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true,repository:'other/project'}})).code,400);
  assert.equal(writes,0);
  const a=await s.req(STAR_INTENT,{data:{confirm:true}});assert.equal(a.code,201);assert.equal(writes,0);
  assert.match(a.headers['set-cookie'][0],/HttpOnly; SameSite=Strict/);assert.match(a.body.nonce,/^[a-f0-9]{64}$/);assert.notEqual(a.headers['access-control-allow-origin'],'*');
  assert.equal((await s.req(STAR_COMMIT,{data:{nonce:a.body.nonce}})).code,403);
  assert.equal((await s.req(STAR_COMMIT,{...token(a),data:{nonce:a.body.nonce,target:'another'}})).code,400);
  const out=await s.req(STAR_COMMIT,token(a));assert.equal(out.code,200);assert.deepEqual(out.body,{state:'starred'});
  assert.equal((await s.req(STAR_COMMIT,token(a))).code,403);assert.equal(writes,1);
 }finally{await s.close();}
});
test('expired/replayed consent and concurrent clicks never spawn a second star runner; failures are enumerated',async()=>{
 let writes=0,ms=0,start,resolve;
 const acquired=new Promise(r=>{start=r});
 const s=await serverOf(async()=>{writes++;start();return new Promise(r=>resolve=r);},()=>ms);
 try{
  const a=await s.req(STAR_INTENT,{data:{confirm:true}});ms=90100;
  assert.equal((await s.req(STAR_COMMIT,token(a))).code,403);
  const b=await s.req(STAR_INTENT,{data:{confirm:true}}),c=await s.req(STAR_INTENT,{data:{confirm:true}});
  const pending=s.req(STAR_COMMIT,token(b));await acquired;
  assert.equal((await s.req(STAR_INTENT,{data:{confirm:true}})).code,409);
  assert.equal((await s.req(STAR_COMMIT,token(c))).code,409);
  resolve('raw secret upstream not allowed');const u=await pending;assert.deepEqual(u.body,{state:'connection'});
  assert.equal((await s.req(STAR_COMMIT,token(c))).code,403);assert.equal(writes,1);
 }finally{await s.close();}
});
