import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { SoftwareRenderer } from './software-renderer.js';
import { OrcaStudio } from './studio.js';
import {Entrance} from './entrance.js';
import {TopologyLight} from './topology-light.js';
import {DevicePerformance} from './device-performance.js';
import {GyroscopeCamera} from './gyroscope-camera.js';
import {OrcaSoundWaves} from './orca-sound-waves.js';
import {ViewerCapture} from './viewer-capture.js';
import {CubicTank} from './cubic-tank.js';

const $ = (id) => document.getElementById(id);
const entrance=new Entrance();
const tankButton=$('cubic-tank');
const acousticBody=[];
const strings = {
  en: {
    navExplore:'Explore',navSpecimen:'The specimen',navDownload:'Download STL',eyebrow:'A DIGITAL NATURAL HISTORY EXHIBIT',intro:'Meet the architecture beneath the surface.<br>A real killer whale skeleton, open to exploration.',specimenLabel:'MUSEUM SPECIMEN',adultMale:'Adult male · Delphinidae',loadingPreview:'Loading the skeleton…',viewerError:'The 3D viewer could not start on this device. You can still download the original specimen below.',retry:'Retry viewer',previewMode:'Lightweight preview',viewerHint:'Drag to rotate · Scroll to zoom · Shift + drag to pan',viewSide:'Lateral',viewDorsal:'Dorsal',viewHead:'Skull detail',rotate:'Rotate',wireframe:'Wireframe',reset:'Reset',fullscreen:'Fullscreen',originalDetail:'Original detail',caption:'Surface scan · Natural History Museum, University of Pisa',mobileHint:'Pinch to zoom · Two fingers to pan',insideExhibit:'INSIDE THE EXHIBIT',specimenTitle:'Real bones.<br>Remarkable detail.',specimenLead:'An adult male <i>Orcinus orca</i>, preserved in the collections of the Natural History Museum, University of Pisa.',specimenBody:'This mounted skeleton was digitized with an EinScan Pro HD structured-light scanner. Explore the shape of the cranium, the sweep of the ribs, and the articulated vertebral column from any angle.',factCollection:'Collection',pisa:'University of Pisa',factSpecimen:'Specimen',factAcquisition:'Acquisition',surfaceScan:'Structured-light scan',dataNote:'A surface model records external geometry. It contains no CT intensity values or soft-tissue segmentation. The museum’s scanning workflow includes mesh processing and, where necessary, mounting hardware.',readMethods:'Read the scanning methods',takeCloser:'TAKE A CLOSER LOOK',downloadTitle:'The specimen.<br>Yours to explore.',downloadIntro:'Download the original, full-resolution STL for your own exploration. The file is delivered unchanged from the published source.',fileTitle:'Orca skeleton · C–301',binarySTL:'Binary STL',resolution:'Resolution',license:'License',integrity:'File integrity',unmodified:'Original STL · SHA-256 checked',downloadButton:'Download original STL',sourceDownload:'Direct download from Wikimedia Commons',checksum:'View file checksum',creditHeading:'SOURCE & ATTRIBUTION',credits:'Scanning: Gaia Caneve and Marco Merella. Editing: Marco Merella. STL published by SimoneFarina77. Specimen: Natural History Museum, University of Pisa, MSNUP C-301.',previewCredit:'Reconstruction, motion guides and resolution-dependent displays by Eliguli Han, shared under CC BY-SA 4.0. The downloadable original STL is unchanged.',sourceRecord:'Original file & license record',museumModel:'Museum model',licenseTerms:'License terms',footer:'An exploration by Eliguli Han',backExplore:'Return to the specimen',originalMode:'Original resolution',triangles:'triangles',downloading:'Downloading original',preparing:'Preparing original file…',verifying:'Checking file integrity…',parsing:'Building full-resolution view…',downloadReady:'Original STL ready. Your download has started.',downloadError:'The download could not finish. Please use the direct Wikimedia link below.',fullError:'The original detail could not load. The preview is still available.',fullReady:'Original resolution loaded — 2.49 million triangles.',fullNotice:'Loading original detail · 118.55 MB',exitFullscreen:'Exit fullscreen',webglLost:'The 3D session was interrupted. Reload the viewer or download the original STL.',loadError:'Could not load this specimen. The original STL download remains available.'
  },
  zh: {
    navExplore:'探索骨架',navSpecimen:'标本资料',navDownload:'下载 STL',eyebrow:'数字自然史展陈',intro:'走近皮肤之下的骨骼构造。<br>自由探索一具真实虎鲸骨架。',specimenLabel:'博物馆标本',adultMale:'成年雄性 · 海豚科',loadingPreview:'正在加载骨架…',viewerError:'此设备暂时无法启动三维视图。你仍可在下方下载原始 STL。',retry:'重新加载',previewMode:'轻量预览',viewerHint:'拖动旋转 · 滚轮缩放 · Shift + 拖动平移',viewSide:'侧面',viewDorsal:'背面',viewHead:'头骨细节',rotate:'自动旋转',wireframe:'线框',reset:'复位',fullscreen:'全屏',originalDetail:'原始精度',caption:'表面扫描 · 比萨大学自然历史博物馆',mobileHint:'双指捏合缩放 · 双指拖动平移',insideExhibit:'走进展品',specimenTitle:'真实骨骼。<br>细节尽现。',specimenLead:'一具成年雄性虎鲸（<i>Orcinus orca</i>），保存于比萨大学自然历史博物馆。',specimenBody:'这具装架骨骼使用 EinScan Pro HD 结构光扫描仪进行数字化。你可以从任意角度观察颅骨、肋骨和排列成列的椎骨。',factCollection:'馆藏机构',pisa:'比萨大学',factSpecimen:'标本编号',factAcquisition:'数字化方式',surfaceScan:'结构光表面扫描',dataNote:'表面模型记录外部几何形态，不包含 CT 灰度值或软组织分割。馆方扫描流程包含网格处理，并在必要时保留装架金属结构。',readMethods:'阅读扫描方法',takeCloser:'更进一步',downloadTitle:'把标本带进<br>你的探索。',downloadIntro:'下载原始精度 STL，自由研究和欣赏。提供的原文件与公开发布的源文件保持字节一致。',fileTitle:'虎鲸骨架 · C–301',binarySTL:'二进制 STL',resolution:'网格精度',license:'许可',integrity:'文件完整性',unmodified:'原始 STL · 已核对 SHA-256',downloadButton:'下载原始 STL',sourceDownload:'从 Wikimedia Commons 直接下载',checksum:'查看文件校验值',creditHeading:'来源与署名',credits:'扫描：Gaia Caneve、Marco Merella。编辑：Marco Merella。STL 发布者：SimoneFarina77。标本：比萨大学自然历史博物馆，MSNUP C-301。',previewCredit:'重建、运动节点及不同清晰度显示由 Eliguli Han 制作，按 CC BY-SA 4.0 共享。可下载的原始 STL 未作修改。',sourceRecord:'原始文件与许可记录',museumModel:'馆方三维模型',licenseTerms:'许可条款',footer:'Eliguli Han 的数字探索',backExplore:'返回三维标本',originalMode:'原始精度',triangles:'三角面',downloading:'正在下载原文件',preparing:'正在准备原始文件…',verifying:'正在校验文件完整性…',parsing:'正在构建原始精度视图…',downloadReady:'原始 STL 已准备完成，下载已开始。',downloadError:'下载未能完成，请使用下方 Wikimedia 直链。',fullError:'原始精度未能加载，轻量预览仍可使用。',fullReady:'已载入原始精度：约 249 万三角面。',fullNotice:'正在加载原始精度 · 118.55 MB',exitFullscreen:'退出全屏',webglLost:'三维会话已中断。请重新加载，或下载原始 STL。',loadError:'未能加载此标本，仍可下载原始 STL。'
  }
};
Object.assign(strings.en,{exploreSkeleton:'Explore the Skeleton',becomeOrca:'Become the Orca',supportDollar:'Support from $1',heroMeta:'198,879,744-cell reconstruction · Interactive anatomy · Motion simulation',heroBridge:'<strong>One real skeleton.</strong> Original surface detail. Measured movement.',inspectEvidence:'Explore the evidence',supportEyebrow:'BUILDING LIVE ORCA',supportHeading:'Be part of what it becomes.',supportBody:"A public exhibit and a growing orca experience by Eliguli Han. The million-dollar question is the project's creative ambition. The skeleton remains open to explore.",supportContact:'Contact Eliguli about support from $1',supportNote:'Contributions are arranged directly with the creator. This page has no checkout or automatic charge.'});
Object.assign(strings.zh,{exploreSkeleton:'探索骨架',becomeOrca:'成为虎鲸',supportDollar:'从 $1 开始支持',heroMeta:'99,982,422 个几何体素单元 · 交互解剖 · 运动模拟',heroBridge:'<strong>一具真实骨架。</strong> 原始扫描细节，实测运动记录。',inspectEvidence:'查看研究依据',supportEyebrow:'共建 LIVE ORCA',supportHeading:'参与它的下一步。',supportBody:'Eliguli Han 创作的公开展陈与持续发展的虎鲸体验。百万美元之问是项目的创作与商业目标。骨架展陈持续开放。',supportContact:'联系 Eliguli，商议从 $1 开始的支持',supportNote:'支持方式由你与创作者直接商议，本页没有结账或自动扣款。'});
Object.assign(strings.en,{skipEntrance:'Skip introduction',entranceQuestionA:'Can building this Orca',entranceQuestionB:'bring me $1,000,000?',entrancePromise:'Be the orca. Even $1 matters.',entranceCaption:'One real skeleton. Original surface detail.'});
Object.assign(strings.zh,{skipEntrance:'跳过序幕',entranceQuestionA:'打造这只虎鲸，',entranceQuestionB:'能为我带来 100 万美元吗？',entrancePromise:'成为虎鲸。每一美元都有意义。',entranceCaption:'一具真实骨架，原始扫描细节。'});
Object.assign(strings.en,{devicePerformance:'Check this device · full-detail performance',testTarget:'Rendering target',testNative:'Original scan · 2,486,130 faces',testVoxels:'Full voxel field · 99,982,422 cells',runDeviceCheck:'Run on this device',downloadDeviceReport:'Download device report',deviceCheckReady:'Ready after the specimen loads.',deviceCheckScope:'Measures this browser at the current drawing-buffer size. GPU time is reported only when the browser exposes a valid GPU timer. Changing screen dimensions does not emulate another device GPU. Results stay in this page.',deviceCheckDetails:'Detailed results'});
Object.assign(strings.zh,{devicePerformance:'检测此设备 · 全精度渲染性能',testTarget:'渲染目标',testNative:'原始扫描 · 2,486,130 面',testVoxels:'完整体素场 · 99,982,422 单元',runDeviceCheck:'在此设备运行',downloadDeviceReport:'下载设备报告',deviceCheckReady:'标本载入后即可运行。',deviceCheckScope:'在本浏览器和当前实际绘图像素数下测量。仅在浏览器提供有效 GPU 计时器时报告 GPU 时间。改变屏幕尺寸不能模拟另一台设备的 GPU。结果仅保留在本页面。',deviceCheckDetails:'详细结果'});
let lang = 'en';
try { lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('live-orca-language') || 'en'; } catch {}
if (!strings[lang]) lang = 'en';
strings.en.topologyLights='Topology lights';
strings.zh.topologyLights='拓扑星光';
strings.en.topologyOpacity='Spine overlay opacity';
strings.zh.topologyOpacity='脊柱框架不透明度';
Object.assign(strings.en,{cameraMode:'Camera tracking',cameraFollow:'Track skeleton center',cameraGyro:'Gyroscope and center tracking',cameraManual:'Manual camera',observerDistance:'Observer distance',gyroEnable:'Enable gyroscope',gyroWaiting:'Move your device slightly to calibrate the gyroscope.',gyroReady:'Gyroscope active. Dragging temporarily pauses sensor control.',gyroDenied:'Gyroscope permission was denied. Center tracking is selected.',gyroUnavailable:'Gyroscope data is unavailable. Center tracking is selected.'});
Object.assign(strings.zh,{cameraMode:'相机追踪',cameraFollow:'追踪虎鲸骨架中心',cameraGyro:'陀螺仪与中心追踪',cameraManual:'手动相机',observerDistance:'观察者距离',gyroEnable:'启用陀螺仪',gyroWaiting:'轻微转动设备以校准陀螺仪。',gyroReady:'陀螺仪已启用。拖动时会暂时暂停感应控制。',gyroDenied:'未获得陀螺仪权限，已切回中心追踪。',gyroUnavailable:'未收到可用的陀螺仪数据，已切回中心追踪。'});
const t = (key) => strings[lang][key] ?? strings.en[key] ?? key;
Object.assign(strings.en,{tankMode:'Cubic water tank',recoveredScanNotice:'The native scan retains every source triangle. Display joints were rebuilt from the archived articulated preview. Legacy voxel rendering is temporarily unavailable.',tankScope:'Closed cubic tank · illustrative flow and reflected sound fronts.',floorVisible:'Show bottom plane',tankReference:'1 m reference cube',tankTrails:'Flow trails',tankSpeed:'Simulated flow speed'});
Object.assign(strings.zh,{tankMode:'立方水池',recoveredScanNotice:'原始扫描保留全部三角面。展示关节由存档中的可动预览重新绑定。旧版实时体素选项暂不可用。',tankScope:'封闭立方水池 · 流场与声波反射示意。',floorVisible:'显示底面',tankReference:'1 米参照箱',tankTrails:'水流轨迹',tankSpeed:'模拟流速'});
let meta, renderer, camera, controls, scene, mesh, studio, studioReady, topology, soundWaves, viewerCapture, tank;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const compactDevice=matchMedia('(max-width: 720px), (pointer: coarse)');
const floorToggle=$('floor-visible');
const topologyOpacity=$('topology-opacity');
const cameraMode=$('motion-camera-mode');
const gyroEnable=$('gyro-enable');
const distanceInput=$('observer-distance');
const defaultRadius=20;
const followOffset=new THREE.Vector3();
const observerOffset=new THREE.Vector3();
const acousticOrigin=new THREE.Vector3();
const acousticHeading=new THREE.Vector3();
const acousticSpine=new THREE.Vector3();
let observerMetres=null;
let tankReadoutAt=0;
let topologyEnabled=true, orbitEnabled=!reducedMotion.matches, inView=true;
let orbitSpeed=0, orbitHoldUntil=0, interacting=false;

