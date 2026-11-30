export class SurfaceLoader{
 constructor(){this.pending=new Map();this.next=0;this.worker=null;
  try{const source=new URL('./assets/surface-worker.js',import.meta.url);this.bootstrapURL=source.origin===location.origin?null:URL.createObjectURL(new Blob(['import '+JSON.stringify(source.href)+';'],{type:'text/javascript'}));this.worker=new Worker(this.bootstrapURL||source,{type:'module'});
   this.worker.onmessage=({data})=>{if(this.bootstrapURL){URL.revokeObjectURL(this.bootstrapURL);this.bootstrapURL=null;}const p=this.pending.get(data.id);if(!p)return;if(data.progress){p.progress(data.progress);return;}this.pending.delete(data.id);data.error?p.reject(new Error(data.error)):p.resolve(data.prepared);};
   this.worker.onerror=()=>{for(const p of this.pending.values())p.reject(new Error('Surface preparation worker interrupted'));this.pending.clear();this.worker.terminate();this.worker=null;};
  }catch{}
 }
 async load(key,manifest,dentalMeta,finishMeta,boneColor,progress=()=>{}){
  const request={key,asset:manifest.assets[key],dental:dentalMeta?.assets[key],finish:finishMeta?.assets[key],binding:manifest.crownAssemblies?.assets[key],boneColor,base:new URL('.',import.meta.url).href};
  if(!this.worker){const {prepareSurface}=await import('./assets/surface-codec.js');return prepareSurface(request,progress);}
  const id=++this.next;return new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject,progress});this.worker.postMessage({id,request});});
 }
}
