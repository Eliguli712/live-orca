import * as THREE from 'three';

const DISPLAY_SPEED=5.8;
const START_RADIUS=.18;
const ENERGY_FLOOR=.045;
const BODY_LIFE=1040;
const DIRECT_LIFE=1440;
const AXIS=new THREE.Vector3(0,0,1);
const UP=new THREE.Vector3(0,1,0);
const WHITE=new THREE.Color('#f6fcff');
const LOW=new THREE.Color('#63cee7');
const MID=new THREE.Color('#b2e9ef');
const HIGH=new THREE.Color('#ffc484');
const BODY_STATIONS=[.16,.34,.56,.76];

function shellGeometry(latitudes,meridians=0){
 const segments=64,points=[];
 function ring(sample){
  for(let i=0;i<segments;i++){
   points.push(...sample(i/segments*Math.PI*2),...sample((i+1)/segments*Math.PI*2));
  }
 }
 for(const z of latitudes){
  const radius=Math.sqrt(1-z*z);
  ring(t=>[radius*Math.cos(t),radius*Math.sin(t),z]);
 }
 for(let i=0;i<meridians;i++){
  const angle=i*Math.PI/meridians;
  ring(t=>[Math.cos(angle)*Math.cos(t),Math.sin(angle)*Math.cos(t),Math.sin(t)]);
 }
 return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(points,3));
}

function waveMesh(geometry,clip){
 const material=new THREE.ShaderMaterial({
  uniforms:{...clip,uTint:{value:new THREE.Color()},uOpacity:{value:0}},
  vertexShader:`
   varying vec3 vWorld;
   void main(){
    vec4 world=modelMatrix*vec4(position,1.0);
    vWorld=world.xyz;
    gl_Position=projectionMatrix*viewMatrix*world;
   }
  `,
  fragmentShader:`
   uniform vec3 uMin,uMax,uTint;
   uniform float uClip,uOpacity;
   varying vec3 vWorld;
   void main(){
    if(uClip>0.5&&(any(lessThan(vWorld,uMin))||any(greaterThan(vWorld,uMax)))) discard;
    gl_FragColor=vec4(uTint,uOpacity);
    #include <colorspace_fragment>
   }
  `,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false
 });
 const mesh=new THREE.LineSegments(geometry,material);
 mesh.visible=false;
 return mesh;
}

function setAppearance(mesh,radius,opacity,color,whiteMix){
 mesh.visible=opacity>.005;
 if(!mesh.visible)return;
 mesh.scale.setScalar(radius);
 mesh.material.uniforms.uTint.value.copy(color).lerp(WHITE,whiteMix);
 mesh.material.uniforms.uOpacity.value=opacity;
}

// Display wavefronts follow the recording spectrum. Single-bounce image sources
// reflect at the six tank planes. Body returns scatter at an estimated envelope
// around the posed spine. The propagation speed and losses are display parameters.
export class OrcaSoundWaves{
 constructor(scene){
  this.layer=new THREE.Group();
  this.layer.name='Direct waves and first acoustic reflections';
  this.layer.visible=false;
  scene.add(this.layer);
  const shell=shellGeometry([-.55,0,.55],2);
  const inner=shellGeometry([-.26,.26]);
  const reflected=shellGeometry([-.4,0,.4],1);
  const scatter=shellGeometry([.18,.55,.82]);
  this.clip={uMin:{value:new THREE.Vector3()},uMax:{value:new THREE.Vector3()},uClip:{value:0}};
  const addMesh=geometry=>{
   const mesh=waveMesh(geometry,this.clip);
   this.layer.add(mesh);
   return mesh;
  };
  this.pulses=Array.from({length:12},()=>({
   ring:addMesh(shell),
   inner:addMesh(inner),
   walls:Array.from({length:6},()=>addMesh(reflected)),
   returns:BODY_STATIONS.map(()=>({mesh:addMesh(scatter),arrival:Infinity,range:0})),
   born:-Infinity,
   energy:0,
   color:new THREE.Color(),
   direction:new THREE.Vector3(),
   source:new THREE.Vector3()
  }));
  this.cursor=0;
  this.lastEmit=-Infinity;
  this.lastSample=-Infinity;
  this.envelope=0;
  this.direction=new THREE.Vector3();
  this.station=new THREE.Vector3();
  this.tangent=new THREE.Vector3();
  this.radial=new THREE.Vector3();
  this.toSource=new THREE.Vector3();
  this.incoming=new THREE.Vector3();
  this.stats={direct:0,body:0,walls:0};
 }