function gyroStatus(key){
  const status=$('gyro-status');
  status.hidden=!key;
  if(key)status.dataset.i18n=key;
  else delete status.dataset.i18n;
  status.textContent=key?t(key):'';
}
const gyroscope=new GyroscopeCamera(gyroStatus,key=>{
  cameraMode.value='center';
  gyroEnable.hidden=true;
  gyroStatus(key);
});
cameraMode.addEventListener('change',()=>{
  gyroscope.disable();
  gyroStatus('');
  const selected=cameraMode.value==='gyro';
  gyroEnable.hidden=!(selected&&typeof window.DeviceOrientationEvent?.requestPermission==='function');
  if(selected&&gyroEnable.hidden)void gyroscope.enable();
});
gyroEnable.addEventListener('click',()=>{
  gyroEnable.hidden=true;
  void gyroscope.enable();
});

function displayScale(){return studio?.metresPerUnit||.545;}
function showObserverDistance(metres){
  distanceInput.value=metres.toFixed(1);
  $('observer-distance-value').value=metres.toFixed(1)+' m';
}
distanceInput.addEventListener('input',()=>{
  observerMetres=Number(distanceInput.value);
  showObserverDistance(observerMetres);
  if(!camera||!controls)return;
  observerOffset.copy(camera.position).sub(controls.target);
  const previous=observerOffset.length(),distance=observerMetres/displayScale();
  camera.position.copy(controls.target).add(observerOffset.setLength(distance));
  camera.zoom=THREE.MathUtils.clamp(camera.zoom*previous/distance,controls.minZoom,controls.maxZoom);
  camera.updateProjectionMatrix();
});

