/* Five-trial visual reaction game. Input acceleration is m/s²; times are browser monotonic ms.
   Reaction is measured at sensor receipt, so Bluetooth and display latency are included. */
class ReactionTrialGame {
 constructor({trials=5,minWait=1500,maxWait=3500,threshold=3,timeout=2000,random=Math.random}={}){
  this.trials=Math.max(1,Math.min(20,Math.round(trials)));this.minWait=Math.max(500,Math.min(10000,minWait));this.maxWait=Math.max(this.minWait,Math.min(10000,maxWait));this.threshold=Math.max(.5,Math.min(30,threshold));this.timeout=timeout;this.random=random;this.results=[];this.state='settle';this.stableSince=null;this.last=null;this.due=Infinity;this.cueAt=null;this.early=0;this.misses=0;this.lastResult=null;this.nextAt=0;
 }
 static points(ms){return Math.max(0,Math.round(1000*(1-ms/1000)))}
 resetTrial(now){this.state='settle';this.stableSince=null;this.last=null;this.due=Infinity;this.cueAt=null;this.nextAt=now;}
 interrupt(now){if(this.state!=='done')this.resetTrial(now);}
 finishTrial(now,status,ms=null){
  const row={trial:this.results.length+1,status,ms,points:status==='early'?-500:status==='miss'?-250:ReactionTrialGame.points(ms)};
  this.results.push(row);this.lastResult=row;if(status==='early')this.early++;if(status==='miss')this.misses++;
  this.state=this.results.length>=this.trials?'done':'feedback';this.nextAt=now+1000;this.cueAt=null;return {type:'result',...row};
 }
 advance(now){
  if(this.state==='feedback'&&now>=this.nextAt){this.resetTrial(now);return {type:'settle'};}
  if(this.state==='wait'&&now>=this.due){this.state='cuePending';return {type:'cue'};}
  if(this.state==='active'&&now-this.cueAt>=this.timeout)return this.finishTrial(now,'miss');
  return null;
 }
 showCue(now){if(this.state!=='cuePending')return false;this.cueAt=now;this.state='active';return true;}
 feed(now,a){
  if(!Number.isFinite(now)||!a.every(Number.isFinite))return null;
  const m=Math.hypot(...a),p=this.last;this.last={now,a:a.slice()};
  if(!p||now-p.now>250||now<p.now){this.stableSince=null;return null;}
  const change=Math.hypot(...a.map((v,i)=>v-p.a[i])),deviation=Math.abs(m-9.80665);
  const impact=change>=this.threshold||deviation>=this.threshold*1.5;
  const quiet=change<this.threshold*.35&&deviation<2;
  if(this.state==='settle'){
   if(quiet){this.stableSince??=now;if(now-this.stableSince>=350){this.state='wait';this.due=now+this.minWait+this.random()*(this.maxWait-this.minWait);return {type:'wait'};}}else this.stableSince=null;
  }else if(impact&&(this.state==='wait'||this.state==='cuePending'))return this.finishTrial(now,'early');
  else if(impact&&this.state==='active'){
   let ms=now-this.cueAt;if(ms<80)return this.finishTrial(now,'early');if(ms>=this.timeout)return this.finishTrial(now,'miss');return this.finishTrial(now,'hit',Math.round(ms));
  }
  return null;
 }
 summary(){let hits=this.results.filter(r=>r.status==='hit').map(r=>r.ms);return {trials:this.trials,completed:this.results.length,average:hits.length?Math.round(hits.reduce((a,b)=>a+b,0)/hits.length):null,best:hits.length?Math.min(...hits):null,early:this.early,misses:this.misses,results:this.results.slice()};}
}
if(typeof module!=='undefined')module.exports=ReactionTrialGame;
