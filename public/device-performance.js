export function percentile(values,p){if(!values.length)return null;const a=values.slice().sort((x,y)=>x-y),u=(a.length-1)*p,i=Math.floor(u);return a[i]+(a[Math.min(i+1,a.length-1)]-a[i])*(u-i);}
export function sampleSummary(values){return values.length?{samples:values.length,median:percentile(values,.5),p95:percentile(values,.95),maximum:Math.max(...values)}:null;}
export function surfaceMemory(data){
 if(!data)return null;const buffers=new Set(),arrays=[data.rest,data.normals,data.sourceNormals,data.finishedNormals,data.indices,data.semantic,data.joints,data.regions,data.skullIndices,data.dentalEvidence,data.stainColors,data.boundaryPairs,data.visibleFaceIds,data.baseGeometry?.rest,data.baseGeometry?.normals,data.baseGeometry?.finishedNormals,...Object.values(data.geometry.attributes).map(a=>a.array)];
 for(const a of arrays)if(a?.buffer)buffers.add(a.buffer);
 const attributes=new Set(Object.values(data.geometry.attributes)),gpu=[...attributes].reduce((s,a)=>s+a.array.byteLength,0)+(data.geometry.index?.array.byteLength||0);
 return {retainedTypedArrayBytes:[...buffers].reduce((s,b)=>s+b.byteLength,0),estimatedGeometryBufferBytes:gpu,excludes:'Driver overhead, other scene meshes, textures, framebuffer and browser allocations'};
}
export function deviceCapabilities(renderer,viewport){
 const canvas=renderer.domElement,gl=renderer.compatibility?null:renderer.getContext(),debug=gl?.getExtension('WEBGL_debug_renderer_info');
 return {browser:navigator.userAgent,webgl2:!!gl,renderer:gl?String(gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER)):'Canvas2D compatibility preview',vendor:gl?String(gl.getParameter(debug?debug.UNMASKED_VENDOR_WEBGL:gl.VENDOR)):null,
  cssViewport:[viewport.clientWidth,viewport.clientHeight],drawingBuffer:[canvas.width,canvas.height],devicePixelRatio:devicePixelRatio||1,actualPixelRatio:viewport.clientWidth?canvas.width/viewport.clientWidth:null,
  worker:viewport.dataset.surfacePreparation||null,deviceMemoryGiB:navigator.deviceMemory??null,hardwareConcurrency:navigator.hardwareConcurrency??null,
  limits:gl?{maxTextureSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),max3DTextureSize:gl.getParameter(gl.MAX_3D_TEXTURE_SIZE),maxVertexAttributes:gl.getParameter(gl.MAX_VERTEX_ATTRIBS),maxVertexUniformVectors:gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),maxElementIndex:gl.getParameter(gl.MAX_ELEMENT_INDEX)}:null,
  gpuTimerAvailable:!!gl?.getExtension('EXT_disjoint_timer_query_webgl2'),reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches};
}