function setAutoOrbit(enabled){
  orbitEnabled=enabled;
  $('rotate').setAttribute('aria-pressed',String(enabled));
}
function bindOrbitInput(){
  interacting=false;
  controls.addEventListener('start',()=>{
    interacting=true;
    gyroscope.recenter();
    document.querySelectorAll('[data-view]').forEach(b=>b.classList.remove('active'));
  });
  controls.addEventListener('end',()=>{
    interacting=false;
    orbitHoldUntil=performance.now()+4200;
  });
}
function adaptiveOrbit(now,dt){
  const allow=rendered&&orbitEnabled&&inView&&!interacting&&now>=orbitHoldUntil&&
    !studio?.playing&&!studio?.editing&&cameraMode.value!=='gyro'&&!document.body.classList.contains('entrance-active');
  const width=$('canvas-mount').clientWidth;
  const fps=1000/(studio?.frameMs||16.7);
  const pace=(width<600?.54:.86)*Math.min(1,Math.max(.48,fps/55))/Math.sqrt(Math.max(1,camera.zoom));
  orbitSpeed=allow?orbitSpeed+(pace-orbitSpeed)*(1-Math.exp(-3.4*dt)):0;
  controls.autoRotate=allow;
  controls.autoRotateSpeed=orbitSpeed;
}
function updateMovingCamera(now,dt){
  const viewport=$('viewport');
  const available=inView&&!interacting&&now>=orbitHoldUntil&&!studio?.editing
    &&!document.body.classList.contains('entrance-active');
  const tracking=Boolean(available&&cameraMode.value!=='manual'&&studio?.playing
    &&studio.localBounds&&!studio.rawMode);
  if(viewport.dataset.cameraTracking!==String(tracking))viewport.dataset.cameraTracking=String(tracking);
  if(tracking){
    if(currentView==='head')studio.getBounds(currentView).getCenter(followOffset);
    else{
      const {min,max}=studio.localBounds;
      followOffset.set((min[0]+max[0])/2,(min[1]+max[1])/2+studio.lift,(min[2]+max[2])/2);
    }
    // Shift the camera and pivot together to preserve the selected view and zoom.
    followOffset.sub(controls.target).multiplyScalar(-Math.expm1(-4.8*dt));
    controls.target.add(followOffset);
    camera.position.add(followOffset);
  }
  if(available&&cameraMode.value==='gyro')gyroscope.update(camera,controls.target,dt);
}
reducedMotion.addEventListener('change',event=>setAutoOrbit(!event.matches));
setAutoOrbit(orbitEnabled);
topologyOpacity.addEventListener('input',()=>{
  $('topology-opacity-value').value=Number(topologyOpacity.value).toFixed(2);
});
let currentView='side', materialMode=false, frameHeight=5.8, originalPromise=null, busyFull=false;
let toastTimer, rendered=false;
let deviceReport=null;
const deviceCheck=new DevicePerformance({getRenderer:()=>renderer,getStudio:()=>studio,onStatus:text=>{$('device-check-status').textContent=text;},onReport:report=>{deviceReport=report;$('download-device-report').disabled=false;$('device-check-status').textContent=report.status==='webgl2_unavailable'?(lang==='zh'?'WebGL2 不可用，未进行全精度 GPU 测试。':'WebGL2 is unavailable; the full-detail GPU test was not run.'):report.status==='complete'?((lang==='zh'?'全精度测试完成 · ':'Full-detail check complete · ')+report.results.averageFrameRate.toFixed(1)+' FPS · '+(report.results.gpuElapsedMs?'GPU '+report.results.gpuElapsedMs.median.toFixed(2)+' ms':(lang==='zh'?'GPU 计时不可用':'GPU timer unavailable'))):report.status;$('device-report-json').textContent=JSON.stringify(report,null,2);}});
const material = new THREE.MeshStandardMaterial({color:0xe5dfc9,roughness:.78,metalness:0,side:THREE.DoubleSide});
const number = (n) => Number(n).toLocaleString(lang==='zh'?'zh-CN':'en-US');
function applyLanguage(){
  document.documentElement.lang=lang==='zh'?'zh-CN':'en';
  document.querySelectorAll('[data-i18n]').forEach(el=>el.innerHTML=t(el.dataset.i18n));
  $('language').innerHTML=lang==='en'?'中文 <span>/ EN</span>':'EN <span>/ 中文</span>';
  $('language').setAttribute('aria-label',lang==='en'?'Switch to Chinese':'切换至英文');
  if(meta) $('original-count').textContent=`${number(meta.originalTriangles)} ${t('triangles')}`;
  if(rendered) updateStatus();
  studio?.setLanguage(lang);entrance.setLanguage(lang);viewerCapture?.setLanguage(lang);
  $('topology-toggle').title=lang==='zh'?'星光沿姿态绑定的连线从两端传播并交汇':'Light pulses travel from both ends of the posed rig edges';
  const exit=$('exit-fullscreen');if(exit)exit.textContent=t('exitFullscreen');
}
function updateStatus(){
  const info=studio?.status();
  $('resolution-label').textContent=info?.label||t('previewMode');
  $('triangle-count').textContent=info?.metric||`${number(studio?.rawMode?meta.originalTriangles:info?.triangles||0)} ${t('triangles')}`;
  $('detail').setAttribute('aria-pressed',String(studio?.mode==='original'||false));
}

