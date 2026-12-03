/* Event editor and offline/live tester, used by both Studio pages. */
class StudioEventEditor {
 constructor(root,allowed,onChange){
  this.root=root;this.allowed=allowed;this.onChange=onChange;this.defs=[];this.engine=new StudioEvents();this.rows=[];this.hits=[];this.capture=null;this.testing=false;this.lastPaint=0;this.editId=null;
  root.innerHTML='<div class="bar"><h2>Design your own events</h2><span class="muted">Turn sensor patterns into reusable game rules.</span></div><div class="bar"><label>Event name <input data-e="name" maxlength="40" placeholder="e.g. Power spin"></label><label>Cooldown (ms) <input data-e="cooldown" type="number" min="0" max="30000" value="300"></label><button data-e="addStep">+ Sequence step</button></div><div data-e="steps"></div><div class="bar"><button data-e="save" class="primary">Create event</button><button data-e="new">New event</button></div><p data-e="notice" class="muted" role="status"></p><div data-e="list"></div><details><summary>Test your events with live or recorded data</summary><p class="muted">Connect a ball or start the simulator above, then return to Programming. Testing never changes the game score. Capture up to 30 seconds of game-rate sensor values and replay against revised definitions.</p><div class="bar"><button data-e="test">Start live test</button><button data-e="capture">Record test data</button><button data-e="replay">Replay recording</button><button data-e="export">Export test JSON</button><label>Plot <select data-e="sensor"></select></label></div><p data-e="status" class="muted" role="status">Ready to test.</p><canvas data-e="chart" style="width:100%;height:200px;display:block"></canvas><div data-e="counts" class="muted"></div></details>';
  this.$=k=>root.querySelector('[data-e="'+k+'"]');
  for(const [value,label] of allowed){let o=document.createElement('option');o.value=value;o.textContent=label;this.$('sensor').append(o);}
  this.$('addStep').onclick=()=>{if(this.$('steps').children.length<6)this.addStep();};
  this.$('save').onclick=()=>this.save();
  this.$('new').onclick=()=>this.clearForm();
  this.$('test').onclick=()=>{this.testing=!this.testing;this.engine.configure(this.defs);this.hits=[];this.rows=[];this.$('test').textContent=this.testing?'Stop live test':'Start live test';this.paint();};
  this.$('capture').onclick=()=>{if(this.capture?.active){this.capture.active=false;this.$('capture').textContent='Record test data';}else{this.capture={active:true,rows:[],start:null};this.$('capture').textContent='Stop recording';}this.paint();};
  this.$('replay').onclick=()=>{if(!this.capture?.rows.length)return;this.testing=false;this.$('test').textContent='Start live test';this.capture.active=false;this.$('capture').textContent='Record test data';let engine=new StudioEvents(this.defs);this.rows=this.capture.rows.slice();this.hits=[];for(let r of this.rows)this.hits.push(...engine.feed(r.t,r.values));this.paint();};
  this.$('export').onclick=()=>{if(!this.capture?.rows.length)return;let url=URL.createObjectURL(new Blob([JSON.stringify({definitions:this.defs,samples:this.capture.rows},null,2)],{type:'application/json'}));let a=document.createElement('a');a.href=url;a.download='studio-event-test.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  this.$('sensor').onchange=()=>this.paint();
  this.clearForm();
 }
 addStep(data){
  let box=document.createElement('div');box.className='eventStep';
  box.innerHTML='<div class="bar"><strong>Condition step</strong><label>Match <select data-k="join"><option>AND</option><option>OR</option></select></label><label>Hold (ms) <input data-k="hold" type="number" min="0" max="10000" value="0"></label><label>Within previous step (ms) <input data-k="within" type="number" min="50" max="30000" value="1000"></label><button data-k="remove">Remove step</button></div><div data-k="conditions"></div><button data-k="add">+ Condition</button>';
  const q=k=>box.querySelector('[data-k="'+k+'"]');
  const add=c=>{if(q('conditions').children.length>=4)return;let row=document.createElement('div');row.className='bar eventCondition';let sel=document.createElement('select');for(let [value,label] of this.allowed){let o=document.createElement('option');o.value=value;o.textContent=label;sel.append(o);}sel.className='eventSensor';let op=document.createElement('select');op.className='eventOp';for(let x of ['>','>=','<','<=','==','!=']){let o=document.createElement('option');o.value=x;o.textContent=x;op.append(o);}let n=document.createElement('input');n.className='eventThreshold';n.type='number';n.step='any';n.value=c?.threshold??2;let remove=document.createElement('button');remove.textContent='Remove';remove.onclick=()=>{if(q('conditions').children.length>1)row.remove();};sel.value=c?.sensor??this.allowed[0][0];op.value=c?.op??'>';row.append(sel,op,n,remove);q('conditions').append(row);};
  q('add').onclick=()=>add();q('remove').onclick=()=>{if(this.$('steps').children.length>1)box.remove();};
  q('join').value=data?.join??'AND';q('hold').value=data?.hold??0;q('within').value=data?.within??1000;
  for(let c of data?.conditions??[null])add(c);
  this.$('steps').append(box);
 }
 clearForm(){this.editId=null;this.$('name').value='';this.$('cooldown').value=300;this.$('steps').replaceChildren();this.addStep();this.$('save').textContent='Create event';}
 load(defs){this.defs=StudioEvents.normalize(defs,this.allowed.map(x=>x[0]));this.engine.configure(this.defs);this.hits=[];this.clearForm();this.render();}
 save(){
  let name=this.$('name').value.trim();if(!name){this.$('notice').textContent='Give your event a name.';return;}
  if(this.defs.some(x=>x.id!==this.editId&&x.name.toLowerCase()===name.toLowerCase())){this.$('notice').textContent='Choose a different name.';return;}
  if(!this.editId&&this.defs.length>=24){this.$('notice').textContent='Maximum 24 custom events per project.';return;}
  let id=this.editId||'ev_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  let steps=Array.from(this.$('steps').children,b=>{let q=k=>b.querySelector('[data-k="'+k+'"]');return {join:q('join').value,hold:Number(q('hold').value),within:Number(q('within').value),conditions:Array.from(q('conditions').children,r=>({sensor:r.querySelector('.eventSensor').value,op:r.querySelector('.eventOp').value,threshold:Number(r.querySelector('.eventThreshold').value)}))};});
  let next=StudioEvents.normalize([...this.defs.filter(e=>e.id!==id),{id,name,steps,cooldown:Number(this.$('cooldown').value)}],this.allowed.map(x=>x[0]));
  if(!next.some(e=>e.id===id)){this.$('notice').textContent='Check your conditions.';return;}
  this.defs=next;this.engine.configure(next);this.hits=[];this.onChange(next);this.clearForm();this.render();this.$('notice').textContent='Saved. Find “when '+name+'” in Custom events.';
 }
 render(){let list=this.$('list');list.replaceChildren();for(let e of this.defs){let row=document.createElement('div');row.className='bar eventDefinition';let label=document.createElement('strong');label.textContent=e.name;let desc=document.createElement('span');desc.className='muted';desc.textContent=e.steps.length+' step'+(e.steps.length===1?'':'s')+' · '+e.cooldown+' ms cooldown';let edit=document.createElement('button');edit.textContent='Edit';edit.onclick=()=>{this.editId=e.id;this.$('name').value=e.name;this.$('cooldown').value=e.cooldown;this.$('steps').replaceChildren();for(let s of e.steps)this.addStep(s);this.$('save').textContent='Save changes';};let del=document.createElement('button');del.textContent='Delete';del.onclick=()=>{if(!confirm('Delete this event? Existing event blocks will no longer trigger.'))return;this.defs=this.defs.filter(x=>x.id!==e.id);this.engine.configure(this.defs);this.hits=[];this.onChange(this.defs);this.clearForm();this.render();};row.append(label,desc,edit,del);list.append(row);}if(!this.defs.length)list.textContent='No custom events yet.';}
 feed(t,values){
  if(this.capture?.active){let c=this.capture;if(c.start===null)c.start=t;if(t<c.start||t-c.start>=30||c.rows.length>=30000){c.active=false;this.$('capture').textContent='Record test data';}else c.rows.push({t,values:{...values}});}
  if(this.testing){this.rows.push({t,values:{...values}});if(this.rows.length>10000)this.rows.splice(0,1000);this.hits.push(...this.engine.feed(t,values));if(this.hits.length>10000)this.hits.splice(0,1000);}
  if((this.testing||this.capture?.active)&&performance.now()-this.lastPaint>200){this.lastPaint=performance.now();this.paint();}
 }
 paint(){
  this.$('status').textContent=(this.testing?'Live test running':'Test paused')+' · '+(this.capture?.rows.length||0)+' recorded samples'+(this.capture?.active?' · recording':'');
  this.$('counts').textContent=this.defs.map(e=>e.name+': '+this.hits.filter(h=>h.id===e.id).length).join(' · ')||'No events defined.';
  let c=this.$('chart'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;let d=Math.min(2,devicePixelRatio||1);c.width=Math.round(w*d);c.height=Math.round(h*d);let ctx=c.getContext('2d');ctx.setTransform(d,0,0,d,0,0);let key=this.$('sensor').value,end=this.rows.at(-1)?.t??0,start=this.testing?end-5:(this.rows[0]?.t??end-5),rows=this.rows.filter(r=>r.t>=start&&r.t<=end&&Number.isFinite(r.values[key]));if(!rows.length)return;let thresholds=this.defs.flatMap(e=>e.steps.flatMap(s=>s.conditions.filter(x=>x.sensor===key).map(x=>x.threshold))),max=Math.max(1,...rows.map(r=>Math.abs(r.values[key])),...thresholds.map(Math.abs)),X=t=>42+(w-54)*(t-start)/Math.max(.01,end-start),Y=v=>10+(h-30)*(1-v/max)/2;
  ctx.font='11px system-ui';ctx.fillStyle='#52677b';ctx.strokeStyle='#dce8ef';for(let i=0;i<5;i++){let v=max*(1-i/2),y=Y(v);ctx.beginPath();ctx.moveTo(42,y);ctx.lineTo(w-12,y);ctx.stroke();ctx.fillText(v.toFixed(1),0,y+3);}ctx.setLineDash([4,4]);ctx.strokeStyle='#e89a00';for(let t of thresholds){ctx.beginPath();ctx.moveTo(42,Y(t));ctx.lineTo(w-12,Y(t));ctx.stroke();}ctx.setLineDash([]);ctx.strokeStyle='#008bcb';ctx.lineWidth=1.5;ctx.beginPath();rows.forEach((r,i)=>{let x=X(r.t),y=Y(r.values[key]);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke();ctx.strokeStyle='#e83d79';for(let r of this.hits){if(r.t<start||r.t>end)continue;ctx.beginPath();ctx.moveTo(X(r.t),10);ctx.lineTo(X(r.t),h-20);ctx.stroke();}ctx.fillText('orange: thresholds · pink: event triggers',42,h-4);
 }
}