export class DevicePerformance{
 constructor({getRenderer,getStudio,onStatus,onReport}){Object.assign(this,{getRenderer,getStudio,onStatus,onReport});this.active=null;}
 async start(target='surface'){
  if(this.active)return;const renderer=this.getRenderer(),studio=this.getStudio();if(!renderer||!studio?.data)throw new Error('The specimen is not ready');
  const report={schema:'orca-device-performance-1',measuredAt:new Date().toISOString(),target,capabilities:deviceCapabilities(renderer,studio.viewport),sourceSTLSHA256:studio.sourceMeta.sha256,results:null,
   scope:'This browser, current physical drawing-buffer size and current camera. Screen-size presets do not emulate another device GPU. No remote telemetry is sent.'};
  if(renderer.compatibility){report.status='webgl2_unavailable';report.fullPrecisionGpuTest='not_run';report.reason='This browser exposes no WebGL2 context. Canvas preview performance is not native GPU performance.';this.onReport(report);return report;}
  studio.detailSurface?.disable();
  this.onStatus('Preparing full detail…');
  const restore={skullOnly:studio.skullOnly,anatomySelected:studio.anatomySelected,maskIsolate:studio.maskIsolate,discsVisible:studio.discsVisible,nodesVisible:studio.nodesVisible,adaptivePixels:studio.adaptivePixels};
  try{
   if(target==='volume'){studio.volumeLevel='full';await studio.loadSurface('volume',{background:true});if(!studio.volume.visible||studio.volume.level?.gridCells!==99982422)throw new Error('The full voxel field is not active');}
   else if(target==='ultra'){await studio.loadSurface('ultra',{background:true});if(studio.data.key!=='ultra200M')throw new Error('The complete 200M-field surface is not active');}
   else{await studio.loadSurface('original',{background:true});if(studio.data.nf!==2486130)throw new Error('The complete native scan is not active');}
   Object.assign(studio,{skullOnly:false,anatomySelected:-1,maskIsolate:false,discsVisible:false,nodesVisible:false,adaptivePixels:false});studio.updateVisibility();
   if(renderer.compileAsync)await renderer.compileAsync(studio.scene,studio.camera);
   const gl=renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
   report.capabilities=deviceCapabilities(renderer,studio.viewport);report.geometry=target==='volume'?{activeGridCells:studio.volume.level.gridCells,level:studio.volume.level.id,bricks:studio.volume.level.bricks.length}: {sourceFaces:studio.data.nf,displayedFaces:studio.data.geometry.index.count/3,vertices:studio.data.nv,decimated:false};
   if(target==='ultra')report.geometry={meshFaces:studio.data.nf,vertices:studio.data.nv,minimumRenderTriangles:studio.data.nf,sourceGridCells:studio.manifest.ultraVoxel.gridCells,interpolated:true,nativeSourceFaces:2486130};report.memory=surfaceMemory(studio.data);if(target==='volume')report.memory.decodedSparseVoxelBytes=studio.volume.level.bytes+(studio.volume.level.dentalConfidence?.bytes||0);
   report.scene={motion:studio.solver.settings.mode,playing:studio.playing,cameraPosition:studio.camera.position.toArray(),cameraZoom:studio.camera.zoom,minimumClearanceMetres:studio.clearance};
   return await new Promise(resolve=>{const active={report,restore,resolve,gl,ext,data:studio.data,scaleProfile:studio.experience?.mode,pending:[],gpu:[],frame:[],submit:[],draws:[],warmup:18,targetFrames:90,last:0,start:performance.now(),timerInvalid:false,current:null,viewport:[renderer.domElement.width,renderer.domElement.height]};this.active=active;active.timeout=setTimeout(()=>this.finish('insufficient_samples'),20000);this.onStatus('Measuring full detail · 0 / 90 frames');});
  }catch(error){Object.assign(studio,restore);studio.updateVisibility();report.status='preparation_failed';report.fullPrecisionGpuTest='not_run';report.reason=error.message;this.onReport(report);return report;}
 }
 before(timestamp){
  const a=this.active;if(!a)return null;
  if(document.hidden){this.finish('interrupted_hidden');return null;}
  const canvas=this.getRenderer().domElement;if(canvas.width!==a.viewport[0]||canvas.height!==a.viewport[1]){this.finish('interrupted_resize');return null;}
  if(a.gl.isContextLost()){this.finish('interrupted_context_loss');return null;}
  const studio=this.getStudio();if(studio.data!==a.data||studio.experience?.mode!==a.scaleProfile||studio.skullOnly||studio.anatomySelected>=0||studio.maskIsolate||(a.report.target==='volume'&&(!studio.volume.visible||studio.volume.level?.gridCells!==99982422))||(a.report.target==='surface'&&studio.volume.visible)){this.finish('interrupted_target_change');return null;}
  this.poll(a);
  if(a.frame.length>=a.targetFrames){if(!a.pending.length)this.finish('complete');return null;}
  const elapsed=a.last?timestamp-a.last:null;a.last=timestamp;
  if(a.warmup>0){a.warmup--;return null;}
  if(elapsed===null||elapsed<=0)return null;
  a.frame.push(elapsed);a.submissionStart=performance.now();
  if(a.ext&&!a.timerInvalid&&a.pending.length<8){const query=a.gl.createQuery();a.gl.beginQuery(a.ext.TIME_ELAPSED_EXT,query);a.current=query;}
  return a;
 }
 after(mark){
  if(!mark||this.active!==mark)return;
  mark.submit.push(performance.now()-mark.submissionStart);mark.draws.push(this.getRenderer().info.render.triangles);
  if(mark.current){mark.gl.endQuery(mark.ext.TIME_ELAPSED_EXT);mark.pending.push(mark.current);mark.current=null;}
  if(mark.frame.length%15===0)this.onStatus(`Measuring full detail · ${mark.frame.length} / 90 frames`);
 }
 poll(a){
  if(!a.ext)return;
  if(a.gl.getParameter(a.ext.GPU_DISJOINT_EXT)){a.timerInvalid=true;a.gpu.length=0;for(const q of a.pending)a.gl.deleteQuery(q);a.pending.length=0;return;}
  while(a.pending.length&&a.gl.getQueryParameter(a.pending[0],a.gl.QUERY_RESULT_AVAILABLE)){const q=a.pending.shift(),ns=a.gl.getQueryParameter(q,a.gl.QUERY_RESULT);if(Number.isFinite(ns)&&ns>=0)a.gpu.push(ns/1e6);a.gl.deleteQuery(q);}
 }
 finish(status){
  const a=this.active;if(!a)return;this.active=null;clearTimeout(a.timeout);for(const q of a.pending)a.gl.deleteQuery(q);
  const studio=this.getStudio();Object.assign(studio,a.restore);studio.updateVisibility();
  const glError=a.gl.getError();if(status==='complete'&&(glError!==a.gl.NO_ERROR||!a.draws.length||a.draws.some(v=>v<(a.report.geometry.minimumRenderTriangles||a.report.geometry.sourceFaces||1))))status='invalid_render';a.report.glErrorAtFinish=glError;
  a.report.status=status;a.report.fullPrecisionGpuTest=status==='complete'?'completed':'incomplete';
  a.report.results={elapsedMs:performance.now()-a.start,animationFrameMs:sampleSummary(a.frame),cpuSubmissionMs:sampleSummary(a.submit),gpuElapsedMs:a.timerInvalid?null:sampleSummary(a.gpu),
   gpuTimingStatus:a.timerInvalid?'disjoint_invalid':a.ext?(a.gpu.length?'measured':'no_valid_samples'):'extension_unavailable',
   averageFrameRate:a.frame.length?1000*a.frame.length/a.frame.reduce((s,v)=>s+v,0):null,sceneTrianglesPerFrame:sampleSummary(a.draws),warmupFrames:18,requestedMeasuredFrames:90};
  this.onReport(a.report);a.resolve(a.report);
 }
}
