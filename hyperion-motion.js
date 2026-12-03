/* Provisional physical units and motion heuristics. No BLE writes. */
class HyperionMotion {
 constructor(){this.hz=833;this.scale=.000976;this.bias=[0,0,0];this.calibrated=false;this.window=[];this.gyro=[0,0,0];this.lastGyro=null;this.lastAccel=null;this.events=[];this.toss=0;this.catch=0;this.bounce=0;this.airtime=0;this.height=0;this.impact=0;this.flight=null;this.contact=null;this.low=null;this.lastImpact=-Infinity;this.record=null;this.calRequested=false;this.spinAir=typeof SpinAirtime!=='undefined'?new SpinAirtime():null;this.spinEnabled=false;}
 configure(hex){let a=Uint8Array.from(hex.match(/../g)||[],x=>parseInt(x,16));if(a.length!==78)return false;let regs={};for(let i=6;i<72;i+=2)regs[a[i]]=a[i+1];let odr=(regs[16]||0)>>4;let rates={1:12.5,2:26,3:52,4:104,5:208,6:416,7:833,8:1660};if(rates[odr])this.hz=rates[odr];return !!rates[odr]}
 calibrate(){this.calRequested=true;this.window=[];}
 event(type,t,extra={}){let e={type,t,...extra};this.events.push(e);if(this.events.length>2000)this.events.shift();if(this.record?.active)this.record.events.push(e);}
 ingest(r,receipt){let t=r.index/this.hz,raw=[r.x,r.y,r.z];if(r.sensor==='gyro'){this.lastGyro=raw;this.gyro=raw.map((v,i)=>(v-this.bias[i])*.07);r.physical=this.gyro.slice();this.spinAir?.gyro(t,this.gyro);}else if(r.sensor==='accel'){if(this.calRequested&&this.lastGyro){this.window.push([raw.slice(),this.lastGyro.slice()]);if(this.window.length>=Math.ceil(this.hz*2)){let n=this.window.length,am=[0,0,0],gm=[0,0,0];for(let [a,g] of this.window)for(let k=0;k<3;k++){am[k]+=a[k]/n;gm[k]+=g[k]/n}let norm=Math.hypot(...am),av=0,gv=0;for(let [a,g] of this.window)for(let k=0;k<3;k++){av+=(a[k]-am[k])**2/n;gv+=(g[k]-gm[k])**2/n}if(norm>750&&norm<1300&&Math.sqrt(av)<45&&Math.sqrt(gv)<40&&Math.hypot(...gm)<200){this.scale=1/norm;this.bias=gm;this.calibrated=true;this.calRequested=false;this.event('calibration',t,{scale:this.scale,bias:gm});this.low=this.flight=this.contact=null;}this.window=[];}}
 r.physical=raw.map(v=>v*this.scale);let m=Math.hypot(...r.physical);this.lastAccel=m;this.spinAir?.collect(t,r.physical);let flightMagnitude=this.spinEnabled&&this.spinAir?this.spinAir.correct(t,r.physical):m;this.detect(t,flightMagnitude,m);}
 else return;
 r.t_est=t;r.receipt=receipt;r.calibrated=this.calibrated;
 if(this.record?.active){let rec=this.record;if(rec.start===null)rec.start=t;if(t-rec.start>=rec.duration||rec.rows.length>=1000000){rec.active=false;rec.reason=rec.rows.length>=1000000?'sample limit':'duration reached';}else rec.rows.push([r.sensor,t-rec.start,receipt,r.x,r.y,r.z,...r.physical,r.calibrated?1:0]);}
 }
 detect(t,m,raw=m){if(raw>=2.5&&t-this.lastImpact>=.1){this.lastImpact=t;this.impact=raw;this.event('impact',t,{threshold_crossing_g:raw});}else if(t-this.lastImpact<.1)this.impact=Math.max(this.impact,raw);
 if(m<.35){if(this.low===null)this.low=t;if(this.flight===null&&t-this.low>=.09){this.flight=this.low;if(this.contact&&this.low-this.contact.t<=.25){this.bounce++;this.event('bounce_candidate',this.contact.t);this.contact=null;}else{this.toss++;this.event('toss_candidate',this.flight);}}}
 else if(this.flight===null||m>.65){this.low=null;if(this.flight!==null&&m>.65){let d=t-this.flight;if(d>=.09&&d<=4){this.airtime=d;this.height=9.80665*d*d/8;this.contact={t};this.event('flight_end',t,{airtime_s:d,height_m:this.height});}this.flight=null;}}
 if(this.contact&&t-this.contact.t>.25&&this.flight===null&&this.low===null){this.catch++;this.event('catch_candidate',this.contact.t);this.contact=null;}
 if(this.flight!==null&&t-this.flight>4){this.flight=null;this.low=null;}
 }
 startRecording(duration){this.record={active:true,duration,start:null,rows:[],events:[],reason:null};}
 stopRecording(){if(this.record?.active){this.record.active=false;this.record.reason='manual stop';}}
}
if(typeof module!=='undefined')module.exports=HyperionMotion;