/* Experimental rigid-body rotational compensation. No device I/O.
   a_sensor = a_center + alpha x r + omega x (omega x r).
   All acceleration input is in g, angular velocity in degrees/s, offset in metres. */
class SpinAirtime {
 constructor(){this.offset=null;this.reset();this.fit=null;this.status='Standard airtime';}
 reset(){this.w=null;this.gyroT=null;this.alpha=[0,0,0];this.residual=null;this.valid=false;}
 static cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
 setOffset(r){this.offset=Array.isArray(r)&&r.length===3&&r.every(Number.isFinite)&&Math.hypot(...r)<=.12?r.slice():null;this.reset();}
 gyro(t,dps){let w=dps.map(v=>v*Math.PI/180),dt=t-this.gyroT;if(this.w&&dt>0&&dt<.04){let a=1-Math.exp(-dt/.035);this.alpha=this.alpha.map((v,i)=>v+a*((w[i]-this.w[i])/dt-v));}else this.alpha=[0,0,0];this.w=w;this.gyroT=t;}
 matrix(){if(!this.w)return null;let w=this.w,a=this.alpha,c=SpinAirtime.cross;return [0,1,2].map(i=>{let e=[0,0,0];e[i]=1;let x=c(a,e),y=c(w,c(w,e));return x.map((v,j)=>(v+y[j])/9.80665);});}
 correct(t,g){this.valid=false;this.residual=Math.hypot(...g);if(!this.offset||!this.w||Math.abs(t-this.gyroT)>.025||Math.hypot(...this.w)>33||Math.hypot(...this.alpha)>2000)return this.residual;let A=this.matrix(),v=g.map((x,j)=>x-A.reduce((s,col,i)=>s+col[j]*this.offset[i],0));this.valid=true;this.residual=Math.hypot(...v);return this.residual;}
 beginFit(){this.fit={rows:[],start:null};this.status='Calibration armed: collect airborne portions of several gentle spinning tosses.';}
 collect(t,g){let f=this.fit;if(!f||!this.w||Math.abs(t-this.gyroT)>.025)return;if(f.start===null)f.start=t;let speed=Math.hypot(...this.w),alpha=Math.hypot(...this.alpha),mag=Math.hypot(...g);if(speed<8||speed>31||alpha>120||mag>4||mag<.12)return;let A=this.matrix();if(f.rows.length<12000)f.rows.push({A,g:g.slice()});}
 static solve(rows){let M=Array.from({length:3},()=>[0,0,0,0]);for(let {A,g} of rows)for(let i=0;i<3;i++){for(let j=0;j<3;j++)for(let k=0;k<3;k++)M[i][j]+=A[i][k]*A[j][k];for(let k=0;k<3;k++)M[i][3]+=A[i][k]*g[k];}let max=Math.max(M[0][0],M[1][1],M[2][2]);if(!max)return null;for(let i=0;i<3;i++){let p=i;for(let j=i+1;j<3;j++)if(Math.abs(M[j][i])>Math.abs(M[p][i]))p=j;[M[i],M[p]]=[M[p],M[i]];let d=M[i][i];if(Math.abs(d)<max*.015)return null;M[i]=M[i].map(v=>v/d);for(let j=0;j<3;j++)if(j!==i){let a=M[j][i];M[j]=M[j].map((v,k)=>v-a*M[i][k]);}}return M.map(row=>row[3]);}
 static error(row,r){return Math.hypot(...row.g.map((v,j)=>v-row.A.reduce((s,a,i)=>s+a[j]*r[i],0)));}
 finishFit(){let rows=this.fit?.rows||[];this.fit=null;if(rows.length<100){this.status='Not enough spinning samples. Try several tosses around different axes.';return null;}let r=SpinAirtime.solve(rows);if(!r){this.status='Need more varied spin axes.';return null;}for(let i=0;i<4;i++){let sorted=rows.map(row=>({row,e:SpinAirtime.error(row,r)})).sort((a,b)=>a.e-b.e),subset=sorted.slice(0,Math.floor(sorted.length*.6)).map(x=>x.row);r=SpinAirtime.solve(subset);if(!r)break;}if(!r||Math.hypot(...r)>.12){this.status='Offset fit rejected; try varied gentle airborne spins.';return null;}let errors=rows.map(row=>SpinAirtime.error(row,r)).sort((a,b)=>a-b),median=errors[Math.floor(errors.length/2)];if(median>.30){this.status='Fit rejected: residual too large ('+median.toFixed(2)+' g).';return null;}this.setOffset(r);this.status='Experimental offset fitted · median residual '+median.toFixed(2)+' g · '+rows.length+' samples';return {offset:r,median,count:rows.length};}
}
if(typeof module!=='undefined')module.exports=SpinAirtime;