function showToast(text){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').classList.add('visible');toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4300);}
function loading(text,percent=0){$('loading').classList.remove('hidden');$('loading-text').textContent=text;$('load-progress').style.width=`${Math.min(100,percent)}%`;}
function hideLoading(){$('loading').classList.add('hidden');}
$('language').addEventListener('click',()=>{lang=lang==='en'?'zh':'en';try{localStorage.setItem('live-orca-language',lang);}catch{}applyLanguage();});
$('retry-viewer').addEventListener('click',()=>location.reload());
applyLanguage();

async function readResponse(response,onProgress){
  if(!response.ok)throw new Error(`HTTP ${response.status}`);
  if(!response.body)return response.arrayBuffer();
  const reader=response.body.getReader(),chunks=[];let bytes=0;
  while(true){const {done,value}=await reader.read();if(done)break;chunks.push(value);bytes+=value.length;onProgress?.(value.length);}
  const merged=new Uint8Array(bytes);let at=0;for(const c of chunks){merged.set(c,at);at+=c.length;}
  return merged.buffer;
}
async function getOriginal(onProgress){
  if(originalPromise){const prior=await originalPromise;if(prior.byteLength===meta.originalBytes){onProgress?.(100,'ready');return prior;}originalPromise=null;}
  originalPromise=(async()=>{
    let loaded=0;
    const parts=meta.originalTransport.parts;
    const results=new Array(parts.length);let next=0;
    async function consume(){while(next<parts.length){const index=next++;const part=parts[index];const response=await fetch(part.url);const buf=await readResponse(response,n=>{loaded+=n;onProgress?.(loaded/meta.originalTransport.compressedBytes*91,'fetch');});if(buf.byteLength!==part.bytes)throw new Error('Incomplete original transport');results[index]=buf;}}
    await Promise.all([consume(),consume(),consume()]);
    onProgress?.(93,'prepare');
    let raw;
    if(!('DecompressionStream' in window)){
      const response=await fetch(meta.originalURL);raw=await readResponse(response);
    }else{
      const stream=new Blob(results).stream().pipeThrough(new DecompressionStream('gzip'));
      raw=await new Response(stream).arrayBuffer();
    }
    if(raw.byteLength!==meta.originalBytes)throw new Error('Original STL length mismatch');
    onProgress?.(96,'verify');
    if(crypto.subtle){const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw))).map(n=>n.toString(16).padStart(2,'0')).join('');if(hash!==meta.sha256)throw new Error('Original STL checksum mismatch');}
    onProgress?.(100,'ready');return raw;
  })();
  try{return await originalPromise;}catch(error){originalPromise=null;throw error;}
}

