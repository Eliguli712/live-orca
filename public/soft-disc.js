import * as THREE from 'three';
import {worldPoint} from './kinematics.js';

// Continuous annulus loft between two inferred endplates. Bone meshes remain
// rigid; only this separately identified soft-tissue reconstruction deforms.
export function makeSoftDisc(definition){
 const count=48,steps=4,positions=[],uv=[],index=[];
 for(let shell=0;shell<2;shell++)for(let row=0;row<=steps;row++)for(let i=0;i<count;i++){positions.push(0,0,0);uv.push(shell,row/steps,i/count);}
 const id=(shell,row,i)=>shell*(steps+1)*count+row*count+(i+count)%count;
 for(let shell=0;shell<1;shell++)for(let row=0;row<steps;row++)for(let i=0;i<count;i++){
  const a=id(shell,row,i),b=id(shell,row,i+1),c=id(shell,row+1,i),d=id(shell,row+1,i+1);index.push(...(shell?[a,c,b,b,c,d]:[a,b,c,b,d,c]));
 }
 for(const row of [0,steps])for(let i=0;i<count;i++){const a=id(0,row,i),b=id(0,row,i+1),c=id(1,row,i),d=id(1,row,i+1);index.push(a,c,b,b,c,d);}
 const annulusCount=index.length;for(const row of [0,steps]){const center=positions.length/3;positions.push(0,0,0);uv.push(2,row/steps,0);for(let i=0;i<count;i++)index.push(center,id(1,row,i),id(1,row,i+1));}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(index);geometry.addGroup(0,annulusCount,0);geometry.addGroup(annulusCount,index.length-annulusCount,1);
 const mesh=new THREE.Mesh(geometry,[new THREE.MeshStandardMaterial({color:'#66a9bb',roughness:.48,metalness:0,side:THREE.DoubleSide}),new THREE.MeshStandardMaterial({color:'#a6d9d8',roughness:.6,side:THREE.DoubleSide})]);mesh.frustumCulled=false;
 return {definition,mesh,geometry,parameters:uv};
}
export function poseSoftDisc(disc,solver,upright){
 const d=disc.definition,[a,b]=d.between,n=d.normal,half=d.thickness*.5;
 const left=d.center.map((v,i)=>v-n[i]*half),right=d.center.map((v,i)=>v+n[i]*half),data=disc.geometry.attributes.position.array;
 const crossY=[-n[1],n[0],0],ny=Math.hypot(...crossY);crossY.forEach((v,i)=>crossY[i]=v/ny);
 const crossZ=[n[1]*crossY[2]-n[2]*crossY[1],n[2]*crossY[0]-n[0]*crossY[2],n[0]*crossY[1]-n[1]*crossY[0]];
 for(let i=0;i<disc.parameters.length;i+=3){
  const shell=disc.parameters[i],u=disc.parameters[i+1],theta=disc.parameters[i+2]*Math.PI*2;
  const radial=(shell===2?0:shell?d.innerRadiusRatio:1),radius=d.contour?.[Math.round(disc.parameters[i+2]*48)%48]||1;
  const ring=crossY.map((v,k)=>radial*radius*(v*Math.cos(theta)*d.radiusY+crossZ[k]*Math.sin(theta)*d.radiusZ));
  const p=solver.transform(left.map((v,k)=>v+ring[k]),a),q=solver.transform(right.map((v,k)=>v+ring[k]),b);
  // C1 smooth interpolation avoids a rotating rigid cylinder at the joint.
  const blend=u*u*(3-2*u),point=p.map((v,k)=>(1-blend)*v+blend*q[k]);data.set(worldPoint(point,upright),i);
 }
 disc.geometry.attributes.position.needsUpdate=true;disc.geometry.computeVertexNormals();
}
