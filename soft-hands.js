/* Soft Hands: acceleration-based catch impact, not direct force. Times in seconds, magnitude in m/s². */
class SoftHandsDetector {
 constructor(minAir=.3,target=10){this.minAir=minAir;this.target=Math.max(1,Math.min(100,Math.round(target)));this.catches=[];this.last=null;this.resetMotion();}
 resetMotion(){this.last=null;this.low=null;this.contact=null;this.stable=null;this.armed=false;}
 feed(t,m){
  if(!Number.isFinite(t)||!Number.isFinite(m)||this.catches.length>=this.target)return null;
  if(this.last!==null&&(t<=this.last||t-this.last>.18))this.resetMotion();
  this.last=t;
  const g=m/9.80665,rest=g>=.75&&g<=1.25;
  if(this.contact){
   let c=this.contact;c.peak=Math.max(c.peak,g);
   if(g<.25){c.lowSince=c.lowSince??t;if(t-c.lowSince>=.08){this.resetMotion();return {rejected:'Rebound detected. Catch rather than bounce.'};}}else c.lowSince=null;
   if(rest)c.stable=c.stable??t;else c.stable=null;
   if(t-c.t>=.22&&c.stable!==null&&t-c.stable>=.18){
    let result={airtime:c.airtime,peakG:c.peak,catchTime:c.t,number:this.catches.length+1};
    this.catches.push(result);this.contact=null;this.low=null;this.stable=t;this.armed=false;
    return result;
   }
   if(t-c.t>1.5){this.resetMotion();return {rejected:'Catch not settled. Try again.'};}
   return null;
  }
  if(!this.armed){if(rest){this.stable=this.stable??t;if(t-this.stable>=.15)this.armed=true;}else this.stable=null;return null;}
  if(g<.25){this.low=this.low??t;return null;}
  if(this.low!==null){
   if(g<.55)return null;
   let air=t-this.low;this.low=null;
   if(air>=this.minAir&&air<=3){this.contact={t,airtime:air,peak:g,stable:rest?t:null,lowSince:null};return null;}
   this.armed=false;this.stable=null;
   if(air>=.08)return {rejected:'Toss higher: minimum '+this.minAir.toFixed(2)+' s airtime.'};
  }
  return null;
 }
}
if(typeof module!=='undefined')module.exports=SoftHandsDetector;