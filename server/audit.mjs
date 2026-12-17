// Each observation is one complete draw, not 49 independent Bernoulli trials.
export const RULE=Object.freeze({version:'OB-AUDIT-1.0',cut:96,window:20,prior:40,eta:8,fairFloor:.25,stake:.5,threshold:20});
export const FAIR=Object.freeze(Array.from({length:49},(_,j)=>j<33?6/33:1/16));
const experts=['fair','bayes','jepa'],methods=[...experts,'mix'];
const record=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]));
const sum=a=>a.reduce((s,x)=>s+x,0);
export function validRow(nums){
 return Array.isArray(nums)&&nums.length===7&&nums.every(Number.isInteger)
   &&nums.slice(0,6).every((x,i)=>x>0&&x<=33&&(i===0||x>nums[i-1]))&&nums[6]>0&&nums[6]<=16;
}
export function bits(nums){
 if(!validRow(nums))throw Error('Invalid red or blue draw');
 return FAIR.map((_,i)=>i<33?+nums.slice(0,6).includes(i+1):+(nums[6]===i-32));
}
export function parseRows(raw){
 const items=raw.trim().split(/\s+/);
 if(items.length<=RULE.cut||items.length>151)throw Error('Invalid history size');
 return items.map(s=>{
  if(!/^\d{14}$/.test(s))throw Error('Invalid row format');
  const nums=s.match(/../g).map(Number);
  if(!validRow(nums))throw Error('Invalid official row');
  return nums;
 });
}
export function checkProbs(p){
 if(!Array.isArray(p)||p.length!==49||!p.every(v=>Number.isFinite(v)&&v>=0&&v<=1)
  ||Math.abs(sum(p.slice(0,33))-6)>1e-8||Math.abs(sum(p.slice(33))-1)>1e-8)
  throw Error('Invalid marginal probabilities');
 return p;
}
export function brier(p,y){
 checkProbs(p);
 const losses=p.map((v,j)=>(v-y[j])**2);
 const red=sum(losses.slice(0,33))/33,blue=sum(losses.slice(33))/16;
 return {red,blue,overall:(red+blue)/2};
}
function shrink(history,i){
 // Marginal posterior means only. No independence assumption among same-draw red labels.
 const slice=history.slice(Math.max(0,i-RULE.window),i);
 return FAIR.map((p,k)=>(RULE.prior*p+sum(slice.map(row=>row[k])))/(RULE.prior+slice.length));
}
function hedge(loss){
 const best=Math.min(...Object.values(loss));
 const odds=record(experts,k=>Math.exp(-RULE.eta*(loss[k]-best)));
 const denom=sum(Object.values(odds));
 return record(experts,k=>(k==='fair'?RULE.fairFloor:0)+(1-RULE.fairFloor)*odds[k]/denom);
}
function blend(prob,weights){
 return FAIR.map((_,j)=>sum(experts.map(k=>prob[k][j]*weights[k])));
}
function scoreAll(prob,y){return record(methods,k=>brier(prob[k],y))}
// For k-hot truths, maximum squared error is attained at the k smallest marginals.
// If D = B(fair) - B(mix) has conditional mean <= 0, the prechosen factor
// 1 + stake*D/bound is nonnegative and has conditional mean <= 1.
// Apply only to prospective locked draws. No historical p-value is produced.
export function prospectiveFactor(mix,y){
 const maxLoss=(p,k)=>(sum(p.map(x=>x*x))+k-2*sum([...p].sort((a,b)=>a-b).slice(0,k)))/p.length;
 const base=((6/33)*(1-6/33)+(1/16)*(1-1/16))/2;
 const bound=(maxLoss(mix.slice(0,33),6)+maxLoss(mix.slice(33),1))/2-base;
 if(bound<=1e-12)return 1;
 const d=base-brier(mix,y).overall;
 return Math.max(1-RULE.stake,1+RULE.stake*d/bound);
}
export function evaluateReceipt(forecast,nums){
 const y=bits(nums),loss=scoreAll(forecast.prob,y);
 return {loss,delta:loss.fair.overall-loss.mix.overall,factor:prospectiveFactor(forecast.prob.mix,y)};
}
export function audit(history,predict,detail=false){
 const totals=record(methods,()=>({red:0,blue:0,overall:0}));
 const pastLoss=record(experts,()=>0),series=[];
 let cumulative=0,forecast;
 for(let i=RULE.cut;i<=history.length;i++){
  const weights=hedge(pastLoss);
  const prob={fair:[...FAIR],bayes:checkProbs(shrink(history,i)),jepa:checkProbs(predict(i))};
  prob.mix=checkProbs(blend(prob,weights));
  const issue=2026001+i;
  if(i===history.length){forecast={issue,weights,prob};break}
  // The outcome is read only once the entire forecast is fixed.
  const loss=scoreAll(prob,history[i]);
  const delta=loss.fair.overall-loss.mix.overall;
  cumulative+=delta;
  series.push({issue,weights,loss,delta,meanDelta:cumulative/(series.length+1),...(detail?{prob}:{})});
  for(const k of methods){
   for(const f of ['red','blue','overall'])totals[k][f]+=loss[k][f];
   if(k!=='mix')pastLoss[k]=totals[k].overall;
  }
 }
 const scores=record(methods,k=>record(['red','blue','overall'],q=>totals[k][q]/series.length));
 return {protocol:RULE,series,scores,nextWeights:forecast.weights,
   historical:true,delta:scores.fair.overall-scores.mix.overall,...(detail?{forecast}:{})};
}
