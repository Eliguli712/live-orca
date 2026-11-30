import * as THREE from 'three';

// Each face belongs to one rigid segment. Only 44 transforms change each frame;
// rest vertices stay resident in GPU buffers, including the complete surface.
export class GpuRig {
 constructor(count=44){
  this.uniforms={uBoneStainMix:{value:1},uBoneWhite:{value:new THREE.Color()},uRigEnabled:{value:1},uRigUpright:{value:0},uRigXY:{value:Array.from({length:count},()=>new THREE.Vector4(1,0,0,0))},uRigZ:{value:new Float32Array(count)}};
  this.count=count;
 }
 attach(material){
  if(material.userData.orcaGpuRig===this)return;
  material.userData.orcaGpuRig=this;
  material.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,this.uniforms);
   shader.vertexShader=`attribute float orcaJoint;\nuniform float uRigEnabled;\nuniform float uRigUpright;\nuniform vec4 uRigXY[${this.count}];\nuniform float uRigZ[${this.count}];\n`+shader.vertexShader;
   shader.vertexShader="uniform float uBoneStainMix;\nuniform vec3 uBoneWhite;\n"+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`#include <color_vertex>
#if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
 vColor.rgb=mix(uBoneWhite,vColor.rgb,uBoneStainMix);
#endif`);
   shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>\nif(uRigEnabled>.5){int id=int(orcaJoint+.5);vec4 q=uRigXY[id];vec3 rn=vec3(q.x*objectNormal.x-q.y*objectNormal.y,q.y*objectNormal.x+q.x*objectNormal.y,objectNormal.z);objectNormal=uRigUpright>.5?vec3(rn.y,-rn.x,rn.z):rn;}`);
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nif(uRigEnabled>.5){int id=int(orcaJoint+.5);vec4 q=uRigXY[id];vec3 rp=vec3(q.x*position.x-q.y*position.y+q.z,q.y*position.x+q.x*position.y+q.w,position.z+uRigZ[id]);transformed=uRigUpright>.5?vec3(rp.y,-rp.x,rp.z):rp;}`);
  };
  material.customProgramCacheKey=()=>`orca-rigid-v2-${this.count}`;material.needsUpdate=true;
 }
 update(solver,upright,enabled=true){
  this.uniforms.uRigEnabled.value=enabled?1:0;this.uniforms.uRigUpright.value=upright?1:0;
  for(let i=0;i<this.count;i++){const q=solver.transforms[i];this.uniforms.uRigXY.value[i].set(q.c,q.s,q.translation[0],q.translation[1]);this.uniforms.uRigZ.value[i]=q.translation[2];}
 }
 bindGeometry(geometry,joints){geometry.setAttribute('orcaJoint',new THREE.Float32BufferAttribute(joints,1));}
}
