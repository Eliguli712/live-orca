import * as THREE from 'three';
import {WHITE_BONE} from './bone-stain.js';
import {DETAIL_LEVELS,EXTRA_PATCHES,NATIVE_FACES,DETAIL_GLSL,DETAIL_CAP,detailDisplacementLimit} from './detail-surface.js';
const $=id=>document.getElementById(id);

// The source mesh always covers the exhibit. Only explicitly refined faces are
// suppressed in a separate GPU index copy; source indices remain byte-for-byte intact.
export class DetailSurface{
 constructor(studio){
  this.studio=studio;this.level='native';this.blocks=new Map();this.pending=new Map();this.loadingBlocks=new Map();this.retryBlocks=new Map();this.meshes=[];this.nextId=0;this.generation=0;this.budget=Number($('detail-budget')?.value||4000000);this.dirty=true;this.lastUpdate=-Infinity;this.base='';this.levelChanged=false;this.appliedPlan='';
  this.finish={uNativeWhite:{value:new THREE.Color(WHITE_BONE)},uDetailStain:{value:1}};
  $('surface-refinement')?.addEventListener('change',()=>{this.levelChanged=true;this.setLevel($('surface-refinement').value).catch(error=>this.fail(error));});
  $('detail-budget')?.addEventListener('change',()=>{this.budget=Number($('detail-budget').value);this.dirty=true;});this.translate();
  if(!studio.renderer.compatibility)this.prepare().catch(()=>{});
 }
 setStainMix(value){this.finish.uDetailStain.value=THREE.MathUtils.clamp(value,0,1);}
 translate(){
  const zh=this.studio.language==='zh';if($('surface-refinement-label'))$('surface-refinement-label').textContent=zh?'额外表面清晰度':'Additional surface detail';
  for(const option of $('surface-refinement')?.options||[]){const level=DETAIL_LEVELS.find(l=>l.id===option.value);option.textContent=level.id==='native'?(zh?'Original detail · 原始精度':'Original detail · native scan'):level.id==='2b'?(zh?'2B · 自适应插值':'2B · adaptive interpolation'):(`${new Intl.NumberFormat(zh?'zh':'en',{notation:'compact',maximumFractionDigits:2}).format(level.triangles)} · ${zh?'预处理表面':'preprocessed surface'}`);option.disabled=this.studio.renderer.compatibility&&level.id!=='native';}
  if($('detail-budget-label'))$('detail-budget-label').textContent=zh?'近景绘制预算':'Close-view rendering budget';
  const labels=zh?['流畅','均衡','精细']:['Responsive','Balanced','Detailed'];for(let i=0;i<($('detail-budget')?.options.length||0);i++)$('detail-budget').options[i].textContent=labels[i];this.readout();
 }
 selectDefault(){
  if(!this.levelChanged&&this.level==='native'&&!this.studio.renderer.compatibility)
   this.setLevel('2b').catch(error=>this.fail(error));
 }
 ready(){if($('surface-refinement'))$('surface-refinement').disabled=false;this.translate();}
 readout(message){
  const s=this.studio,zh=s.language==='zh',format=n=>new Intl.NumberFormat(zh?'zh':'en').format(n),total=DETAIL_LEVELS.find(x=>x.id===this.level)?.triangles||NATIVE_FACES;
  const submitted=(s.data?.geometry.index?.count||0)/3+this.meshes.reduce((n,m)=>n+m.geometry.index.count/3*m.geometry.instanceCount,0);
  s.viewport.dataset.preprocessedTriangles=String(total);s.viewport.dataset.submittedTriangles=String(submitted);s.viewport.dataset.refinedSourceFaces=String(this.suppressed?.length||0);s.viewport.dataset.maxDetailFrequency=String(this.maxFrequency||1);s.viewport.dataset.detailLevel=this.level;s.viewport.dataset.detailBlocksResident=String(this.blocks.size);
  if($('detail-readout'))$('detail-readout').textContent=message||(s.renderer.compatibility?(zh?'此环境显示兼容预览；Original detail 与额外细分需要 WebGL2。':'Compatibility preview here; Original detail and additional refinement require WebGL2.'):(this.level==='native'?(zh?'原始精度 · 全部原始三角面。':'Original detail · every native triangle.'):(zh?`预处理展开总面数 ${format(total)} · 当前提交 ${format(submitted)} · 按视图选择 LOD，保留运动与染色。`:`Preprocessed expanded surface: ${format(total)} triangles · submitted now: ${format(submitted)} · view-selected LOD, with motion and coloration.`)));
  if($('detail-budget'))$('detail-budget').disabled=this.level==='native'||s.renderer.compatibility;
  if($('export-pose'))$('export-pose').textContent=s.t?.('exportPose')||'Export current pose · native STL';s.onStatus?.();
 }
 prepare(){if(!this.preparing)this.preparing=this.prepareData().finally(()=>{this.preparing=null;});return this.preparing;}
 async prepareData(){
  if(this.manifest)return;const base=new URL('./assets/detail-2b/',import.meta.url);
  const templateUrl=new URL('templates.json',base);
  const template=fetch(templateUrl).catch(()=>null);
  const response=await fetch(new URL('manifest.json',base));if(!response.ok)throw Error('Preprocessed surface metadata unavailable');
  const manifest=await response.json();if(manifest.schema!=='orca-factored-indexed-surface-1'||manifest.sourceGeometrySha256!==this.studio.manifest.assets.originalRig.sha256||manifest.preprocessedTriangles!==2000000000)throw Error('Preprocessed surface belongs to another source');
  const verifiedTemplateUrl=new URL(manifest.templates.url,base);
  const tr=verifiedTemplateUrl.href===templateUrl.href?await template:await fetch(verifiedTemplateUrl);
  if(!tr?.ok)throw Error('Precomputed triangle templates unavailable');const bytes=await tr.arrayBuffer();const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');if(bytes.byteLength!==manifest.templates.bytes||hash!==manifest.templates.sha256)throw Error('Precomputed triangle template checksum differs');
  const templates=JSON.parse(new TextDecoder().decode(bytes));this.templates=new Map(templates.templates.map(t=>[t.frequency+':'+t.extra,{...t,barycentric:new Float32Array(t.barycentric),indices:new Uint16Array(t.indices)}]));this.manifest=manifest;this.base=base.href;
  try{this.worker=new Worker(new URL('./assets/detail-worker.js',import.meta.url),{type:'module'});this.worker.onmessage=({data})=>{const p=this.pending.get(data.id);if(!p)return;this.pending.delete(data.id);data.error?p.reject(Error(data.error)):p.resolve(data.result);};this.worker.onerror=()=>{for(const p of this.pending.values())p.reject(Error('Surface block worker interrupted'));this.pending.clear();this.worker.terminate();this.worker=null;};}catch{}
 }
 async block(chunk){
  if(this.blocks.has(chunk.id)){const found=this.blocks.get(chunk.id);found.used=performance.now();return found;}
  if(!this.loadingBlocks.has(chunk.id)){
   const request=this.loadBlock(chunk).finally(()=>this.loadingBlocks.delete(chunk.id));
   this.loadingBlocks.set(chunk.id,request);
  }
  return this.loadingBlocks.get(chunk.id);
 }
 async loadBlock(chunk){
  let result;if(this.worker){const id=++this.nextId;result=await new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});this.worker.postMessage({id,chunk,pack:this.manifest.packs[chunk.pack],base:this.base});});}
  else{const {readDetailChunk}=await import('./detail-loader.js');result=await readDetailChunk(chunk,this.manifest.packs[chunk.pack],this.base);}
  const entry={...result,meta:chunk,used:performance.now()};this.blocks.set(chunk.id,entry);return entry;
 }
 async setLevel(level){
  this.generation++;
  if(!DETAIL_LEVELS.some(l=>l.id===level))throw Error('Unknown surface detail level');
  if(level==='native'){this.disable();if(!this.studio.renderer.compatibility&&this.studio.data?.key!=='originalRig')await this.studio.loadSurface('original');return;}
  if(this.studio.renderer.compatibility){$('surface-refinement').value='native';this.readout();return;}
  this.level=level;$('surface-refinement').value=level;this.readout(this.studio.language==='zh'?'正在校验预处理表面…':'Checking the preprocessed surface…');
  if(this.studio.data?.key!=='originalRig')await this.studio.loadSurface('original',{background:true});
  await this.prepare();this.dirty=true;this.lastKey='';this.readout();
 }
 restoreBase(){
  if(this.suppressionData&&this.suppressionBase){
   const index=this.suppressionData.geometry.index;
   if(index?.array===this.suppressionCopy){
    index.array=this.suppressionBase;
    this.queueIndexChanges(index,Array.from(this.suppressedOffsets,offset=>offset*3));
   }
  }
  this.suppressionData=null;this.suppressionBase=null;this.suppressionCopy=null;this.suppressed=[];this.suppressedOffsets=new Set();
 }
 removeMesh(mesh){mesh.geometry.dispose();mesh.material.dispose();mesh.userData.texture.dispose();this.studio.bodyFrame.remove(mesh);}
 clearMeshes(){for(const mesh of this.meshes)this.removeMesh(mesh);this.meshes=[];this.boundCache=null;this.appliedPlan='';this.maxFrequency=1;}
 disable(){this.generation++;this.level='native';if($('surface-refinement'))$('surface-refinement').value='native';this.restoreBase();this.clearMeshes();this.reusableIndex=null;if(this.studio.data)this.studio.updateDisplayPlacement?.();this.readout();}
 changingSurface(mode){this.restoreBase();this.clearMeshes();this.generation++;this.lastKey='';this.dirty=true;if(mode!=='original')this.disable();}
 beforeVisibility(){this.restoreBase();this.clearMeshes();this.dirty=true;this.generation++;}
 fail(error){this.disable();this.studio.onToast(error.message);this.readout(error.message);}
 matrices(){
  const s=this.studio;
  s.camera.updateMatrixWorld();
  s.bodyFrame.updateWorldMatrix(true,false);
  const p=s.experience.profile,view=new THREE.Matrix4().multiplyMatrices(s.camera.projectionMatrix,s.camera.matrixWorldInverse),body=s.bodyFrame.matrixWorld,matrices=[];
  for(let id=0;id<44;id++){const t=s.solver.transforms[id],scale=id<2?p.head:p.trunk,anchor=p.anchor,m=new THREE.Matrix4().set(scale[0],0,0,anchor[0]*(1-scale[0]),0,scale[1],0,anchor[1]*(1-scale[1]),0,0,scale[2],anchor[2]*(1-scale[2]),0,0,0,1),rig=new THREE.Matrix4().set(t.c,-t.s,0,t.translation[0],t.s,t.c,0,t.translation[1],0,0,1,t.translation[2],0,0,0,1);m.premultiply(rig);if(s.upright)m.premultiply(new THREE.Matrix4().makeRotationZ(-Math.PI/2));m.premultiply(body).premultiply(view);matrices.push(m);}
  return matrices;
 }
 permitted(id){const s=this.studio;return (!s.skullOnly||id<2)&&(!s.maskIsolate||s.maskSelected<0||id===s.maskSelected)&&(s.anatomySelected<0||s.manifest.nodes[id].regionId===s.anatomySelected);}
 windowSize(){
  const s=this.studio,connection=navigator.connection;
  if(connection?.saveData||/2g$/.test(connection?.effectiveType||'')||navigator.deviceMemory<=4||s.frameMs>34)return 2;
  return s.viewport.clientWidth<700||s.frameMs>24?3:4;
 }
 async refresh(){
  if(this.refreshing||this.level==='native'||!this.manifest||this.studio.data?.key!=='originalRig')return;
  this.refreshing=true;const generation=this.generation,level=this.level,selectionKey=this.lastKey,s=this.studio;
  try{
   const matrices=this.matrices(),vp=new THREE.Vector3(),ratio=Math.min(2,s.renderer.getPixelRatio());
   const width=s.viewport.clientWidth*ratio,height=s.viewport.clientHeight*ratio;
   const visible=[];
   for(const chunk of this.manifest.chunks){if(chunk.joint<2?!(this.permitted(0)||this.permitted(1)):!this.permitted(chunk.joint))continue;const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const binding of (chunk.joint<2?[0,1]:[chunk.joint]))for(let k=0;k<8;k++){vp.set(chunk.bounds[k&1?1:0][0],chunk.bounds[k&2?1:0][1],chunk.bounds[k&4?1:0][2]).applyMatrix4(matrices[binding]);for(let axis=0;axis<3;axis++){lo[axis]=Math.min(lo[axis],vp.getComponent(axis));hi[axis]=Math.max(hi[axis],vp.getComponent(axis));}}
    if(lo[0]>1||hi[0]<-1||lo[1]>1||hi[1]<-1||lo[2]>1||hi[2]<-1)continue;
    const area=(Math.min(1,hi[0])-Math.max(-1,lo[0]))*(Math.min(1,hi[1])-Math.max(-1,lo[1]))*width*height*.25,center=((lo[0]+hi[0])*.5)**2+((lo[1]+hi[1])*.5)**2;
    if(area/chunk.sourceFaces>.6)visible.push({chunk,score:area/chunk.sourceFaces/(1+center*3)});
   }
   visible.sort((a,b)=>b.score-a.score);
   const count=this.windowSize(),wanted=visible.slice(0,count).map(entry=>entry.chunk);
   const valid=()=>generation===this.generation&&level===this.level;
   const loaded=[],waiting=[];
   const now=performance.now();
   for(const chunk of wanted){
    const cached=this.blocks.get(chunk.id);
    if(cached){cached.used=now;loaded.push(cached);}
    else if((this.retryBlocks.get(chunk.id)||0)<=now){
     waiting.push(this.block(chunk).then(block=>{this.retryBlocks.delete(chunk.id);loaded.push(block);return block;},error=>{this.retryBlocks.set(chunk.id,performance.now()+10000);throw error;}));
    }
   }
   const settled=Promise.allSettled(waiting);
   if(loaded.length||!waiting.length)this.selectLoaded(loaded,matrices,width,height,level);
   else if(!this.meshes.length&&waiting.length>1){
    const first=await Promise.any(waiting).catch(()=>null);
    if(first&&valid())this.selectLoaded([first],this.matrices(),width,height,level);
   }
   await settled;
   if(!valid())return;
   if(waiting.length)this.selectLoaded(loaded,this.matrices(),width,height,level);
   this.dirty=selectionKey!==this.lastKey;
   this.retryAt=loaded.length<wanted.length?Math.min(...wanted.filter(chunk=>!this.blocks.has(chunk.id)).map(chunk=>this.retryBlocks.get(chunk.id)||Infinity)):Infinity;
   const used=new Set(wanted.map(chunk=>chunk.id)),maxBlocks=count*4;
   if(this.blocks.size>maxBlocks)for(const [id] of [...this.blocks].sort((a,b)=>a[1].used-b[1].used)){if(this.blocks.size<=maxBlocks)break;if(!used.has(id))this.blocks.delete(id);}
  }catch(error){if(generation===this.generation)this.fail(error);}finally{this.refreshing=false;}
 }
 selectLoaded(loaded,matrices,width,height,level){
   const s=this.studio,rest=s.data.baseGeometry.rest,indices=s.data.indices,candidates=[],maximum=DETAIL_LEVELS.find(x=>x.id===level).frequency,pts=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
   for(const block of loaded)for(let i=0;i<block.faces.length;i++){const face=block.faces[i],offset=face*3,first=indices[offset],joint=s.data.joints[first];
    // The current GPU template binds a patch to one joint. Retain source
    // triangles where vertices follow different joints to keep posed seams intact.
    if(joint!==s.data.joints[indices[offset+1]]||joint!==s.data.joints[indices[offset+2]]||!this.permitted(joint))continue;if(s.skullOnly&&(s.data.semantic[first]<1||s.data.semantic[first]>4))continue;if(s.anatomySelected>=0&&s.data.regions[first]!==s.anatomySelected)continue;for(let j=0;j<3;j++)pts[j].fromArray(rest,indices[face*3+j]*3).applyMatrix4(matrices[joint]);if(pts.every(v=>v.z<-1)||pts.every(v=>v.z>1))continue;const [a,b,c]=pts;if(Math.max(a.x,b.x,c.x)<-1||Math.min(a.x,b.x,c.x)>1||Math.max(a.y,b.y,c.y)<-1||Math.min(a.y,b.y,c.y)>1)continue;
    const area=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))*width*height/8;if(area<1.2)continue;
    let weight=0;
    for(let coefficient=i*6;coefficient<i*6+6;coefficient++)weight=Math.max(weight,Math.abs(block.weights[coefficient]));
    const bend=Math.min(1,weight/DETAIL_CAP);
    const demand=area*(1+bend);
    const frequency=Math.min(maximum,Math.max(2,2**Math.ceil(Math.log2(Math.sqrt(demand/1.5)))));
    const extra=frequency===28?(face<EXTRA_PATCHES?11:10):0,cost=frequency*frequency+extra*2;
    const center=((a.x+b.x+c.x)/3)**2+((a.y+b.y+c.y)/3)**2;
    candidates.push({face,block,at:i,frequency,extra,cost,score:demand/(1+center*3)});
   }
   candidates.sort((a,b)=>b.score-a.score);let budget=this.effectiveBudget();const selected=[],limit=Math.min(8192,(s.renderer.capabilities?.maxTextureSize||2048)*4);for(const item of candidates)if(item.cost<=budget&&selected.length<limit){selected.push(item);budget-=item.cost;}
   selected.sort((a,b)=>a.face-b.face);
   const plan=selected.map(patch=>patch.face+':'+patch.frequency).join(',');
   if(plan!==this.appliedPlan){this.apply(selected);this.appliedPlan=plan;}
 }
 apply(selected){
  const s=this.studio,d=s.data,hadMeshes=this.meshes.length>0;
  if(!selected.length){this.restoreBase();this.clearMeshes();if(hadMeshes)s.updateDisplayPlacement?.();this.readout();return;}
  this.suppress(selected,d);
  this.maxFrequency=selected.reduce((maximum,patch)=>Math.max(maximum,patch.frequency),1);
  this.suppressed=selected.map(x=>x.face);
  const groups=new Map();for(const patch of selected){const key=patch.frequency+':'+patch.extra;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(patch);}
  const previous=new Map(this.meshes.map(mesh=>[mesh.userData.key,mesh]));this.meshes=[];
  for(const [key,patches] of groups){
   let mesh=previous.get(key);previous.delete(key);
   if(mesh&&mesh.userData.texture.image.height*4<patches.length){this.removeMesh(mesh);mesh=null;}
   if(!mesh)mesh=this.makeMesh(key,patches.length);
   mesh.userData.patches=patches;mesh.geometry.instanceCount=patches.length;this.meshes.push(mesh);this.fill(mesh);
  }
  for(const mesh of previous.values())this.removeMesh(mesh);
  this.colorVersion=d.geometry.attributes.color.version;this.normalVersion=d.geometry.attributes.normal.version;this.syncScale();if(!hadMeshes)s.updateDisplayPlacement?.();this.readout();
 }
 suppress(selected,d){
  const index=d.geometry.index;
  if(this.suppressionData!==d||index.array!==this.suppressionCopy){
   this.restoreBase();this.suppressionData=d;this.suppressionBase=index.array;
   if(this.reusableIndex?.base!==index.array)this.reusableIndex={base:index.array,copy:new Uint32Array(index.array.length)};
   this.suppressionCopy=this.reusableIndex.copy;this.suppressionCopy.set(index.array);index.array=this.suppressionCopy;
  }
  const base=this.suppressionBase,copy=this.suppressionCopy,old=this.suppressedOffsets;
  const visible=d.visibleFaceIds,next=new Set(),changed=[];
  for(const {face} of selected){
   let offset=face;
   if(visible){
    let lo=0,hi=visible.length;
    while(lo<hi){const middle=(lo+hi)>>>1;if(visible[middle]<face)lo=middle+1;else hi=middle;}
    if(visible[lo]!==face)continue;
    offset=lo;
   }
   next.add(offset);
   if(old.has(offset))continue;
   const start=offset*3;
   copy[start+1]=copy[start+2]=base[start];changed.push(start);
  }
  for(const offset of old)if(!next.has(offset)){const start=offset*3;copy[start+1]=base[start+1];copy[start+2]=base[start+2];changed.push(start);}
  this.suppressedOffsets=next;
  this.queueIndexChanges(index,changed);
 }
 queueIndexChanges(index,changed){
  if(!changed.length)return;
  changed.sort((a,b)=>a-b);
  const ranges=[];
  for(const start of changed){
   const last=ranges.at(-1);
   if(last&&start-last.end<1024)last.end=start+3;
   else ranges.push({start,end:start+3});
  }
  if(index.updateRanges.length+ranges.length>160){index.clearUpdateRanges();index.addUpdateRange(0,index.array.length);}
  else for(const {start,end} of ranges)index.addUpdateRange(start,end-start);
  index.needsUpdate=true;
 }
 makeMesh(key,count){
   const s=this.studio,template=this.templates.get(key),geometry=new THREE.InstancedBufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(template.barycentric,3));geometry.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(template.barycentric.length).fill(1),3));geometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(template.barycentric.length).fill(1),3));geometry.setIndex(new THREE.BufferAttribute(template.indices,1));
   const height=THREE.MathUtils.ceilPowerOfTwo(Math.max(1,Math.ceil(count/4))),data=new Float32Array(64*height*4),texture=new THREE.DataTexture(data,64,height,THREE.RGBAFormat,THREE.FloatType);texture.minFilter=texture.magFilter=THREE.NearestFilter;texture.generateMipmaps=false;
   const material=s.getMesh().material.clone();material.userData={};material.polygonOffset=true;material.polygonOffsetFactor=0;material.polygonOffsetUnits=0;
   const scale={uDetailAnchor:{value:new THREE.Vector3()},uDetailHead:{value:new THREE.Vector3(1,1,1)},uDetailTrunk:{value:new THREE.Vector3(1,1,1)}};
   material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,s.gpuRig.uniforms,scale,this.finish,{uPatchData:{value:texture}});shader.vertexShader=DETAIL_GLSL+'\nuniform vec3 uNativeWhite;\nuniform float uDetailStain;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvec3 orcaP,orcaN,orcaC;orcaDetail(position,orcaP,orcaN,orcaC);').replace('#include <color_vertex>','vColor=mix(uNativeWhite,orcaC,uDetailStain);').replace('#include <beginnormal_vertex>','vec3 objectNormal=orcaN;').replace('#include <begin_vertex>','vec3 transformed=orcaP;');};
   material.customProgramCacheKey=()=> 'orca-factored-pn-v3';
   const mesh=new THREE.Mesh(geometry,material);mesh.frustumCulled=false;mesh.userData={key,texture,patches:[],scale};s.bodyFrame.add(mesh);return mesh;
 }
 fill(mesh){
  const d=this.studio.data,rest=d.baseGeometry.rest,normals=d.baseGeometry.normals,colors=d.geometry.attributes.color.array,shading=($('surface-finish')?.value==='refined'?d.baseGeometry.finishedNormals:null)||normals,atlas=mesh.userData.texture.image.data;
  mesh.userData.patches.forEach((patch,i)=>{const at=i*64,idx=[d.indices[patch.face*3],d.indices[patch.face*3+1],d.indices[patch.face*3+2]],weights=patch.block.weights.subarray(patch.at*6,patch.at*6+6);
   for(let j=0;j<3;j++){const v=idx[j]*3;atlas.set(rest.subarray(v,v+3),at+j*4);const length=Math.hypot(normals[v],normals[v+1],normals[v+2])||1;for(let k=0;k<3;k++)atlas[at+12+j*4+k]=normals[v+k]/length;atlas.set(colors.subarray(v,v+3),at+24+j*4);atlas.set(shading.subarray(v,v+3),at+36+j*4);}
   atlas[at+48]=detailDisplacementLimit(rest,idx);
   atlas[at+3]=d.joints[idx[0]];atlas[at+7]=weights[0];atlas[at+11]=weights[1];atlas[at+15]=weights[2];atlas[at+19]=weights[3];atlas[at+23]=weights[4];atlas[at+27]=weights[5];
  });mesh.userData.texture.needsUpdate=true;
 }
 syncScale(){const p=this.studio.experience.profile;for(const mesh of this.meshes){mesh.userData.scale.uDetailAnchor.value.fromArray(p.anchor);mesh.userData.scale.uDetailHead.value.fromArray(p.head);mesh.userData.scale.uDetailTrunk.value.fromArray(p.trunk);}}
 bounds(){
  if(!this.meshes.length)return null;const s=this.studio,p=s.experience.profile;if(this.boundCache?.data===s.data&&this.boundCache.mode===s.experience.mode)return this.boundCache.bounds;
  const bounds=s.data.jointBounds.map((b,id)=>{const scale=id<2?p.head:p.trunk;return {min:b.min.map((v,k)=>v-DETAIL_CAP*scale[k]),max:b.max.map((v,k)=>v+DETAIL_CAP*scale[k])};});this.boundCache={data:s.data,mode:s.experience.mode,bounds};return bounds;
 }
 effectiveBudget(){
  const studio=this.studio,frameMs=studio.frameMs;
  const current=this.budgetScale??1;
  this.budgetScale=frameMs>35?.25:frameMs>25?.55:
   frameMs<21?1:Math.min(current,.55);
  return Math.round(this.budget*this.budgetScale*(studio.playing?.65:1));
 }
 tick(){
  if(this.level==='native'||!this.manifest||this.studio.data?.key!=='originalRig')return;
  const s=this.studio;this.syncScale();for(const mesh of this.meshes){const base=s.getMesh().material;mesh.material.wireframe=base.wireframe;if(mesh.material.flatShading!==base.flatShading){mesh.material.flatShading=base.flatShading;mesh.material.needsUpdate=true;}}if((this.colorVersion!==s.data.geometry.attributes.color.version||this.normalVersion!==s.data.geometry.attributes.normal.version)){for(const m of this.meshes)this.fill(m);this.colorVersion=s.data.geometry.attributes.color.version;this.normalVersion=s.data.geometry.attributes.normal.version;}
  const view=s.camera.matrixWorld.elements.map(value=>Math.round(50*value));
  const key=[...view,Math.round(50*s.camera.zoom),s.viewport.clientWidth,s.viewport.clientHeight,
    s.renderer.getPixelRatio(),this.effectiveBudget(),s.experience.mode,s.skullOnly,s.maskIsolate,
    s.maskSelected,s.anatomySelected,s.upright,s.playing?Math.floor(2*s.time):s.poseRevision].join('|');
  if(key!==this.lastKey){this.lastKey=key;this.dirty=true;}
  const now=performance.now(),interval=s.frameMs>34?660:s.frameMs>24?420:230;
  if(now>=this.retryAt){this.retryAt=Infinity;this.dirty=true;}
  if(this.dirty&&!this.refreshing&&now-this.lastUpdate>interval){this.lastUpdate=now;this.refresh();}
 }
}
