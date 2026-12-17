import {makeLedger} from './ledger.mjs';

export function auditHandler(network,createLedger=makeLedger){
 let ledger=null;
 try{ledger=createLedger()}catch(e){console.error('Ledger integrity:',e.message)}
 return async(req,res,path)=>{
  const reply=(code,data)=>{
   res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'});
   res.end(req.method==='HEAD'?undefined:JSON.stringify(data));
  };
  if(!ledger)return reply(503,{error:'本地封存记录或数据校验失败，已停止评分。请保留原件并检查版本。'});
  const change=['/api/audit/lock','/api/audit/verify'].includes(path);
  if(change){
   if(req.method!=='POST')return reply(405,{error:'需要本地页面主动操作。'});
   if(req.headers.origin!=='http://'+req.headers.host||
     (req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')||
     (path.endsWith('verify')&&req.headers['x-obsidian-audit']!=='double-source'))
    return reply(403,{error:'请从本地实验页操作。'});
   if(req.url!==path||req.headers['transfer-encoding']||Number(req.headers['content-length']??0)!==0)
    return reply(400,{error:'不接收外部期号、时间或号码。'});
  }else if(!['GET','HEAD'].includes(req.method))return reply(405,{error:'只读接口。'});
  try{
   const view=s=>{
    const {online,revision}=network.status();
    return {...s,canVerify:online&&s.canVerify,reviewOpen:s.canVerify,networkRevision:revision};
   };
   if(path==='/api/audit/status')return reply(200,view(ledger.status()));
   if(path==='/api/audit/receipt'){
    if(!ledger.status().receiptAvailable)return reply(404,{error:'尚无封存记录。'});
    res.setHeader('Content-Disposition','attachment; filename="Obsidian_Audit_2026.json"');
    return reply(200,ledger.receipt());
   }
   if(path==='/api/audit/lock')return reply(201,view(ledger.lock()));
   if(path==='/api/audit/verify'){
    if(!network.status().online)return reply(403,{error:'本地模式不会查询公告，请先切换到联网。'});
    const permission=network.permission(req.headers['x-obsidian-revision']);
    if(!permission)return reply(409,{error:'联网模式已变化，请刷新后再操作。'});
    if(!ledger.status().canVerify)return reply(409,{error:'尚未到本期核验窗口，或正在核验。'});
    try{return reply(200,view(await ledger.verify(permission)))}
    catch{
     if(permission.aborted)return reply(409,{error:'已停止联网，本次查询取消，未入账。'});
     return reply(502,{error:'广西、上海两处福彩公告暂不可用或核对不符，未计分。稍后重试。'})
    }
   }
   return reply(404,{error:'不存在的操作。'});
  }catch{return reply(409,{error:'封存状态已变化或记录校验未通过，请刷新核对。'})}
 };
}
