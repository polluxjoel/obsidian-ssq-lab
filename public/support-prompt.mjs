import {readSupportUsage, claimSupportPrompt, saveSupportDecision} from './replay.mjs';

export const STAR_THRESHOLD=20;
const text={
 'starred':'已为这个项目加星，谢谢。没有跳转网页。',
 'already-starred':'这个 GitHub 账号已经为项目加过星，没有重复操作。',
 'missing-cli':'此电脑未找到受支持的 GitHub CLI。请先安装官方 GitHub CLI，再回来手动重试。',
 'auth-required':'GitHub CLI 尚未授权或授权已失效。请先在自己的终端完成下方的官方登录，再回来手动重试。',
 'blocked':'GitHub 拒绝了请求或暂时限流，未确认加星。请检查本机 CLI 的授权，稍后再手动重试。',
 'repo-unavailable':'GitHub 暂未返回该项目，未确认加星。',
 'connection':'未能确认 GitHub 加星结果。连接恢复后可手动重试，不会自动发送。',
 'intent-expired':'本次确认已过期，请重新手动确认。',
 'request-rejected':'本机拒绝了请求。请用启动器打开本机页面，再手动确认。',
 'cloud-local-only':'云端不访问服务器的 GitHub 账号；如需加星，请打开 GitHub 仓库并使用自己的账号。',
 'busy':'正在处理另一项确认，请稍后手动重试。',
};
const success=new Set(['starred','already-starred']);
export function makeSupportPanel(document){
 const $=id=>document.getElementById(id),panel=$('supportPrompt'),open=$('supportOpen'),button=$('supportCommit'),skip=$('supportDismiss'),msg=$('supportResult'),setup=$('supportSetup'),title=$('supportTitle'),jump=$('supportJump');
 title.tabIndex=-1;
 let busy=false,seen=false;
 // Opening the information panel must never focus a control that can write to GitHub.
 for(const item of [panel,jump,open])item.addEventListener('keydown',e=>{
  if(e.repeat&&(e.key==='Enter'||e.key===' '||e.code==='Space')){e.preventDefault();e.stopPropagation();}
 },{capture:true});
 function show(isAuto=false){
  panel.hidden=false;msg.textContent='';setup.hidden=true;jump.hidden=false;
  if(isAuto)$('supportAnnounce').textContent='已完成 20 次模拟。可自愿为 GitHub 项目加星，也可暂不。';
  else {panel.scrollIntoView({block:'nearest'});title.focus({preventScroll:true});}
 }
 async function sync({claim=false}={}){
  const state=await readSupportUsage();
  if(!state||state.count<STAR_THRESHOLD)return;
  if(state.prompt==='starred'){open.hidden=true;return;}
  open.hidden=false;
  if(claim&&!seen&&await claimSupportPrompt()){seen=true;show(true);}
 }
 async function request(path,body){
  const r=await fetch(path,{method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',
   referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json','X-Obsidian-Star':'confirm-v4'},
   body:JSON.stringify(body),signal:AbortSignal.timeout(80000)});
  try{return await r.json()}catch{return {state:'connection'};}
 }
 jump.addEventListener('click',e=>{if(!e.isTrusted||panel.hidden)return;panel.scrollIntoView({block:'nearest'});title.focus({preventScroll:true});});
 open.addEventListener('click',async e=>{
  if(!e.isTrusted||busy)return;
  const current=await readSupportUsage();
  if(current?.count>=STAR_THRESHOLD&&current.prompt!=='starred')show();
 });
 skip.addEventListener('click',async e=>{
  if(!e.isTrusted||busy)return;
  busy=true;skip.disabled=true;
  try{if(!button.hidden)await saveSupportDecision('dismissed');}
  finally{busy=false;skip.disabled=false;panel.hidden=true;jump.hidden=true;
   const phase=$('phase');phase.tabIndex=-1;phase.focus({preventScroll:true});}
 });
 button.addEventListener('click',async e=>{
  if(!e.isTrusted||document.visibilityState!=='visible'||busy||panel.hidden)return;
  busy=true;button.disabled=true;skip.disabled=true;setup.hidden=true;title.setAttribute('aria-busy','true');
  msg.textContent='正在通过本机 GitHub CLI 核验并加星…';
  try{
   const intent=await request('/api/github-star/intent',{confirm:true});
   const outcome=typeof intent.nonce==='string'&&/^[a-f0-9]{64}$/.test(intent.nonce)
    ? await request('/api/github-star',{nonce:intent.nonce}):intent;
   const state=typeof outcome.state==='string'&&Object.hasOwn(text,outcome.state)?outcome.state:'connection';
   msg.textContent=text[state];
   setup.hidden=!['auth-required','missing-cli'].includes(state);
   if(success.has(state)){await saveSupportDecision('starred');open.hidden=true;button.hidden=true;skip.textContent='关闭';jump.hidden=true;}
  }catch{msg.textContent=text.connection;}
  finally{busy=false;button.disabled=false;skip.disabled=false;title.removeAttribute('aria-busy');if(button.hidden&&!panel.hidden)skip.focus();}
 });
 void sync({claim:true});
 return {afterDurableRecording:()=>sync({claim:true})};
}
