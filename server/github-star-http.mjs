import {randomBytes,timingSafeEqual} from 'node:crypto';
import {createGitHubStar} from './github-star.mjs';

const COOKIE='_obsidian_star_session';
export const STAR_INTENT='/api/github-star/intent';
export const STAR_COMMIT='/api/github-star';
const HEX=/^[a-f0-9]{64}$/;
const ACCEPTED=Object.freeze({'starred':200,'already-starred':200,'missing-cli':412,'auth-required':401,'blocked':403,'repo-unavailable':404,'connection':502});
const allowedHeaders=['host','origin','sec-fetch-site','sec-fetch-mode','sec-fetch-dest','content-type','content-length','x-obsidian-star'];
function reply(res,code,payload,extra={}){
 res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',...extra});
 return res.end(JSON.stringify(payload));
}
function isSafe(req,port){
 const h=req.headers,host=h.host;
 if(!(req.socket.remoteAddress==='127.0.0.1'||req.socket.remoteAddress==='::ffff:127.0.0.1'))return false;
 if(host!=='127.0.0.1:'+port&&host!=='localhost:'+port)return false;
 if(h.origin!=='http://'+host||h['sec-fetch-site']!=='same-origin'||h['sec-fetch-mode']!=='same-origin'||h['sec-fetch-dest']!=='empty'||h['x-obsidian-star']!=='confirm-v4')return false;
 if(Object.keys(h).some(key=>key.startsWith('x-forwarded-')||['forwarded','via','x-original-host','transfer-encoding','content-encoding'].includes(key)))return false;
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(h['content-type']||''))return false;
 if(!/^[1-9][0-9]{0,2}$/.test(h['content-length']||'')||Number(h['content-length'])>160)return false;
 const seen=new Set();
 for(let i=0;i<req.rawHeaders.length;i+=2){const k=req.rawHeaders[i].toLowerCase();if(allowedHeaders.includes(k)){if(seen.has(k))return false;seen.add(k);}}
 return true;
}
function cookieOf(req){
 const all=String(req.headers.cookie||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
 return all.length===1?all[0].slice(COOKIE.length+1):'';
}
const csrfCookie=value=>COOKIE+'='+value+'; Max-Age='+(value?90:0)+'; Path='+STAR_COMMIT+'; HttpOnly; SameSite=Strict';
const token=()=>randomBytes(32).toString('hex');
const eq=(a,b)=>typeof a==='string'&&HEX.test(a)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
async function input(req){
 let buf='', bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>160)return null;buf+=chunk;}
 if(bytes!==Number(req.headers['content-length']))return null;
 try{const a=JSON.parse(buf);return a&&typeof a==='object'&&!Array.isArray(a)?a:null;}catch{return null;}
}
export function createStarHttp({port,perform=createGitHubStar(),now=Date.now}){
 const pending=new Map();
 let inFlight=false;
 return async (req,res,path)=>{
  if(path!==STAR_INTENT&&path!==STAR_COMMIT)return reply(res,404,{state:'not-found'});
  if(req.url!==path)return reply(res,400,{state:'request-rejected'});
  if(req.method!=='POST')return reply(res,405,{state:'request-rejected'},{Allow:'POST'});
  if(!isSafe(req,port))return reply(res,403,{state:'request-rejected'});
  let body;try{body=await input(req);}catch{return reply(res,400,{state:'request-rejected'});}
  if(!body||Object.keys(body).length!==1)return reply(res,400,{state:'request-rejected'});
  const ms=now();
  for(const [k,v] of pending)if(v.expires<=ms)pending.delete(k);
  if(path===STAR_INTENT){
   if(body.confirm!==true)return reply(res,400,{state:'request-rejected'});
   if(inFlight)return reply(res,409,{state:'busy'});
   if(pending.size>=32)return reply(res,429,{state:'busy'});
   const session=token(),nonce=token();
   pending.set(session,{nonce,origin:req.headers.origin,expires:ms+90000});
   return reply(res,201,{nonce},{'Set-Cookie':csrfCookie(session)});
  }
  const session=cookieOf(req),p=HEX.test(session)&&pending.get(session);
  if(!p||p.origin!==req.headers.origin||!eq(body.nonce,p.nonce))return reply(res,403,{state:'intent-expired'});
  pending.delete(session); // Consume even on a disconnect or an upstream failure.
  const cookie={'Set-Cookie':csrfCookie('')};
  if(inFlight)return reply(res,409,{state:'busy'},cookie);
  inFlight=true;
  try{
   const answer=await perform();
   const state=Object.hasOwn(ACCEPTED,answer)?answer:'connection';
   return reply(res,ACCEPTED[state],{state},cookie);
  }catch{return reply(res,502,{state:'connection'},cookie);}
  finally{inFlight=false;}
 };
}