function setGeometry(geometry,preserveCamera=false){
  if(mesh){mesh.geometry=geometry;}else{mesh=new THREE.Mesh(geometry,material);scene.add(mesh);}
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  rendered=true;$('status-dot').classList.add('ready');updateStatus();if(!preserveCamera)fitView(currentView);
}
function fitView(view='side'){
  if(!mesh||!camera||!controls)return;
  // Consume pending drag inertia before installing an exact preset or reset.
  const damping=controls.enableDamping;controls.enableDamping=false;controls.update();controls.enableDamping=damping;
  currentView=view;
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));
  const tankView=tank?.frameBounds&&view==='side';
  const bounds=tankView?tank.frameBounds:studio?.getBounds(view)||mesh.geometry.boundingBox.clone();
  if(!studio&&view==='head')bounds.max.x=bounds.min.x+(bounds.max.x-bounds.min.x)*.33;
  const target=bounds.getCenter(new THREE.Vector3());
  const vectors=studio?.viewVectors(view);
  const dir=tankView?new THREE.Vector3(.62,.45,1).normalize():vectors?.direction||(view==='dorsal'?new THREE.Vector3(0,1,.001):new THREE.Vector3(0,.025,1).normalize());
  const nextUp=vectors?.up||new THREE.Vector3(0,1,0),upChanged=!camera.up.equals(nextUp);camera.up.copy(nextUp);
  if(upChanged){controls.dispose();controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.minZoom=.3;controls.maxZoom=18;controls.screenSpacePanning=true;bindOrbitInput();if(studio)studio.controls=controls;}
  controls.minPolarAngle=.02;controls.maxPolarAngle=Math.PI-.02;
  const radius=observerMetres===null?defaultRadius:observerMetres/displayScale();
  camera.position.copy(target).addScaledVector(dir,radius);camera.lookAt(target);controls.target.copy(target);
  const right=new THREE.Vector3().crossVectors(camera.up,dir).normalize();
  const up=new THREE.Vector3().crossVectors(dir,right).normalize();
  let halfW=0,halfH=0;
  for(let i=0;i<8;i++){const corner=new THREE.Vector3(i&1?bounds.max.x:bounds.min.x,i&2?bounds.max.y:bounds.min.y,i&4?bounds.max.z:bounds.min.z).sub(target);halfW=Math.max(halfW,Math.abs(corner.dot(right)));halfH=Math.max(halfH,Math.abs(corner.dot(up)));}
  const w=$('viewport').clientWidth,h=$('viewport').clientHeight,aspect=w/h;
  frameHeight=2*Math.max(halfH,halfW/aspect)*1.24;
  if(w<600&&view!=='head')frameHeight*=1.04;
  camera.zoom=THREE.MathUtils.clamp(defaultRadius/radius,controls.minZoom,controls.maxZoom);
  setFrustum(w,h);controls.update();
  showObserverDistance(radius*displayScale());
  gyroscope.recenter();
}
function setFrustum(w,h){const aspect=w/h;camera.left=-frameHeight*aspect/2;camera.right=frameHeight*aspect/2;camera.top=frameHeight/2;camera.bottom=-frameHeight/2;camera.updateProjectionMatrix();}
function updateTankOptions(){
  const showBottom=floorToggle.checked;
  const active=Boolean(tank?.frameBounds);
  $('tank-options').hidden=!active;
  if(!studio)return;
  studio.ground.visible=showBottom&&!active;
  studio.floor.visible=showBottom&&!active;
  studio.viewport.dataset.floorVisible=String(showBottom);
  tank?.setOptions({showBottom,showReference:$('tank-reference').checked,showTrails:$('tank-trails').checked});
}
function capturePlayingOrcaAudio(){
  const trackSource=studio?.acoustics;
  if(!trackSource?.analyser||trackSource.audio.paused||trackSource.audio.ended||
      trackSource.audio.muted||trackSource.audio.volume===0||trackSource.context.state!=='running')return;
  try{
    const analyser=trackSource.analyser,destination=trackSource.context.createMediaStreamDestination();
    analyser.connect(destination);
    return {tracks:destination.stream.getAudioTracks(),disconnect:()=>analyser.disconnect(destination)};
  }catch{return;}
}
function initScene(){
  const mount=$('canvas-mount');
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'high-performance'});
  renderer=context?new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:true,powerPreference:'high-performance'}):new SoftwareRenderer();
  const idlePixelRatio=Math.min(Math.max(window.devicePixelRatio||1,1),compactDevice.matches?1.35:1.8);
  renderer.setPixelRatio(idlePixelRatio);renderer.setSize(mount.clientWidth,mount.clientHeight);
  renderer.setClearColor(0x000000,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.32;
  renderer.domElement.setAttribute('aria-label','Interactive 3D Orcinus orca skeleton');renderer.domElement.setAttribute('role','img');
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();deviceCheck.finish('interrupted_context_loss');$('viewer-error').hidden=false;showToast(t('webglLost'));});
  mount.replaceChildren(renderer.domElement);
  topology=new TopologyLight(mount);
  viewerCapture=new ViewerCapture({
    viewport:$('viewport'),toolbar:document.querySelector('.viewer-toolbar'),
    rendererCanvas:renderer.domElement,overlayCanvas:topology.canvas,playingAudio:capturePlayingOrcaAudio,
  });
  if(typeof IntersectionObserver==='function'){
    new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;}).observe(mount);
  }
  scene=new THREE.Scene();
  if(!renderer.compatibility){
    soundWaves=new OrcaSoundWaves(scene);
    tank=new CubicTank(scene,{compact:compactDevice.matches});
  }
  scene.add(new THREE.HemisphereLight(0xe8f3f1,0x18313b,2.2));
  const key=new THREE.DirectionalLight(0xffeed4,3.2);key.position.set(-3,6,8);scene.add(key);
  const rim=new THREE.DirectionalLight(0x9dd7e0,2.5);rim.position.set(4,3,-6);scene.add(rim);
  const fill=new THREE.DirectionalLight(0xe4eee1,1.2);fill.position.set(-7,-2,4);scene.add(fill);
  camera=new THREE.OrthographicCamera(-8,8,4,-4,.01,200);
  controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=.08;controls.autoRotateSpeed=.55;controls.minZoom=.3;controls.maxZoom=18;controls.screenSpacePanning=true;
  bindOrbitInput();
  let previousAspect=0;new ResizeObserver(()=>{const w=mount.clientWidth,h=mount.clientHeight;if(w&&h){const aspect=w/h,largeChange=previousAspect&&Math.abs(aspect/previousAspect-1)>.15;renderer.setSize(w,h);setFrustum(w,h);if(rendered&&largeChange)fitView(currentView);previousAspect=aspect;}}).observe(mount);
  let previousFrame=0;document.addEventListener('visibilitychange',()=>{previousFrame=0;if(studio)studio.lastTick=0;});
  function render(timestamp=0){
    requestAnimationFrame(render);
    if(document.hidden)return;
    const elapsed=previousFrame?Math.min(.1,(timestamp-previousFrame)/1000):1/60;
    previousFrame=timestamp;
    const drawViewport=inView||viewerCapture.needsFrame||Boolean(deviceCheck.active);
    studio?.tick(timestamp,drawViewport);
    adaptiveOrbit(timestamp,elapsed);
    updateMovingCamera(timestamp,elapsed);
    controls.dampingFactor=1-Math.pow(.92,elapsed*60);
    controls.update(elapsed);
    if(!drawViewport){updateSoundWaves(timestamp,false);return;}
    studio?.beforeRender(drawViewport);
    tank?.tick(elapsed,studio,reducedMotion.matches);
    if(tank?.frameBounds&&timestamp-tankReadoutAt>=220){
      tankReadoutAt=timestamp;
      const {maxSpeedMetresPerSecond,trailCount}=tank.stats;
      $('tank-readout').value=lang==='zh'?`峰值 ${maxSpeedMetresPerSecond.toFixed(2)} m/s · ${trailCount} 条轨迹`:
        `Peak ${maxSpeedMetresPerSecond.toFixed(2)} m/s · ${trailCount} trails`;
    }
    updateSoundWaves(timestamp,drawViewport);
    const deviceMark=deviceCheck.before(timestamp);
    renderer.render(scene,camera);
    deviceCheck.after(deviceMark);
    if(drawViewport)topology.draw(studio,camera,timestamp,topologyEnabled,reducedMotion.matches,Number(topologyOpacity.value));
    viewerCapture.afterRender(timestamp,rendered);
  }
  render();
}
function updateSoundWaves(now,drawViewport){
  if(!soundWaves)return;
  const audibleSpectrum=studio?.acoustics?.audibleSpectrum;
  const positions=studio?.nodePoints?.attributes.position.array;
  const visible=Boolean(drawViewport&&audibleSpectrum?.playing&&positions&&!studio.rawMode);
  if(visible){
    studio.bodyFrame.updateWorldMatrix(true,false);
    const frame=studio.bodyFrame.matrixWorld;
    acousticOrigin.fromArray(positions,3).applyMatrix4(frame);
    acousticHeading.fromArray(positions,0).applyMatrix4(frame);
    acousticSpine.fromArray(positions,studio.manifest.axialNodeIds[0]*3).applyMatrix4(frame);
    acousticHeading.sub(acousticSpine).normalize();
    acousticOrigin.addScaledVector(acousticHeading,.24);
    const ids=studio.manifest.axialNodeIds;
    for(let i=0;i<ids.length;i++){
      (acousticBody[i]??=new THREE.Vector3()).fromArray(positions,ids[i]*3).applyMatrix4(frame);
    }
    acousticBody.length=ids.length;
  }
  soundWaves.update({position:acousticOrigin,direction:acousticHeading,bodyPoints:acousticBody,bounds:tank?.reflectionBounds,audibleSpectrum,now,visible,reducedMotion:reducedMotion.matches});
}
async function init(){
  try{
    const response=await fetch('./assets/specimen.json');if(!response.ok)throw new Error('Missing specimen manifest');meta=await response.json();
    $('checksum-value').textContent=meta.sha256;applyLanguage();
  }catch(error){hideLoading();$('viewer-error').hidden=false;$('download-stl').disabled=true;console.error('Specimen manifest unavailable',error);entrance.fail(true);return;}
  try{
    initScene();
    studio=new OrcaStudio({scene,renderer,camera,controls,viewport:$('viewport'),sourceMeta:meta,language:lang,
      getMesh:()=>mesh,onGeometry:setGeometry,onFrame:fitView,onStatus:updateStatus,
      onBusy:(message,percent)=>message&&!studio?.backgroundLoading?loading(message,percent):hideLoading(),onToast:showToast,
      onPreparation:(progress,native)=>{entrance.progress(progress,native);if(native&&$('native-preparation')){$('native-preparation').hidden=false;$('native-preparation').textContent=(lang==='zh'?'原始精度正在准备':'Preparing original detail')+' · '+Math.floor(progress.fraction*100)+'%';}},
      onPreviewReady:data=>{hideLoading();tankButton.disabled=!tank;updateTankOptions();entrance.preview(data);},onNativeReady:full=>{if($('native-preparation'))$('native-preparation').hidden=true;entrance.ready(full);},onNativeFailure:()=>{if($('native-preparation'))$('native-preparation').hidden=true;entrance.fail();}});
    studioReady=studio.load();await studioReady;hideLoading();tankButton.disabled=!tank;if($('run-device-check'))$('run-device-check').disabled=false;

  }catch(error){hideLoading();$('viewer-error').hidden=false;console.error('Viewer unavailable',error);entrance.fail(true);}
}

