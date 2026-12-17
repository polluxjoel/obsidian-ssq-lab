import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setImmediate as turn} from 'node:timers/promises';
import {createNetwork, handleNetwork, WEATHER_URL} from '../server/network.mjs';
import {auditHandler} from '../server/audit-http.mjs';
import {makeLedger, YEAR_END} from '../server/ledger.mjs';
import {official, sources} from '../server/official.mjs';

const time = '2026-12-17T11:45';
const now = () => Date.parse(time + ':00+08:00');
const weather = (extra={}) => Response.json({current:{
  time, relative_humidity_2m:36, surface_pressure:1022.5, ...extra
}});
const host = '127.0.0.1:4185';
const headers = {host, origin:'http://' + host, 'sec-fetch-site':'same-origin'};
const req = (url, extra={}, method='POST') => ({url, method, headers:{...headers,...extra}});
const reply = () => ({
  writeHead(code) {this.status=code},
  end(data) {this.body=data && JSON.parse(data)}
});
function select(n, mode, overrides={}, url='/api/network', method='POST') {
  const res=reply();
  handleNetwork(n, req(url, {
    'x-obsidian-revision':n.status().revision, 'x-obsidian-mode':mode, ...overrides
  }, method), res);
  return res;
}
function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(),'obsidian-mode-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('local on each boot; no request until explicit same-origin opt-in; no stale commands', async () => {
  const sent=[];
  const n=createNetwork({now,request:async (url,options)=>{sent.push({url,options});return weather()}});
  const first=n.status();
  assert.equal(first.online,false);
  assert.equal(first.reference,null);
  assert.equal(select(n,'online',{},'/api/network','GET').body.online,false);
  assert.equal(select(n,'online',{origin:undefined}).status,403);
  assert.equal(select(n,'online',{origin:'http://localhost:4185'}).status,403);
  assert.equal(select(n,'online',{'sec-fetch-site':'cross-site'}).status,403);
  assert.equal(select(n,'online',{'content-length':'12'}).status,400);
  assert.equal(select(n,'online',{},'/api/network?url=ignored').status,400);
  assert.equal(select(n,'online',{'x-obsidian-revision':'old'}).status,409);
  assert.equal(select(n,'invalid').status,400);
  assert.equal(sent.length,0);
  assert.equal(select(n,'online').body.weather,'loading');
  await turn();
  const live=n.status();
  assert.deepEqual(live.reference,{time,rh:36,pressure:1022.5});
  assert.equal(sent.length,1);
  assert.equal(sent[0].url,WEATHER_URL);
  assert.equal(new URL(sent[0].url).hostname,'api.open-meteo.com');
  assert.equal(sent[0].options.credentials,'omit');
  assert.equal(sent[0].options.redirect,'error');
  assert.equal(sent[0].options.body,undefined);
  assert.equal(select(n,'online').body.revision,live.revision);
  assert.equal(sent.length,1);
  assert.equal(select(n,'local').body.reference,null);
  assert.equal(n.current(live),false);
  assert.equal(n.permission(live.revision),undefined);
  assert.equal(select(n,'online',{'x-obsidian-revision':first.revision}).status,409);
  const restarted=createNetwork();
  assert.equal(restarted.status().online,false);
  assert.equal(select(restarted,'online',{'x-obsidian-revision':n.status().revision}).status,409);
});

test('off revokes weather; late results cannot cross two mode changes', async () => {
  const pending=[];
  const n=createNetwork({now,request:(_,opts)=>new Promise(resolve=>pending.push({resolve,signal:opts.signal}))});
  select(n,'online');
  select(n,'local');
  assert.ok(pending[0].signal.aborted);
  assert.equal(n.status().weather,'defaults');
  select(n,'online');
  pending[1].resolve(weather({relative_humidity_2m:63}));
  await turn();
  pending[0].resolve(weather());
  await turn();
  assert.equal(n.status().reference.rh,63);
  select(n,'local');
  assert.equal(n.status().reference,null);
});

test('invalid, oversized, expired and unavailable weather always use defaults', async () => {
  let clock=now();
  for (const response of [
    weather({time:'2026-12-16T00:00'}), weather({time:'2026-12-17T15:00'}),
    weather({relative_humidity_2m:-4}), weather({surface_pressure:null}),
    Response.json({junk:'x'.repeat(65536)}), new Response('<html>'),
    new Response('error',{status:500}), null
  ]) {
    const n=createNetwork({now,request:async()=>{if(!response)throw Error('down');return response}});
    select(n,'online');await turn();
    assert.equal(n.status().weather,'unavailable');
    assert.equal(n.status().reference,null);
  }
  const live=createNetwork({now:()=>clock,request:async()=>weather()});
  select(live,'online');await turn();
  const old=live.status();
  assert.ok(old.reference);
  clock+=3*3600_000+1;
  assert.equal(live.current(old),false);
  assert.equal(live.status().weather,'unavailable');
  assert.equal(live.status().reference,null);
});

test('offline locking stays local; verification requires current permission and is cancelled before commit', async t => {
  const dir=temporary(t);
  const n=createNetwork({now,request:async()=>weather()});
  let at=now(), calls=0, finish;
  const ledger=makeLedger({dir,now:()=>at,fetchMatch:async(slot,signal)=>{
    calls++;assert.ok(!signal.aborted);
    await new Promise(resolve=>{finish=resolve});
    // Simulate a transport that ignored cancellation and returned a valid pair.
    return {numbers:[1,2,3,4,5,6,2],sources:sources(slot.issue),pageHashes:['a'.repeat(64),'b'.repeat(64)]};
  }});
  const api=auditHandler(n,()=>ledger);
  const call=async (op,extra={})=>{
    const path='/api/audit/'+op, res=reply();
    await api(req(path,{'x-obsidian-audit':'double-source','x-obsidian-revision':n.status().revision,...extra},op==='status'?'GET':'POST'),res,path);
    return res;
  };
  assert.equal((await call('lock')).status,201);
  at=Date.parse(YEAR_END[0].review);
  assert.equal((await call('status')).body.canVerify,false);
  assert.equal((await call('verify')).status,403);
  select(n,'online');
  assert.equal((await call('status')).body.canVerify,true);
  assert.equal((await call('verify',{'x-obsidian-revision':'old'})).status,409);
  assert.equal((await call('verify',{origin:'https://example.invalid'})).status,403);
  assert.equal(calls,0);
  const active=call('verify');
  assert.equal(calls,1);
  select(n,'local');
  select(n,'online');
  finish();
  assert.equal((await active).status,409);
  assert.deepEqual(readdirSync(dir),['2026145.lock.json']);
  assert.equal(ledger.status().n,0);
  assert.equal(ledger.status().issue,2026145);
  const retry=call('verify');finish();
  assert.equal((await retry).body.n,1);
});

test('official reader cannot issue an unpermitted or already-revoked request',async()=>{
  await assert.rejects(official(YEAR_END[0]),/Online mode required/);
  await assert.rejects(official(YEAR_END[0],AbortSignal.abort()),{name:'AbortError'});
});
