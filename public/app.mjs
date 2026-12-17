import {startNetwork} from './network.mjs';
import { saveRecording, loadRecording, listRecordings, readEvents } from './replay.mjs';
import { renderer, fallback, TRAVEL, PASS_TIME, APPEARANCES, validAppearance } from './render.mjs?v=4.4.2-r2';
import {traceSeed,ballProfile,prepareOutlet,REST_HOLD} from './outlet-roll.mjs?v=4.4.2-r2';
import { createHistoryPane } from './history-ui.mjs';
import { makeSupportPanel } from './support-prompt.mjs?v=4.4.1-r4';
const $=id=>document.getElementById(id), norm=n=>String(n).padStart(2,'0');
const svg=(tag,attr,text)=>{const el=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attr))el.setAttribute(k,v);if(text!=null)el.textContent=text;return el;};
startNetwork();
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let canvas=$('view'),draw;
let materialReady=false;
const appearanceKey='obsidian-appearance-v1';
let appearance='marble';try{appearance=validAppearance(localStorage.getItem(appearanceKey))}catch{}
document.documentElement.dataset.appearance=appearance;
const appearanceButtons=[...document.querySelectorAll('[data-appearance-option]')];
function showAppearance(announce=false){
 for(const b of appearanceButtons)b.setAttribute('aria-pressed',String(b.dataset.appearanceOption===appearance));
 const st=$('appearance-feedback');
 if(announce)st.textContent='已切换为'+APPEARANCES[appearance];
 $('appearance-current').textContent=APPEARANCES[appearance];
}
function chooseAppearance(next){
 if(!Object.hasOwn(APPEARANCES,next)||appearance===next)return;
 appearance=next;
 document.documentElement.dataset.appearance=appearance;
 try{localStorage.setItem(appearanceKey,next)}catch{}
 draw?.setAppearance?.(next);
 showAppearance(true);
 refresh();
}
for(const b of appearanceButtons)b.onclick=()=>chooseAppearance(b.dataset.appearanceOption);
showAppearance();

