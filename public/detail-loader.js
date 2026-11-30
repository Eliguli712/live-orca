export async function readDetailChunk(chunk,pack,base){
 const end=chunk.offset+chunk.compressedBytes-1;
 const response=await fetch(new URL(pack.url||pack.file,base),{
  headers:{Range:`bytes=${chunk.offset}-${end}`},
  signal:AbortSignal.timeout(12000)
 });
 if(!response.ok)throw Error('Preprocessed surface block unavailable');
 let compressed=response.body;
 if(response.status===200){
  const whole=await response.arrayBuffer();
  if(whole.byteLength!==pack.bytes)throw Error('Incomplete surface pack');
  compressed=new Blob([new Uint8Array(whole,chunk.offset,chunk.compressedBytes)]).stream();
 }else{
  const length=response.headers.get('Content-Length');
  if(response.status!==206||(length!==null&&Number(length)!==chunk.compressedBytes))throw Error('Incomplete surface range');
 }
 const raw=await new Response(compressed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(raw.byteLength!==chunk.bytes)throw Error('Preprocessed surface block length differs');
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==chunk.sha256)throw Error('Preprocessed surface block checksum differs');
 const view=new DataView(raw);if(new TextDecoder().decode(new Uint8Array(raw,0,8))!=='ORCAPN01'||view.getUint32(8,true)!==chunk.sourceFaces)throw Error('Invalid preprocessed surface layout');
 const faces=new Uint32Array(chunk.sourceFaces),weights=new Float32Array(chunk.sourceFaces*6);
 for(let i=0;i<faces.length;i++){faces[i]=view.getUint32(16+i*28,true);if(faces[i]>=2486130)throw Error('Invalid native face binding');for(let k=0;k<6;k++){const value=view.getFloat32(20+i*28+k*4,true);if(!Number.isFinite(value))throw Error('Invalid PN coefficient');weights[i*6+k]=value;}}
 return {faces,weights};
}
