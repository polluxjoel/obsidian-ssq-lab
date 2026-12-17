import {validRow} from './audit.mjs';
import {createHash} from 'node:crypto';
const hash=text=>createHash('sha256').update(text).digest('hex');
export const sources=issue=>[
 'https://www.gxcaipiao.com.cn/notice/detail/ssq/'+issue+'.html',
 'https://www.swlc.net.cn/lottery/ssq.html?limit=100&view=previous'
];
// Deliberately refuse ambiguous or changed markup. No script evaluation or redirects.
export function readOfficial(gx,sh,{issue,date}){
 const main=gx.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||'';
 const heading=main.match(/<h1[^>]*>[^<]*?双色球[^<]*?第(\d{7})期开奖公告\s*<\/h1>/)?.[1];
 const stamp=main.match(/<time datetime="(\d{4}-\d{2}-\d{2})">(\d{4}-\d{2}-\d{2})/);
 const balls=Array.from(main.matchAll(/<div class="balls balls-ssq" aria-label="双色球第(\d{7})期开奖结果">([\s\S]*?)<\/div>/g));
 if(Number(heading)!==issue||stamp?.[1]!==date||stamp?.[2]!==date||balls.length!==1||Number(balls[0][1])!==issue)
   throw Error('广西福彩期号或日期不一致');
 const fields=[...balls[0][2].matchAll(/<span class="ball (red|blue)">(\d{1,2})<\/span>/g)];
 const left=fields.map(x=>Number(x[2]));
 if(!validRow(left)||fields.some((x,i)=>x[1]!== (i===6?'blue':'red')))throw Error('广西福彩号码不完整');
 const rows=[...sh.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(m=>[...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>x[1].trim())).filter(a=>a[0]===String(issue));
 if(rows.length!==1||rows[0][1]?.split('(')[0]!==date)throw Error('上海福彩期号或日期不一致');
 const numbers=(html,color)=>{
  if(!html?.includes('lottery-history-balls--'+color+'"'))throw Error('上海福彩号码颜色不一致');
  return [...html.matchAll(/<i>(\d{1,2})<\/i>/g)].map(m=>Number(m[1]));
 };
 const red=numbers(rows[0][2],'red'),blue=numbers(rows[0][3],'blue');
 if(red.length!==6||blue.length!==1||[...red,...blue].some((v,i)=>left[i]!==v))throw Error('两源号码不一致');
 return {numbers:left,sources:sources(issue),pageHashes:[hash(gx),hash(sh)]};
}
async function page(url,signal){
 const res=await fetch(url,{redirect:'error',signal,credentials:'omit',cache:'no-store'});
 if(!res.ok||!res.body||!res.headers.get('content-type')?.includes('text/html'))throw Error('公告暂时不可用');
 const chunks=[];let size=0;
 for await(const chunk of res.body){size+=chunk.length;if(size>1600000)throw Error('页面过大');chunks.push(chunk)}
 return Buffer.concat(chunks).toString('utf8');
}
export async function official(slot,permission){
 if(!permission)throw Error('Online mode required');
 const stop=new AbortController();
 const signal=AbortSignal.any([permission,stop.signal,AbortSignal.timeout(8500)]);
 signal.throwIfAborted();
 try{
  const [gx,sh]=await Promise.all(sources(slot.issue).map(url=>page(url,signal)));
  signal.throwIfAborted();
  return readOfficial(gx,sh,slot);
 }finally{stop.abort()}
}
