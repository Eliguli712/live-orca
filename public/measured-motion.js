export class MeasuredMotion {
 async load(){
  const r=await fetch('./assets/motion/manifest.json');if(!r.ok)throw new Error('Movement metadata unavailable');this.meta=await r.json();
  const b=await fetch(this.meta.url);if(!b.ok)throw new Error('Movement samples unavailable');const bytes=await b.arrayBuffer();
  if(bytes.byteLength!==this.meta.bytes)throw new Error('Movement data incomplete');
  if(crypto.subtle){const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');if(sum!==this.meta.sha256)throw new Error('Movement checksum differs');}
  this.data=new Float32Array(bytes);this.width=this.meta.channels.length;this.select('1');return this;
 }
 select(id){this.clip=this.meta.dives.find(d=>d.id===String(id))||this.meta.dives[0];this.initialHeading=this.at(this.clip.start).heading;}
 at(seconds){
  const u=Math.max(0,Math.min(this.meta.samples-1,seconds*this.meta.sampleRateHz)),i=Math.floor(u),j=Math.min(i+1,this.meta.samples-1),f=u-i;
  const value=(k,circular=false)=>{const a=this.data[i*this.width+k],b=this.data[j*this.width+k],d=circular?Math.atan2(Math.sin(b-a),Math.cos(b-a)):b-a;return a+d*f;};
  return {seconds,pitch:value(0,true),roll:value(1,true),heading:value(2,true),depth:value(3),acceleration:[value(4),value(5),value(6)],stroke:value(7),sample:i};
 }
 sample(elapsed){const t=Math.max(this.clip.start,Math.min(this.clip.end,this.clip.start+elapsed)),s=this.at(t);return {...s,relativeHeading:Math.atan2(Math.sin(s.heading-this.initialHeading),Math.cos(s.heading-this.initialHeading)),ended:t>=this.clip.end};}
 rates(seconds){
  const start=Math.max(this.clip.start,seconds-.1),end=Math.min(this.clip.end,seconds+.1);
  const dt=end-start;
  if(dt<=0)return null;
  const a=this.at(start),b=this.at(end);
  const angleRate=key=>{
   const angle=b[key]-a[key];
   return Math.atan2(Math.sin(angle),Math.cos(angle))*180/(Math.PI*dt);
  };
  return {depth:(b.depth-a.depth)/dt,pitch:angleRate('pitch'),roll:angleRate('roll'),heading:angleRate('heading')};
 }
}
