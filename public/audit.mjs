import {onlineRevision} from './network.mjs';
const $=id=>document.getElementById(id);
const keys=['bayes','jepa','mix'];
const titles={fair:'均匀',bayes:'贝叶斯',jepa:'JEPA',mix:'融合'};
const colors={fair:'#60717b',bayes:'#8a593f',jepa:'#4c5484',mix:'#236679'};
const fmt=(x,n=2)=>x.toFixed(n);
const signed=x=>(x>=0?'+':'−')+fmt(Math.abs(x),2);
const appendText=(el,text,tag='span')=>{const n=document.createElement(tag);n.textContent=text;el.append(n);return n};
const svg=(tag,attrs)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
function scores(d){
 $('audit-finding').textContent=d.delta>0?'融合误差低于均匀基准':d.delta===0?'两者误差相同':'均匀基准误差更小';
 const body=$('audit-table').tBodies[0]; body.replaceChildren();
 for(const k of ['fair','bayes','jepa','mix']){
  const row=body.insertRow();appendText(row,titles[k],'th').scope='row';
  for(const j of ['red','blue','overall'])row.insertCell().textContent=fmt(d.scores[k][j],6);
 }
 $('audit-mix').replaceChildren();
 $('audit-weights').textContent=['fair','bayes','jepa'].map(k=>{
  const b=appendText($('audit-mix'),'');b.style.width=(100*d.nextWeights[k])+'%';b.style.background=colors[k];
  return titles[k]+' '+fmt(100*d.nextWeights[k],1)+'%';
 }).join(' · ');
}
function graph(d){
 const s=$('audit-chart'),readout=$('audit-pick'),points=d.series;
 const cumulative={bayes:0,jepa:0,mix:0};
 const series=points.map(({issue,loss},i)=>{
  const v={issue};for(const k of keys){cumulative[k]+=loss.fair.overall-loss[k].overall;v[k]=cumulative[k]*10000/(i+1)}
  return v;
 });
 const ys=series.flatMap(r=>keys.map(k=>r[k]));
 const span=Math.max(1,...ys.map(Math.abs));
 const tick=Math.max(1,Math.ceil(span/4));
 const lo=Math.min(-tick,Math.floor(Math.min(...ys)/tick)*tick),hi=Math.max(tick,Math.ceil(Math.max(...ys)/tick)*tick);
 let index=series.length-1,cursor,rings,w,left=36,iw,X,Y;
 function pick(j){
  index=Math.min(series.length-1,Math.max(0,j));
  const row=series[index],x=X(index);
  cursor.setAttribute('x1',x);cursor.setAttribute('x2',x);
  for(const k of keys){rings[k].setAttribute('cx',x);rings[k].setAttribute('cy',Y(row[k]))}
  readout.textContent='截至 '+row.issue+' 期 · '+[...keys].reverse().map(k=>titles[k]+' '+signed(row[k])).join('  /  ');
 }
 function draw(){
  w=Math.max(236,Math.floor(s.getBoundingClientRect().width));const h=208,top=13,btm=h-27;
  iw=w-left-14;X=i=>left+i/(series.length-1)*iw;Y=u=>top+(hi-u)/(hi-lo)*(btm-top);
  s.replaceChildren();s.setAttribute('viewBox','0 0 '+w+' '+h);
  const label=(x,y,txt,anchor)=>{const g=svg('text',{x,y,'text-anchor':anchor,class:'axis'});g.textContent=txt;s.append(g)};
  for(let v=lo;v<=hi;v+=tick){
   s.append(svg('line',{x1:left,x2:w-14,y1:Y(v),y2:Y(v),stroke:v===0?'#9eafae':'#303c39','stroke-dasharray':v===0?'4 4':'none'}));
   label(left-6,Y(v)+3,(v>0?'+':'')+v,'end');
  }
  for(const i of w<420?[0,16,32,47]:[0,8,16,24,32,40,47])
    label(X(i),h-6,String(series[i].issue).slice(-3),i===47?'end':i===0?'start':'middle');
  cursor=svg('line',{y1:top,y2:btm,stroke:'#d1e2dc','stroke-opacity':'.45'});
  rings={};s.append(cursor);
  for(const k of keys){
   const path=svg('polyline',{points:series.map((r,i)=>X(i)+','+Y(r[k])).join(' '),fill:'none',stroke:colors[k],
    'stroke-width':k==='mix'?2.4:1.5,'stroke-linejoin':'round','stroke-dasharray':k==='jepa'?'5 2':'none'});
   rings[k]=svg('circle',{r:k==='mix'?4:3,fill:colors[k],stroke:'#18211e','stroke-width':1.1});
   s.append(path,rings[k]);
  }
  pick(index);
 }
 function locate(e){const r=s.getBoundingClientRect();pick(Math.round(((e.clientX-r.left)*w/r.width-left)/iw*(series.length-1)))}
 s.addEventListener('pointermove',locate);s.addEventListener('pointerdown',locate);
 s.addEventListener('keydown',e=>{
  const move={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:series.length-1};
  if(Object.hasOwn(move,e.key)){e.preventDefault();pick(move[e.key])}
 });
 draw();new ResizeObserver(()=>{if(w!==Math.max(236,Math.floor(s.getBoundingClientRect().width)))draw()}).observe(s);
}
const time=v=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(v));
// Read-only, per-period diagnostics. Never conflate this history with a fresh holdout.
export function journalRows(series,live){
 const past=series.map(({issue,loss})=>{
  const delta=loss.fair.overall-loss.mix.overall;
  return {issue,loss,delta,kind:'past'};
 }).reverse();
 const future=(live?.dates??[]).map(d=>({
  issue:d.issue,delta:d.locked&&Number.isFinite(d.delta)?d.delta:null,
  when:d.when,verifiedAt:d.verifiedAt,digest:d.digest,
  state:d.locked?'双源已核验':'未封存 · 已跳过'
 })).reverse();
 if(live?.issue){
  const names={locked:'已封存 · 待双源',clock:'时钟异常 · 暂停',skipped:'已跳过 · 待双源',open:'待封存'};
  future.unshift({issue:live.issue,delta:null,state:names[live.state]||'暂未核验',when:live.createdAt,digest:live.digest});
 }
 return {past,future};
}
function journal(series){
 let live=null,fresh=false,failed=false;
 const table=$('ledgerRows'),pastTab=$('pastAudit'),freshTab=$('freshAudit');
 const {past}=journalRows(series);
 const better=past.filter(d=>d.delta>0).length,worse=past.filter(d=>d.delta<0).length;
 $('ledgerBrief').textContent='历史 '+past.length+' 期 · 融合误差较低 '+better+' 期，较高 '+worse+' 期';
 const render=()=>{
  pastTab.setAttribute('aria-pressed',String(!fresh));freshTab.setAttribute('aria-pressed',String(fresh));
  const rows=fresh?journalRows([],live).future:past;
  const cols=fresh?['期号','状态','封存时间','核验时间','单期差值']:['期号','均匀','贝叶斯','JEPA','融合','单期差值'];
  table.tHead.replaceChildren();
  const head=table.tHead.insertRow();
  for(const col of cols)appendText(head,col,'th').scope='col';
  table.tBodies[0].replaceChildren();
  for(const d of rows){
   const row=table.tBodies[0].insertRow();
   appendText(row,d.issue,'th').scope='row';
   if(fresh){
    row.insertCell().textContent=d.state;
    row.insertCell().textContent=d.when?time(d.when):'—';
    row.insertCell().textContent=d.verifiedAt?time(d.verifiedAt):'—';
   }else for(const k of ['fair','bayes','jepa','mix'])row.insertCell().textContent=fmt(d.loss[k].overall,6);
   const delta=row.insertCell();
   delta.textContent=d.delta===null?'—':signed(d.delta*10000);
   delta.dataset.direction=d.delta===null?'pending':d.delta>0?'better':d.delta<0?'worse':'flat';
  }
  const n=rows.filter(r=>r.delta!==null).length;
  $('ledgerCount').textContent=fresh?(failed?'记录读取失败，请刷新后核对。':!live?'正在读取本机记录…':'已评分 '+n+' 期 · 未评分 '+(rows.length-n)+' 期'):
    '共 '+past.length+' 期 · 融合误差较低 '+better+' · 较高 '+worse+' · 持平 '+(past.length-better-worse);
  $('ledgerExplain').textContent=(fresh?'仅列已处理及当前期次。北京时间；跳过或未完成双源核验不计分，显示为「—」。':'各列为当期综合 Brier 误差，不是累计均值。')+'单期差值 =（均匀误差 − 融合误差）× 10,000，正数表示融合误差较低，不代表中奖。';
  table.parentElement.scrollTop=table.parentElement.scrollLeft=0;
 };
 pastTab.onclick=()=>{fresh=false;render()};freshTab.onclick=()=>{fresh=true;render()};
 render();
 return v=>{live=v;failed=!v;if(fresh)render()};
}
function ledger(update){
 const lock=$('audit-lock'),verify=$('audit-verify'),receipt=$('audit-receipt'),state=$('audit-state');
 let pending=false,wakeup,queued=false;
 function show(v){
  update(v);
  const active=v.state==='locked',done=v.state==='complete',bad=v.state==='clock',skip=v.state==='skipped';
  $('audit-issue').textContent=v.issue?'第 '+v.issue+' 期 · '+v.date+' 20:00 实验封存截止，21:45 后可核验。':'2026 年末实验已结束。';
  lock.hidden=verify.hidden=true;receipt.hidden=!v.receiptAvailable;
  const allowed=v.canVerify&&onlineRevision()===v.networkRevision;
  lock.disabled=!v.canLock;verify.disabled=!allowed;
  verify.textContent=allowed?'联网核验两处福彩公告':'请先切至联网，再核验';
  if(v.canLock)lock.hidden=false;if(v.reviewOpen)verify.hidden=false;
  $('audit-n').textContent=String(v.n).padStart(2,'0');$('audit-e').textContent=fmt(v.e,3);
  $('audit-verdict').textContent=v.n===0?'起点为 1。暂无按时封存且核验过的新样本。':
    (v.peak>=v.threshold?'曾达到阈值，需独立复查。':'未达到阈值 20。')+' 平均得分差 × 10,000：'+signed(v.meanDelta*10000)+'。';
  state.textContent=bad?'本机时钟早于数据或记录时间，已暂停。':
    done?'所有计划期次已核验。':active?'本机已封存 '+time(v.createdAt)+' · SHA-256 '+v.digest.slice(0,14)+'…':
    skip?'错过截止，本期跳过且不计分。核验过往公告后方可进入下一期。':
    '按一次即可将本期四组逐球概率、模型版本和时间保存在本机。不会改动摇奖结果。';
  const events=$('audit-events');events.replaceChildren();
  for(const d of v.dates)appendText(events,d.issue+' · '+(d.locked?'已评分  '+signed(10000*d.delta):'未按时锁定 · 已跳过'),'li');
  clearTimeout(wakeup);
  const next=v.canLock?v.cutoff:(!v.reviewOpen&&!done&&!bad&&Date.parse(v.review)>Date.parse(v.clock)?v.review:null);
  if(next)wakeup=setTimeout(()=>refresh('status'),Math.max(500,Date.parse(next)-Date.parse(v.clock)+500));
 }
 function unavailable(cloud=false){
  clearTimeout(wakeup);
  update(null);
  lock.disabled=verify.disabled=true;lock.hidden=verify.hidden=receipt.hidden=true;
  $('audit-issue').textContent=cloud?'云端演示 · 本机封存不共享。':'本机记录暂不可用。';
  $('audit-n').textContent=$('audit-e').textContent='—';
  $('audit-events').replaceChildren();
  $('audit-verdict').textContent='读取失败，暂不显示前瞻证据。';
  state.textContent=cloud?'请使用本地版进行封存及核验。':'请刷新页面，确认本机记录后再操作。';
 }
 async function refresh(kind){
  if(pending){if(kind==='status')queued=true;return}
  if(kind==='verify'&&!onlineRevision()){state.textContent='请先切换至联网。';return}
  pending=true;lock.disabled=verify.disabled=true;
  const change=kind!=='status';
  if(change)state.textContent=kind==='verify'?'正在核对两地的期号、日期和号码…':'正在本机封存…';
  const call=async name=>{
   const r=await fetch('/api/audit/'+name,{method:name==='status'?'GET':'POST',cache:'no-store',
      headers:name==='verify'?{'X-Obsidian-Audit':'double-source','X-Obsidian-Revision':onlineRevision()}:{},signal:AbortSignal.timeout(16000)});
   const d=await r.json();if(!r.ok){const e=Error(d.error||'请求未完成。');e.cloud=!!d.cloud;throw e;}return d;
  };
  try{show(await call(kind))}
  catch(e){
   if(!change){unavailable(e.cloud);return}
   try{show(await call('status'))}catch{unavailable();return}
   state.textContent=e.message+' 请刷新后确认本机记录。';
  }finally{pending=false;if(queued){queued=false;void refresh('status')}}
 }
 lock.addEventListener('click',()=>refresh('lock'));verify.addEventListener('click',()=>refresh('verify'));
 window.addEventListener('obsidian:mode',()=>refresh('status'));
 window.addEventListener('focus',()=>refresh('status'));refresh('status');
}
export function paint(a){scores(a);graph(a);ledger(journal(a.series))}

