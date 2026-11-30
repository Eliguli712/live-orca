import {morphPoint} from './allometry.js';
import {PATINA_GLSL,WHITE_BONE} from './bone-stain.js';
import * as THREE from 'three';
import {worldPoint} from './kinematics.js';

export const VOLUME_VERTEX = `
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
in vec3 position;
out vec3 vLocal;
void main(){vLocal=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}
`;
export const VOLUME_FRAGMENT = `
precision highp float;
precision highp sampler3D;
uniform sampler3D uVolume;
uniform sampler3D uDentalVolume;
uniform vec3 uMin;
uniform vec3 uMax;
uniform vec3 uDims;
uniform vec3 uRayDirection;
uniform vec3 uColor;
uniform float uStep;
uniform float uTeeth;
uniform float uAlveoli;
uniform float uConcavities;
uniform float uStain;
uniform float uJoint;
uniform mat4 modelMatrix;
uniform mat4 viewMatrix;
uniform mat4 projectionMatrix;
in vec3 vLocal;
out vec4 fragColor;
vec3 uvw(vec3 p){return clamp((p-uMin)/(uMax-uMin),vec3(0.0),vec3(1.0));}
float density(vec3 p){return texture(uVolume,uvw(p)).r;}
${PATINA_GLSL}
void main(){
 vec3 rd=normalize(uRayDirection);
 vec3 ro=vLocal-rd*length(uMax-uMin)*2.1;
 vec3 safe=mix(vec3(-1.0),vec3(1.0),step(vec3(0.0),rd))*max(abs(rd),vec3(0.0000001));
 vec3 ta=(uMin-ro)/safe,tb=(uMax-ro)/safe;
 vec3 mn=min(ta,tb),mx=max(ta,tb);
 float start=max(max(mn.x,mn.y),mn.z),finish=min(min(mx.x,mx.y),mx.z);
 if(finish<=start)discard;
 float t=max(0.0,start),previous=t;
 bool found=false;vec3 hit=vec3(0.0);
 for(int i=0;i<1024;i++){
  if(t>finish)break;
  if(density(ro+rd*t)>=0.5){
   float lo=previous,hi=t;
   for(int j=0;j<5;j++){float mid=(lo+hi)*0.5;if(density(ro+rd*mid)>=0.5)hi=mid;else lo=mid;}
   hit=ro+rd*((lo+hi)*0.5);found=true;break;
  }
  previous=t;t+=uStep;
 }
 if(!found)discard;
 vec3 pitch=(uMax-uMin)/uDims;
 float gx1=density(hit+vec3(pitch.x,0,0)),gx0=density(hit-vec3(pitch.x,0,0)),gy1=density(hit+vec3(0,pitch.y,0)),gy0=density(hit-vec3(0,pitch.y,0)),gz1=density(hit+vec3(0,0,pitch.z)),gz0=density(hit-vec3(0,0,pitch.z));
 vec3 g=vec3(gx1-gx0,gy1-gy0,gz1-gz0);
 float cavity=clamp((gx1+gx0+gy1+gy0+gz1+gz0-3.)*.6,0.,1.);
 vec3 n=normalize(transpose(inverse(mat3(modelMatrix)))*(-g/max(length(g),0.000001)));
 vec3 light=normalize(vec3(-.35,.72,.6));
 float illumination=.32+.58*max(0.0,dot(n,light))+.14*max(0.0,dot(n,normalize(vec3(.4,.2,-.8))));
 ivec3 ip=clamp(ivec3(uvw(hit)*uDims),ivec3(0),ivec3(uDims)-ivec3(1));
 int semantic=int(texelFetch(uVolume,ip,0).g*255.0+.5);
 vec3 color=mix(uColor,patinaColor(hit,cavity,uJoint),uStain);
 vec3 dental=texture(uDentalVolume,uvw(hit)).rgb;
 color=mix(color,vec3(.888,.565,.105),uTeeth*dental.r*.52);
 color=mix(color,vec3(.059,.708,.617),uAlveoli*dental.g*.52);
 color=mix(color,vec3(.271,.416,.631),uConcavities*dental.b*.52);
 fragColor=vec4(pow(max(color*illumination,vec3(0.0)),vec3(1.0/2.2)),1.0);
 vec4 clip=projectionMatrix*viewMatrix*modelMatrix*vec4(hit,1.0);
 gl_FragDepth=(clip.z/clip.w)*.5+.5;
}
`;

