import {locomotionFrame,locomotionModes} from './locomotion.js';
import {measuredClipCsv,MotionSensors} from './motion-sensors.js';
import {AcousticLink} from './acoustics.js';
import {DetailSurface} from './detail-viewer.js';
import {WHITE_BONE,STAIN_LINEAR} from './bone-stain.js';
import {ExperienceExtensions} from './experience-extensions.js';
import * as THREE from 'three';
import {PoseSolver,clamp,worldPoint,length,sub} from './kinematics.js';
import {GpuRig} from './gpu-rig.js';
import {restJointBounds,posedBounds,liftForClearance} from './display-math.js';
import {MeasuredMotion} from './measured-motion.js';
import {MotionStabilizer} from './motion-stabilizer.js';
import {trackEnvelope} from './display-stabilization.js';
import {makeSoftDisc,poseSoftDisc} from './soft-disc.js';
import {VoxelVolume} from './voxel-volume.js';
import {dentalBounds} from './dental-inspection.js';
import {SurfaceLoader} from './surface-loader.js';
const $=id=>document.getElementById(id);
const words={
 en:{detailLevel:'Detail level',interactiveDetail:'Interactive detail',fullVoxelDetail:'Full isosurface · 1.69M faces',needsWebGL:'Complete isosurface viewing requires WebGL2; the occupancy volume is still downloadable.',poseMotion:'POSE & MOTION',rest:'Rest',wave:'Wave',arc:'Arc',play:'Play motion',pause:'Pause motion',resetPose:'Reset pose',amplitude:'Wave amplitude · A/L',frequency:'Frequency',wavelength:'Wavelength · λ/L',arcAngle:'Total arc bend',jawAngle:'Experimental jaw opening',jawNote:'Upper and lower dental crowns seed a coherent surface cut; every triangle follows one jaw or skull transform.',regionalEdit:'REGIONAL EDIT',dragHandles:'Drag handles',region:'Region',longitudinal:'Along body',dorsoventral:'Dorsoventral',lateral:'Lateral',nodeCoupling:'Mechanical & fluid nodes',proxyNote:'Spring–damper joints and local drag on an estimated body envelope. Illustrative reference length 5.96 m and mass 4,000 kg; not calibrated to this specimen.',dynamicJoints:'Spring–damper response',waterSpeed:'Reference water speed',jointStiffness:'Relative joint stiffness',dragFeedback:'Drag feedback gain',inspectNode:'Inspect node',localBend:'Local angle offset',exportRig:'Download node bindings · JSON',motionNote:'Dorsoventral motion. The skull and fused neck stay rigid; tailward bending increases. Axial nodes and cartilage are estimated.',teeth:'Teeth',alveoli:'Alveolar margins',skullOnly:'Skull only',cartilage:'Estimated discs',showNodes:'Motion nodes',upright:'Upright skeleton',horizontal:'Horizontal floating',displayPose:'DISPLAY POSE',clearance:'Ground clearance',heightScale:'Display metres use the illustrative 5.96 m body-length scale.',ground:'Ground · Y = 0',maskColors:'Segment masks',maskBoundaries:'Mask boundaries',maskSelect:'Select a segment mask',allMasks:'All 44 masks',maskIsolate:'Isolate mask',maskExport:'Download mask',maskNote:'44 estimated rigid segment masks; boundaries are geometric estimates, not validated individual-bone segmentation.',resolutionTable:'Voxel calculations by resolution',volumeMode:'Live 3D voxels',volumeLevel:'Voxel resolution',fullGrid:'Full · 99.98M cells',mediumGrid:'Medium · 12.5M cells',lowGrid:'Light · 1.57M cells',adaptive:'Adaptive pixel resolution',volumeUnavailable:'This browser has no WebGL2. Showing the articulated isosurface; live 3D voxel rendering is unavailable here.',surfaceMode:'Surface',repaired:'Repaired & smoothed',voxelMode:'100M voxel isosurface',exportPose:'Export current pose · STL',methodsHeading:'RECONSTRUCTION & MOTION',methodsTitle:'An anatomy you can move.',methodsIntro:'Regional rigid transforms preserve each assigned surface patch. Wave and arc controls integrate a spine centerline at fixed segment lengths. Added discs show an inferred annulus and nucleus, with no extra joints inside the fused neck block.',evidenceText:'Cetacean propulsion uses dorsoventral oscillation. Orca swimming kinematics inform the wave controls; regional stiffness follows qualitative evidence from Delphinus delphis. Parameters, cartilage and segmentation are adjustable reconstructions.',voxelNote:'Voxel values are interpolated geometric occupancy, not CT density or new measured detail. The grid is rendered as a smoothed, articulated isosurface. Node loads are reduced-order proxies, not a CFD or validated force solution.',downloadVoxel:'Download occupancy volume',downloadManifest:'Download reconstruction metadata',loading:'Preparing the articulated skeleton…',loadingVoxels:'Loading the interpolated voxel isosurface…',rawStatic:'Original source view is static. Return to the repaired surface to use the motion rig.',poseSaved:'Current visible pose exported in metres.',rigSaved:'Node transforms, joint parameters and proxy forces exported.',repair:'Small-hole repair and gentle surface smoothing',estimated:'Estimated',skull:'Skull / fused neck',mandible:'Mandible',thorax:'Thoracic region',lumbar:'Lumbar region',caudal:'Caudal region',leftFin:'Left forelimb',rightFin:'Right forelimb',surfaceStatus:'Repaired surface',voxelStatus:'Voxel isosurface',node:'Node',speed:'Speed',drag:'Drag proxy',torque:'Joint torque proxy',paused:'Paused',playing:'Running',dentalNote:'Dental colors follow estimated surface bands; internal tooth roots and sockets are not available from this surface scan.'},
 zh:{detailLevel:'显示精度',interactiveDetail:'交互精度',fullVoxelDetail:'完整等值面 · 169万面',needsWebGL:'完整等值面显示需要 WebGL2；仍可下载体素占据数据。',poseMotion:'姿态与运动',rest:'静态',wave:'行波',arc:'圆弧',play:'播放运动',pause:'暂停运动',resetPose:'重置姿态',amplitude:'波幅设定 · A/L',frequency:'频率',wavelength:'波长 · λ/L',arcAngle:'整体圆弧弯曲',jawAngle:'实验性下颌开合',jawNote:'上下颌牙冠作为硬约束重新分区；每个三角面只随一个颌骨或颅骨刚体运动。',regionalEdit:'区域位置调整',dragHandles:'拖动控制点',region:'区域',longitudinal:'沿体轴',dorsoventral:'背腹向',lateral:'左右向',nodeCoupling:'力学与流体计算节点',proxyNote:'弹簧阻尼关节与推定体表包络上的局部阻力。示例参考体长 5.96 m、质量 4,000 kg，均未对本标本作力学标定。',dynamicJoints:'弹簧阻尼响应',waterSpeed:'参考水流速度',jointStiffness:'相对关节刚度',dragFeedback:'阻力反馈增益',inspectNode:'查看运动节点',localBend:'局部角度偏移',exportRig:'下载节点绑定 · JSON',motionNote:'背腹向运动，头骨与融合颈段保持刚性，弯曲向尾段增加。运动节点与椎间盘均为推定重建。',teeth:'牙齿',alveoli:'牙槽缘',skullOnly:'仅显示头骨',cartilage:'推定椎间盘',showNodes:'运动节点',upright:'直立骨架',horizontal:'水平悬浮',displayPose:'展示姿态',clearance:'离地高度',heightScale:'展示米按参考体长 5.96 m 换算。',ground:'地面 · Y = 0',maskColors:'骨段分割 mask',maskBoundaries:'分割边界',maskSelect:'选择骨段 mask',allMasks:'全部 44 个 mask',maskIsolate:'单独显示 mask',maskExport:'下载 mask',maskNote:'44 个推定刚体骨段 mask；分界来自几何估计，尚未逐骨解剖验证。',resolutionTable:'各清晰度的体素计算',volumeMode:'实时三维体素',volumeLevel:'体素清晰度',fullGrid:'完整 · 99.98M 单元',mediumGrid:'中等 · 12.5M 单元',lowGrid:'轻量 · 1.57M 单元',adaptive:'自适应像素分辨率',volumeUnavailable:'当前浏览器未提供 WebGL2，正在显示可动等值面；此环境无法进行实时三维体素光线采样。',surfaceMode:'表面模式',repaired:'修复与平滑骨架',voxelMode:'100M 体素等值面',exportPose:'导出当前姿态 · STL',methodsHeading:'重建与运动依据',methodsTitle:'让骨骼动起来。',methodsIntro:'各绑定区域以刚体变换运动。行波和圆弧沿固定节段长度积分脊椎中心线；新增椎间盘包含推定纤维环与髓核，融合颈块内部不添加新关节。',evidenceText:'鲸类推进采用背腹向振荡。行波控制参考虎鲸游动研究；区域刚度差异参考普通海豚 Delphinus delphis 的定性证据。运动参数、软骨和区域分割均可调整。',voxelNote:'体素值由表面几何插值得到，表示空间占据，不是 CT 密度或新增实测细节。显示的是平滑、可绑定运动的体素等值面。节点载荷为降阶近似，不代表 CFD 或已验证的力学解。',downloadVoxel:'下载体素占据数据',downloadManifest:'下载重建元数据',loading:'正在准备可动骨架…',loadingVoxels:'正在加载插值体素等值面…',rawStatic:'原始高精度表面为静态视图。使用运动控制时将返回修复后的绑定骨架。',poseSaved:'已按米制单位导出当前可见姿态。',rigSaved:'已导出节点变换、关节参数与近似流体载荷。',repair:'小孔修复与温和表面平滑',estimated:'推定',skull:'头骨／融合颈段',mandible:'下颌',thorax:'胸段',lumbar:'腰段',caudal:'尾段',leftFin:'左胸鳍',rightFin:'右胸鳍',surfaceStatus:'修复骨架',voxelStatus:'体素等值面',node:'节点',speed:'速度',drag:'阻力近似',torque:'关节力矩近似',paused:'已暂停',playing:'运行中',dentalNote:'牙齿与牙槽缘颜色基于表面估计区域；该扫描不提供牙根与内部牙槽结构。'}
};
Object.assign(words.en,{loadingOriginal:'Loading the original articulated scan…',originalSurface:'Original scan · 2,486,130 faces',originalStatus:'Original scan · articulated',levelHeading:'Level',cellsHeading:'Grid cells',dimensionsHeading:'Dimensions',pitchHeading:'Voxel pitch',memoryHeading:'Decoded voxel data',voxelNote:'The full field contains 99,982,422 grid cells. Live 3D voxels and the complete isosurface use the same occupancy reconstruction and rigid motion guides. Voxel values represent interpolated geometry; source data come from a surface scan. Node loads are uncalibrated reduced-order estimates.',volumeFallback:'Live 3D voxels could not start here. The articulated isosurface is available; its displayed face count is shown below.'});
Object.assign(words.zh,{loadingOriginal:'正在加载原始精度可动扫描…',originalSurface:'原始扫描 · 2,486,130 面',originalStatus:'原始扫描 · 可动',levelHeading:'清晰度',cellsHeading:'网格单元数',dimensionsHeading:'网格尺寸',pitchHeading:'体素间距',memoryHeading:'解码后体素数据',voxelNote:'完整体素场含 99,982,422 个网格单元。实时三维体素和完整等值面共用占据重建与刚体运动节点。体素值表示插值几何，原始数据来自表面扫描。节点载荷为尚未标定的降阶近似。',volumeFallback:'此环境未能启动实时三维体素，当前显示可动等值面，实际显示的面数见下方。'});
Object.assign(words.en,{measuredHeading:'MEASURED MOVEMENT',diveClip:'Recorded dive',recordingTime:'Recording position',playbackRate:'Replay speed',derivedTail:'Infer local tail bending',measuredNote:'Body orientation is measured. Tail and vertebral motion are reconstructed from filtered tag pitch. Depth is shown numerically.',recorded:'Recording',anatomyGroup:'Anatomical group',maskNote:'Surface-geodesic masks follow the connected scan. Named anatomical regions remain provisional; the fused mesh does not establish an individual-bone census.',dentalNote:'Conservative visible crown and alveolar-margin candidates share a smooth native-surface confidence field at every resolution. Internal sockets are not recorded.',methodsIntro:'Surface-geodesic masks follow local relief rather than evenly spaced cut planes. Bones retain rigid surface patches. The inferred soft discs deform continuously between neighbouring endplates; the fused neck receives no artificial internal discs.',evidenceText:'Replay uses all 58,291 calibrated samples from deployment oo11_224b at 50 Hz. Pitch, roll, heading and depth come from the authors’ public DTAG dataset. Local tail angles are inferred from band-pass-filtered tag pitch, with a smooth axial envelope; they were not measured for individual vertebrae.',cartilage:'Inferred soft discs',wave:'Wave study',arc:'Arc study',motionNote:'Measured body orientation can be replayed independently of the inferred axial motion. Wave and arc controls remain editable studies.',adaptive:'Adaptive pixels during motion'});
Object.assign(words.zh,{measuredHeading:'实测运动回放',diveClip:'实测潜水片段',recordingTime:'记录位置',playbackRate:'回放速度',derivedTail:'重建局部尾部弯曲',measuredNote:'体姿来自实测记录。尾部与各椎骨运动由滤波后的标签俯仰信号推定。深度以数值显示。',recorded:'实测回放',anatomyGroup:'解剖分组',maskNote:'沿扫描表面测地距离与局部形态生成分区。解剖区域仍属推定；融合网格尚不足以确认逐骨清单。',dentalNote:'可见牙冠与牙槽缘候选区域在全部清晰度共用原始表面的连续置信度；扫描没有记录内部牙槽。',methodsIntro:'分区沿原始表面连通关系与局部形态生成，避开等距平面切片。骨段保留刚性，推定软骨在相邻端面之间连续形变；融合颈段内部不添加人工椎间盘。',evidenceText:'回放使用 oo11_224b 的全部 58,291 个 50 Hz 标定样本。俯仰、横滚、朝向及深度均来自作者公开的 DTAG 数据。局部尾段角度根据带通滤波后的标签俯仰推定，并沿体轴平滑过渡；该数据未逐节测量椎骨。',cartilage:'推定连续软骨',wave:'行波研究',arc:'圆弧研究',motionNote:'实测体姿可与局部尾部重建独立显示。行波和圆弧参数保留为可调研究模式。',adaptive:'运动时自适应像素'});
Object.assign(words.en,{stabilizationProfile:'Display treatment',recordingStabilization:'Recording stabilization',mildStabilization:'Gentle smoothing',mlStabilization:'ML display stabilization',stabilizationStrength:'Stabilization strength',stabilizationNote:'Learned orientation smoothing. Switch off to compare with the calibrated source record. The display is suspended at a fixed anchor.',studyParameters:'Wave & arc study parameters',smoothShading:'Smooth surface lighting',nativeSurfaceNote:'The original scan is the default. Smooth lighting preserves every source vertex and visible recess; voxel sampling remains selectable.',concavities:'Visible socket recesses',clearance:'Minimum ground clearance',measuredNote:'Recorded body orientation is measured. Local tail bending is optional and inferred. Depth is shown numerically.',methodsIntro:'Surface-geodesic guides follow the connected scan. The original surface retains every source face and vertex. Optional soft-disc reconstructions interpolate between adjacent endplates without added bulging; they are hidden initially.'});
Object.assign(words.zh,{stabilizationProfile:'显示处理',recordingStabilization:'录制防抖',mildStabilization:'轻度平滑',mlStabilization:'ML 体姿显示防抖',stabilizationStrength:'防抖强度',stabilizationNote:'使用学习模型平滑体姿，关闭后可对比原始标定信号。回放采用固定悬浮锚点。',studyParameters:'行波与圆弧研究参数',smoothShading:'平滑表面光照',nativeSurfaceNote:'默认显示原始扫描。平滑光照保留全部源顶点与可见凹陷；仍可切换体素采样。',concavities:'可见牙槽凹陷',clearance:'最低离地高度',measuredNote:'体姿来自实测记录。局部尾部弯曲可选，属于推定。深度以数值显示。',methodsIntro:'运动分区沿扫描表面连通关系生成。原始表面保留全部源三角面与顶点。可选软骨重建在相邻端面之间连续插值，不添加鼓胀，初始隐藏。'});
Object.assign(words.en,{dentalNote:'Colors mark local visible crown, margin and surface-depression candidates on the source scan. Candidate IDs are display landmarks; internal tooth sockets and roots are unrecorded.',nativeSurfaceNote:'The native scan provides the base surface for adaptive interpolation. Additional preprocessed surface levels reach a 2B expansion, drawn in view-selected blocks. Full native detail and additional refinement require WebGL2.',volumeUnavailable:'WebGL2 is unavailable here. Showing the lighter processed scan preview; full native detail and live voxels remain available on compatible devices.'});
Object.assign(words.zh,{dentalNote:'颜色表示原始表面上局部可见牙冠、边缘与凹陷候选。候选编号仅作显示定位；源数据没有记录内部牙槽与牙根。',nativeSurfaceNote:'自适应插值以全部原始扫描三角面为基础。默认 2B 层级按视图分块绘制。完整原始精度及额外细分需要 WebGL2。',volumeUnavailable:'此环境未提供 WebGL2，正在显示较轻的处理后扫描预览；兼容设备可选完整原始精度和实时体素。'});
Object.assign(words.en,{dentalLandmarks:'Dental evidence & source landmarks',processingEvidence:'Stabilization & anatomy evidence',processingBody:'A fitted quaternion model smooths display orientation. Recording stabilization also handles isolated angular jumps; gentle smoothing keeps smaller corrections. Original angles, acceleration and depth remain available. Synthetic disturbance tests evaluate a display treatment, with no independent clean tracking ground truth.',modelEvidence:'Learned weights, source hash & processing limits',validationEvidence:'Validation & original-track comparison'});
Object.assign(words.zh,{dentalLandmarks:'牙部证据与原始表面定位',processingEvidence:'防抖与解剖证据',processingBody:'拟合后的四元数模型平滑显示体姿。录制防抖另处理孤立角度跳变，轻度模式保留较小校正。原始角度、加速度与深度保持可用。合成扰动测试评价显示处理效果，目前没有独立的无噪声运动追踪真值。',modelEvidence:'学习权重、源数据校验与处理范围',validationEvidence:'验证与原始轨迹对照'});
Object.assign(words.en,{dentalHeading:'DENTAL ANATOMY',dentalInvite:'Follow the crowns into the bone. Inspect the original surface at close range.',inspectDental:'Inspect dentition',dentalInspector:'Dental landmark inspector',dentalLandmark:'Native-surface landmark',nearDental:'Near side',farDental:'Opposite side',dentalScope:'Overlays follow visible surface relief. Socket interiors and tooth roots are unrecorded in this surface scan.',surfaceFinish:'Surface finish',refinedNormals:'Edge-aware smooth lighting',scanNormals:'Source scan lighting',smoothShading:'Smooth shading',stabilizationNote:'Learned orientation correction with continuous rotation interpolation and a fixed suspension anchor. Switch off to compare the calibrated source record.',processingBody:'A fitted quaternion model and continuous rotation interpolation smooth display orientation. Recording stabilization also handles isolated angular jumps. Original angles, acceleration and depth remain available. Synthetic disturbance tests evaluate the display treatment; no independent clean animal tracking ground truth is available.'});
Object.assign(words.zh,{dentalHeading:'牙部骨结构',dentalInvite:'从牙冠到牙槽缘，放大检查原始骨骼表面的细节。',inspectDental:'检查牙部结构',dentalInspector:'牙部原始表面定位',dentalLandmark:'原始表面位置',nearDental:'近侧观察',farDental:'另一侧观察',dentalScope:'叠色沿扫描可见的真实表面起伏分布。此表面扫描没有记录牙槽内部和牙根。',surfaceFinish:'表面光照',refinedNormals:'保留锐边的平滑光照',scanNormals:'原始扫描光照',smoothShading:'平滑着色',stabilizationNote:'学习模型校正体姿，连续插值旋转并固定悬浮锚点。关闭后可对比原始标定记录。',processingBody:'拟合后的四元数模型与连续旋转插值共同平滑体姿。录制防抖另处理孤立角度跳变。原始角度、加速度与深度保持可用。合成扰动测试评价显示效果，目前没有独立的无噪声动物运动追踪真值。'});
Object.assign(words.en,{loopRecording:'Replay recording automatically',kinematics:'Derived dive rates',kinematicsNote:'Derived from the 50 Hz record over a 0.2 s window. Positive depth rate is downward.'});
Object.assign(words.zh,{loopRecording:'自动回放实测记录',kinematics:'潜水运动参数',kinematicsNote:'以 50 Hz 原始记录的 0.2 秒时间窗计算。深度变化率向下为正。'});
Object.assign(words.en,{
 swimPose:'Swimming',standPose:'Standing',smartPose:'Smart locomotion',
 locomotionScope:'The 44-joint display rig combines axial bending with body pitch, roll and yaw. Smart locomotion alternates strokes and glides and responds to the water-speed control.',
 sensorHeading:'Record motion sensors',sensorNote:'Record the articulated model and all available device motion and orientation channels for up to 120 seconds. The recording stays on this device.',
 deviceSensorOptIn:'Include device sensors',sensorStart:'Start recording',sensorStop:'Stop recording',sensorDownload:'Download session · JSON',
 sensorDownloadTag:'Download dive channels · CSV',sampleFrames:'pose frames',sensorEvents:'device events',
 noDeviceData:'No device events received', sensorReady:'Recording ready', sensorActive:'Recording',
});
Object.assign(words.zh,{
 swimPose:'游泳',standPose:'直立',smartPose:'智能运动',
 locomotionScope:'44 个关节模拟躯干弯曲，并叠加整体俯仰、横滚和转向。智能运动随设定流速切换推进与滑行。',
 sensorHeading:'记录运动传感器',sensorNote:'可记录最多 120 秒的模型姿态及设备提供的运动和方向数据。记录仅保存在本设备。',
 deviceSensorOptIn:'记录设备传感器',sensorStart:'开始记录',sensorStop:'停止记录',sensorDownload:'下载记录 · JSON',
 sensorDownloadTag:'下载潜水实测通道 · CSV',sampleFrames:'帧模型姿态',sensorEvents:'个设备事件',
 noDeviceData:'尚无设备事件', sensorReady:'已完成记录', sensorActive:'正在记录',
});
const formatCount=n=>Number(n).toLocaleString('en-US');
const regionWords={head:'skull',mandible:'mandible',thorax:'thorax',lumbar:'lumbar',caudal:'caudal','forelimb-left':'leftFin','forelimb-right':'rightFin'};
const binaryGeometry=(buffer,prepared={})=>{
 const dv=new DataView(buffer),magic=new TextDecoder().decode(new Uint8Array(buffer,0,8));if(magic!=='ORCAENH1')throw new Error('Invalid articulated geometry');
 const nv=dv.getUint32(8,true),nf=dv.getUint32(12,true);if(buffer.byteLength!==16+27*nv+12*nf)throw new Error('Incomplete articulated geometry');
 let at=16;const rest=new Float32Array(buffer,at,nv*3);at+=12*nv;const normals=new Float32Array(buffer,at,nv*3);at+=12*nv;
 const indices=new Uint32Array(buffer,at,nf*3);at+=12*nf;const semantic=new Uint8Array(buffer,at,nv);at+=nv;const joints=new Uint8Array(buffer,at,nv);at+=nv;const regions=new Uint8Array(buffer,at,nv);
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(rest.slice(),3));geometry.setAttribute('normal',new THREE.BufferAttribute(normals.slice(),3));geometry.setAttribute('color',new THREE.BufferAttribute(prepared.colors||new Float32Array(nv*3),3));geometry.setIndex(new THREE.BufferAttribute(indices,1));
 const skull=prepared.skullIndices||[];if(!prepared.skullIndices)for(let i=0;i<indices.length;i+=3)if(semantic[indices[i]]>=1&&semantic[indices[i]]<=4)skull.push(indices[i],indices[i+1],indices[i+2]);
 return {geometry,rest,normals,indices,semantic,joints,regions,nv,nf,skullIndices:prepared.skullIndices||new Uint32Array(skull)};
};
function saveBlob(data,name,type){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),90000);}