for(const id of ['floor-visible','tank-reference','tank-trails'])$(id).addEventListener('change',updateTankOptions);
tankButton.addEventListener('click',()=>{
  if(!tank||!studio?.data)return;
  const active=!tank.frameBounds;
  if(active&&studio.upright)studio.setOrientation(false);
  tank.setActive(active,studio);
  studio.viewport.dataset.tankActive=String(active);
  tankButton.setAttribute('aria-pressed',String(active));
  updateTankOptions();
  fitView('side');
});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{setAutoOrbit(false);fitView(b.dataset.view);}));
$('rotate').addEventListener('click',()=>{setAutoOrbit(!orbitEnabled);});
$('topology-toggle').addEventListener('click',()=>{
  topologyEnabled=!topologyEnabled;
  $('topology-toggle').setAttribute('aria-pressed',String(topologyEnabled));
  if(topology&&!topologyEnabled)topology.canvas.hidden=true;
});
$('wireframe').addEventListener('click',()=>{materialMode=!materialMode;material.wireframe=materialMode;material.color.setHex(materialMode?0x9de0c9:0xe5dfc9);$('wireframe').setAttribute('aria-pressed',String(materialMode));});
$('reset').addEventListener('click',()=>{setAutoOrbit(false);if(studio)studio.setOrientation(false);else fitView('side');});

