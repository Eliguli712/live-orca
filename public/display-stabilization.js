// A fixed suspension envelope prevents floor-clearance feedback from moving
// the entire specimen vertically as its recorded orientation changes.
export function rotatePoint(point,q){
 const [x,y,z]=point,[qx,qy,qz,qw]=q;
 const tx=2*(qy*z-qz*y),ty=2*(qz*x-qx*z),tz=2*(qx*y-qy*x);
 return [x+qw*tx+qy*tz-qz*ty,y+qw*ty+qz*tx-qx*tz,z+qw*tz+qx*ty-qy*tx];
}
export function trackEnvelope(bounds,quaternions,{padding=0}={}){
 const corners=Array.from({length:8},(_,i)=>[i&1?bounds.max[0]:bounds.min[0],i&2?bounds.max[1]:bounds.min[1],i&4?bounds.max[2]:bounds.min[2]]);
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];let previous=null,count=0;
 const add=p=>{for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}};
 for(const q of quaternions){
  if(q.length!==4||q.some(v=>!Number.isFinite(v))||Math.abs(Math.hypot(...q)-1)>.001)throw new Error('Invalid suspension orientation');
  for(const p of corners)add(rotatePoint(p,q));
  if(previous){
   let b=q,dot=q.reduce((s,v,i)=>s+v*previous[i],0);if(dot<0){b=q.map(v=>-v);dot=-dot;}
   const angle=2*Math.acos(Math.min(1,dot)),a=previous;
   if(angle>1e-7){
    // q1 * inverse(q0) gives the world rotation axis. Each corner follows
    // a circular arc; include its analytic coordinate extrema, not a large
    // uniform margin based on the largest step in the entire recording.
    const axis=[-b[3]*a[0]+b[0]*a[3]-b[1]*a[2]+b[2]*a[1],-b[3]*a[1]+b[0]*a[2]+b[1]*a[3]-b[2]*a[0],-b[3]*a[2]-b[0]*a[1]+b[1]*a[0]+b[2]*a[3]],n=Math.hypot(...axis);
    if(n>1e-8){axis.forEach((v,k)=>axis[k]=v/n);
     for(const p of corners){const r=rotatePoint(p,a),along=r.reduce((s,v,k)=>s+v*axis[k],0),parallel=axis.map(v=>v*along),cross=[axis[1]*r[2]-axis[2]*r[1],axis[2]*r[0]-axis[0]*r[2],axis[0]*r[1]-axis[1]*r[0]];
      for(let k=0;k<3;k++){const cosine=r[k]-parallel[k],sine=cross[k],phase=Math.atan2(sine,cosine);for(let turn=-1;turn<=2;turn++){const t=phase+turn*Math.PI;if(t>0&&t<angle){const value=parallel[k]+cosine*Math.cos(t)+sine*Math.sin(t);min[k]=Math.min(min[k],value);max[k]=Math.max(max[k],value);}}}
     }
    }
   }
  }previous=q;count++;
 }
 if(!count)throw new Error('Empty suspension track');
 const margin=padding+1e-5;
 return {min:min.map(v=>v-margin),max:max.map(v=>v+margin),samples:count,margin};
}
