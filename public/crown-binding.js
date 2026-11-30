// Supplemental rigid ownership: every source triangle keeps its coordinates.
export function applyCrownBinding(buffer,patch,attributes={}){
 const input=new DataView(buffer),nv=input.getUint32(8,true),nf=input.getUint32(12,true),count=new DataView(patch).getUint32(8,true);
 if(new TextDecoder().decode(new Uint8Array(patch,0,8))!=='ORCACRN1'||patch.byteLength!==12+count*5)throw Error('Invalid crown assembly patch');
 const faces=new Uint32Array(patch,12,count),parents=new Uint8Array(patch,12+count*4,count),p=new Float32Array(buffer,16,nv*3),n=new Float32Array(buffer,16+nv*12,nv*3),oldIndex=new Uint32Array(buffer,16+nv*24,nf*3),oldSemantic=new Uint8Array(buffer,16+nv*24+nf*12,nv),oldJoints=new Uint8Array(buffer,16+nv*25+nf*12,nv),oldRegions=new Uint8Array(buffer,16+nv*26+nf*12,nv);
 const index=oldIndex.slice(),duplicates=[],bindings=[],map=new Map();let previous=-1;
 for(let k=0;k<count;k++){const face=faces[k],parent=parents[k];if(face>=nf||face<=previous||parent>1)throw Error('Invalid crown ownership');previous=face;for(let c=0;c<3;c++){const at=face*3+c,source=oldIndex[at];if(oldJoints[source]===parent)continue;const key=source*2+parent;let id=map.get(key);if(id===undefined){id=nv+duplicates.length;map.set(key,id);duplicates.push(source);bindings.push(parent);}index[at]=id;}}
 const total=nv+duplicates.length,out=new ArrayBuffer(16+27*total+12*nf),dv=new DataView(out);new Uint8Array(out,0,8).set(new Uint8Array(buffer,0,8));dv.setUint32(8,total,true);dv.setUint32(12,nf,true);
 const positions=new Float32Array(out,16,total*3),normals=new Float32Array(out,16+total*12,total*3),indices=new Uint32Array(out,16+total*24,nf*3),semantic=new Uint8Array(out,16+total*24+nf*12,total),joints=new Uint8Array(out,16+total*25+nf*12,total),regions=new Uint8Array(out,16+total*26+nf*12,total);
 positions.set(p);normals.set(n);indices.set(index);semantic.set(oldSemantic);joints.set(oldJoints);regions.set(oldRegions);
 for(let i=0;i<duplicates.length;i++){const source=duplicates[i],id=nv+i,parent=bindings[i];positions.set(p.subarray(source*3,source*3+3),id*3);normals.set(n.subarray(source*3,source*3+3),id*3);semantic[id]=oldSemantic[source]>=3?oldSemantic[source]:parent+1;joints[id]=parent;regions[id]=parent;}
 const expanded={};for(const [name,array] of Object.entries(attributes)){if(!array)continue;const channels=array.length/nv;if(!Number.isInteger(channels))throw Error('Crown attribute length differs');const a=new array.constructor(total*channels);a.set(array);for(let i=0;i<duplicates.length;i++)a.set(array.subarray(duplicates[i]*channels,(duplicates[i]+1)*channels),(nv+i)*channels);expanded[name]=a;}
 return {buffer:out,...expanded,binding:{changedFaces:count,duplicatedVertices:duplicates.length,sourceVertices:nv,version:'whole-crown-1'}};
}
