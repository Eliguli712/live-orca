import {readDetailChunk} from '../detail-loader.js';
self.onmessage=async({data:{id,chunk,pack,base}})=>{
 try{const result=await readDetailChunk(chunk,pack,base);self.postMessage({id,result},[result.faces.buffer,result.weights.buffer]);}
 catch(error){self.postMessage({id,error:error.message});}
};
