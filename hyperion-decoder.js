/* Hyperion v3, reconstructed from libppcommon.so; raw counts only.
 * 63-byte header, MSB-first differential codes, independent per-axis predictors.
 * A partial sample never mutates predictor state or tag scheduling.
 */
class HyperionDecoder {
  constructor(onSample=()=>{}) {this.onSample=onSample;this.buffer=new Uint8Array(0);this.bit=0;this.header=null;this.slot=0;this.index=0;this.counts=[0,0,0,0];this.samples=0;this.inputBytes=0;this.error=null;}
  init(h) {
    const v=new DataView(h.buffer,h.byteOffset,h.byteLength);
    if(v.getUint32(1,true)!==3)throw Error('Unsupported Hyperion compression version');
    this.header={clock:h[0],version:3,parameters:[],schedule:[],initialSlot:h[21],initialIndex:h[22]};
    this.slot=h[21];this.index=h[22];
    if(this.index>2)throw Error('Invalid initial sensor index');
    this.state=[];
    for(let s=0;s<3;s++){
      const schedule=h[8+4*s];if(schedule>7)throw Error('Unsupported sensor schedule');
      this.header.schedule.push(schedule);
      let params=[],states=[];
      for(let k=0;k<3;k++){let param=h[5+4*s+k];if((param>>>4)<2)throw Error('Unsupported compression parameter');params.push(param);let p=27+12*s+4*k;states.push([v.getUint16(p,true),v.getUint16(p+2,true)]);}
      this.header.parameters.push(params);this.state.push(states);
    }
  }
  read(n){if(this.bit+n>this.buffer.length*8)throw HyperionDecoder.END;let v=0;while(n--){v=(v<<1)|((this.buffer[this.bit>>>3]>>>(7-(this.bit&7)))&1);this.bit++;}return v;}
  advance(slot,index){do{if(++index>2){index=0;slot=(slot+1)&255;}}while((slot&((1<<this.header.schedule[index])-1))!==0);return [slot,index];}
  diff(param){let q=1,b=this.read(1),limit=param>>>4;while(q<limit&&!b){q++;b=this.read(1);}if(q===1&&b)return 0;if(b)return (q-1)*(this.read(1)?-1:1);return this.read(16-(param&15));}
  sample(){
    let slot=this.slot,index=this.index,tag;
    if(this.read(1)){tag=[8,16,120][index]|((slot&3)<<1);[slot,index]=this.advance(slot,index);}
    else{tag=this.read(7)<<1;[slot,index]=this.advance((tag>>>1)&3,3);}
    const type=tag>>>3,s=[1,10,11].includes(type)?0:[2,6,7].includes(type)?1:[14,15].includes(type)?2:3;
    let values=[],next=[];
    for(let k=0;k<3;k++){
      let word;if(s===3)word=this.read(16);else{let param=this.header.parameters[s][k],st=this.state[s][k],delta=(st[1]+this.diff(param))&65535,base=(st[0]+delta)&65535;next.push([base,delta]);word=(base<<(param&15))&65535;}
      values.push((word<<16)>>16);
    }
    if(s!==3)this.state[s]=next;
    this.slot=slot;this.index=index;this.counts[s]++;this.samples++;
    this.onSample({type,sensor:['gyro','accel','aux','other'][s],index:this.counts[s]-1,x:values[0],y:values[1],z:values[2]});
  }
  feed(chunk){
    if(this.error)return;this.inputBytes+=chunk.length;
    let n=this.bit>>>3,tail=this.buffer.subarray(n),merged=new Uint8Array(tail.length+chunk.length);merged.set(tail);merged.set(chunk,tail.length);this.buffer=merged;this.bit&=7;
    try{if(!this.header){if(this.buffer.length<63)return;this.init(this.buffer.subarray(0,63));this.bit=63*8;}
      while(this.bit<this.buffer.length*8){const start=this.bit;try{this.sample();}catch(e){if(e!==HyperionDecoder.END)throw e;this.bit=start;break;}}
    }catch(e){this.error=e.message||String(e);throw e;}
  }
  get remainingBits(){return this.buffer.length*8-this.bit;}
}
HyperionDecoder.END=Symbol('partial sample');
if(typeof module!=='undefined')module.exports=HyperionDecoder;
