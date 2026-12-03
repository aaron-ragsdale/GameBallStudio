/* Independent competition transport, using the existing Lab Hyperion sequence.
   Each instance owns its GATT session, decoder, calibration and cancellation state.
   No legacy operations, cache requests, or automatic retries. */
class CompetitionBall {
 static S='e4755024-39d9-40ce-b56b-9f1edb6eb6a0';
 static C='c0ef558a-2058-fabf-a140-8d5acde50b39';
 static D='daad3d52-237c-90a7-b54b-8854a134d801';
 static I='1d1f4039-23f5-33b2-c24e-704351f20585';
 static bytes(s){return Uint8Array.from(s.split(' ').map(x=>parseInt(x,16)))}
 static delay(ms){return new Promise(r=>setTimeout(r,ms))}
 static bounded(p,ms,label){let timer;return Promise.race([p,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error(label+' timed out')),ms))]).finally(()=>clearTimeout(timer))}
 constructor(onSample,onStatus){this.onSample=onSample;this.onStatus=onStatus;this.session=null;this.device=null;this.state='Offline';this.last=-Infinity;this.samples=0;this.log=[];this.busy=false;this.error=null;}
 note(s){this.state=s;this.log.push({at:performance.now(),message:s});if(this.log.length>120)this.log.shift();this.onStatus?.(s)}
 ready(){return !!this.session?.streaming&&!this.error&&this.samples>0&&performance.now()-this.last<1000}
 ensure(s){if(this.session!==s||!s.d.gatt.connected)throw Error('Connection lost')}
 finish(s,error,result){let p=s.pending;if(!p)return;s.pending=null;clearTimeout(p.timer);error?p.reject(error):p.resolve(result)}
 pending(s,name,expected,timeout){if(s.pending)throw Error('Operation already pending');let p={name,expected,data:[],ctrl:[]};let promise=new Promise((resolve,reject)=>Object.assign(p,{resolve,reject}));promise.catch(()=>{});s.pending=p;p.timer=setTimeout(()=>this.finish(s,Error(name+' response timeout')),timeout);return promise}
 receive(s,channel,event){if(this.session!==s)return;let v=event.target.value,a=new Uint8Array(v.buffer,v.byteOffset,v.byteLength),p=s.pending;
 if(channel==='data'&&(s.streaming||s.cancelling)){s.streamBytes+=a.length;if(!s.cancelling&&!this.error){try{s.decoder.feed(a)}catch(e){this.error=e.message;this.note('Decoder stopped: '+e.message)}}return}
 if(channel==='control'&&(s.streaming||s.cancelling)){s.streamCtrl.push(...a);while(s.streamCtrl.length>=12){let b=Uint8Array.from(s.streamCtrl.splice(0,12)),n=new DataView(b.buffer).getUint32(8,true);if(s.cancelling){if(b[0]===0x41&&b.slice(1,8).every(x=>x===0)){s.cancelAck=true;this.finish(s,null,{declared:n,observed:s.streamBytes})}else this.finish(s,Error('Unexpected cancellation response'))}else{this.error='Unsolicited stream completion';this.note(this.error)}}return}
 if(!p)return;if(channel==='data')p.data.push(...a);else p.ctrl.push(...a);if(p.data.length>1048576||p.ctrl.length>12){this.finish(s,Error('Response too large'));return}if(p.ctrl.length!==12)return;let n=new DataView(Uint8Array.from(p.ctrl).buffer).getUint32(8,true);if(p.ctrl.slice(0,8).some(x=>x!==0)||n>1048576||(p.expected!==null&&n!==p.expected)||p.data.length>n){this.finish(s,Error('Unexpected '+p.name+' response'));return}if(p.data.length===n)this.finish(s,null,p.data);}
 async ctrl(s,a){this.ensure(s);if(!s.c.properties.writeWithoutResponse)throw Error('Control write unsupported');await CompetitionBall.bounded(s.c.writeValueWithoutResponse(a),3000,'Control write');this.ensure(s)}
 async system(s,code){this.ensure(s);await CompetitionBall.bounded(s.i.writeValueWithResponse(Uint8Array.of(code,0,0,0,0,0,0)),3000,'System write');this.ensure(s)}
 async query(s,name,a,n){let p=this.pending(s,name,n,5000);try{await this.ctrl(s,a);return await p}catch(e){this.finish(s,e);throw e}}
 detach(s){this.finish(s,Error('Disconnected'));for(let [ch,fn] of s.listeners)ch.removeEventListener('characteristicvaluechanged',fn);s.d.ongattserverdisconnected=null;if(this.session===s)this.session=null;if(s.d.gatt.connected)s.d.gatt.disconnect()}
 async close(){if(this.busy)return false;this.busy=true;try{return await this.shutdown()}finally{this.busy=false}}
 async shutdown(){let s=this.session;if(!s)return true;let clean=true;try{if(!s.d.gatt.connected)return false;this.note('Closing stream…');if(s.requestSent&&!s.cancelAck){s.cancelling=true;let p=this.pending(s,'Hyperion cancellation',null,3000);try{await this.ctrl(s,CompetitionBall.bytes('04 03 00 04 40 00 00 00 00 ff ff ff ff'));let r=await p;this.note('Cancel: '+r.declared+' declared / '+r.observed+' received');if(r.declared!==r.observed)clean=false}catch(e){clean=false;this.finish(s,e);this.note('Cancellation unconfirmed: '+e.message)}s.cancelling=false;s.streaming=false}if(s.i&&s.stateTouched)try{await this.system(s,8)}catch(e){clean=false;this.note('Exit unconfirmed: '+e.message)}await CompetitionBall.delay(100);return clean}finally{this.detach(s);this.note(clean?'Disconnected':'Disconnected · cleanup unconfirmed')}}
 async connect(d){if(this.busy||this.session)throw Error('Close this connection first');this.busy=true;this.device=d;this.samples=0;this.last=-Infinity;this.error=null;let s={d,listeners:[],pending:null,streamCtrl:[],streamBytes:0,streaming:false,cancelling:false,requestSent:false,stateTouched:false,cancelAck:false,motion:new HyperionMotion(),grid:-Infinity};this.session=s;
 s.decoder=new HyperionDecoder(row=>{if(this.session!==s||s.cancelling||!['accel','gyro'].includes(row.sensor))return;s.motion.ingest(row,performance.now()/1000);if(row.sensor!=='accel')return;this.last=performance.now();this.samples++;let t=row.t_est;if(t-s.grid+1e-9<1/208)return;s.grid=Number.isFinite(s.grid)?s.grid+1/208:t;if(t-s.grid>.1)s.grid=t;this.onSample?.(t,row.physical.map(x=>x*9.80665),this.last)});
 d.ongattserverdisconnected=()=>{if(this.session!==s)return;this.detach(s);this.error='Unexpected disconnect';this.note(this.error)};
 try{this.note('Connecting '+(d.name||'Ball 2'));let g=await d.gatt.connect();this.ensure(s);let svc=await g.getPrimaryService(CompetitionBall.S);[s.c,s.data,s.i]=await Promise.all([svc.getCharacteristic(CompetitionBall.C),svc.getCharacteristic(CompetitionBall.D),svc.getCharacteristic(CompetitionBall.I)]);this.ensure(s);for(let [ch,channel] of [[s.c,'control'],[s.data,'data']]){let fn=e=>this.receive(s,channel,e);ch.addEventListener('characteristicvaluechanged',fn);s.listeners.push([ch,fn]);await ch.startNotifications();this.ensure(s)}
 for(let [name,hex,n] of [['Platform versions','03 06 00 03 40 00 00 00 00 04 00 00 00',4],['Fine clock frequency','03 02 00 03 40 00 00 00 00 01 00 00 00',1],['Sensor configuration','03 01 00 05 40 00 00 00 00 00 00 00 00',null],['Calibrations','03 03 00 00 40 00 00 00 00 00 00 00 00',null],['Recent stationary data','03 0d 00 03 40 00 00 00 00 00 00 00 00',null]]){this.note(name+'…');let a=await this.query(s,name,CompetitionBall.bytes(hex),n);if(name==='Sensor configuration')s.motion.configure(a.map(x=>x.toString(16).padStart(2,'0')).join(''))}
 s.stateTouched=true;await this.system(s,8);await this.system(s,7);s.streaming=true;s.requestSent=true;this.note('Waiting for Hyperion data…');await this.ctrl(s,CompetitionBall.bytes('03 03 00 04 40 00 00 00 00 ff ff ff ff'));let deadline=performance.now()+16000;while(!this.ready()&&performance.now()<deadline&&!this.error&&this.session===s)await CompetitionBall.delay(50);if(!this.ready())throw Error(this.error||'No stable sensor stream');this.note((d.name||'Ball 2')+' · streaming');return true
 }catch(e){this.error=e.message;if(this.session===s)await this.shutdown();this.note('Connection failed: '+e.message);return false}finally{this.busy=false}}
}
class ShakeCompetition {
 constructor(duration=30){this.duration=duration;this.players=[this.player(),this.player()];this.start=null;this.end=null;}
 player(){return{score:0,previous:null,count:0,history:[],bins:Array(10).fill(0)}}
 begin(at){this.players=[this.player(),this.player()];this.start=at;this.end=at+this.duration*1000}
 feed(i,t,a,arrival){if(this.start===null||arrival<this.start||arrival>=this.end)return;let p=this.players[i],m=Math.hypot(...a),prev=p.previous;p.previous={t,m};if(!prev||t<=prev.t||t-prev.t>.18)return;let change=Math.abs(m-prev.m);if(change>1){p.score+=change;p.count++;let bin=Math.min(9,Math.floor((arrival-this.start)/(this.duration*100)));p.bins[bin]+=change;}p.history.push(m);if(p.history.length>150)p.history.shift();}
}
if(typeof module!=='undefined')module.exports={CompetitionBall,ShakeCompetition};