const exitButton=document.createElement('button');exitButton.id='exit-fullscreen';exitButton.className='exit-fullscreen';exitButton.textContent=t('exitFullscreen');exitButton.hidden=true;$('viewport').append(exitButton);
async function exitFullscreen(){if(document.fullscreenElement)await document.exitFullscreen();$('viewport').classList.remove('fullscreen-fallback');document.body.classList.remove('viewer-is-fullscreen');exitButton.hidden=true;}
exitButton.addEventListener('click',exitFullscreen);
document.addEventListener('fullscreenchange',()=>{exitButton.hidden=!document.fullscreenElement;});
document.addEventListener('keydown',event=>{if(event.key==='Escape')exitFullscreen();});
$('fullscreen').addEventListener('click',async()=>{try{if($('viewport').requestFullscreen){await $('viewport').requestFullscreen();exitButton.hidden=false;return;}}catch{}$('viewport').classList.add('fullscreen-fallback');document.body.classList.add('viewer-is-fullscreen');exitButton.hidden=false;});

$('detail').addEventListener('click',async()=>{
  if(busyFull||!rendered)return;
  if(renderer.compatibility){showToast(lang==='zh'?'原始精度视图需要 WebGL2；完整原始 STL 可在下方下载。':'Original-detail viewing requires WebGL2. The complete original STL is available below.');return;}
  busyFull=true;$('detail').disabled=true;
  try{if(studio.mode==='original')await studio.loadSurface(studio.previousMode||'repaired');else{studio.previousMode=studio.mode;await studio.loadSurface('original');}}
  catch(error){hideLoading();showToast(t('fullError'));console.error('Original detail unavailable',error);}
  finally{busyFull=false;$('detail').disabled=false;}
});

