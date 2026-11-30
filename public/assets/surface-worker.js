import {prepareSurface} from './surface-codec.js';
self.onmessage=async({data:{id,request}})=>{
 try{
  const prepared=await prepareSurface(request,progress=>self.postMessage({id,progress}));
  const transfer=[prepared.buffer,prepared.colors.buffer,prepared.stainColors.buffer,prepared.skullIndices.buffer];
  if(prepared.finishedNormals)transfer.push(prepared.finishedNormals.buffer);
  if(prepared.dentalEvidence)transfer.push(prepared.dentalEvidence.buffer);
  if(prepared.boundaryPairs)transfer.push(prepared.boundaryPairs.buffer);
  self.postMessage({id,prepared},transfer);
 }catch(error){self.postMessage({id,error:error.message});}
};
