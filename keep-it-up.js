/* Keep It Up: rally detection from timestamp (s) and acceleration magnitude (g).
   A hard hit is not proof of floor contact. Floor labels require a shrinking rebound train. */
class KeepItUpDetector {
 constructor({minAir=.08,low=.30,spinLow=.55,contact=.75,maxContact=.45,hardG=4,maxGap=.18}={}){
  Object.assign(this,{minAir,low,spinLow,contact,maxContact,hardG,maxGap});
  this.state='waiting';this.last=null;this.prevG=null;this.releaseAt=-Infinity;this.lowAt=null;this.start=null;this.flightAt=null;this.touchAt=null;this.nextLow=null;this.exit=null;this.peak=0;this.stableAt=null;this.air=0;this.elapsed=0;this.elapsedBase=0;this.bumps=0;this.flights=[];this.reason=null;this.invalid=false;this.endAt=null;this.reboundRun=0;this.lastContact=null;
 }
 snapshot(t=this.last){let live=this.state==='flight'&&this.flightAt!==null?Math.max(0,(this.exit?.t??t)-this.flightAt):0;return {airtime:this.air+live,survival:this.elapsed,bumps:this.bumps,reason:this.reason,state:this.state,invalid:this.invalid,flights:this.flights.slice()}}
 end(reason,t,invalid=false,kind='catch'){this.reason=reason;this.invalid=invalid;this.state='ended';this.endAt=t;this.elapsed=this.elapsedBase+(this.start===null?0:Math.max(0,t-this.start));return {type:'end',reason,invalid,kind:invalid?'invalid':kind}}
 resumeAfterContact(){if(this.state!=='ended'||this.invalid)return false;this.elapsedBase=this.elapsed;this.state='waiting';this.start=null;this.flightAt=null;this.lowAt=null;this.touchAt=null;this.nextLow=null;this.exit=null;this.peak=0;this.stableAt=null;this.releaseAt=-Infinity;this.reason=null;this.endAt=null;this.reboundRun=0;this.lastContact=null;return true;}
 beginContact(t,g){
  const duration=Math.max(0,t-this.flightAt);
  this.air+=duration;this.flights.push({airtime:duration,contactTime:this.elapsedBase+t-this.start});
  this.touchAt=t;this.peak=g;this.nextLow=null;this.stableAt=null;this.exit=null;this.state='contact';
  this.elapsed=this.elapsedBase+t-this.start;
 }
 feed(t,g){
  if(this.state==='ended'||!Number.isFinite(t)||!Number.isFinite(g)||g<0)return null;
  const gap=this.last!==null&&(t<=this.last||t-this.last>this.maxGap);
  if(gap){if(this.start!==null)return this.end('Sensor interrupted',this.last,true);this.lowAt=null;this.releaseAt=-Infinity;this.prevG=null}
  if(g>=1.8||(this.prevG!==null&&this.prevG>=1.3&&this.prevG-g>=.6))this.releaseAt=t;
  this.last=t;this.prevG=g;
  if(this.state==='waiting'){
   if(g<this.low||(g<this.spinLow&&(this.lowAt!==null||t-this.releaseAt<=.25))){
    this.lowAt??=t;
    if(t-this.lowAt+1e-6>=this.minAir){this.start=this.flightAt=this.lowAt;this.elapsed=this.elapsedBase+t-this.start;this.state='flight';return {type:'start'}}
   }else this.lowAt=null;
   return null;
  }
  if(this.state==='flight'){
   if(g<this.contact){this.exit=null;this.elapsed=this.elapsedBase+t-this.start;return null}
   // Moderate readings need confirmation; a single spin/noise spike is not contact.
   if(g<1.3&&!this.exit){this.exit={t,g};return null}
   const at=this.exit?.t??t,peak=Math.max(g,this.exit?.g??0);
   this.beginContact(at,peak);
  }
  if(this.state==='contact'){
   this.peak=Math.max(this.peak,g);
   if(g<this.spinLow){
    this.stableAt=null;this.nextLow??=t;
    const contactTime=this.nextLow-this.touchAt;
    if(contactTime<=this.maxContact&&t-this.nextLow+1e-6>=this.minAir){
     const flight=this.flights.at(-1).airtime,previous=this.lastContact;
     // Floor-like rebounds are brief, sharp, and progressively shorter.
     // Require two consecutive shrinking rebounds; one hard volley never ends play.
     const shrinking=previous&&previous.sharp&&contactTime<=.09&&this.peak>=this.hardG*.75&&flight<=.45&&flight<=previous.flight*.72&&this.peak<=previous.peak*1.15;
     this.reboundRun=shrinking?this.reboundRun+1:0;
     const sharp=contactTime<=.09&&this.peak>=this.hardG;
     this.lastContact={flight,peak:this.peak,sharp:sharp||(shrinking&&this.peak>=this.hardG*.75)};
     if(this.reboundRun>=2)return this.end('Suspected floor bounce sequence',this.touchAt,false,'floor');
     this.bumps++;this.flightAt=this.nextLow;this.exit=null;this.state='flight';this.elapsed=this.elapsedBase+t-this.start;
     return {type:'bump',airtime:flight};
    }
   }else{
    this.nextLow=null;
    // A catch settles near gravity rather than promptly returning to free fall.
    if(g>=.75&&g<=1.25)this.stableAt??=t;else this.stableAt=null;
   }
   if(this.stableAt!==null&&t-this.stableAt+1e-6>=.22&&t-this.touchAt>=.26)return this.end('Caught or settled',this.touchAt);
   if(t-this.touchAt>=.65&&(this.nextLow===null||this.nextLow-this.touchAt>this.maxContact))return this.end('Ball no longer airborne',this.touchAt);
  }
  return null;
 }
}
if(typeof module!=='undefined')module.exports=KeepItUpDetector;
