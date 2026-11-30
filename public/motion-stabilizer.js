// Optional learned display stabilization. The calibrated record is untouched.
// The model was fitted offline; its small quaternion track avoids inference
// work in the rendering loop. Depth, acceleration and tail proxy stay raw.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const multiplyQuaternion=(a,b)=>[
 a[3]*b[0]+b[3]*a[0]+a[1]*b[2]-a[2]*b[1],
 a[3]*b[1]+b[3]*a[1]+a[2]*b[0]-a[0]*b[2],
 a[3]*b[2]+b[3]*a[2]+a[0]*b[1]-a[1]*b[0],
 a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]
];
export function orientationQuaternion(pitch,roll,heading){
 const qy=[0,Math.sin(heading/2),0,Math.cos(heading/2)],qz=[0,0,-Math.sin(pitch/2),Math.cos(pitch/2)],qx=[-Math.sin(roll/2),0,0,Math.cos(roll/2)];
 return multiplyQuaternion(multiplyQuaternion(qy,qz),qx);
}
export function slerpQuaternion(a,b,t){
 let dot=a.reduce((s,v,i)=>s+v*b[i],0),right=b;
 if(dot<0){right=b.map(v=>-v);dot=-dot;}
 dot=clamp(dot,-1,1);let q;
 if(dot>.9995)q=a.map((v,i)=>v+(right[i]-v)*t);
 else{const angle=Math.acos(dot),scale=1/Math.sin(angle),l=Math.sin((1-t)*angle)*scale,r=Math.sin(t*angle)*scale;q=a.map((v,i)=>l*v+r*right[i]);}
 const length=Math.hypot(...q);return q.map(v=>v/length);
}
function shortRotationVector(q){
 const sign=q[3]<0?-1:1,x=q[0]*sign,y=q[1]*sign,z=q[2]*sign,w=q[3]*sign,length=Math.hypot(x,y,z);
 if(length<1e-15)return [2*x,2*y,2*z];
 const scale=2*Math.atan2(length,w)/length;return [x*scale,y*scale,z*scale];
}
function splineControl(previous,current,next){
 const inverse=[-current[0],-current[1],-current[2],current[3]],a=shortRotationVector(multiplyQuaternion(inverse,previous)),b=shortRotationVector(multiplyQuaternion(inverse,next));
 const v=a.map((x,k)=>-(x+b[k])/4),angle=Math.hypot(...v),scale=angle>1e-12?Math.sin(angle/2)/angle:.5;
 return multiplyQuaternion(current,[v[0]*scale,v[1]*scale,v[2]*scale,Math.cos(angle/2)]);
}
// SQUAD joins the fitted orientations with continuous angular velocity.
// It preserves every fitted sample and runs from recording time, not frame count.
export function sampleQuaternionSpline(data,index){
 const count=data.length/4,u=clamp(index,0,count-1),i=Math.floor(u),j=Math.min(i+1,count-1),t=u-i;
 const at=k=>Array.from(data.subarray(clamp(k,0,count-1)*4,clamp(k,0,count-1)*4+4)),a=at(i),b=at(j);
 if(t===0||i===j)return a;
 const left=i===0?a:splineControl(at(i-1),a,b),right=j===count-1?b:splineControl(a,b,at(j+1));
 return slerpQuaternion(slerpQuaternion(a,b,t),slerpQuaternion(left,right,t),2*t*(1-t));
}
export function predictStabilizedTrack(recording,metadata,width=8){
 const count=recording.length/width,raw=new Float64Array(count*4);
 for(let i=0;i<count;i++)raw.set(orientationQuaternion(recording[i*width],recording[i*width+1],recording[i*width+2]),i*4);
 return predictQuaternionTrack(raw,metadata);
}
export function predictQuaternionTrack(raw,metadata){
 const count=raw.length/4,radius=metadata.radiusSamples,weights=metadata.weights.symmetricPairs,cap=metadata.maxCorrectionDegrees*Math.PI/180,output=new Float32Array(count*4);
 let previous=null;
 for(let i=0;i<count;i++){
  const center=Array.from(raw.subarray(i*4,i*4+4));let predicted=center;
  if(i>=radius&&i<count-radius){
   const inverse=[-center[0],-center[1],-center[2],center[3]],delta=[0,0,0];
   for(let k=1;k<=radius;k++){
    const weight=weights[k-1];if(weight<1e-15)continue;
    const a=shortRotationVector(multiplyQuaternion(inverse,Array.from(raw.subarray((i-k)*4,(i-k)*4+4)))),b=shortRotationVector(multiplyQuaternion(inverse,Array.from(raw.subarray((i+k)*4,(i+k)*4+4))));
    for(let j=0;j<3;j++)delta[j]+=weight*.5*(a[j]+b[j]);
   }
   let magnitude=Math.hypot(...delta);if(magnitude>cap){const scale=cap/magnitude;for(let j=0;j<3;j++)delta[j]*=scale;magnitude=cap;}
   const scale=magnitude>1e-15?Math.sin(magnitude/2)/magnitude:.5;
   predicted=multiplyQuaternion(center,[delta[0]*scale,delta[1]*scale,delta[2]*scale,Math.cos(magnitude/2)]);
  }
  if(previous&&predicted.reduce((s,v,j)=>s+v*previous[j],0)<0)predicted=predicted.map(v=>-v);
  output.set(predicted,i*4);previous=predicted;
 }
 return output;
}
const quaternionDistance=(a,b)=>2*Math.acos(clamp(Math.abs(a.reduce((s,v,i)=>s+v*b[i],0))/(Math.hypot(...a)*Math.hypot(...b)),-1,1));
export function predictRecordingTrack(recording,metadata,width=8){
 const count=recording.length/width,raw=new Float64Array(count*4);
 for(let i=0;i<count;i++)raw.set(orientationQuaternion(recording[i*width],recording[i*width+1],recording[i*width+2]),i*4);
 return predictRecordingQuaternionTrack(raw,metadata);
}
export function predictRecordingQuaternionTrack(raw,metadata){
 const count=raw.length/4,probabilities=new Uint8Array(count),mask=new Uint8Array(count),stage=metadata.outlierStage;
 const at=i=>Array.from(raw.subarray(clamp(i,0,count-1)*4,clamp(i,0,count-1)*4+4));
 const steps=new Float64Array(count);
 for(let i=1;i<count;i++)steps[i]=quaternionDistance(at(i-1),at(i));
 for(let i=0;i<count;i++){
  const q=at(i),a1=at(i-1),b1=at(i+1),a3=at(i-3),b3=at(i+3),l1=quaternionDistance(a1,q),r1=quaternionDistance(q,b1),l3=quaternionDistance(a3,q),r3=quaternionDistance(q,b3),close1=clamp(quaternionDistance(a1,b1)/Math.max(l1+r1,1e-8),0,1),close3=clamp(quaternionDistance(a3,b3)/Math.max(l3+r3,1e-8),0,1),minimum1=Math.min(l1,r1)/Math.PI,minimum3=Math.min(l3,r3)/Math.PI,dev=quaternionDistance(q,slerpQuaternion(a3,b3,.5))/Math.PI;
  const features=[minimum1,Math.max(l1,r1)/Math.PI,minimum3,Math.max(l3,r3)/Math.PI,close1,close3,dev,minimum3*(1-close3),dev*(1-close3)];
  let logit=stage.intercept;for(let k=0;k<features.length;k++)logit+=(features[k]-stage.means[k])/stage.scales[k]*stage.coefficients[k];
  const probability=1/(1+Math.exp(-clamp(logit,-60,60)));probabilities[i]=Math.round(probability*255);if(probability>=stage.threshold)mask[i]=1;
 }
 const burst=stage.ambiguousBurst,threshold=burst.stepThresholdDegrees*Math.PI/180;
 for(let i=0;i<count;i++){
  const lo=Math.max(0,i-burst.windowRadiusSamples),hi=Math.min(count-1,i+burst.windowRadiusSamples);let jumps=0,maxProbability=0;
  for(let j=lo;j<=hi;j++){if(steps[j]>threshold)jumps++;maxProbability=Math.max(maxProbability,probabilities[j]/255);}
  if(jumps>=burst.minimumLargeSteps&&maxProbability>=burst.minimumClassifierProbability)for(let j=lo;j<=hi;j++)mask[j]=1;
 }
 const expanded=mask.slice(),context=stage.repair.expandedContextFrames;
 for(let i=0;i<count;i++)if(mask[i])for(let j=Math.max(0,i-context);j<=Math.min(count-1,i+context);j++)expanded[j]=1;
 const repaired=raw.slice();
 for(let i=0;i<count;i++)if(expanded[i]){
  const start=i;while(i+1<count&&expanded[i+1])i++;const end=i,left=Math.max(0,start-1),right=Math.min(count-1,end+1),a=at(left),b=at(right);
  for(let j=start;j<=end;j++){const q=start===0?b:end===count-1?a:slerpQuaternion(a,b,(j-left)/(right-left));repaired.set(q,j*4);}
 }
 const learned=predictQuaternionTrack(repaired,metadata),output=learned.slice(),cap=stage.repair.recordingRecoveryStepDegrees*Math.PI/180;let recovering=false;
 for(let i=1;i<count;i++){
  const previous=Array.from(output.subarray((i-1)*4,(i-1)*4+4)),target=Array.from(learned.subarray(i*4,i*4+4)),angle=quaternionDistance(previous,target);
  // An unclassified discontinuous step is explicitly ambiguous. The recording
  // presentation profile rejoins it gradually; mild/raw retain the observation.
  const ambiguousStep=steps[i]>threshold;
  if((expanded[i]||expanded[i-1]||recovering||ambiguousStep)&&angle>cap){output.set(slerpQuaternion(previous,target,cap/angle),i*4);recovering=true;expanded[i]=1;}
  else{output.set(target,i*4);recovering=false;}
 }
 return {track:output,probabilities,repairMask:expanded};
}
export class MotionStabilizer {
 constructor(){this.available=false;this.error=null;this.metadata=null;this.data=null;this.recordingData=null;this.quality=null;}
 async load(measured){
  this.available=false;this.data=null;this.recordingData=null;this.quality=null;this.metadata=null;
  try{
   const r=await fetch('./assets/motion/stabilizer-model.json');if(!r.ok)throw new Error('Stabilization model unavailable');const m=await r.json();
   if(m.schema!=='orca-learned-quaternion-stabilizer-1'||m.source.sha256!==measured.meta.sha256||m.output.samples!==measured.meta.samples||m.sampleRateHz!==measured.meta.sampleRateHz)throw new Error('Stabilization model does not match the measured record');
   const response=await fetch(m.output.url);if(!response.ok)throw new Error('Stabilized orientation unavailable');let buffer=await response.arrayBuffer();
   if(m.output.encoding==='gzip'&&new Uint8Array(buffer)[0]===31&&new Uint8Array(buffer)[1]===139)buffer=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   if(buffer.byteLength!==m.output.bytes)throw new Error('Stabilization data incomplete');
   if(typeof crypto!=='undefined'&&crypto.subtle){const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer))).map(v=>v.toString(16).padStart(2,'0')).join('');if(sum!==m.output.sha256)throw new Error('Stabilization checksum differs');}
   const data=new Float32Array(buffer);if(data.length!==m.output.samples*4)throw new Error('Stabilization sample count differs');
   for(let i=0;i<data.length;i+=4){const norm=Math.hypot(data[i],data[i+1],data[i+2],data[i+3]);if(!Number.isFinite(norm)||Math.abs(norm-1)>.001)throw new Error('Invalid stabilized quaternion');}
   this.data=data;this.metadata=m;this.available=true;this.error=null;
   if(m.recordingOutput){
    try{const response=await fetch(m.recordingOutput.url);if(!response.ok)throw new Error('Recording profile unavailable');let bytes=await response.arrayBuffer();if(new Uint8Array(bytes)[0]===31)bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(bytes.byteLength!==m.recordingOutput.bytes)throw new Error('Recording profile incomplete');if(typeof crypto!=='undefined'&&crypto.subtle){const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');if(sum!==m.recordingOutput.sha256)throw new Error('Recording profile checksum differs');}const data=new Float32Array(bytes);for(let i=0;i<data.length;i+=4)if(!Number.isFinite(Math.hypot(...data.subarray(i,i+4)))||Math.abs(Math.hypot(...data.subarray(i,i+4))-1)>.001)throw new Error('Invalid recording quaternion');this.recordingData=data;}catch(error){this.error=error.message;}
   }
   if(m.qualityOutput){try{const response=await fetch(m.qualityOutput.url);if(!response.ok)throw new Error('Recording confidence unavailable');let bytes=await response.arrayBuffer();if(new Uint8Array(bytes)[0]===31)bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(bytes.byteLength!==m.qualityOutput.bytes)throw new Error('Recording confidence incomplete');if(typeof crypto!=='undefined'&&crypto.subtle){const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');if(sum!==m.qualityOutput.sha256)throw new Error('Recording confidence checksum differs');}this.quality=new Uint8Array(bytes);}catch(error){this.error=error.message;this.recordingData=null;}}
  }catch(error){this.error=error.message;this.data=null;}
  return this;
 }
 absoluteAt(seconds,profile='mild'){
  const data=profile==='recording'&&this.recordingData?this.recordingData:this.data;
  return sampleQuaternionSpline(data,seconds*this.metadata.sampleRateHz);
 }
 sample(raw,{enabled=true,strength=1,profile='recording'}={}){
  const original=orientationQuaternion(raw.pitch,raw.roll,raw.relativeHeading),amount=clamp(Number.isFinite(strength)?strength:1,0,1);
  if(!enabled||!this.available||amount===0||(profile==='recording'&&!this.recordingData))return {...raw,displayQuaternion:original,displayStroke:raw.stroke,stabilizationMode:'raw',stabilizationProfile:'raw',stabilizationLowConfidence:false,stabilizationPulseProbability:null,stabilizationCorrectionDegrees:0};
  const selected=profile==='recording'&&this.recordingData?'recording':'mild',base=raw.heading-raw.relativeHeading,removeHeading=[0,-Math.sin(base/2),0,Math.cos(base/2)],relative=multiplyQuaternion(removeHeading,this.absoluteAt(raw.seconds,selected));
  const difference=2*Math.acos(clamp(Math.abs(relative.reduce((sum,v,i)=>sum+v*original[i],0)),-1,1)),cap=this.metadata.maxCorrectionDegrees*Math.PI/180;
  const bounded=selected==='mild'?amount*(difference>cap?cap/difference:1):amount;
  const display=slerpQuaternion(original,relative,bounded),dot=Math.abs(display.reduce((sum,v,i)=>sum+v*original[i],0));
  const qi=Math.floor(clamp(raw.seconds*this.metadata.sampleRateHz,0,this.metadata.output.samples-1)),uncertain=this.quality?this.quality[qi*2+1]>0:false;
  return {...raw,displayQuaternion:display,displayStroke:raw.stroke,stabilizationMode:selected==='recording'?'learned-recording-stabilization':'learned-quaternion-regression',stabilizationProfile:selected,stabilizationLowConfidence:uncertain,stabilizationPulseProbability:this.quality?this.quality[qi*2]/255:null,stabilizationCorrectionDegrees:2*Math.acos(clamp(dot,-1,1))*180/Math.PI};
 }
}
