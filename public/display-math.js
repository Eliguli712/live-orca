import {worldPoint} from './kinematics.js';

export function restJointBounds(rest,joints,count,indices=null){
 const bounds=Array.from({length:count},()=>({min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]}));
 const used=indices?new Uint8Array(joints.length):null;if(used)for(const id of indices)used[id]=1;
 for(let i=0;i<joints.length;i++){if(used&&!used[i])continue;const b=bounds[joints[i]];for(let k=0;k<3;k++){const v=rest[3*i+k];b.min[k]=Math.min(b.min[k],v);b.max[k]=Math.max(b.max[k],v);}}
 return bounds;
}
export function posedBounds(bounds,solver,upright,ids=null){
 const out={min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};
 bounds.forEach((b,id)=>{if(!Number.isFinite(b.min[0])||(ids&&!ids.has(id)))return;
  for(let m=0;m<8;m++){const p=worldPoint(solver.transform([m&1?b.max[0]:b.min[0],m&2?b.max[1]:b.min[1],m&4?b.max[2]:b.min[2]],id),upright);for(let k=0;k<3;k++){out.min[k]=Math.min(out.min[k],p[k]);out.max[k]=Math.max(out.max[k],p[k]);}}
 });return out;
}
export function liftForClearance(minY,clearanceMetres,metresPerUnit){return Math.max(0,clearanceMetres)/metresPerUnit-minY;}