 emit(position,direction,energy,bands,now){
  const pulse=this.pulses[this.cursor];
  this.cursor=(this.cursor+1)%this.pulses.length;
  pulse.born=now;
  pulse.energy=energy;
  pulse.source.copy(position);
  pulse.direction.copy(direction?.lengthSq()>0?direction:AXIS).normalize();
  for(const mesh of [pulse.ring,pulse.inner]){
   mesh.position.copy(position);
   mesh.quaternion.setFromUnitVectors(AXIS,pulse.direction);
  }
  for(const echo of pulse.returns){echo.arrival=Infinity;echo.range=0;}
  const total=Math.max(.001,bands[0]+bands[1]+bands[2]);
  pulse.color.setRGB(
   (LOW.r*bands[0]+MID.r*bands[1]+HIGH.r*bands[2])/total,
   (LOW.g*bands[0]+MID.g*bands[1]+HIGH.g*bands[2])/total,
   (LOW.b*bands[0]+MID.b*bands[1]+HIGH.b*bands[2])/total
  );
  this.lastEmit=now;
 }

 updateBodyEcho(pulse,index,points,bodyLength,waveRadius,now,energy){
  const echo=pulse.returns[index];
  if(echo.arrival===Infinity&&points.length>2){
   const along=BODY_STATIONS[index];
   const sample=along*(points.length-1);
   const start=Math.floor(sample);
   this.station.copy(points[start]).lerp(points[start+1],sample-start);
   this.tangent.subVectors(points[start+1],points[start]).normalize();
   this.toSource.subVectors(pulse.source,this.station).normalize();
   this.radial.copy(this.toSource).addScaledVector(this.tangent,-this.toSource.dot(this.tangent));
   if(this.radial.lengthSq()<1e-6){
    this.radial.crossVectors(this.tangent,UP);
    if(this.radial.lengthSq()<1e-6)this.radial.set(0,0,1);
   }
   const halfWidth=bodyLength*(.023+.062*Math.sin(Math.PI*along)**1.3);
   this.radial.normalize();
   this.station.addScaledVector(this.radial,halfWidth);
   const range=this.station.distanceTo(pulse.source);
   if(range<=waveRadius){
    echo.arrival=pulse.born+Math.max(0,range-START_RADIUS)/DISPLAY_SPEED*1000;
    echo.range=range;
    echo.mesh.position.copy(this.station);
    this.radial.addScaledVector(this.toSource,.4).normalize();
    this.incoming.subVectors(this.station,pulse.source).normalize().reflect(this.radial);
    if(this.incoming.lengthSq()<1e-6)this.incoming.copy(this.radial);
    echo.mesh.quaternion.setFromUnitVectors(AXIS,this.incoming);
   }
  }
  const age=(now-echo.arrival)/BODY_LIFE;
  if(age<0||age>=1){echo.mesh.visible=false;return;}
  const radius=.07+DISPLAY_SPEED*age*BODY_LIFE/1000;
  const opacity=.43*energy*Math.pow(1-age,1.4)/(1+.19*echo.range+.19*radius);
  setAppearance(echo.mesh,radius,opacity,pulse.color,THREE.MathUtils.smoothstep(age,.08,.78)*.9);
  this.stats.body+=Number(echo.mesh.visible);
 }

 updateWallEcho(pulse,index,bounds,radius,energy){
  const mesh=pulse.walls[index];
  if(!bounds){mesh.visible=false;return;}
  const axis=Math.floor(index/2);
  const wall=(index%2===0?bounds.min:bounds.max).getComponent(axis);
  const sourceCoord=pulse.source.getComponent(axis);
  const reach=radius-Math.abs(sourceCoord-wall);
  if(reach<=0){mesh.visible=false;return;}
  mesh.position.copy(pulse.source).setComponent(axis,2*wall-sourceCoord);
  // Skip a front that has already crossed the entire water volume.
  const farX=Math.max(Math.abs(mesh.position.x-bounds.min.x),Math.abs(mesh.position.x-bounds.max.x));
  const farY=Math.max(Math.abs(mesh.position.y-bounds.min.y),Math.abs(mesh.position.y-bounds.max.y));
  const farZ=Math.max(Math.abs(mesh.position.z-bounds.min.z),Math.abs(mesh.position.z-bounds.max.z));
  if(radius*radius>farX*farX+farY*farY+farZ*farZ){mesh.visible=false;return;}
  this.direction.copy(pulse.direction).setComponent(axis,-pulse.direction.getComponent(axis));
  mesh.quaternion.setFromUnitVectors(AXIS,this.direction);
  // Fade in at first contact, then attenuate as the reflected path lengthens.
  const opacity=.5*energy*THREE.MathUtils.smoothstep(reach,0,.8)*Math.exp(-.11*reach)/Math.sqrt(Math.max(1,radius));
  setAppearance(mesh,radius,opacity,pulse.color,.3+.63*THREE.MathUtils.smoothstep(reach,0,4));
  this.stats.walls+=Number(mesh.visible);
 }

