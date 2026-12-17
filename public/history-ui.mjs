import {matchHistory} from './history-compare.mjs';
export function createHistoryPane(dom, reselect){
 const keyFor=o=>o?.id||[o?.time,...(o?.red??[]),o?.blue].join('/');
 let data=null,state='unloaded',entries=[],selected=null;
 function update(next,switchTo=null){
  entries=next.filter(Boolean);
  if(switchTo)selected=keyFor(switchTo);
  if(!entries.some(o=>keyFor(o)===selected))selected=entries.length?keyFor(entries[0]):null;
  paint();
  if(entries.length&&!data&&state==='unloaded')void load();
 }
 const format=o=>o.red.slice().sort((a,b)=>a-b).map(n=>String(n).padStart(2,'0')).join(' ')+' + '+String(o.blue).padStart(2,'0');
 async function load(){
  state='loading';paint();
  try{
   const reply=await fetch('/data/history-draws-2024-2026.json',{cache:'force-cache'});
   if(!reply.ok)throw Error('archive missing');
   const j=await reply.json();if(!Array.isArray(j.draws)||!j.draws.length)throw Error('archive empty');
   data=j;state='ready';
  }catch{state='failed'}
  paint();
 }
 function paint(){
  const card=dom('compare-card'),sel=entries.find(o=>keyFor(o)===selected),title=dom('compare-current'),summary=dom('compare-summary'),scope=dom('compare-scope'),details=dom('compare-details'),list=dom('compare-results');
  card.hidden=false;
  if(!sel){title.textContent='';summary.textContent='完成一轮后，可在记录中选择历史比对。';scope.textContent='';details.hidden=true;list.replaceChildren();return;}
  title.textContent=(entries[0]===sel?'最新一轮':'记录 '+String(entries.indexOf(sel)+1).padStart(2,'0'))+' · '+format(sel);
  details.hidden=true;list.replaceChildren();scope.textContent='';
  if(state!=='ready'){
   summary.textContent=state==='failed'?'本地开奖资料暂不可用，未得出比对结果。':'正在读取本地开奖资料…';
   return;
  }
  const analysis=matchHistory(sel,data);
  if(!analysis){summary.textContent='号码或本地资料无效，未得出比对结果。';return;}
  const count=analysis.checked??data.draws.length,start=analysis.from??data.from,end=analysis.to??data.to;
  if(!count){summary.textContent='本地开奖资料为空，没有比对。';return;}
  const shortDate=/^\d{4}-\d{2}-\d{2}$/;
  const sources=Array.isArray(data.sources)?data.sources.map(o=>typeof o==='string'?o:o?.label??o?.name??'').filter(Boolean).slice(0,2).map(name=>name.split('·')[0]):[];
  scope.textContent='本地收录 '+count+' 期'+(shortDate.test(start)&&shortDate.test(end)?' · '+start+' 至 '+end:'')+(sources.length?' · '+sources.join('／'):'');
  const best=analysis.matches?.[0],exact=analysis.exactCount??0;
  const label=m=>m.label||['未达基础奖级','一等奖','二等奖','三等奖','四等奖','五等奖','六等奖'][m.rank]||'未达基础奖级';
  const idDate=m=>{const date=document.createElement('time');date.dateTime=m.date;date.textContent=m.date;return [String(m.issue)+' 期 · ',date]};
  if(exact)summary.replaceChildren('全号一致 '+exact+' 期',...(best?[' · ',...idDate(best)]:[]));
  else if(best)summary.replaceChildren('收录期次无全号一致。最高对应基础奖级：'+label(best)+' · ',...idDate(best));
  else summary.textContent='收录期次无全号一致，也没有符合基础奖级的期次。';
  if(!best)return;
  const hitTotal=analysis.matches.length,button=dom('compare-expand');
  button.textContent='查看基础奖级相符期次（'+hitTotal+' 期）';
  list.append(...analysis.matches.map(m=>{
   const li=document.createElement('li');li.className='compare-entry';
   const a=document.createElement('strong');a.textContent=String(m.issue)+' 期';
   const date=document.createElement('time');date.dateTime=m.date;date.textContent=m.date;
   const detail=document.createElement('small');detail.textContent='｜红中 '+(Array.isArray(m.redMatches)?m.redMatches.length:m.redMatches)+'，蓝'+(m.blueMatched?'命中':'未中')+'｜'+label(m);
   li.append(a,'·',date,detail);return li;
  }));
  details.hidden=false;
 }
 return {
  update,
  isSelected:o=>keyFor(o)===selected,
  choose(o){if(!o)return;const k=keyFor(o);if(!entries.some(r=>keyFor(r)===k))return;selected=k;paint();reselect?.(k);},
  keyFor,
 };
}
