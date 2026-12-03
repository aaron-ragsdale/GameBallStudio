/* Ball 2 transport cleanup. Cancel request identity matches each known stream start.
 * ST cancellation (04 00 ...) is inferred from the confirmed Hyperion 03->04 pair.
 * Acknowledgment of a write is NOT proof that an operation was cancelled.
 */
class Ball2StreamRecovery {
 static command(kind){return Uint8Array.of(4,kind==='ST FIFO'?0:3,0,4,64,0,0,0,0,255,255,255,255)}
 static delay(ms){return new Promise(r=>setTimeout(r,ms))}
 static async bounded(p,ms){let timer;try{return await Promise.race([p,new Promise((_,r)=>timer=setTimeout(()=>r(Error('BLE write timeout')),ms))])}finally{clearTimeout(timer)}}
 constructor(control,data,system,log=()=>{},valid=()=>true){Object.assign(this,{control,data,system,log,valid});this.responses=[];this.ctrl=[];this.last=performance.now();this.bytes=0;}
 check(){if(!this.valid())throw Error('Connection changed during recovery')}
 async run(kinds=['ST FIFO','Hyperion'],{exit=true}={}){
  let c=this.control,d=this.data,sys=this.system;this.responses=[];this.ctrl=[];this.bytes=0;this.last=performance.now();
  const onData=e=>{this.last=performance.now();this.bytes+=e.target.value.byteLength};
  const onCtrl=e=>{this.last=performance.now();let v=e.target.value;this.ctrl.push(...new Uint8Array(v.buffer,v.byteOffset,v.byteLength));while(this.ctrl.length>=12){let b=Uint8Array.from(this.ctrl.splice(0,12));let entry={status:b[0],declaredBytes:new DataView(b.buffer).getUint32(8,true),hex:Array.from(b,x=>x.toString(16).padStart(2,'0')).join('')};this.responses.push(entry);this.log('Recovery control response',entry)}};
  c.addEventListener('characteristicvaluechanged',onCtrl);d.addEventListener('characteristicvaluechanged',onData);
  let results=[],exitAck=false,quiet=false;
  try{
   for(let kind of kinds){this.check();let from=this.responses.length;this.log('Cancel '+kind,{command:Array.from(Ball2StreamRecovery.command(kind))});let writeAck=false,error=null;
    try{let command=Ball2StreamRecovery.command(kind);await Ball2StreamRecovery.bounded(c.properties.writeWithoutResponse?c.writeValueWithoutResponse(command):c.writeValueWithResponse(command),3000);writeAck=true;
    let until=performance.now()+750;while(this.responses.length===from&&performance.now()<until){this.check();await Ball2StreamRecovery.delay(25)}}catch(e){error=e.message;this.log('Cancellation not confirmed',{kind,error})}
    let response=this.responses.slice(from);results.push({kind,writeAck,response,error});this.log('Cancellation result',{kind,writeAck,response,error});
   }
   this.check();if(exit){try{await Ball2StreamRecovery.bounded(sys.writeValueWithResponse(Uint8Array.of(8,0,0,0,0,0,0)),3000);exitAck=true;this.log('Recovery system exit acknowledged')}catch(e){this.log('Recovery system exit failed',{message:e.message})}}
   this.last=performance.now();let until=this.last+2000;
   while(performance.now()<until){this.check();if(performance.now()-this.last>=350){quiet=true;break}await Ball2StreamRecovery.delay(50)}
   let result={results,exitAck,quiet,receivedBytes:this.bytes,partialControlBytes:this.ctrl.length};this.log('Recovery result',result);return result;
  }finally{c.removeEventListener('characteristicvaluechanged',onCtrl);d.removeEventListener('characteristicvaluechanged',onData)}
 }
}
if(typeof module!=='undefined')module.exports=Ball2StreamRecovery;