export class VoxelVolume {
 constructor({scene,renderer,onProgress}){this.scene=scene;this.renderer=renderer;this.onProgress=onProgress;this.group=new THREE.Group();scene.add(this.group);this.group.visible=false;this.meshes=[];this.jointGroups=new Map();this.ticket=0;this.level=null;this.direction=new THREE.Vector3();this.lastDirection=new THREE.Vector3(Infinity,Infinity,Infinity);this.inverseRotation=new THREE.Quaternion();this.axis=new THREE.Vector3(0,0,1);this.emptyDental=new THREE.Data3DTexture(new Uint8Array(4),1,1,1);this.emptyDental.format=THREE.RGBAFormat;this.emptyDental.type=THREE.UnsignedByteType;this.emptyDental.needsUpdate=true;}
 async prepare(){if(this.manifest)return this.manifest;const r=await fetch('./assets/voxel-bricks-manifest.json');if(!r.ok)throw new Error('Voxel brick metadata unavailable');this.manifest=await r.json();return this.manifest;}
 clear(){for(const m of this.meshes){m.geometry.dispose();m.material.uniforms.uVolume.value.dispose();const dental=m.material.uniforms.uDentalVolume?.value;if(dental&&dental!==this.emptyDental)dental.dispose();m.material.dispose();}this.group.clear();this.jointGroups.clear();this.meshes=[];this.level=null;this.lastState=null;}
 async loadLevel(id){
  if(this.renderer.compatibility)throw new Error('3D voxel texture rendering requires WebGL2');
  await this.prepare();const level=this.manifest.levels.find(l=>l.id===id);if(!level)throw new Error('Unknown voxel level');
  if(this.level?.id===level.id&&this.meshes.length){this.onProgress?.(100);return true;}
  const ticket=++this.ticket;this.onProgress?.(0);const chunks=[];
  for(let i=0;i<level.parts.length;i++){const part=level.parts[i],r=await fetch(part.url);if(!r.ok)throw new Error('Voxel brick segment unavailable');const b=await r.arrayBuffer();if(b.byteLength!==part.bytes)throw new Error('Incomplete voxel brick segment');chunks.push(b);this.onProgress?.((i+1)/level.parts.length*55);}
  const decoded=await new Response(new Blob(chunks).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if(decoded.byteLength!==level.bytes)throw new Error('Voxel brick payload length mismatch');if(ticket!==this.ticket)return false;
  let dentalBytes=null;if(level.dentalConfidence){const r=await fetch(level.dentalConfidence.url);if(!r.ok)throw new Error('Dental volume unavailable');dentalBytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(dentalBytes.byteLength!==level.dentalConfidence.bytes)throw new Error('Dental volume incomplete');}
  let crownBytes=null,renderBricks=level.bricks;
  if(level.crownHead){const r=await fetch(level.crownHead.url);if(!r.ok)throw Error('Whole-crown voxel bindings unavailable');crownBytes=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(crownBytes.byteLength!==level.crownHead.bytes)throw Error('Whole-crown voxel payload differs');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',crownBytes)),x=>x.toString(16).padStart(2,'0')).join('');if(hash!==level.crownHead.sha256)throw Error('Whole-crown voxel checksum differs');renderBricks=[...level.bricks.filter(b=>b.jointId>=2),...level.crownHead.bricks];}
  const maxTexture=this.renderer.getContext().getParameter(this.renderer.getContext().MAX_3D_TEXTURE_SIZE);
  if(renderBricks.some(b=>Math.max(...b.dimensions)>maxTexture))throw new Error('Voxel brick exceeds device texture limit');
  this.clear();this.jointBounds=Array.from({length:44},()=>({min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]}));
  for(let i=0;i<renderBricks.length;i++){
   if(ticket!==this.ticket)return false;const b=renderBricks[i];if(Math.max(...b.dimensions)>maxTexture)throw new Error('Voxel brick exceeds device texture limit');
   const data=new Uint8Array(b.crownHead?crownBytes:decoded,b.byteOffset,b.byteLength),tex=new THREE.Data3DTexture(data,...b.dimensions);tex.format=THREE.RGFormat;tex.type=THREE.UnsignedByteType;tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.unpackAlignment=1;tex.generateMipmaps=false;tex.needsUpdate=true;
   const evidenceBytes=b.crownHead?crownBytes:dentalBytes;let dental=this.emptyDental;if(evidenceBytes&&b.dentalByteLength){dental=new THREE.Data3DTexture(new Uint8Array(evidenceBytes,b.dentalByteOffset,b.dentalByteLength),...b.dimensions);dental.format=THREE.RGBAFormat;dental.type=THREE.UnsignedByteType;dental.minFilter=dental.magFilter=THREE.LinearFilter;dental.unpackAlignment=1;dental.needsUpdate=true;this.renderer.initTexture(dental);}
   const min=b.origin.map((v,k)=>v-b.spacing[k]*.5),max=min.map((v,k)=>v+b.dimensions[k]*b.spacing[k]),extent=max.map((v,k)=>v-min[k]),center=max.map((v,k)=>(v+min[k])/2);
   const bounds=this.jointBounds[b.jointId];for(let k=0;k<3;k++){bounds.min[k]=Math.min(bounds.min[k],min[k]);bounds.max[k]=Math.max(bounds.max[k],max[k]);}
   const geometry=new THREE.BoxGeometry(...extent);geometry.translate(...center);
   const material=new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:VOLUME_VERTEX,fragmentShader:VOLUME_FRAGMENT,side:THREE.BackSide,uniforms:{uVolume:{value:tex},uDentalVolume:{value:dental},uMin:{value:new THREE.Vector3(...min)},uMax:{value:new THREE.Vector3(...max)},uDims:{value:new THREE.Vector3(...b.dimensions)},uRayDirection:{value:new THREE.Vector3(0,0,-1)},uColor:{value:new THREE.Color(WHITE_BONE)},uStep:{value:Math.min(...b.spacing)*.75},uTeeth:{value:0},uAlveoli:{value:0},uConcavities:{value:0},uStain:{value:1},uJoint:{value:b.jointId}}});
   let joint=this.jointGroups.get(b.jointId);if(!joint){joint=new THREE.Group();this.jointGroups.set(b.jointId,joint);this.group.add(joint);}
   const mesh=new THREE.Mesh(geometry,material);mesh.userData.jointId=b.jointId;joint.add(mesh);this.meshes.push(mesh);
   this.renderer.initTexture(tex);this.onProgress?.(55+(i+1)/renderBricks.length*45);
   if(i%3===2)await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  if(ticket!==this.ticket)return false;this.level={...level,bricks:renderBricks,sourceBrickCount:level.bricks.length};this.lastState=null;return true;
 }
 update(studio,camera){
  const direction=camera.getWorldDirection(this.direction);if(studio.bodyFrame)direction.applyQuaternion(studio.bodyFrame.quaternion.clone().invert());const state=[studio.poseRevision,studio.boneStained,studio.upright,studio.lift,studio.teeth,studio.alveoli,studio.concavities,studio.maskColors,studio.maskSelected,studio.maskIsolate,studio.skullOnly,studio.anatomySelected].join('|');
  if(state===this.lastState&&direction.distanceToSquared(this.lastDirection)<1e-14)return;
  this.lastState=state;this.lastDirection.copy(direction);
  for(const [id,joint] of this.jointGroups){const t=studio.solver.transforms[id],p=studio.experience?.profile,scale=p?(id<2?p.head:p.trunk):[1,1,1],a=p?p.anchor.map((v,k)=>v*(1-scale[k])):[0,0,0],tr=worldPoint([t.translation[0]+t.c*a[0]-t.s*a[1],t.translation[1]+t.s*a[0]+t.c*a[1],t.translation[2]+a[2]],studio.upright);joint.position.set(tr[0],tr[1]+(studio.bodyFrame?0:studio.lift),tr[2]);joint.quaternion.setFromAxisAngle(this.axis,t.angle-(studio.upright?Math.PI/2:0));joint.scale.fromArray(scale);} 
  for(const mesh of this.meshes){const id=mesh.userData.jointId,joint=this.jointGroups.get(id),u=mesh.material.uniforms;this.inverseRotation.copy(joint.quaternion).invert();
   u.uRayDirection.value.copy(direction).applyQuaternion(this.inverseRotation).divide(joint.scale).normalize();u.uStain.value=studio.boneStained!==false&&!studio.maskColors?1:0;u.uTeeth.value=studio.teeth?1:0;u.uAlveoli.value=studio.alveoli?1:0;u.uConcavities.value=studio.concavities?1:0;u.uColor.value.copy(studio.maskColors?studio.maskPalette[id]:studio.boneColor);
   mesh.visible=(studio.anatomySelected==null||studio.anatomySelected<0||studio.manifest.nodes[id].regionId===studio.anatomySelected)&&(!studio.skullOnly||id===0||id===1)&&(!studio.maskIsolate||studio.maskSelected<0||id===studio.maskSelected);
   if(studio.maskColors&&studio.maskSelected>=0&&id!==studio.maskSelected)u.uColor.value.multiplyScalar(.28);
  }
 }
 bounds(profile){if(!profile)return this.jointBounds;return this.jointBounds.map((b,id)=>({min:morphPoint(b.min,id,profile),max:morphPoint(b.max,id,profile)}));}
 set visible(v){this.group.visible=v;}
 get visible(){return this.group.visible;}
}