const key='obsidian-draws-v1', startBtn=$('start'), clock=$('timer');
const valid=(a,max,n)=>Array.isArray(a)&&a.length===n&&new Set(a).size===n&&a.every(v=>Number.isInteger(v)&&v>=1&&v<=max);
let logs=[];try{logs=JSON.parse(localStorage.getItem(key)||'[]').filter(o=>o&&typeof o.time==='string'&&Number.isFinite(Date.parse(o.time))&&valid(o.red,33,6)&&valid([o.blue],16,1)).slice(0,5)}catch{}
const centers=[33,16], limit=[6,1];
const makeWorld=(ids,seed=0x73168eab)=>ids.map((a,k)=>({t:0,last:null,out:[],balls:a.map(number=>({number,x:0,y:0,z:0,alive:true,profile:ballProfile(seed,k,number)}))}));
const idle=makeWorld(centers.map(n=>Array.from({length:n},(_,i)=>i+1)));
for(const w of idle)w.balls.forEach((p,j)=>{p.x=((j*5%7)-3)*.075;p.z=(Math.floor(j/7)-2)*.08+.016*Math.sin(j*36);p.y=-.199});
let world=idle, clip, loading=false, elapsed=0, lastTick=0, running=false, sound=false, ac, needFrame=true, scheduled=false;
const slots=Array.from({length:7},(_,i)=>{
 const slot=document.createElement('div');slot.className='slot';
 const ball=document.createElement('span');ball.className='ball'+(i===6?' blue':'');ball.textContent='·';ball.id='slot-'+(i+1);
 const title=document.createElement('span');title.textContent=i===6?'蓝 01':'红 '+norm(i+1);
 slot.append(ball,title);$('slots').append(slot);return ball;
});
const available=new Set(),sessionOnly=new Set(),broken=new Set();
let replaying=false,paused=false,selected=null,source=null,storageOK=true,closeup=false;
let speed=1,revealed=0,caught=0,lastK=0;
const stage=$('stage'),transport=$('transport'),seek=document.createElement('input');
const seatCount=$('slotCounter');
const setData=(key,value)=>{if(stage.dataset[key]!==value)stage.dataset[key]=value};
seek.type='range';seek.id='seekReplay';seek.min='0';seek.step='1';seek.setAttribute('aria-label','回放进度，按方向键逐帧查看');
$('timeline').prepend(seek);
function controls(){
 const busy=running||loading;
 startBtn.disabled=busy||!materialReady;
 $('startlabel').textContent=!materialReady?'正在准备':loading?(replaying?'读取轨迹':'准备中'):running?(replaying?'回放中':'摇奖中'):logs.length?'再摇一轮':'开始摇奖';
 transport.hidden=!replaying||loading;
 stage.dataset.mode=replaying?'replay':running?'live':'idle';
 stage.dataset.paused=String(paused);
 $('pauseReplay').textContent=paused?'继续':'暂停';
 $('speedReplay').textContent=speed+'×';
 $('replayFlag').hidden=!replaying;
 $('replayFlag').textContent=paused?'回放暂停':'原轨回放';
 $('history').querySelectorAll('.replay').forEach(btn=>{btn.disabled=busy});
}
const support=makeSupportPanel(document);
const comparison=createHistoryPane($,picked=>{
 $('history').querySelectorAll('.history-pick').forEach(x=>{const on=x.dataset.key===picked;x.setAttribute('aria-pressed',String(on));x.closest('.record').classList.toggle('comparing',on)});
});
function drawLogs(prefer=null){
 comparison.update(logs,prefer);
 $('count').textContent=norm(logs.length);
 $('history').replaceChildren(...Array.from({length:5},(_,i)=>{
  const o=logs[i],li=document.createElement('li'), l=document.createElement('div'),n=document.createElement('span'),t=document.createElement('span'),row=document.createElement('div');
  li.className='record'+(o?(i===0?' latest':''):' empty');l.className='label';row.className='row';
  n.textContent=o?(i===0?'最新一轮':'记录 '+norm(i+1)):'记录 '+norm(i+1);
  t.textContent=o?new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}).format(new Date(o.time)):'未采集';
  l.append(n,t);
  if(o){
   const cmp=document.createElement('button');cmp.type='button';cmp.className='history-pick';cmp.textContent='对照';cmp.dataset.key=comparison.keyFor(o);
   cmp.setAttribute('aria-label',n.textContent+'的历史比对');cmp.setAttribute('aria-controls','compare-card');cmp.setAttribute('aria-pressed',String(comparison.isSelected(o)));cmp.onclick=()=>comparison.choose(o);
   li.classList.toggle('comparing',comparison.isSelected(o));l.append(cmp);
   if(available.has(o.id)){
    const btn=document.createElement('button');btn.type='button';btn.className='replay';btn.disabled=running||loading;
    btn.textContent=selected===o?'回放中':sessionOnly.has(o.id)?'本页回放':'回放';
    btn.setAttribute('aria-label',btn.textContent+' · '+n.textContent+' '+t.textContent);
    btn.title='查看本轮原始轨迹，不会重新摇奖';btn.onclick=()=>replay(o);
    l.append(btn);li.classList.toggle('selected',selected===o);
   }else{
    const note=document.createElement('span');note.className='noTape';
    note.textContent=broken.has(o.id)?'轨迹异常':'仅号码';l.append(note);
   }
  }
  if(!o){const tick=document.createElement('span');tick.className='empty-tick';tick.setAttribute('aria-hidden','true');li.append(l,tick);return li;}
  const sortedRed=[...o.red].sort((a,b)=>a-b);
  Array.from({length:7},(_,j)=>{
   const p=document.createElement('span');p.className='ball'+(o?' full':'')+(j===6?' blue':'');p.textContent=o?norm(j===6?o.blue:sortedRed[j]):'·';row.append(p);
  });
  li.append(l,row);return li;
 }));
}
try{localStorage.getItem(key)}catch{storageOK=false}
drawLogs();controls();
listRecordings().then(ids=>{for(const id of ids)available.add(id);drawLogs()});
function effect(which){
 if(!sound||!ac||ac.state!=='running')return;
 const oscillator=ac.createOscillator(), gain=ac.createGain(),t=ac.currentTime;
 const a=which==='in'?102:which==='blue'?630:410;
 oscillator.type=which==='in'?'triangle':'sine';oscillator.frequency.setValueAtTime(a,t);oscillator.frequency.exponentialRampToValueAtTime(a*.54,t+.12);
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(which==='in'?.014:.14,t+.012);gain.gain.exponentialRampToValueAtTime(.0001,t+.2);
 oscillator.connect(gain).connect(ac.destination);oscillator.start(t);oscillator.stop(t+.21);
}
$('audio').addEventListener('click',()=>{
 if(!ac){try{ac=new AudioContext()}catch{return}}
 sound=!sound;if(sound)ac.resume().catch(()=>{});
 const e=$('audio');e.setAttribute('aria-pressed',String(sound));e.setAttribute('aria-label',sound?'关闭声音':'开启声音');
 e.querySelector('path').setAttribute('d',sound?'M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10':'M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6');
 if(sound)effect('red');
});
const setStatus=(phase,description)=>{if($('phase').textContent!==phase)$('phase').textContent=phase;if($('status').textContent!==description)$('status').textContent=description;};
function mountRenderer(){
 const compatible=()=>{const c=canvas.cloneNode();canvas.replaceWith(c);canvas=c;draw=fallback(canvas);materialReady=true;$('gfx').textContent='兼容视图 · 材质需 WebGL';controls();refresh();};
 try{draw=renderer(canvas,appearance);$('gfx').textContent='WEBGL · 双玻璃舱';}catch(e){console.warn('WebGL unavailable',e);compatible();return;}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();compatible()},{once:true});
 setStatus('设备准备','正在准备三套本地材质。');const own=draw;
 const finishWarm=()=>{if(draw!==own)return;materialReady=true;controls();setStatus('设备待机','等待启动。红球出齐后开启蓝球舱。');refresh();};
 draw.prepare(idle).then(finishWarm,e=>{console.warn('Material prewarm',e);finishWarm()});
}
mountRenderer();
function refresh(){needFrame=true;if(!scheduled){scheduled=true;requestAnimationFrame(frame)}}
new ResizeObserver(refresh).observe($('stage'));
const from64=a=>Uint8Array.from(atob(a),c=>c.charCodeAt(0));
async function getAPI(key,opts={}){
 const r=await fetch('/api/'+key,{signal:AbortSignal.timeout(25000),cache:'no-store',...opts});
 if(!r.ok)throw Error(String(r.status));return r.json();
}
function parse(d){
 if(!d.complete||d.stride!==208||!Number.isInteger(d.n)||d.n<2||d.n>3800||![30,60,120].includes(d.fps)||!valid(d.ids?.[0],33,33)||!valid(d.ids?.[1],16,16)||!valid(d.out?.[0],33,6)||!valid(d.out?.[1],16,1))throw Error('invalid motion');
 const b=from64(d.frames),steps=from64(d.steps);
 if(b.length!==d.stride*d.n*2||steps.length!==2*d.n)throw Error('invalid frames');
 const {captures,landed}=readEvents(steps,d.n,d.fps,TRAVEL);
 const v=new DataView(b.buffer);
 const seed=traceSeed(b),outlets=captures.map((time,i)=>{
  const k=i===6?1:0,index=Math.round(time*d.fps),off=index*d.stride+(k?202:132),number=d.out[k][k?0:i];
  const profile=ballProfile(seed,k,number),initialX=v.getInt16(2*(off+2),true)/1e4;
  return {captureClock:v.getInt16(2*off,true)/100-v.getInt16(2*(off+1),true)/1000,profile,motion:prepareOutlet(profile,initialX)};
 });
 return {...d,v,steps,landed,captures,seed,outlets};
}
const int=(v,j)=>v.getInt16(j*2,true);
function decode(t){
 const raw=t*clip.fps,fpts=Math.min(clip.n-1,Math.abs(raw-Math.round(raw))<1e-8?Math.round(raw):raw),a=Math.floor(fpts),b=Math.min(a+1,clip.n-1),f=fpts-a,v=clip.v;let p=a*clip.stride,q=b*clip.stride;
 for(let k=0;k<2;k++){
  const w=world[k];
  for(const u of w.balls){
   u.alive=!!int(v,p+3);
   u.x=(int(v,p)*(1-f)+int(v,q)*f)/1e4;u.y=(int(v,p+1)*(1-f)+int(v,q+1)*f)/1e4;u.z=(int(v,p+2)*(1-f)+int(v,q+2)*f)/1e4;p+=4;q+=4;
  }
  w.t=(int(v,p)*(1-f)+int(v,q)*f)/100;
  const n=int(v,p+5),age=int(v,p+1)/1000;
  const ordinal=(k?6:0)+clip.steps[2*a+k]-1;
  w.last=n&&age>=0&&age<TRAVEL+REST_HOLD?{age:age+f/clip.fps,number:n,x:int(v,p+2)/1e4,y:int(v,p+3)/1e4,z:int(v,p+4)/1e4,...clip.outlets[ordinal]}:null;
  w.out=clip.out[k].slice(0,clip.steps[2*a+k]);p+=6;q+=6;
 }
}
function camera(on){
 closeup=on;
 stage.dataset.camera=on?'gate':'wide';
 $('camWide').setAttribute('aria-pressed',String(!on));
 $('camGate').setAttribute('aria-pressed',String(on));
 refresh();
}
$('camWide').onclick=()=>camera(false);
$('camGate').onclick=()=>camera(true);
function showSlots(n){
 if(revealed===n)return;
 seatCount.textContent=n+' / 7';
 slots.forEach((slot,i)=>{
  const value=i<n?norm(i===6?clip.out[1][0]:clip.out[0][i]):'·';
  if(slot.textContent!==value)slot.textContent=value;
  slot.classList.toggle('full',i<n);
 });
 revealed=n;needFrame=true;
}
function paintPosition(soundOn){
 decode(elapsed);
 const captures=clip.captures.filter(t=>t<=elapsed).length;
 const seats=clip.landed.filter(t=>t<=elapsed).length;
 if(soundOn&&captures>caught)effect('in');
 if(soundOn&&seats>revealed)effect(seats===7?'blue':'red');
 caught=captures;showSlots(seats);
 lastK=world[1].t>.015?1:0;
 setData('chamber',lastK?'blue':'red');
 const age=world[lastK].last?.age;
 setData('ringing',String(Number.isFinite(age)&&age>=PASS_TIME&&age<PASS_TIME+.115));
 $('gateName').textContent=lastK?'蓝球舱':'红球舱';
 if(seats===7&&closeup)camera(false);
 if(replaying){
  const index=Math.round(elapsed*clip.fps);
  seek.value=String(index);
  const mark=paused?clip.captures.findIndex(t=>Math.round((t+PASS_TIME)*clip.fps)===index):-1;
  marks.querySelectorAll('.cue').forEach((el,i)=>{const next=String(i===mark);if(el.getAttribute('aria-current')!==next)el.setAttribute('aria-current',next)});
  $('timeReplay').textContent=(index+1)+' / '+clip.n+' 帧';
  $('timeline').style.setProperty('--progress',100*index/(clip.n-1)+'%');
  setStatus(paused?'回放暂停':'原轨回放','第 '+(logs.indexOf(selected)+1)+' 条 · 已落槽 '+seats+' / 7 · 不新增记录');
 }else if(seats===7)setStatus('本轮结束','已落槽 7 / 7 · 保存轨迹中');
 else if(lastK===1)setStatus(world[1].last?'蓝球出舱':'蓝球混合',world[1].last?'蓝球在浅槽内滚向落槽。':'红球已出齐，蓝球舱正在混合。');
 else setStatus(world[0].last?'红球出舱':caught===6?'切换蓝球舱':'红球混合','已落槽 '+seats+' / 6 颗红球');
 clock.textContent=elapsed.toFixed(2).padStart(5,'0')+' s';
}
async function finish(){
 let comparisonRecord=null;
 running=false;setData('ringing','false');camera(false);
 if(replaying){
  replaying=paused=false;selected=null;
  setStatus('回放结束','原始出球顺序 · 未新增记录');
 }else{
  loading=true;
  const {record,durable}=await saveRecording(source,new Date().toISOString(),logs,storageOK);
  available.add(record.id);
  comparisonRecord=record;
  logs=[record,...logs].slice(0,5);
  for(const cache of [available,broken,sessionOnly])for(const id of cache)if(!logs.some(o=>o.id===id))cache.delete(id);
  if(!durable)sessionOnly.add(record.id);
  if(storageOK)try{localStorage.setItem(key,JSON.stringify(logs))}catch{storageOK=false}
  loading=false;
  setStatus('本轮结束',durable&&storageOK?'原轨迹已存入最近五轮。':'浏览器存储受限，轨迹仅在本页可用。');
  if(durable)void support.afterDurableRecording();
 }
 drawLogs(comparisonRecord);controls();
}
function frame(t){
 scheduled=false;
 if(running&&!paused){
  const advance=Math.min(.13,Math.max(0,(t-(lastTick||t))/1000));
  elapsed=Math.min((clip.n-1)/clip.fps,elapsed+advance*speed);lastTick=t;
  paintPosition(true);
  if(elapsed>=(clip.n-1)/clip.fps)void finish();
 }
 if(needFrame||!reduce.matches){draw(world,running,lastK,closeup);needFrame=false}
 if(running&&!paused&&!scheduled){scheduled=true;requestAnimationFrame(frame)}
}
function jump(index){
 if(!running||!replaying)return;
 paused=true;lastTick=0;
 elapsed=Math.max(0,Math.min(clip.n-1,index))/clip.fps;
 paintPosition(false);controls();refresh();
}
seek.oninput=()=>jump(Number(seek.value));
$('pauseReplay').onclick=()=>{
 if(!running||!replaying)return;
 paused=!paused;lastTick=0;paintPosition(false);controls();refresh();
};
$('speedReplay').onclick=()=>{
 if(!running||!replaying)return;
 speed=speed===1 ? .5 : speed===.5 ? .25 : 1;lastTick=0;controls();
};
$('stopReplay').onclick=()=>{
 if(!running||!replaying)return;
 elapsed=(clip.n-1)/clip.fps;paintPosition(false);void finish();
};
function begin(d){
 clip=parse(d);source=d;world=makeWorld(clip.ids,clip.seed);
 elapsed=0;lastTick=0;revealed=-1;caught=0;speed=1;
 running=true;loading=paused=false;
 if(replaying){
  seek.max=String(clip.n-1);
  $('marks').replaceChildren(...clip.captures.map((capture,i)=>{
   const time=capture+PASS_TIME;
   const el=document.createElement('button');el.type='button';
   el.setAttribute('aria-label','定位到第 '+(i+1)+' 颗球通过出球口');el.title='查看第 '+(i+1)+' 颗球通过出球口';
   el.className='cue';el.style.left=100*time*clip.fps/(clip.n-1)+'%';
   if(i===6)el.dataset.chamber='blue';
   el.onclick=()=>{camera(true);jump(Math.round(time*clip.fps));seek.focus({preventScroll:true})};
   return el;
  }));
  if(!reduce.matches&&stage.getBoundingClientRect().top<0)stage.scrollIntoView({block:'start'});
 }
 paintPosition(false);controls();refresh();
}
async function replay(record){
 if(running||loading||!available.has(record.id))return;
 loading=replaying=true;selected=record;
 drawLogs();controls();setStatus('读取轨迹','校验原始数据…');
 try{begin(await loadRecording(record))}
 catch{
  available.delete(record.id);broken.add(record.id);
  loading=replaying=false;selected=null;
  drawLogs();controls();setStatus('轨迹不可用','原数据缺失或校验未通过，未重新摇奖。');
 }
}
startBtn.addEventListener('click',async()=>{
 if(!materialReady||loading||running)return;
 loading=true;controls();setStatus('系统准备','正在计算这一轮的独立碰撞。');
 try{begin(await getAPI('draw',{method:'POST'}))}
 catch(e){loading=false;controls();setStatus('启动未完成',e.message==='409'?'环境参考已更新，请重新开始。这一轮未记录。':'这一轮没有记录。可按按钮重试。')}
});
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target===document.body&&!startBtn.disabled){e.preventDefault();startBtn.click()}
 if(e.code==='Space'&&e.target===document.body&&running&&replaying){e.preventDefault();$('pauseReplay').click()}
});
document.addEventListener('visibilitychange',()=>{lastTick=0});
camera(false);
async function retry(key,callback,fail,n=0){try{callback(await getAPI(key))}catch{if(n<3)setTimeout(()=>retry(key,callback,fail,n+1),1500);else fail?.()}}
function showAnalysis(d){
 const s=$('trend'), W=720,H=232,M={left:46,right:23,top:20,bottom:38},w=W-M.left-M.right,h=H-M.top-M.bottom;
 const x=i=>M.left+w*i/(d.points.length-1),y=n=>M.top+h*(167-n)/132;
 $('sample').textContent='留出 '+d.points.length+' 期 · 截至 '+d.night;
 for(const val of [40,60,80,102,120,140,160]){
  s.append(svg('line',{x1:M.left,x2:W-M.right,y1:y(val),y2:y(val),class:val===102?'midline':'gridline'}));
  s.append(svg('text',{x:M.left-8,y:y(val)+4,class:'axis','text-anchor':'end'},val));
 }
 for(let i=0;i<d.points.length;i+=8){const p=d.points[i];s.append(svg('text',{x:x(i),y:H-10,class:'axis','text-anchor':i===0?'start':'middle'},String(p.issue).slice(-3)));}
 const area=d.points.map((p,i)=>(i?'L':'M')+x(i)+' '+y(p.s)).join(' ')+' L'+x(d.points.length-1)+' '+y(35)+' L'+x(0)+' '+y(35)+' Z';
 const defs=svg('defs',{}),grad=svg('linearGradient',{id:'traceShade',x1:0,x2:0,y1:0,y2:1,gradientUnits:'objectBoundingBox'});
 grad.append(svg('stop',{offset:0,'stop-color':'#aabee6','stop-opacity':'.23'}),svg('stop',{offset:1,'stop-color':'#aabee6','stop-opacity':'0'}));defs.append(grad);s.append(defs,svg('path',{d:area,fill:'url(#traceShade)'}));
 for(const [key,color,weight] of [['s','#a3b8dd',2],['p','#adecc5',2.8]]){
  const line=d.points.map((p,i)=>x(i)+','+y(p[key])).join(' ');
  s.append(svg('polyline',{points:line,fill:'none',stroke:color,'stroke-width':weight,'stroke-linejoin':'round'}));
 }
 d.points.forEach((p,i)=>{
  if(p.c){const X=x(i),Y=y(p.c>0?127:76),z=p.c>0?-1:1;
   s.append(svg('path',{d:'M '+X+' '+(Y+z*6)+' l 4 '+(-z*8)+' h -8 Z',fill:'#efa882',opacity:p.joint?1:.78}));}
 });
 const cursor=svg('line',{x1:0,x2:0,y1:M.top,y2:H-M.bottom,stroke:'#eee','stroke-opacity':'.55',visibility:'hidden'});s.append(cursor);
 s.addEventListener('pointermove',e=>{
  const r=s.getBoundingClientRect(),idx=Math.max(0,Math.min(d.points.length-1,Math.round(((e.clientX-r.left)/r.width*W-M.left)/w*(d.points.length-1)))),p=d.points[idx],X=x(idx);
  cursor.setAttribute('x1',X);cursor.setAttribute('x2',X);cursor.setAttribute('visibility','visible');
  $('detail').textContent='第 '+p.issue+' 期 · 实际 '+p.s+' · JEPA '+p.p.toFixed(1)+' · 缠论 '+(p.c===0?'无信号':p.c>0?'高于 102':'低于 102');
 });
 s.addEventListener('pointerleave',()=>{cursor.setAttribute('visibility','hidden');$('detail').textContent='浅灰线为 102，分型点只代表方向，不是预测和值。';});
 const c=$('bars');
 for(const a of d.comparison){
  const rate=document.createElement('div');rate.className='rate '+a.id;
  const label=document.createElement('div');label.className='ratelabel';const n=document.createElement('span');n.textContent=a.name;
  const score=document.createElement('b');score.textContent=a.total?(a.hits+'/'+a.total+' · '+(100*a.hits/a.total).toFixed(1)+'%'):'无信号';
  label.append(n,score);
  const track=document.createElement('div');track.className='track';const fill=document.createElement('span');fill.style.width=(a.total?100*a.hits/a.total:0)+'%';const baseline=document.createElement('i');track.append(fill,baseline);rate.append(label,track);c.append(rate);
 }
 const fair=document.createElement('p');fair.className='fairlabel';fair.textContent='虚线：公平随机基线 49.09% · 未证实稳定优势';c.append(fair);
}
retry('analysis',d=>{showAnalysis(d);import('./audit.mjs').then(m=>m.paint(d.audit)).catch(()=>{$('audit-pick').textContent='概率审计暂不可用，请刷新页面。';});},()=>{$('sample').textContent='暂未取得回测结果';$('audit-pick').textContent='历史诊断暂不可用。';});


