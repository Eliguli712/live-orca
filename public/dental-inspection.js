// Bounds come solely from the native scan's saved crown landmarks.
export function dentalBounds(candidates,selected='all'){
 const chosen=selected==='all'?candidates:candidates.filter(c=>c.id===selected);
 if(!chosen.length)return null;
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const c of chosen)for(let k=0;k<3;k++){min[k]=Math.min(min[k],c.crownBounds[0][k]);max[k]=Math.max(max[k],c.crownBounds[1][k]);}
 const padding=selected==='all'?.055:.035;
 return {min:min.map(v=>v-padding),max:max.map(v=>v+padding),joints:chosen.every(c=>c.row.startsWith('upper'))?[0]:chosen.every(c=>c.row.startsWith('lower'))?[1]:[0,1]};
}
