/* Named sensor events: rising-edge conditions, ordered sequences, duration and cooldown.
 * Times are sensor-clock estimates. Definitions contain data only, never executable code.
 */
class StudioEvents {
 static normalize(input,allowed){
  if(!Array.isArray(input))return [];
  const ids=new Set(),names=new Set();
  return input.slice(0,24).flatMap(e=>{
   if(!e||typeof e.id!=='string'||!/^ev_[a-z0-9]{1,40}$/.test(e.id)||ids.has(e.id))return [];
   const name=String(e.name||'Event').trim().slice(0,40);if(!name||names.has(name.toLowerCase()))return [];
   const clamp=(x,d,min,max)=>Number.isFinite(Number(x))?Math.min(max,Math.max(min,Number(x))):d;
   const steps=Array.isArray(e.steps)?e.steps.slice(0,6).map(s=>{
    const conditions=(Array.isArray(s?.conditions)?s.conditions:[]).slice(0,4).filter(c=>allowed.includes(c?.sensor)&&['>','>=','<','<=','==','!='].includes(c.op)&&Number.isFinite(Number(c.threshold))).map(c=>({sensor:c.sensor,op:c.op,threshold:clamp(c.threshold,0,-1e6,1e6)}));
    return {conditions,join:s?.join==='OR'?'OR':'AND',hold:clamp(s?.hold,0,0,10000),within:clamp(s?.within,1000,50,30000)};
   }):[];
   if(!steps.length||steps.some((s,i)=>!s.conditions.length||s.conditions.length!==e.steps[i].conditions?.length))return [];
   ids.add(e.id);names.add(name.toLowerCase());return [{id:e.id,name,steps,cooldown:clamp(e.cooldown,300,0,30000)}];
  });
 }
 constructor(definitions=[]){this.configure(definitions);}
 configure(definitions){this.definitions=definitions;this.reset();}
 reset(){this.states=new Map();this.last=null;}
 static test(c,values){let x=values[c.sensor],y=c.threshold;if(!Number.isFinite(x))return false;switch(c.op){case'>':return x>y;case'>=':return x>=y;case'<':return x<y;case'<=':return x<=y;case'==':return x===y;case'!=':return x!==y;default:return false}}
 feed(t,values){
  if(!Number.isFinite(t))return [];
  if(this.last!==null&&(t<=this.last||t-this.last>.35))this.reset();
  this.last=t;let out=[];
  for(const e of this.definitions){
   let s=this.states.get(e.id);if(!s){s={step:0,since:null,advanced:null,armed:true,lastFire:-Infinity};this.states.set(e.id,s);}
   if(s.step>0&&t-s.advanced>e.steps[s.step].within/1000){s.step=0;s.since=null;s.advanced=null;s.armed=false;}
   let step=e.steps[s.step],matches=step.conditions.map(c=>StudioEvents.test(c,values)),ok=step.join==='OR'?matches.some(Boolean):matches.every(Boolean);
   if(!s.armed){if(!ok)s.armed=true;continue;}
   if(t-s.lastFire<e.cooldown/1000){s.since=null;continue;}
   if(!ok){s.since=null;continue;}
   if(s.since===null)s.since=t;
   if(t-s.since+1e-9<step.hold/1000)continue;
   if(s.step+1<e.steps.length){s.step++;s.since=null;s.advanced=t;continue;}
   out.push({id:e.id,name:e.name,t,values:{...values}});s.step=0;s.since=null;s.advanced=null;s.armed=false;s.lastFire=t;
  }
  return out;
 }
}
class StudioSensorWindow{
 constructor(){this.reset();}
 reset(){this.rows=[];this.head=0;this.last=null;}
 feed(t,values){if(this.last!==null&&(t<=this.last||t-this.last>.35))this.reset();this.last=t;this.rows.push({t,values});while(this.head<this.rows.length&&this.rows[this.head].t<t-10)this.head++;if(this.head>2048){this.rows=this.rows.slice(this.head);this.head=0;}}
 stat(sensor,kind,ms){if(this.last===null)return 0;let start=this.last-Math.max(0,Math.min(10000,ms))/1000,n=0,sum=0,lo=Infinity,hi=-Infinity,first,last;for(let i=this.rows.length-1;i>=this.head;i--){let r=this.rows[i];if(r.t<start)break;let v=r.values[sensor];if(!Number.isFinite(v))continue;if(!n)last=v;first=v;n++;sum+=v;lo=Math.min(lo,v);hi=Math.max(hi,v);}if(!n)return 0;return kind==='peak'?hi:kind==='min'?lo:kind==='change'?last-first:sum/n;}
}
if(typeof module!=='undefined')module.exports={StudioEvents,StudioSensorWindow};