$('become-orca').addEventListener('click',()=>{
  document.getElementById('explore').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  if(studio?.initializing)showToast(lang==='zh'?'正在准备虎鲸的实测体姿。':'Preparing measured orca movement.');
  Promise.resolve(studioReady).then(()=>{if(studio?.measured.data){$('recorded-motion').click();showToast(lang==='zh'?'正在回放虎鲸的实测体姿。':'Replaying measured orca orientation.');}else showToast(lang==='zh'?'实测记录尚不可用。':'The measured record is not available yet.');}).catch(()=>showToast(t('loadError')));
});
$('run-device-check')?.addEventListener('click',async()=>{const button=$('run-device-check');button.disabled=true;try{await studioReady;await deviceCheck.start($('device-check-target').value);}catch(error){$('device-check-status').textContent=error.message;}finally{button.disabled=false;}});
$('download-device-report')?.addEventListener('click',()=>{if(!deviceReport)return;const url=URL.createObjectURL(new Blob([JSON.stringify(deviceReport,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='orca-live-device-report.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);});
$('smooth-shading').addEventListener('change',()=>{material.flatShading=!$('smooth-shading').checked;material.needsUpdate=true;});

$('download-stl').addEventListener('click',async()=>{
  if(!meta)return;
  const button=$('download-stl'),progress=$('download-progress');button.disabled=true;progress.hidden=false;$('download-feedback').textContent=t('downloading');
  try{
    const raw=await getOriginal((p,phase)=>{progress.firstElementChild.style.width=`${p}%`;$('download-feedback').textContent=phase==='prepare'?t('preparing'):phase==='verify'?t('verifying'):`${t('downloading')} · ${Math.floor(p)}%`;});
    const url=URL.createObjectURL(new Blob([raw],{type:'application/sla'}));
    const link=document.createElement('a');link.href=url;link.download=meta.originalFilename;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),120000);
    $('download-feedback').textContent=t('downloadReady');showToast(t('downloadReady'));
  }catch(error){$('download-feedback').textContent=t('downloadError');console.error('Download unavailable',error);}
  finally{button.disabled=false;progress.hidden=true;}
});

window.liveOrca={getState:()=>({ready:rendered,renderer:renderer?.compatibility?'canvas2d':'webgl2',triangles:studio?.status().triangles||0,mode:studio?.mode,quality:studio?.quality,playing:studio?.playing,tank:tank?.frameBounds?tank.stats:null,echoes:soundWaves?.stats,cameraMode:cameraMode.value,cameraTracking:$('viewport').dataset.cameraTracking==='true',cameraTarget:controls?.target.toArray(),observerDistanceMetres:camera&&controls?camera.position.distanceTo(controls.target)*displayScale():null,cameraPosition:camera?.position.toArray(),skullOnly:studio?.skullOnly,upright:studio?.upright,voxelCells:studio?.manifest?.voxel?.gridCells,activeVoxelCells:studio?.volume?.visible?studio.volume.level?.gridCells:null,clearanceMetres:studio?.clearance,fps:studio?Math.round(1000/studio.frameMs):null,time:studio?.time,originalBytes:meta?.originalBytes,checksum:meta?.sha256})};
init();
