import {applyCrownBinding} from '../crown-binding.js';
import {makeBoneStain} from '../bone-stain.js';
import {restJointBounds} from '../display-math.js';

const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(x=>x.toString(16).padStart(2,'0')).join('');
async function checkedGzip(entry,base){
 const response=await fetch(new URL(entry.url,base));if(!response.ok)throw new Error('Surface attribute unavailable');
 const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(bytes.byteLength!==(entry.decompressedBytes??entry.bytes))throw new Error('Incomplete surface attribute');
 if(globalThis.crypto?.subtle&&await digest(bytes)!==entry.sha256)throw new Error('Surface attribute checksum differs');
 return bytes;
}
export async function prepareSurface({key,asset,dental,finish,binding,base,boneColor},progress=()=>{}){
 const parts=asset.parts||[{url:asset.url,bytes:asset.bytes}],total=parts.reduce((s,p)=>s+p.bytes,0),chunks=new Array(parts.length);let next=0,loaded=0;
 async function consume(){while(next<parts.length){const i=next++,part=parts[i],response=await fetch(new URL(part.url,base));if(!response.ok)throw new Error('Surface segment unavailable');
  const reader=response.body?.getReader(),pieces=[];let count=0;
  if(reader){for(;;){const {done,value}=await reader.read();if(done)break;pieces.push(value);count+=value.length;loaded+=value.length;progress({phase:'transfer',fraction:loaded/total*.7,loaded,total});}}
  else{const b=new Uint8Array(await response.arrayBuffer());pieces.push(b);count=b.length;loaded+=count;progress({phase:'transfer',fraction:loaded/total*.7,loaded,total});}
  if(count!==part.bytes)throw new Error('Incomplete surface segment');const bytes=new Uint8Array(count);let at=0;for(const p of pieces){bytes.set(p,at);at+=p.length;}chunks[i]=bytes;
 }}
 await Promise.all(Array.from({length:Math.min(2,parts.length)},consume));
 progress({phase:'decode',fraction:.73,loaded,total});
 const stream=new Blob(chunks).stream();let buffer=await new Response(asset.encoding==='gzip'?stream.pipeThrough(new DecompressionStream('gzip')):stream).arrayBuffer();
 chunks.length=0;
 if(buffer.byteLength!==asset.bytes)throw new Error('Surface length differs');
 if(globalThis.crypto?.subtle&&await digest(buffer)!==asset.sha256)throw new Error('Surface checksum differs');
 const view=new DataView(buffer),magic=new TextDecoder().decode(new Uint8Array(buffer,0,8));if(magic!=='ORCAENH1')throw new Error('Invalid surface format');
 let nv=view.getUint32(8,true);const nf=view.getUint32(12,true);if(buffer.byteLength!==16+27*nv+12*nf)throw new Error('Invalid surface layout');
 let rest=new Float32Array(buffer,16,nv*3),normals=new Float32Array(buffer,16+nv*12,nv*3),indices=new Uint32Array(buffer,16+nv*24,nf*3),semantic=new Uint8Array(buffer,16+nv*24+nf*12,nv),joints=new Uint8Array(buffer,16+nv*25+nf*12,nv);
 progress({phase:'attributes',fraction:.8,loaded,total});
 let finishedNormals=null,dentalEvidence=null;
 if(finish){
  if(finish.vertices!==nv||finish.sourceGeometrySha256!==asset.sha256)throw new Error('Surface finish belongs to another mesh');
  const delta=new Int8Array(await checkedGzip(finish,base));finishedNormals=new Float32Array(nv*3);
  for(let i=0;i<finishedNormals.length;i+=3){const x=normals[i]+delta[i]*finish.deltaScale,y=normals[i+1]+delta[i+1]*finish.deltaScale,z=normals[i+2]+delta[i+2]*finish.deltaScale,n=Math.hypot(x,y,z)||1;finishedNormals[i]=x/n;finishedNormals[i+1]=y/n;finishedNormals[i+2]=z/n;}
 }
 if(dental){if(dental.vertices!==nv)throw new Error('Dental evidence belongs to another mesh');dentalEvidence=new Uint8Array(await checkedGzip(dental,base));}
 let crownBinding=null,boundaryPairs=null;
 if(binding){
  if(binding.sourceGeometrySha256!==asset.sha256||binding.sourceVertices!==nv||binding.triangles!==nf)throw Error('Crown assembly belongs to another source');
  const corrected=applyCrownBinding(buffer,await checkedGzip(binding,base),{finishedNormals,dentalEvidence});buffer=corrected.buffer;nv=new DataView(buffer).getUint32(8,true);finishedNormals=corrected.finishedNormals;dentalEvidence=corrected.dentalEvidence;crownBinding=corrected.binding;
  rest=new Float32Array(buffer,16,nv*3);normals=new Float32Array(buffer,16+nv*12,nv*3);indices=new Uint32Array(buffer,16+nv*24,nf*3);semantic=new Uint8Array(buffer,16+nv*24+nf*12,nv);joints=new Uint8Array(buffer,16+nv*25+nf*12,nv);
  boundaryPairs=new Uint32Array(await checkedGzip(binding.boundary,base));if(boundaryPairs.some(i=>i>=nv))throw Error('Crown boundary index differs');
 }
 progress({phase:'prepare',fraction:.94,loaded,total});
 let count=0;for(let i=0;i<indices.length;i+=3)if(semantic[indices[i]]>=1&&semantic[indices[i]]<=4)count+=3;
 const skullIndices=new Uint32Array(count);let at=0;for(let i=0;i<indices.length;i+=3)if(semantic[indices[i]]>=1&&semantic[indices[i]]<=4){skullIndices[at++]=indices[i];skullIndices[at++]=indices[i+1];skullIndices[at++]=indices[i+2];}
 const colors=new Float32Array(nv*3);for(let i=0;i<colors.length;i+=3){colors[i]=boneColor[0];colors[i+1]=boneColor[1];colors[i+2]=boneColor[2];}
 const jointBounds=restJointBounds(rest,joints,44,indices);
 const stainColors=makeBoneStain(rest,finishedNormals||normals,joints,indices,dentalEvidence);
 progress({phase:'prepared',fraction:1,loaded,total});
 return {key,buffer,finishedNormals,dentalEvidence,skullIndices,colors,stainColors,jointBounds,crownBinding,boundaryPairs};
}