 update({position,direction,audibleSpectrum,now,visible,reducedMotion,bodyPoints=[],bounds=null}){
  const audible=position&&audibleSpectrum?.playing&&audibleSpectrum.bandEnergy?.length===3;
  this.stats.direct=this.stats.body=this.stats.walls=0;
  if(!visible||!audible){
   if(this.layer.visible)for(const pulse of this.pulses)pulse.born=-Infinity;
   this.layer.visible=false;
   this.envelope=0;
   this.lastSample=this.lastEmit=-Infinity;
   return;
  }
  if(bounds){
   this.clip.uMin.value.copy(bounds.min);
   this.clip.uMax.value.copy(bounds.max);
  }
  this.clip.uClip.value=Number(Boolean(bounds));
  const {bandEnergy,spectrumTime}=audibleSpectrum;
  const fresh=Number.isFinite(spectrumTime)&&now-spectrumTime<430;
  if(spectrumTime!==this.lastSample&&fresh){
   this.lastSample=spectrumTime;
   const energy=THREE.MathUtils.clamp(Math.max(...bandEnergy),0,1);
   const onset=energy>this.envelope+.105;
   this.envelope+=(energy-this.envelope)*.24;
   const gap=bounds?(onset?275:395):(onset?110:245);
   if(energy>ENERGY_FLOOR&&now-this.lastEmit>gap)this.emit(position,direction,energy,bandEnergy,now);
  }
  this.layer.visible=true;
  const last=this.pulses[(this.cursor+this.pulses.length-1)%this.pulses.length];
  const bodyLength=bodyPoints.length>2?bodyPoints[0].distanceTo(bodyPoints.at(-1)):0;
  const diagonal=bounds?bounds.min.distanceTo(bounds.max):0;
  const maximumRange=diagonal*1.55;
  const directLife=Math.max(DIRECT_LIFE,diagonal/DISPLAY_SPEED*875);
  for(const pulse of this.pulses){
   const age=now-pulse.born;
   if(reducedMotion||!Number.isFinite(age)){
    pulse.ring.visible=pulse.inner.visible=false;
    for(const echo of pulse.returns)echo.mesh.visible=false;
    for(const wall of pulse.walls)wall.visible=false;
    if(reducedMotion&&pulse===last&&fresh&&this.envelope>ENERGY_FLOOR&&Number.isFinite(age)){
     pulse.ring.position.copy(position);
     setAppearance(pulse.ring,.62,.34,pulse.color,.2);
     this.stats.direct=1;
    }
    continue;
   }
   // Reuse the spectrum from the incident packet, independent of subsequent audio.
   const radius=START_RADIUS+DISPLAY_SPEED*age/1000;
   const energy=.38+.62*Math.sqrt(pulse.energy);
   const envelope=Math.pow(Math.max(0,1-age/directLife),1.3);
   const amplitude=energy*envelope/Math.sqrt(Math.max(1,radius));
   const whiteMix=THREE.MathUtils.smoothstep(age,140,directLife*.7)*.84;
   pulse.ring.position.copy(pulse.source);
   setAppearance(pulse.ring,radius,amplitude*.77,pulse.color,whiteMix);
   setAppearance(pulse.inner,radius*.84,amplitude*.42,pulse.color,whiteMix);
   this.stats.direct+=Number(pulse.ring.visible);
   for(let i=0;i<pulse.returns.length;i++){
    this.updateBodyEcho(pulse,i,bodyPoints,bodyLength,radius,now,energy);
   }
   const reflectionBox=radius<maximumRange?bounds:null;
   for(let i=0;i<pulse.walls.length;i++)this.updateWallEcho(pulse,i,reflectionBox,radius,energy);
  }
 }
}