export class OrcaStudio{
 constructor(options){
  Object.assign(this,options);this.language=options.language||'en';this.initializing=true;this.surfaceLoader=new SurfaceLoader();this.upright=false;this.clearance=1.2;this.lift=0;this.skullOnly=false;this.teeth=false;this.alveoli=false;this.discsVisible=false;this.nodesVisible=false;this.editing=false;this.selectedRegion=4;this.selectedNode=28;this.playing=false;this.quality='interactive';this.volumeLevel='full';this.mode='repaired';this.rawMode=false;this.cache=new Map();this.time=0;this.lastTick=0;this.dirty=true;this.chart=[];this.lastReadout=0;
  this.maskColors=false;this.maskBoundaries=false;this.anatomySelected=-1;this.maskSelected=-1;this.maskIsolate=false;this.concavities=false;this.boneStained=true;this.boneStainMix=1;this.stainFade=null;this.boneColor=new THREE.Color(WHITE_BONE);this.maskPalette=Array.from({length:44},(_,i)=>new THREE.Color().setHSL(.37+((i*.381966)%1)*.4,.58,.5+(i%3)*.07));
  this.gpuRig=this.renderer.compatibility?null:new GpuRig(44);if(this.gpuRig)this.gpuRig.uniforms.uBoneWhite.value.copy(this.boneColor);this.adaptivePixels=$('adaptive-pixels').checked;this.frameMs=16.7;this.lastPerformance=0;this.pixelRatio=this.renderer.getPixelRatio?.()||1;
  this.ground=new THREE.GridHelper(16,16,0x5a949a,0x345f68);this.ground.material.transparent=true;this.ground.material.opacity=.55;this.scene.add(this.ground);
  const floorGeometry=new THREE.PlaneGeometry(16,16);floorGeometry.rotateX(-Math.PI/2);this.floor=new THREE.Mesh(floorGeometry,new THREE.MeshBasicMaterial({color:0x2c5860,transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide}));this.floor.position.y=-.002;this.scene.add(this.floor);
  this.heightGuide=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0x8cc9c6,transparent:true,opacity:.8}));this.heightGuide.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(18),3));this.scene.add(this.heightGuide);
  this.bodyFrame=new THREE.Group();this.scene.add(this.bodyFrame);this.discGroup=new THREE.Group();this.bodyFrame.add(this.discGroup);this.nodeGroup=new THREE.Group();this.bodyFrame.add(this.nodeGroup);this.maskGroup=new THREE.Group();this.bodyFrame.add(this.maskGroup);this.measured=new MeasuredMotion();this.stabilizer=new MotionStabilizer();this.playbackRate=1;
  this.motionSensors=new MotionSensors({
   onStatus:(session,elapsed,active)=>this.updateSensorStatus(session,elapsed,active),
   onFrame:()=>this.sensorFrame(),
  });
  this.bodyAngles=new THREE.Euler(0,0,0,'YXZ');
  this.placementRotation=new THREE.Matrix4();
  this.placementBox=new THREE.Box3();
  this.volume=new VoxelVolume({scene:this.bodyFrame,renderer:this.renderer,onProgress:p=>this.onBusy(this.t('loadingVoxels'),p)});this.bindControls();this.translate();
 }
 t(key){if(key==='exportPose'&&this.detailSurface?.level!=='native'&&this.detailSurface)return this.language==='zh'?'导出当前姿态 · 原始精度 STL':'Export current pose · native STL';return words[this.language][key]||words.en[key]||key;}
 async loadFinish(data){
  data.sourceNormals=data.normals;
  const entry=this.finishMeta?.assets[data.key];if(!entry)return;if(entry.sourceGeometrySha256!==this.manifest.assets[data.key].sha256)throw new Error('Surface finish belongs to a different scan');
  try{
   const response=await fetch(entry.url);if(!response.ok)throw new Error('Surface finish unavailable');
   const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   if(bytes.byteLength!==entry.bytes||entry.vertices!==data.nv)throw new Error('Surface finish size differs');
   if(crypto.subtle){const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(v=>v.toString(16).padStart(2,'0')).join('');if(sum!==entry.sha256)throw new Error('Surface finish integrity differs');}
   const delta=new Int8Array(bytes),normals=new Float32Array(data.normals.length);for(let i=0;i<normals.length;i+=3){const x=data.sourceNormals[i]+delta[i]*entry.deltaScale,y=data.sourceNormals[i+1]+delta[i+1]*entry.deltaScale,z=data.sourceNormals[i+2]+delta[i+2]*entry.deltaScale,n=Math.hypot(x,y,z)||1;normals[i]=x/n;normals[i+1]=y/n;normals[i+2]=z/n;}data.finishedNormals=normals;this.applyFinish(data);
  }catch(error){console.warn(error.message);}
 }
 applyFinish(data=this.data){
  if(!data)return;data.normals=$('surface-finish').value==='refined'&&data.finishedNormals?data.finishedNormals:data.sourceNormals||data.normals;
  data.geometry.attributes.normal.array.set(data.normals);data.geometry.attributes.normal.needsUpdate=true;this.dirty=true;
 }
 setupDentalInspector(){
  if(!this.dentalMeta)return;const select=$('dental-landmark'),value=select.value;
  const row=this.language==='zh'?{'upper-near':'上颌 · 近侧','upper-far':'上颌 · 远侧','lower-near':'下颌 · 近侧','lower-far':'下颌 · 远侧'}:{'upper-near':'Upper · near side','upper-far':'Upper · far side','lower-near':'Lower · near side','lower-far':'Lower · far side'};
  select.replaceChildren(new Option(this.language==='zh'?'完整可见齿列':'All visible dental landmarks','all'),...this.dentalMeta.candidates.map(c=>new Option(`${row[c.row]} · ${c.id.split('-').at(-1)}`,c.id)));select.value=value||'all';
  const c=this.dentalMeta.candidates.find(c=>c.id===select.value),zh=this.language==='zh';
  $('dental-inspection-readout').textContent=c?(zh?`${row[c.row]} · 表面候选 ${c.id.split('-').at(-1)}。${c.visibleConcavityVertices>0?'原始网格存在局部凹陷证据。':'此位置没有足够的凹陷证据。'}`:`${row[c.row]} · surface landmark ${c.id.split('-').at(-1)}. ${c.visibleConcavityVertices>0?'Localized recess evidence is present on the native mesh.':'Insufficient visible recess evidence at this landmark.'}`):(zh?'选择一处原始表面定位，放大检查牙冠、牙槽缘和可见凹陷。':'Choose a native-surface landmark to inspect the crown, alveolar margin and visible recess.');
 }
 async inspectDental(side='near'){
  if(!this.dentalMeta)return;
  this.playing=false;$('motion-play').setAttribute('aria-pressed','false');this.time=0;this.solver.settings.mode='rest';this.recordedSample=null;this.solver.step(0,0,true);this.syncMeasuredControls();
  this.dentalInspection=true;if(!this.renderer.compatibility&&this.mode!=='original'&&this.mode!=='ultra')await this.loadSurface('original');else if(this.renderer.compatibility&&this.data?.key==='compat')await this.loadSurface('repaired');
  this.skullOnly=true;this.anatomySelected=-1;this.maskIsolate=false;this.maskColors=false;this.teeth=this.alveoli=this.concavities=true;
  for(const id of ['teeth-toggle','alveoli-toggle','concavity-toggle','skull-toggle'])$(id).setAttribute('aria-pressed','true');
  $('anatomy-select').value='-1';$('mask-isolate').setAttribute('aria-pressed','false');$('mask-toggle').setAttribute('aria-pressed','false');$('dental-inspector').open=true;
  this.setupDentalInspector();this.translate();this.updateColors();this.updateVisibility();this.updatePose();this.onFrame(side==='far'?'dental-far':'dental');this.viewport.scrollIntoView({block:'center',behavior:'smooth'});
 }
 async load(){
  const [response,dentalResponse,finishResponse]=await Promise.all([fetch('./assets/enhanced-manifest.json'),fetch('./assets/dental-anatomy/manifest.json'),fetch('./assets/surface-finish/manifest.json')]);
  if(!response.ok)throw new Error('Reconstruction metadata unavailable');this.manifest=await response.json();if(dentalResponse.ok)this.dentalMeta=await dentalResponse.json();if(finishResponse.ok)this.finishMeta=await finishResponse.json();
  this.solver=new PoseSolver(this.manifest);this.experience=new ExperienceExtensions(this);this.detailSurface=new DetailSurface(this);this.acoustics=new AcousticLink(this);this.acoustics.load().catch(error=>this.acoustics.error(error));this.solver.settings.mode='rest';document.querySelectorAll('[data-motion]').forEach(b=>b.classList.toggle('active',b.dataset.motion==='rest'));this.makeDiscs();this.makeNodes();this.makeRegionHandles();this.populateSelectors();this.translate();
  if(this.renderer.compatibility)this.rendererNotice='volumeUnavailable';
  this.openingPreview=true;await this.loadSurface('repaired');this.openingPreview=false;this.viewport.dataset.surfacePreparation=this.surfaceLoader.worker?'worker':'main-fallback';this.viewport.dataset.nativePreparation=this.renderer.compatibility?'unsupported':'preparing';this.onPreviewReady?.(this.data);this.renderSummary();
  const measured=(async()=>{try{await this.measured.load();await this.stabilizer.load(this.measured);this.setupMeasured();}catch(error){$('measured-readout').textContent=error.message;$('recorded-motion').disabled=true;}})();
  if(!this.renderer.compatibility){
   this.backgroundLoading=true;
   try{await this.loadSurface('original',{background:true});if(this.renderer.compileAsync)await this.renderer.compileAsync(this.scene,this.camera);await new Promise(resolve=>requestAnimationFrame(resolve));if(this.data?.key==='originalRig'&&this.data.nf===2486130){this.viewport.dataset.nativePreparation='ready';this.viewport.dataset.nativeFaces=String(this.data.nf);this.onNativeReady?.(true);this.detailSurface.selectDefault();}else{this.viewport.dataset.nativePreparation='superseded';this.onNativeReady?.(false);}}
   catch(error){console.warn('Original display preparation failed',error);this.openingPreview=true;await this.loadSurface('repaired',{background:true});this.openingPreview=false;this.viewport.dataset.nativePreparation='failed';this.onNativeFailure?.(error);}
   finally{this.backgroundLoading=false;}
  }else this.onNativeReady?.(false);
  await measured;this.initializing=false;this.experience?.enable();this.detailSurface?.ready();$('open-dental').disabled=false;$('recorded-motion').disabled=!this.measured.data;
 }
 async loadSurface(mode,{background=false}={}){
  if(!this.manifest)return;
  if(this.manifest.assetRecovery?.voxelRenderingAvailable===false&&['ultra','volume','voxel'].includes(mode)){
   $('surface-mode').value=this.mode;
   this.onToast(this.language==='zh'?'旧版体素渲染档案暂不可用。':'Legacy voxel rendering files are temporarily unavailable.');
   return;
  }
  if((mode==='original'||mode==='ultra')&&this.renderer.compatibility){$('surface-mode').value=this.mode;this.onToast(this.t('needsWebGL'));return;}

  if(mode==='volume'&&this.renderer.compatibility){this.rendererNotice='volumeUnavailable';$('surface-mode').value='voxel';this.onToast(this.t('volumeUnavailable'));mode='voxel';}
  this.detailSurface?.changingSurface(mode);
  const loadTicket=(this.surfaceTicket||0)+1;this.surfaceTicket=loadTicket;this.volume.ticket++;
  $('open-dental').disabled=true;this.onBusy(this.t(mode==='original'?'loadingOriginal':mode==='repaired'?'loading':'loadingVoxels'),0);
  const key=mode==='ultra'?'ultra200M':mode==='original'?'originalRig':mode==='repaired'?(this.openingPreview||(this.renderer.compatibility&&!this.dentalInspection)?'compat':'repaired'):(mode==='voxel'&&this.quality==='full'&&!this.renderer.compatibility?'voxelFull':this.renderer.compatibility?'voxelCompat':'voxelSurface');
  try{
   let d=this.cache.get(key);if(!d){
    const prepared=await this.surfaceLoader.load(key,this.manifest,this.dentalMeta,this.finishMeta,this.boneColor.toArray(),p=>{this.onPreparation?.(p,background);if(!background)this.onBusy(this.t('loading'),p.fraction*100);});
    d=binaryGeometry(prepared.buffer,prepared);d.key=key;d.sourceNormals=d.normals;d.finishedNormals=prepared.finishedNormals;d.dentalEvidence=prepared.dentalEvidence;d.jointBounds=prepared.jointBounds;d.stainColors=prepared.stainColors;d.crownBinding=prepared.crownBinding;d.boundaryPairs=prepared.boundaryPairs;d.colorState=null;this.applyFinish(d);if(this.gpuRig)this.gpuRig.bindGeometry(d.geometry,d.joints);this.cache.set(key,d);
   }
   if(loadTicket!==this.surfaceTicket)return;
   if(this.data!==d&&this.maskLine){this.maskGroup.remove(this.maskLine);this.maskLine.geometry.dispose();this.maskLine.material.dispose();this.maskLine=null;}
   this.experience?.prepareSurface(d);this.data=d;this.applyFinish(d);this.mode=mode;this.rawMode=false;$('surface-mode').value=mode;$('voxel-quality').hidden=mode!=='voxel';$('volume-level').hidden=mode!=='volume';$('voxel-quality').disabled=mode!=='voxel';$('wireframe').disabled=mode==='volume';$('smooth-shading').disabled=mode==='volume';$('surface-finish').disabled=mode==='volume';$('voxel-quality').value=this.quality;$('volume-level').value=this.volumeLevel;
   this.volume.visible=false;if(mode==='ultra'||mode==='original'||(mode==='voxel'&&this.quality==='full'))this.volume.clear();this.solver.step(0,this.time,true);this.updateColors();this.updatePose();this.onGeometry(d.geometry,background);this.mesh=this.getMesh();this.bodyFrame.add(this.mesh);this.mesh.visible=true;this.mesh.material.vertexColors=true;this.mesh.material.color.setHex(0xffffff);this.mesh.material.needsUpdate=true;this.mesh.frustumCulled=false;if(this.gpuRig)this.gpuRig.attach(this.mesh.material);this.updateDisplayPlacement();this.updateVisibility();
   await this.loadMaskBoundaries(d).catch(error=>console.warn('Mask edges unavailable',error));if(loadTicket!==this.surfaceTicket)return;
   if(mode==='volume'){
    try{const ok=await this.volume.loadLevel(this.volumeLevel);if(loadTicket!==this.surfaceTicket)return;if(ok){this.rendererNotice=null;this.volume.visible=true;this.mesh.visible=false;this.updateDisplayPlacement();this.volume.update(this,this.camera);if(this.renderer.compileAsync)await this.renderer.compileAsync(this.scene,this.camera);}}
    catch(error){console.error('Live voxels unavailable',error);this.rendererNotice='volumeFallback';this.volume.clear();this.mode='voxel';$('wireframe').disabled=false;$('surface-mode').value='voxel';$('voxel-quality').hidden=false;$('volume-level').hidden=true;this.volume.visible=false;this.mesh.visible=true;this.onToast(error.message);}
   }
   if(loadTicket!==this.surfaceTicket)return;this.onBusy(null);this.onStatus();this.dirty=true;for(const [cachedKey,cached] of this.cache){if(cached!==this.data&&cached.nv>500000){cached.geometry.dispose();this.cache.delete(cachedKey);}}this.renderSummary();if(!background)this.onFrame('side');$('open-dental').disabled=this.initializing;
  }catch(error){$('open-dental').disabled=false;this.onBusy(null);throw error;}
 }
 translate(){
  this.syncBoneFinish();this.detailSurface?.translate();this.acoustics?.translate();
  document.querySelectorAll('[data-studio-i18n]').forEach(el=>el.textContent=this.t(el.dataset.studioI18n));this.renderNotice();this.setupDentalInspector();
  for(const button of document.querySelectorAll('.locomotion-presets [data-motion]')){
   button.setAttribute('aria-pressed',String(button.dataset.motion===this.solver?.settings.mode));
  }
  $('record-sensors').textContent=this.t(this.motionSensors.recording?'sensorStop':'sensorStart');
  $('motion-play').textContent=this.t(this.playing?'pause':'play');$('motion-state').textContent=this.t(this.playing?'playing':'paused');
  $('orientation-toggle').textContent=this.t('upright');$('orientation-toggle').setAttribute('aria-pressed',String(this.upright));$('float-toggle').setAttribute('aria-pressed',String(!this.upright));$('height-label').textContent=this.clearance.toFixed(2)+' m';
  if(this.manifest){this.populateSelectors();this.renderSummary();}this.experience?.translate();
 }
 renderNotice(){const note=$('renderer-note');note.hidden=!this.rendererNotice;note.textContent=this.rendererNotice?this.t(this.rendererNotice):'';}
 setLanguage(language){this.language=language;this.translate();}
 populateSelectors(){
  const current=String(this.selectedRegion),node=String(this.selectedNode);
  $('edit-region').replaceChildren(...this.manifest.regions.map(r=>new Option(this.t(regionWords[r.name]||r.name),r.id)));$('edit-region').value=current;
  $('node-select').replaceChildren(...this.manifest.nodes.map(n=>new Option(n.id>=4?n.name:this.t(regionWords[n.region]),n.id)));$('node-select').value=node;
  const maskValue=String(this.maskSelected);$('mask-select').replaceChildren(new Option(this.t('allMasks'),'-1'),...this.manifest.nodes.map(n=>new Option(n.id>=4?n.name:this.t(regionWords[n.region]),n.id)));$('mask-select').value=maskValue;
  for(const button of document.querySelectorAll('.region-handle')){const r=this.manifest.regions.find(x=>x.id===+button.dataset.region);button.setAttribute('aria-label',this.t(regionWords[r.name]));button.title=this.t(regionWords[r.name]);}
 }
 status(){
  if(this.detailSurface?.manifest&&this.detailSurface.level!=='native'&&this.data?.key==='originalRig'){const level=this.detailSurface.level==='2b'?'2B':this.detailSurface.manifest.levels.find(x=>x.id===this.detailSurface.level).triangles.toLocaleString();const triangles=Number(this.viewport.dataset.submittedTriangles||this.data.nf);return {label:this.language==='zh'?`${level} 预处理层级表面`:`${level} preprocessed hierarchical surface`,triangles,metric:`${triangles.toLocaleString()} ${this.language==='zh'?'当前提交三角面':'submitted triangles'}`};}

  const cells=this.mode==='volume'&&this.volume.visible&&this.volume.level?this.volume.level.gridCells:null;
  return{label:this.rawMode?(this.language==='zh'?'原始静态表面':'Original static surface'):cells?this.t('volumeMode'):(this.mode==='ultra'?(this.language==='zh'?'200M 场完整平滑表面':'Complete smooth 200M-field surface'):this.t(this.mode==='original'?'originalStatus':this.mode==='repaired'?'surfaceStatus':'voxelStatus'))+(this.renderer.compatibility?(this.language==='zh'?' · 兼容预览':' · compatibility LOD'):''),triangles:this.data?(this.data.geometry.index?.count||0)/3:0,metric:cells?`${formatCount(cells)} ${this.language==='zh'?'体素单元':'voxel cells'}`:null};
 }
 renderSummary(){
  if(!this.manifest)return;this.renderNotice();if(this.dentalMeta)$('dental-evidence-count').textContent=this.language==='zh'?`${this.dentalMeta.candidates.length} 个可见牙冠候选 · 局部牙槽缘与表面凹陷`:`${this.dentalMeta.candidates.length} visible crown candidates · local margins & surface recesses`;const v=this.mode==='ultra'&&this.manifest.ultraVoxel?this.manifest.ultraVoxel:this.manifest.voxel,r=this.manifest.repair;
  $('voxel-grid-label').textContent=`${this.language==='zh'?'源体素场':'Source voxel field'} · ${formatCount(v.gridCells)} ${this.language==='zh'?'单元':'cells'} · ${formatCount(v.occupiedCells)} ${this.language==='zh'?'占据':'occupied'} · ${v.dimensions.join(' × ')}`;
  $('repair-summary').textContent=this.language==='zh'?`源表面小孔边界边数 ${r.boundaryEdgesBefore} → ${r.boundaryEdgesAfter}；体素完整等值面闭合，边界边数为 0。${this.manifest.nodes.length} 个表面测地分区节点、${this.manifest.cartilage.length} 个连续推定软骨。原始三角面坐标保持不变；各清晰度共用牙冠与牙槽缘候选置信度。`:`Native surface small-hole repair: ${r.boundaryEdgesBefore} → ${r.boundaryEdgesAfter} boundary edges. The complete voxel isosurface is closed (zero boundary edges). ${this.manifest.nodes.length} surface-geodesic guides and ${this.manifest.cartilage.length} continuous inferred discs. Native face coordinates are preserved; visible dental candidates share one canonical confidence field.`;
  if(this.mode==='volume'&&this.volume.level){const l=this.volume.level;$('voxel-grid-label').textContent=`${formatCount(l.gridCells)} ${this.language==='zh'?'当前体素单元':'active voxel cells'} · ${l.dimensions.join(' × ')} · ${l.bricks.length} ${this.language==='zh'?'稀疏块':'sparse bricks'}`;}
  if(this.volume.manifest){const levels=this.volume.manifest.levels;for(const l of levels){const o=$('volume-level').querySelector(`[value="${l.id}"]`);if(o)o.textContent=(this.language==='zh'?{full:'完整',medium:'中等',low:'轻量'}[l.id]:{full:'Full',medium:'Medium',low:'Light'}[l.id])+` · ${formatCount(l.gridCells)}`;}const body=$('resolution-table-body');body.replaceChildren(...levels.map(l=>{const row=document.createElement('tr');for(const value of [this.language==='zh'?{full:'完整',medium:'中等',low:'轻量'}[l.id]:{full:'Full',medium:'Medium',low:'Light'}[l.id],formatCount(l.gridCells),(l.dimensions||l.gridDimensions||[]).join(' × '),`${l.stride}×`,`${((l.bytes+(l.dentalConfidence?.bytes||0))/1048576).toFixed(1)} MiB`]){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}return row;}));}
  $('download-voxel').hidden=this.manifest.assetRecovery?.voxelRenderingAvailable===false;$('download-voxel').href=v.url;$('download-voxel').download='Live_Orca_occupancy_'+v.gridCells+'_cells.bin.gz';
 }
 syncBoneFinish(){
  const zh=this.language==='zh';
  document.querySelectorAll('button[data-bone-finish]').forEach(b=>{const stained=b.dataset.boneFinish==='stained',active=stained===this.boneStained;b.setAttribute('aria-pressed',String(active));b.classList.toggle('active',active);b.textContent=stained?(zh?'一键染色':'Stain model'):(zh?'一键褪色 · 白模':'Fade to white');});
  const label=$('bone-finish-label');if(label)label.textContent=zh?'骨面染色':'BONE COLORATION';
  const note=$('bone-finish-note');if(note)note.textContent=zh?'象牙白骨面与暖褐色凹处，参考展品配色。':'Ivory bone with warm ochre recesses, inspired by the reference specimen.';
  this.viewport.dataset.boneFinish=this.boneStained?'stained':'white';
 }
 setBoneStain(enabled){
  this.boneStained=enabled;
  const to=Number(enabled);
  this.stainFade=matchMedia('(prefers-reduced-motion: reduce)').matches?null:{from:this.boneStainMix,to,elapsed:0};
  if(!this.stainFade)this.boneStainMix=to;
  for(const [key,id] of [['maskColors','mask-toggle'],['teeth','teeth-toggle'],['alveoli','alveoli-toggle'],['concavities','concavity-toggle']]){this[key]=false;$(id)?.setAttribute('aria-pressed','false');}
  this.syncBoneFinish();this.updateStainUniforms();this.updateColors();this.dirty=true;
 }
 updateStainUniforms(){
  const useAnalysis=this.maskColors||this.teeth||this.alveoli||this.concavities;
  const mix=useAnalysis?1:this.boneStainMix;
  if(this.gpuRig)this.gpuRig.uniforms.uBoneStainMix.value=mix;
  this.detailSurface?.setStainMix?.(mix);
  this.viewport.dataset.boneStainMix=this.boneStainMix.toFixed(3);
 }
 tickBoneFinish(dt){
  const fade=this.stainFade;
  if(!fade)return;
  fade.elapsed=Math.min(1,fade.elapsed+dt/1.25);
  const x=fade.elapsed;
  this.boneStainMix=THREE.MathUtils.lerp(fade.from,fade.to,x*x*(3-2*x));
  if(x===1)this.stainFade=null;
  if(this.gpuRig)this.updateStainUniforms();
  else this.updateColors();
 }
 updateColors(){
  if(!this.data)return;this.updateStainUniforms();
  const colorMix=this.gpuRig?(this.maskColors||this.teeth||this.alveoli||this.concavities?Number(this.boneStained):1):Math.round(this.boneStainMix*24)/24;
  const colorState=[colorMix,this.maskColors,this.maskSelected,this.teeth,this.alveoli,this.concavities].join('|');if(this.data.colorState===colorState)return;this.data.colorState=colorState;const colors=this.data.geometry.attributes.color.array,mixed=new THREE.Color(),tooth=new THREE.Color('#f2c65b'),socket=new THREE.Color('#7bc9ba'),recess=new THREE.Color('#8eadd0');
  for(let i=0;i<this.data.nv;i++){const sem=this.data.semantic[i],id=this.data.joints[i],c=mixed.copy(this.maskColors?this.maskPalette[id]:this.boneColor),w=this.data.dentalEvidence;if(!this.maskColors&&colorMix>0&&this.data.stainColors){const q=this.data.stainColors;c.setRGB(STAIN_LINEAR[q[i*3]],STAIN_LINEAR[q[i*3+1]],STAIN_LINEAR[q[i*3+2]]).lerp(this.boneColor,1-colorMix);}const tw=this.teeth&&w?w[i*3]/255*.52:0,aw=this.alveoli&&w?w[i*3+1]/255*.52:0,cw=this.concavities&&w?w[i*3+2]/255*.52:0;c.lerp(tooth,tw).lerp(socket,aw).lerp(recess,cw);const dim=this.maskColors&&this.maskSelected>=0&&id!==this.maskSelected ? .28 : 1;colors[i*3]=c.r*dim;colors[i*3+1]=c.g*dim;colors[i*3+2]=c.b*dim;}
  this.data.geometry.attributes.color.needsUpdate=true;
 }
 updateVisibility(){
  if(!this.data||this.rawMode)return;this.detailSurface?.beforeVisibility();const d=this.data;d.visibleFaceIds=null;let visibleIndex=d.indices;
  if(this.anatomySelected>=0||this.skullOnly||(this.maskIsolate&&this.maskSelected>=0)){const out=[],faceIds=[];for(let f=0;f<d.indices.length;f+=3){const i=d.indices[f];if(this.anatomySelected>=0&&d.regions[i]!==this.anatomySelected)continue;if(this.skullOnly&&(d.semantic[i]<1||d.semantic[i]>4))continue;if(this.maskIsolate&&this.maskSelected>=0&&d.joints[i]!==this.maskSelected)continue;out.push(d.indices[f],d.indices[f+1],d.indices[f+2]);faceIds.push(f/3);}visibleIndex=new Uint32Array(out);d.visibleFaceIds=new Uint32Array(faceIds);}
  if(d.geometry.index.array!==visibleIndex)d.geometry.setIndex(new THREE.BufferAttribute(visibleIndex,1));this.detailSurface?.readout();
  this.discGroup.visible=this.discsVisible&&this.anatomySelected<0&&!this.skullOnly&&!(this.maskIsolate&&this.maskSelected>=0);this.nodeGroup.visible=this.nodesVisible&&!this.skullOnly;this.maskGroup.visible=this.maskBoundaries;
  if(this.maskLine){const ids=[];for(let e=0;e<d.boundaryPairs.length;e+=2){const a=d.boundaryPairs[e],b=d.boundaryPairs[e+1],j=d.joints[a];if(this.anatomySelected>=0&&d.regions[a]!==this.anatomySelected)continue;if(this.skullOnly&&(d.semantic[a]<1||d.semantic[a]>4))continue;if(this.maskIsolate&&this.maskSelected>=0&&j!==this.maskSelected)continue;ids.push(e,e+1);}this.maskLine.geometry.setIndex(ids);}
  for(const button of document.querySelectorAll('.region-handle'))button.hidden=!this.editing||(this.skullOnly&&![0,1].includes(+button.dataset.region));
  this.onStatus();this.dirty=true;
 }
 displayJointBounds(){return this.volume.visible&&this.volume.jointBounds?this.volume.bounds(this.experience?.profile):this.detailSurface?.bounds()||this.data.jointBounds;}
 visibleJointIds(view){if(this.anatomySelected>=0)return new Set(this.manifest.nodes.filter(n=>n.regionId===this.anatomySelected).map(n=>n.id));if(this.maskIsolate&&this.maskSelected>=0)return new Set([this.maskSelected]);if(view==='head'||this.skullOnly)return new Set([0,1]);return null;}
 getBounds(view){
  if(view==='dental'||view==='dental-far'){const b=dentalBounds(this.dentalMeta.candidates,$('dental-landmark').value);if(b){const box=new THREE.Box3();for(const id of b.joints)for(let i=0;i<8;i++){const p=worldPoint(this.solver.transform([i&1?b.max[0]:b.min[0],i&2?b.max[1]:b.min[1],i&4?b.max[2]:b.min[2]],id),this.upright);box.expandByPoint(new THREE.Vector3(...p).applyQuaternion(this.bodyFrame.quaternion).add(this.bodyFrame.position));}return box;}}
  let box;if(this.rawMode){box=this.getMesh().geometry.boundingBox.clone().translate(this.getMesh().position);}
  else if(this.data){const b=posedBounds(this.displayJointBounds(),this.solver,this.upright,this.visibleJointIds(view));box=new THREE.Box3(new THREE.Vector3(...b.min),new THREE.Vector3(...b.max));box.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(this.bodyFrame.quaternion));box.translate(this.bodyFrame.position);}
  else return new THREE.Box3(new THREE.Vector3(-5,0,-1),new THREE.Vector3(5,4,1));
  if(this.solver?.settings.mode==='recorded'&&view!=='head'){const replay=this.getReplayEnvelope();if(replay)box=new THREE.Box3(new THREE.Vector3(...replay.min),new THREE.Vector3(...replay.max)).translate(new THREE.Vector3(0,this.lift,0));}
  if(view!=='head'&&!this.skullOnly&&!(this.maskIsolate&&this.maskSelected>=0)){box.expandByPoint(new THREE.Vector3(box.min.x-.3,0,box.max.z+.5));box.expandByPoint(new THREE.Vector3(box.max.x+.3,0,box.min.z-.3));}
  return box;
 }
 viewVectors(view){
  if(view==='dental'||view==='dental-far')return {direction:new THREE.Vector3(0,.35,view==='dental-far'?-1:1).normalize(),up:new THREE.Vector3(0,1,0)};
  return{direction:this.upright?(view==='dorsal'?new THREE.Vector3(-1,.12,0).normalize():new THREE.Vector3(0,.12,1).normalize()):(view==='dorsal'?new THREE.Vector3(0,1,.001).normalize():new THREE.Vector3(0,.28,1).normalize()),up:!this.upright&&view==='dorsal'?new THREE.Vector3(0,0,-1):new THREE.Vector3(0,1,0)};
 }
 setOrientation(upright){
  this.upright=!!upright;this.dirty=true;this.solver?.step(0,this.time,true);if(this.rawMode)this.showOriginal(this.getMesh().geometry);else this.updatePose();this.translate();this.onFrame('side');
 }
 getReplayEnvelope(){
  if(this.solver.settings.mode!=='recorded'||!this.measured.data||!this.measured.clip)return null;
  const enabled=$('ml-stabilization').checked,strength=+$('stabilization-strength').value,profile=$('stabilization-profile').value,tail=$('recorded-tail').checked;
  const key=[this.measured.clip.id,this.upright,this.data.key,this.skullOnly,this.anatomySelected,this.maskIsolate,this.maskSelected,enabled,strength,profile,tail,this.solver.settings.jawDegrees,JSON.stringify([...this.solver.regionOffsets]),JSON.stringify([...this.solver.manualAngles])].join('|');
  if(this.replayEnvelopeKey===key)return this.replayEnvelope;
  const bounds=posedBounds(this.displayJointBounds(),this.solver,this.upright,this.visibleJointIds()),owner=this,rate=this.measured.meta.sampleRateHz*(enabled?4:1),first=Math.floor(this.measured.clip.start*rate),last=Math.ceil(this.measured.clip.end*rate),r=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-Math.PI/2),inverse=r.clone().invert();
  function* orientations(){for(let i=first;i<=last;i++){const raw=owner.measured.at(Math.min(owner.measured.clip.end,Math.max(owner.measured.clip.start,i/rate)));raw.relativeHeading=Math.atan2(Math.sin(raw.heading-owner.measured.initialHeading),Math.cos(raw.heading-owner.measured.initialHeading));const sample=owner.stabilizer.sample(raw,{enabled,strength,profile}),q=new THREE.Quaternion().fromArray(sample.displayQuaternion);if(owner.upright)q.premultiply(r).multiply(inverse);yield q.toArray();}}
  this.replayEnvelope=trackEnvelope(bounds,orientations(),{padding:(tail?this.solver.length*.2:0)+(enabled?this.solver.length*.015:0)});this.replayEnvelopeKey=key;return this.replayEnvelope;
 }
 updateDisplayPlacement(){
  if(!this.solver)return;const b=this.rawMode?{min:this.getMesh().geometry.boundingBox.min.toArray(),max:this.getMesh().geometry.boundingBox.max.toArray()}:posedBounds(this.displayJointBounds(),this.solver,this.upright,this.visibleJointIds());const box=this.placementBox;box.min.fromArray(b.min);box.max.fromArray(b.max);
  box.applyMatrix4(this.placementRotation.makeRotationFromQuaternion(this.bodyFrame.quaternion));
  box.min.x+=this.bodyFrame.position.x;box.max.x+=this.bodyFrame.position.x;
  box.min.z+=this.bodyFrame.position.z;box.max.z+=this.bodyFrame.position.z;
  b.min=box.min.toArray();b.max=box.max.toArray();this.localBounds=b;
  this.metresPerUnit=this.experience?.profile.displayMetresPerUnit||this.solver.settings.bodyLength/this.solver.length;const replay=this.getReplayEnvelope();this.lift=liftForClearance(replay?replay.min[1]:b.min[1],this.clearance,this.metresPerUnit);const mesh=this.getMesh();if(mesh)mesh.position.y=0;this.discGroup.position.y=this.nodeGroup.position.y=this.maskGroup.position.y=0;this.bodyFrame.position.y=this.lift;
  const actual=Math.max(0,b.min[1]+this.lift);$('height-label').textContent=(replay?this.clearance:actual*this.metresPerUnit).toFixed(2)+' m';this.viewport.dataset.actualClearanceMetres=String(actual*this.metresPerUnit);this.viewport.dataset.suspension=replay?'fixed-recording-envelope':'static-clearance';const guide=replay||b,x=guide.min[0]-.26,z=guide.max[2]+.35,h=replay?replay.min[1]+this.lift:actual,p=this.heightGuide.geometry.attributes.position;p.array.set([x,0,z,x,h,z,x-.12,0,z,x+.12,0,z,x-.12,h,z,x+.12,h,z]);p.needsUpdate=true;if(!this.heightAnchor)this.heightAnchor=new THREE.Vector3();this.heightAnchor.set(x,h*.5,z);
  this.viewport.dataset.clearanceMetres=this.clearance.toFixed(2);this.viewport.dataset.groundY='0';this.viewport.dataset.worldLift=this.lift.toFixed(5);
 }
 async loadMaskBoundaries(data){
  if(this.maskLine){this.maskGroup.remove(this.maskLine);this.maskLine.geometry.dispose();this.maskLine.material.dispose();this.maskLine=null;}
  const manifest=await this.volume.prepare();if(this.data!==data)return;const asset=manifest.surfaceMasks?.[data.key];if(!asset)return;if(!data.crownBinding&&asset.vertices!==data.nv)throw new Error('Mask and surface vertex counts differ');
  if(!data.boundaryPairs){const r=await fetch(asset.boundaryUrl);if(!r.ok)throw new Error('Mask edges unavailable');const b=await r.arrayBuffer();if(b.byteLength!==asset.boundaryBytes)throw new Error('Incomplete mask boundary payload');data.boundaryPairs=new Uint32Array(b);if(data.boundaryPairs.some(i=>i>=data.nv))throw new Error('Invalid mask vertex index');}
  if(this.data!==data)return;
  const pairs=data.boundaryPairs,p=new Float32Array(pairs.length*3),j=new Float32Array(pairs.length);for(let i=0;i<pairs.length;i++){p.set(data.rest.subarray(pairs[i]*3,pairs[i]*3+3),i*3);j[i]=data.joints[pairs[i]];}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('orcaJoint',new THREE.BufferAttribute(j,1));const material=new THREE.LineBasicMaterial({color:0x8bd5ce,transparent:true,opacity:.65,depthWrite:false});if(this.gpuRig)this.gpuRig.attach(material);this.maskLine=new THREE.LineSegments(g,material);this.maskLine.frustumCulled=false;this.maskGroup.add(this.maskLine);this.updateVisibility();
 }
 exportMask(){
  if(!this.data)return;const d=this.data,buffer=new ArrayBuffer(16+2*(d.nv+d.nf)),header=new DataView(buffer);new Uint8Array(buffer,0,8).set(new TextEncoder().encode('ORCAMSK1'));header.setUint32(8,d.nv,true);header.setUint32(12,d.nf,true);const vertices=new Uint16Array(buffer,16,d.nv),faces=new Uint16Array(buffer,16+2*d.nv,d.nf);vertices.set(d.joints);for(let f=0;f<d.nf;f++)faces[f]=d.joints[d.indices[f*3]];saveBlob(buffer,`Live_Orca_${d.key}_segment_masks.bin`,'application/octet-stream');
 }
 makeDiscs(){
  this.discMeshes=this.manifest.cartilage.map(d=>{const disc=makeSoftDisc(d);this.discGroup.add(disc.mesh);return disc;});
 }
 makeNodes(){
  const count=this.manifest.nodes.length;this.nodeLines=new THREE.BufferGeometry();this.nodeLines.setAttribute('position',new THREE.BufferAttribute(new Float32Array((count-1)*6),3));
  this.nodeGroup.add(new THREE.LineSegments(this.nodeLines,new THREE.LineBasicMaterial({color:0x69dac3,transparent:true,opacity:.65})));
  this.nodePoints=new THREE.BufferGeometry();this.nodePoints.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));this.nodeGroup.add(new THREE.Points(this.nodePoints,new THREE.PointsMaterial({color:0xa8f2d7,size:5,sizeAttenuation:false})));
  this.forceLines=new THREE.BufferGeometry();this.forceLines.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*6),3));this.nodeGroup.add(new THREE.LineSegments(this.forceLines,new THREE.LineBasicMaterial({color:0xc6be79,transparent:true,opacity:.8})));
 }
 makeRegionHandles(){
  this.handles=this.manifest.regions.map(region=>{
   const button=document.createElement('button');button.type='button';button.className='region-handle';button.dataset.region=region.id;button.hidden=true;button.textContent='';$('handle-layer').append(button);
   button.addEventListener('pointerdown',event=>{
    if(!this.editing)return;event.preventDefault();event.stopPropagation();this.selectedRegion=region.id;$('edit-region').value=region.id;this.syncRegionInputs();
    this.drag={id:region.id,start:[event.clientX,event.clientY],offset:[...this.solver.offset(region.id)]};button.setPointerCapture(event.pointerId);this.controls.enabled=false;
   });
   button.addEventListener('pointermove',event=>{
    if(!this.drag||this.drag.id!==region.id)return;event.preventDefault();
    const amount=(this.camera.top-this.camera.bottom)/this.camera.zoom/this.viewport.clientHeight,dx=(event.clientX-this.drag.start[0])*amount,dy=-(event.clientY-this.drag.start[1])*amount;
    const right=new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld,0),up=new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld,1),world=right.multiplyScalar(dx).addScaledVector(up,dy);
    const delta=this.upright?[-world.y,world.x,world.z]:world.toArray();const offset=this.drag.offset.map((v,i)=>clamp(v+delta[i],-.12*this.solver.length,.12*this.solver.length));this.solver.regionOffsets.set(String(region.id),offset);this.syncRegionInputs();this.dirty=true;
   });
   const stop=()=>{this.drag=null;this.controls.enabled=true;};button.addEventListener('pointerup',stop);button.addEventListener('pointercancel',stop);
   return{region,button};
  });
 }
 updatePose(){
  if(!this.data||this.rawMode)return;const s=this.solver,g=this.data.geometry;
  if(this.gpuRig)this.gpuRig.update(s,this.upright);else{s.deform(this.data.rest,this.data.normals,this.data.joints,g.attributes.position.array,g.attributes.normal.array,this.upright);g.attributes.position.needsUpdate=true;g.attributes.normal.needsUpdate=true;}
  if(this.discsVisible)for(const disc of this.discMeshes)poseSoftDisc(disc,s,this.upright);
  this.updateMeasuredFrame();
  const np=this.nodePoints.attributes.position.array,nl=this.nodeLines.attributes.position.array,fl=this.forceLines.attributes.position.array;let edge=0;
  const maxForce=Math.max(1,...s.forces.map(f=>length(f)));
  this.manifest.nodes.forEach((node,i)=>{const point=worldPoint(s.transforms[node.id].position,this.upright);np.set(point,i*3);if(node.parent!==null){nl.set(worldPoint(s.transforms[node.parent].position,this.upright),edge);nl.set(point,edge+3);edge+=6;}
   fl.set(point,i*6);const force=worldPoint(s.forces[node.id],this.upright);fl.set(point.map((v,k)=>v+.8*force[k]/maxForce),i*6+3);
  });this.nodePoints.attributes.position.needsUpdate=true;this.nodeLines.attributes.position.needsUpdate=true;this.forceLines.attributes.position.needsUpdate=true;
  if(this.maskLine&&!this.gpuRig&&this.data.boundaryPairs){const a=this.maskLine.geometry.attributes.position;for(let i=0;i<this.data.boundaryPairs.length;i++){const v=this.data.boundaryPairs[i]*3;a.array.set(g.attributes.position.array.subarray(v,v+3),i*3);}a.needsUpdate=true;}
  this.updateDisplayPlacement();
  this.poseRevision=(this.poseRevision||0)+1;this.viewport.dataset.poseRevision=String(this.poseRevision);this.viewport.dataset.motionTime=this.time.toFixed(3);this.viewport.dataset.surface=this.mode;this.viewport.dataset.activeVoxelCells=String(this.volume.visible?this.volume.level?.gridCells||0:0);this.viewport.dataset.skullOnly=String(this.skullOnly);this.viewport.dataset.upright=String(this.upright);this.viewport.dataset.motionMode=s.settings.mode;
 }
 updateHandles(){
  if(!this.editing||!this.solver)return;this.camera.updateMatrixWorld();
  for(const {region,button} of this.handles){if(button.hidden)continue;const nodes=this.manifest.nodes.filter(n=>n.regionId===region.id);if(!nodes.length)continue;
   const p=[0,0,0];nodes.forEach(n=>this.solver.transforms[n.id].position.forEach((v,i)=>p[i]+=v/nodes.length));const v=new THREE.Vector3(...worldPoint(p,this.upright));v.applyQuaternion(this.bodyFrame.quaternion).add(this.bodyFrame.position);v.project(this.camera);
   button.style.left=((v.x+1)*.5*this.viewport.clientWidth)+'px';button.style.top=((1-v.y)*.5*this.viewport.clientHeight)+'px';button.classList.toggle('selected',region.id===this.selectedRegion);
  }
 }
 tick(timestamp,rendering=true){
  if(!this.solver||!this.data)return;const frameElapsed=this.lastTick?timestamp-this.lastTick:0,dt=Math.min(.1,Math.max(0,frameElapsed/1000));this.lastTick=timestamp;this.tickBoneFinish(dt);
  if(this.playing&&!this.rawMode){this.time+=(this.solver.settings.mode==='recorded'?Math.max(0,frameElapsed/1000)*this.playbackRate:dt);let rewound=false;
   if(this.solver.settings.mode==='recorded'&&$('motion-loop').checked&&this.measured.clip){
    const duration=this.measured.clip.end-this.measured.clip.start;
    if(duration>0&&this.time>=duration){this.time%=duration;rewound=true;this.chart=[];}
   }
   this.sampleMeasured();this.solver.step(rewound?0:dt,this.time,rewound);this.updatePose();}else if(this.dirty&&!this.rawMode){this.sampleMeasured();this.solver.step(0,this.time,true);this.updatePose();this.dirty=false;}
  this.motionSensors.sample(timestamp);
  this.updateHandles();this.experience?.tick(dt);this.acoustics?.tick(timestamp);
  if(this.heightAnchor){const p=this.heightAnchor.clone().project(this.camera),label=$('height-label'),x=(p.x+1)*.5*this.viewport.clientWidth;label.style.left=clamp(x,label.offsetWidth*1.15+8,this.viewport.clientWidth-8)+'px';label.style.top=clamp((1-p.y)*.5*this.viewport.clientHeight,20,this.viewport.clientHeight-100)+'px';}
  if(rendering&&frameElapsed>0&&frameElapsed<1000)this.frameMs=this.frameMs*.92+frameElapsed*.08;
  if(rendering&&timestamp-this.lastPerformance>1500){this.lastPerformance=timestamp;const fps=Math.round(1000/this.frameMs);this.viewport.dataset.fps=String(fps);$('performance-readout').textContent=`${this.renderer.compatibility?'Canvas preview':this.volume.visible?'GPU voxels':'GPU surface'} · ${fps} FPS · ${Math.round(this.pixelRatio*100)}% px`;if(this.adaptivePixels&&!this.renderer.compatibility){const next=fps<28?Math.max(1,this.pixelRatio*.85):fps>50?Math.min(Math.min(Math.max(window.devicePixelRatio,2),3),this.pixelRatio*1.08):this.pixelRatio;if(Math.abs(next-this.pixelRatio)>.02){this.pixelRatio=next;this.renderer.setPixelRatio(next);this.renderer.setSize(this.viewport.clientWidth,this.viewport.clientHeight,false);}}}
  if(timestamp-this.lastReadout>160){this.updateReadout();this.lastReadout=timestamp;}
 }
 beforeRender(inView=true){if(this.volume.visible)this.volume.update(this,this.camera);if(inView)this.detailSurface?.tick();}
 updateReadout(){
  if(!this.solver)return;const s=this.solver,id=this.selectedNode,f=length(s.forces[id]),v=length(s.velocities[id]),st=s.settings.waterSpeed>0?s.settings.frequency*s.settings.amplitude*s.settings.bodyLength/s.settings.waterSpeed:0;
  $('node-readout').textContent=`${this.t('node')} ${id} · ${this.t('speed')} ${v.toFixed(2)} m/s\n${this.t('drag')} ${f.toFixed(1)} N · ${this.t('torque')} ${s.driveTorques[id].toFixed(1)} N·m\n${s.settings.mode==='recorded'?'Measured orientation; local loads inferred':'St '+st.toFixed(3)} · ${this.manifest.nodes.length} ${this.language==='zh'?'推定节点':'estimated nodes'}`;
  const sample=this.recordedSample;
  $('measured-kinematics').hidden=!sample;
  if(sample){
   const rates=this.measured.rates(sample.seconds);
   if(rates){
    const zh=this.language==='zh', signed=n=>(n>0?'+':'')+n.toFixed(2);
    $('measured-rates').textContent=[
     `${zh?'深度变化率':'Depth rate'}  ${signed(rates.depth)} m/s`,
     `${zh?'俯仰变化率':'Pitch rate'}  ${signed(rates.pitch)} °/s`,
     `${zh?'横滚变化率':'Roll rate'}  ${signed(rates.roll)} °/s`,
     `${zh?'航向变化率':'Heading rate'}  ${signed(rates.heading)} °/s`,
     `${zh?'带通俯仰信号':'Filtered pitch'}  ${signed(sample.stroke*180/Math.PI)}°`,
     `${zh?'源采样点':'Source sample'}  ${formatCount(sample.sample+1)} / ${formatCount(this.measured.meta.samples)}`
    ].join('\n');
   }
  }
  const tail=s.transforms[this.manifest.axialNodeIds.at(-1)].position;this.chart.push(tail[1]);if(this.chart.length>140)this.chart.shift();
  const ctx=$('motion-chart').getContext('2d'),w=280,h=76;ctx.clearRect(0,0,w,h);ctx.strokeStyle='#35535d';ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.stroke();ctx.strokeStyle='#a6e2c8';ctx.lineWidth=1.5;ctx.beginPath();this.chart.forEach((y,i)=>{const x=i/139*w,py=h/2-y/2.5*h/2;i?ctx.lineTo(x,py):ctx.moveTo(x,py);});ctx.stroke();
 }
 setupMeasured(){
  const meta=this.measured.meta;
  $('recording-clip').replaceChildren(...meta.dives.map(d=>new Option(`${this.language==='zh'?'潜水':'Dive'} ${d.id} · ${(d.end-d.start).toFixed(1)} s · ${d.maxDepth.toFixed(1)} m`,d.id)));
  this.measured.select('14');$('recording-clip').value='14';$('download-measured-channels').disabled=false;this.syncMeasuredControls();this.dirty=true;$('measured-readout').textContent=this.language==='zh'?'已载入 50 Hz 实测记录 · 24 次潜水\n选择「实测回放」开始。':'50 Hz movement record ready · 24 dives\nSelect Recording to replay measured orientation.';
  $('recording-clip').addEventListener('change',()=>{this.measured.select($('recording-clip').value);this.time=0;this.chart=[];this.sampleMeasured();this.solver.step(0,this.time,true);this.updatePose();this.onFrame('side');this.dirty=true;this.syncMeasuredControls();});
  $('recording-time').addEventListener('input',()=>{this.time=+$('recording-time').value;this.sampleMeasured();this.solver.step(0,this.time,true);this.updatePose();this.dirty=true;});
  $('playback-rate').addEventListener('change',()=>{this.playbackRate=+$('playback-rate').value;});
  $('recorded-tail').addEventListener('change',()=>{this.replayEnvelopeKey=null;this.dirty=true;});
  const stabilize=()=>{this.replayEnvelopeKey=null;this.dirty=true;$('stabilization-strength-value').textContent=Math.round(+$('stabilization-strength').value*100)+'%';};$('ml-stabilization').addEventListener('change',stabilize);$('stabilization-strength').addEventListener('input',stabilize);$('stabilization-profile').addEventListener('change',()=>{$('stabilization-strength').value=$('stabilization-profile').value==='recording'?'1':'.7';stabilize();});
  $('stabilizer-status').textContent=this.stabilizer.available?(this.language==='zh'?'学习模型已载入 · 可切换原始记录':'Learned model ready · raw comparison available'):(this.language==='zh'?'模型不可用，保留原始体姿':'Model unavailable · using raw orientation');
 }
 syncMeasuredControls(){
  const active=this.solver?.settings.mode==='recorded';
  for(const id of ['wave-amplitude','wave-frequency','wave-length','arc-angle','node-dynamics','joint-stiffness','drag-gain'])$(id).disabled=active;
  for(const id of ['recording-clip','recording-time','playback-rate','recorded-tail','motion-loop'])$(id).disabled=!active||!this.measured.data;for(const id of ['ml-stabilization','stabilization-strength','stabilization-profile'])$(id).disabled=!active||!this.stabilizer.available;
  if(this.measured.clip)$('recording-time').max=this.measured.clip.end-this.measured.clip.start;
 }
 sampleMeasured(){
  if(this.solver.settings.mode!=='recorded'||!this.measured.data){this.recordedSample=null;return;}
  const sample=this.stabilizer.sample(this.measured.sample(this.time),{enabled:$('ml-stabilization').checked,strength:+$('stabilization-strength').value,profile:$('stabilization-profile').value});this.recordedSample=sample;this.solver.settings.recordedStroke=$('recorded-tail').checked?sample.stroke:0;
  if(sample.ended&&this.playing){this.playing=false;$('motion-play').setAttribute('aria-pressed','false');this.translate();}
 }
 updateMeasuredFrame(){
  this.bodyFrame.quaternion.identity();
  this.bodyFrame.position.x=0;this.bodyFrame.position.z=0;
  const mode=this.solver.settings.mode;
  const motion=locomotionFrame(mode,this.time,this.solver.settings);
  if(motion){
   this.bodyAngles.set(motion.roll,motion.yaw,motion.pitch);
   this.bodyFrame.quaternion.setFromEuler(this.bodyAngles);
   this.bodyFrame.position.x=motion.x;this.bodyFrame.position.z=motion.z;
  }
  const s=this.recordedSample;
  if(this.solver.settings.mode==='recorded'&&s){
   const yaw=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),s.relativeHeading),pitch=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-s.pitch),roll=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),-s.roll);
   this.bodyFrame.quaternion.copy(yaw).multiply(pitch).multiply(roll);if(s.displayQuaternion)this.bodyFrame.quaternion.fromArray(s.displayQuaternion);
   if(this.upright){const r=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-Math.PI/2);this.bodyFrame.quaternion.premultiply(r).multiply(r.clone().invert());}
   const deg=x=>(x*180/Math.PI).toFixed(1)+'°';
   $('measured-readout').textContent=`oo11_224b · 50 Hz · t ${s.seconds.toFixed(2)} s\n${this.language==='zh'?'深度':'Depth'} ${s.depth.toFixed(2)} m · Pitch ${deg(s.pitch)}\nRoll ${deg(s.roll)} · Heading ${deg(s.heading)}`;
   $('recording-time').value=Math.min(this.time,this.measured.clip.end-this.measured.clip.start);$('recording-time-value').textContent=this.time.toFixed(2)+' s';
   this.viewport.dataset.stabilizationProfile=s.stabilizationProfile;this.viewport.dataset.stabilizationLowConfidence=String(s.stabilizationLowConfidence);this.viewport.dataset.stabilization=s.stabilizationMode;this.viewport.dataset.stabilizationCorrectionDegrees=String(s.stabilizationCorrectionDegrees);$('stabilizer-status').textContent=(this.language==='zh'?(s.stabilizationMode==='raw'?'原始体姿':'学习模型 · 显示校正 '):(s.stabilizationMode==='raw'?'Raw orientation':'Learned model · correction '))+(s.stabilizationMode==='raw'?'':s.stabilizationCorrectionDegrees.toFixed(2)+'°')+(s.stabilizationLowConfidence?(this.language==='zh'?' · 标记区间':' · flagged interval'):'');this.viewport.dataset.measuredSample=String(s.sample);this.viewport.dataset.measuredDepth=String(s.depth);
  }
 }
 syncRegionInputs(){if(!this.solver)return;const off=this.solver.offset(this.selectedRegion);['x','y','z'].forEach((axis,i)=>{$('region-'+axis).value=off[i]/this.solver.length;$('region-'+axis+'-value').textContent=(off[i]/this.solver.length*100).toFixed(1)+'% L';});}
 async ensureRig(){if(this.rawMode)await this.loadSurface(this.mode);}
 sensorFrame(){
  if(!this.solver||!this.data||this.rawMode)return null;
  const solver=this.solver;
  const joints=solver.nodes.map(({id})=>[
   ...solver.transforms[id].position,solver.transforms[id].angle,solver.rates[id],
   ...solver.velocities[id],...solver.forces[id],solver.driveTorques[id],solver.dragTorques[id],
  ]);
  return [solver.settings.mode,this.time,this.upright,this.playing,this.bodyFrame.quaternion.toArray(),
   this.bodyFrame.position.toArray(),joints,this.recordedSample||null];
 }
 updateSensorStatus(session,elapsed,active){
  const record=$('record-sensors');
  record.textContent=this.t(active?'sensorStop':'sensorStart');
  record.setAttribute('aria-pressed',String(active));
  $('device-sensors').disabled=active;
  $('download-sensors').disabled=active;
  const events=session.device.motion.length+session.device.orientation.length;
  const device=session.device.requested?(events?' · '+events+' '+this.t('sensorEvents'):' · '+this.t('noDeviceData')):'';
  $('motion-sensor-status').textContent=this.t(active?'sensorActive':'sensorReady')+' · '+elapsed.toFixed(1)+' s · '+session.model.frames.length+' '+this.t('sampleFrames')+device;
 }
 async chooseMotion(mode){
  if(!this.solver||!this.data)return;
  await this.ensureRig();
  this.solver.settings.mode=mode;
  if(locomotionModes.has(mode)){
   this.time=0;
   this.upright=mode==='stand';
  }
  this.playing=locomotionModes.has(mode)||mode==='wave'||mode==='recorded';
  if(mode==='recorded'){this.time=0;this.solver.regionOffsets.clear();}
  this.syncMeasuredControls();
  this.sampleMeasured();
  this.solver.step(0,this.time,true);
  this.updatePose();
  this.onFrame('side');
  $('motion-play').setAttribute('aria-pressed',String(this.playing));
  document.querySelectorAll('[data-motion]').forEach(button=>button.classList.toggle('active',button.dataset.motion===mode));
  this.translate();
 }
 bindControls(){
  document.querySelectorAll('button[data-bone-finish]').forEach(b=>b.addEventListener('click',()=>this.setBoneStain(b.dataset.boneFinish==='stained')));
  const error=e=>this.onToast(e.message);
  const bindRange=(id,key,format)=>{$(id).addEventListener('input',async()=>{if(!this.solver)return;await this.ensureRig();this.solver.settings[key]=+$(id).value;$(id+'-value').textContent=format(+$(id).value);this.dirty=true;});};
  bindRange('wave-amplitude','amplitude',v=>v.toFixed(3));bindRange('wave-frequency','frequency',v=>v.toFixed(2)+' Hz');bindRange('wave-length','wavelength',v=>v.toFixed(2));bindRange('arc-angle','arcDegrees',v=>v+'°');bindRange('jaw-angle','jawDegrees',v=>v+'°');bindRange('water-speed','waterSpeed',v=>v.toFixed(1)+' m/s');bindRange('joint-stiffness','stiffness',v=>v.toFixed(2)+'×');bindRange('drag-gain','dragGain',v=>v.toFixed(3));
  document.querySelectorAll('[data-motion]').forEach(button=>{
   button.addEventListener('click',()=>this.chooseMotion(button.dataset.motion));
  });
  $('record-sensors').addEventListener('click',()=>{
   if(this.motionSensors.recording){this.motionSensors.stop();return;}
   if(!this.data)return;
   const definition={
    specimen:'MSNUP C-301',units:{position:'display units',velocity:'m/s',force:'N proxy',torque:'N m proxy'},
    rigNodes:this.solver.nodes.map(({id,name,parent})=>({id,name,parent})),
    modelDescription:'Reconstructed display rig and uncalibrated local load proxies',
    tagReplay:this.measured.meta?.source||null,
   };
   this.motionSensors.start({device:$('device-sensors').checked,definition});
  });
  $('download-sensors').addEventListener('click',()=>{
   if(this.motionSensors.last)saveBlob(JSON.stringify(this.motionSensors.last),'live-orca-motion-session.json','application/json');
  });
  $('download-measured-channels').addEventListener('click',()=>{
   if(this.measured.data)saveBlob(measuredClipCsv(this.measured),'orca-oo11_224b-dive-'+this.measured.clip.id+'-50Hz.csv','text/csv');
  });
  $('motion-play').addEventListener('click',async()=>{if(!this.solver)return;await this.ensureRig();if(this.solver.settings.mode==='rest'){this.solver.settings.mode=this.measured.data?'recorded':'wave';this.syncMeasuredControls();document.querySelectorAll('[data-motion]').forEach(x=>x.classList.toggle('active',x.dataset.motion===this.solver.settings.mode));}if(this.solver.settings.mode==='recorded'&&this.recordedSample?.ended)this.time=0;this.playing=!this.playing;$('motion-play').setAttribute('aria-pressed',String(this.playing));this.translate();});
  $('pose-reset').addEventListener('click',()=>{if(!this.solver)return;this.playing=false;this.solver.reset();this.solver.settings.mode='rest';this.solver.settings.jawDegrees=0;$('jaw-angle').value=0;$('jaw-angle-value').textContent='0°';$('joint-bend').value=0;$('joint-bend-value').textContent='0°';document.querySelectorAll('[data-motion]').forEach(x=>x.classList.toggle('active',x.dataset.motion==='rest'));$('motion-play').setAttribute('aria-pressed','false');this.dirty=true;this.syncMeasuredControls();this.syncRegionInputs();this.translate();});
  for(const [id,field] of [['teeth-toggle','teeth'],['alveoli-toggle','alveoli'],['concavity-toggle','concavities'],['skull-toggle','skullOnly'],['cartilage-toggle','discsVisible'],['nodes-toggle','nodesVisible']])$(id).addEventListener('click',async()=>{await this.ensureRig();this[field]=!this[field];this.dirty=true;$(id).setAttribute('aria-pressed',String(this[field]));this.updateColors();this.updateVisibility();if(field==='skullOnly')this.onFrame('side');if(field==='teeth'||field==='alveoli'||field==='concavities')this.onToast(this.t('dentalNote'));});
  $('orientation-toggle').addEventListener('click',()=>this.setOrientation(true));$('float-toggle').addEventListener('click',()=>this.setOrientation(false));
  const heightChanged=(value,format=true)=>{this.clearance=clamp(+value||0,0,5);$('float-height').value=this.clearance;if(format)$('float-height-number').value=this.clearance.toFixed(2);$('height-label').textContent=this.clearance.toFixed(2)+' m';this.updateDisplayPlacement();this.dirty=true;this.onFrame('side');};$('float-height').addEventListener('input',()=>heightChanged($('float-height').value));$('float-height-number').addEventListener('input',()=>{if($('float-height-number').value!=='')heightChanged($('float-height-number').value,false);});$('float-height-number').addEventListener('change',()=>heightChanged($('float-height-number').value));
  $('anatomy-select').addEventListener('change',()=>{this.anatomySelected=+$('anatomy-select').value;this.updateVisibility();this.updateDisplayPlacement();this.onFrame('side');});
  $('mask-toggle').addEventListener('click',async()=>{await this.ensureRig();this.maskColors=!this.maskColors;$('mask-toggle').setAttribute('aria-pressed',String(this.maskColors));this.updateColors();});$('mask-boundaries').addEventListener('click',async()=>{await this.ensureRig();this.maskBoundaries=!this.maskBoundaries;$('mask-boundaries').setAttribute('aria-pressed',String(this.maskBoundaries));this.updateVisibility();});
  $('mask-select').addEventListener('change',()=>{this.maskSelected=+$('mask-select').value;this.updateColors();this.updateVisibility();this.updateDisplayPlacement();if(this.maskIsolate)this.onFrame('side');});$('mask-isolate').addEventListener('click',()=>{if(this.maskSelected<0){this.maskSelected=this.selectedNode;$('mask-select').value=this.maskSelected;}this.maskIsolate=!this.maskIsolate;$('mask-isolate').setAttribute('aria-pressed',String(this.maskIsolate));this.updateVisibility();this.updateDisplayPlacement();this.onFrame('side');});$('export-mask').addEventListener('click',()=>this.exportMask());
  $('volume-level').addEventListener('change',()=>{this.volumeLevel=$('volume-level').value;this.loadSurface('volume').catch(error);});$('adaptive-pixels').addEventListener('change',()=>{this.adaptivePixels=$('adaptive-pixels').checked;if(!this.adaptivePixels&&!this.renderer.compatibility){this.pixelRatio=Math.min(Math.max(window.devicePixelRatio,2),3);this.renderer.setPixelRatio(this.pixelRatio);this.renderer.setSize(this.viewport.clientWidth,this.viewport.clientHeight,false);}});
  $('voxel-quality').addEventListener('change',()=>{if($('voxel-quality').value==='full'&&this.renderer.compatibility){$('voxel-quality').value='interactive';this.onToast(this.t('needsWebGL'));return;}this.quality=$('voxel-quality').value;this.loadSurface('voxel').catch(error);});
  $('surface-mode').addEventListener('change',()=>this.loadSurface($('surface-mode').value).catch(error));
  $('edit-regions').addEventListener('click',()=>{this.editing=!this.editing;$('edit-regions').setAttribute('aria-pressed',String(this.editing));this.updateVisibility();this.updateHandles();});
  $('edit-region').addEventListener('change',()=>{this.selectedRegion=+$('edit-region').value;this.syncRegionInputs();this.updateHandles();});
  ['x','y','z'].forEach((axis,i)=>$('region-'+axis).addEventListener('input',()=>{if(!this.solver)return;this.solver.setOffset(this.selectedRegion,i,+$('region-'+axis).value*this.solver.length);this.syncRegionInputs();this.dirty=true;}));
  $('node-dynamics').addEventListener('change',()=>{this.solver.settings.dynamics=$('node-dynamics').checked;this.dirty=true;});
  $('node-select').addEventListener('change',()=>{this.selectedNode=+$('node-select').value;const degrees=this.solver.manualAngles[this.selectedNode]*180/Math.PI;$('joint-bend').value=degrees;$('joint-bend-value').textContent=degrees.toFixed(1)+'°';this.updateReadout();});
  $('joint-bend').addEventListener('input',()=>{if(!this.solver)return;this.solver.manualAngles[this.selectedNode]=+$('joint-bend').value*Math.PI/180;$('joint-bend-value').textContent=$('joint-bend').value+'°';this.dirty=true;});
  $('export-rig').addEventListener('click',()=>{if(!this.solver)return;const data=this.solver.export(this.upright);data.measuredBodySample=this.recordedSample||null;data.measuredSource=this.measured.meta?.source||null;data.localArticulation='Surface-geodesic guide masks; local angles inferred from filtered tag pitch, not per-vertebra measurements';data.regionOffsets=Object.fromEntries(this.solver.regionOffsets);data.display={groundY:0,minimumClearanceMetres:this.clearance,worldLift:this.lift,metresPerDisplayUnit:this.metresPerUnit,suspension:this.solver.settings.mode==='recorded'?'fixed-recording-envelope':'static-clearance',stabilization:this.recordedSample?.stabilizationMode||null};data.bodyFrameQuaternion=this.bodyFrame.quaternion.toArray();data.velocityFrame='Local reconstructed skeletal velocity; excludes measured whole-body rotation and translation';for(const node of data.nodes){const point=new THREE.Vector3(...node.worldPosition).applyQuaternion(this.bodyFrame.quaternion);point.add(this.bodyFrame.position);node.worldPosition=point.toArray();node.localQuaternion=node.quaternion;const angle=this.solver.transforms[node.id].angle-(this.upright?Math.PI/2:0);node.quaternion=this.bodyFrame.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),angle)).toArray();}data.reconstruction=this.manifest;data.originalSTLSHA256=this.sourceMeta.sha256;data.sources=['https://doi.org/10.1242/jeb.201.20.2867','https://doi.org/10.1242/jeb.00948','https://doi.org/10.1242/jeb.200.1.65'];saveBlob(JSON.stringify(data,null,2),'Live_Orca_node_bindings.json','application/json');this.onToast(this.t('rigSaved'));});
  $('surface-finish').addEventListener('change',()=>{this.applyFinish();this.updatePose();});
  $('open-dental').addEventListener('click',()=>this.inspectDental().catch(error));
  $('dental-landmark').addEventListener('change',()=>this.inspectDental($('dental-landmark').value.includes('-far-')?'far':'near').catch(error));
  $('dental-near').addEventListener('click',()=>this.inspectDental().catch(error));$('dental-far').addEventListener('click',()=>this.inspectDental('far').catch(error));
  $('export-pose').addEventListener('click',()=>this.exportPose());
 }
 async showOriginal(geometry){
  this.playing=false;$('motion-play').setAttribute('aria-pressed','false');this.translate();this.rawMode=true;this.bodyFrame.quaternion.identity();this.bodyFrame.position.set(0,this.lift,0);this.volume.visible=false;this.maskGroup.visible=false;this.discGroup.visible=false;this.nodeGroup.visible=false;if(this.gpuRig)this.gpuRig.uniforms.uRigEnabled.value=0;for(const h of this.handles)h.button.hidden=true;
  const p=geometry.attributes.position.array,n=geometry.attributes.normal.array;
  if(!!geometry.userData.orcaUpright!==this.upright){const sign=this.upright?1:-1;for(let i=0;i<p.length;i+=3){const x=p[i],y=p[i+1],nx=n[i],ny=n[i+1];p[i]=sign*y;p[i+1]=-sign*x;n[i]=sign*ny;n[i+1]=-sign*nx;}geometry.attributes.position.needsUpdate=true;geometry.attributes.normal.needsUpdate=true;geometry.userData.orcaUpright=this.upright;}
  geometry.computeBoundingBox();geometry.computeBoundingSphere();this.onGeometry(geometry);this.mesh=this.getMesh();this.mesh.material.vertexColors=false;this.mesh.material.color.setHex(0xe5dfc9);this.mesh.material.needsUpdate=true;this.mesh.visible=true;this.updateDisplayPlacement();this.onFrame('side');this.onStatus();this.onToast(this.t('rawStatic'));
 }
 exportPose(){
  if(!this.data||this.rawMode){this.onToast(this.t('rawStatic'));return;}
  let gpuPositions;if(this.gpuRig){gpuPositions=this.data.geometry.attributes.position.array.slice();const normal=new Float32Array(this.data.normals.length);this.solver.deform(this.data.rest,this.data.normals,this.data.joints,this.data.geometry.attributes.position.array,normal,this.upright);}
  this.scene.updateMatrixWorld(true);const objects=[this.getMesh()];
  if(this.discGroup.visible)this.discGroup.traverseVisible(o=>{if(o.isMesh)objects.push(o);});
  const count=objects.reduce((sum,o)=>sum+(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3,0);
  const buffer=new ArrayBuffer(84+count*50),v=new DataView(buffer);
  new Uint8Array(buffer,0,80).set(new TextEncoder().encode('Orca Live pose; metres; visible inferred discs; CC BY-SA4'));
  v.setUint32(80,count,true);const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),normal=new THREE.Vector3(),ab=new THREE.Vector3(),ac=new THREE.Vector3();let face=0;
  const exportIndex=this.detailSurface?.suppressionData===this.data?this.detailSurface.suppressionBase:null;
  for(const object of objects){const g=object.geometry,p=g.attributes.position.array,idx=(object===this.getMesh()?exportIndex:null)||g.index?.array,n=idx?idx.length:p.length/3;
   for(let i=0;i<n;i+=3){a.fromArray(p,(idx?idx[i]:i)*3).applyMatrix4(object.matrixWorld).multiplyScalar(this.metresPerUnit);b.fromArray(p,(idx?idx[i+1]:i+1)*3).applyMatrix4(object.matrixWorld).multiplyScalar(this.metresPerUnit);c.fromArray(p,(idx?idx[i+2]:i+2)*3).applyMatrix4(object.matrixWorld).multiplyScalar(this.metresPerUnit);normal.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a)).normalize();let at=84+face++*50;for(const x of [...normal.toArray(),...a.toArray(),...b.toArray(),...c.toArray()]){v.setFloat32(at,x,true);at+=4;}}
  }
  if(gpuPositions)this.data.geometry.attributes.position.array.set(gpuPositions);
  saveBlob(buffer,`orca-live-${this.experience?.mode||'source'}-pose-metres.stl`,'application/sla');this.onToast(this.t('poseSaved'));
 }
}
