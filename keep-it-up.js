/* Keep It Up: application-level rally detector; input is timestamp (s), acceleration magnitude (g).
   Floor-contact classification is heuristic, not a surface sensor. */
class KeepItUpDetector {
 constructor({minAir=.10,low=.30,contact=.60,maxContact=.30,hardG=6,maxGap=.18}={}){
  Object.assign(this,{minAir,low,contact,maxContact,hardG,maxGap});this.state='waiting';this.last=null;this.lowAt=null;this.start=null;this.flightAt=null;this.touchAt=null;this.nextLow=null;this.peak=0;this.air=0;this.elapsed=0;this.elapsedBase=0;this.bumps=0;this.flights=[];this.reason=null;this.invalid=false;this.endAt=null;
 }
 snapshot(t=this.last){let live=this.state==='flight'&&this.flightAt!==null?Math.max(0,t-this.flightAt):0;return {airtime:this.air+live,survival:this.elapsed,bumps:this.bumps,reason:this.reason,state:this.state,invalid:this.invalid,flights:this.flights.slice()}}
 end(reason,t,invalid=false){this.reason=reason;this.invalid=invalid;this.state='ended';this.endAt=t;this.elapsed=this.elapsedBase+(this.start===null?0:Math.max(0,t-this.start));return {type:'end',reason,invalid,kind:invalid?'invalid':reason==='Suspected floor impact'?'floor':'catch'}}
 resumeAfterContact(){if(this.state!=='ended'||this.invalid)return false;this.elapsedBase=this.elapsed;this.state='waiting';this.start=null;this.flightAt=null;this.lowAt=null;this.touchAt=null;this.nextLow=null;this.peak=0;this.reason=null;this.endAt=null;return true;}
 feed(t,g){
  if(this.state==='ended'||!Number.isFinite(t)||!Number.isFinite(g))return null;
  if(this.last!==null&&(t<=this.last||t-this.last>this.maxGap)){if(this.start!==null)return this.end('Sensor interrupted',this.last,true);this.lowAt=null}
  this.last=t;
  if(this.state==='waiting'){if(g<this.low){this.lowAt??=t;if(t-this.lowAt>=this.minAir){this.start=this.flightAt=this.lowAt;this.elapsed=this.elapsedBase+t-this.start;this.state='flight';return {type:'start'}}}else this.lowAt=null;return null}
  if(this.state==='flight'){
   this.elapsed=this.elapsedBase+t-this.start;
   if(g>=this.contact){let duration=t-this.flightAt;this.air+=duration;this.flights.push({airtime:duration,contactTime:this.elapsedBase+t-this.start});this.touchAt=t;this.peak=g;this.nextLow=null;this.state='contact';if(g>=this.hardG)return this.end('Suspected floor impact',t)}
   return null;
  }
  if(this.state==='contact'){
   this.peak=Math.max(this.peak,g);
   if(this.peak>=this.hardG)return this.end('Suspected floor impact',this.touchAt);
   if(g<this.low){this.nextLow??=t;if(this.nextLow-this.touchAt<=this.maxContact&&t-this.nextLow>=this.minAir){this.bumps++;this.flightAt=this.nextLow;this.state='flight';this.elapsed=this.elapsedBase+t-this.start;return {type:'bump',airtime:this.flights.at(-1).airtime}}}else this.nextLow=null;
   if(t-this.touchAt>=this.maxContact&&(this.nextLow===null||this.nextLow-this.touchAt>this.maxContact))return this.end('Caught or ball down',this.touchAt);
  }
  return null;
 }
}
if(typeof module!=='undefined')module.exports=KeepItUpDetector;
