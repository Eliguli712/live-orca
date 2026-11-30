import * as THREE from 'three';

const WAVE_LIFE=1250;
const DISPLAY_SPEED=3.3;
const ENERGY_FLOOR=.045;
const AXIS=new THREE.Vector3(0,0,1);
const LOW=new THREE.Color('#63cee7');
const MID=new THREE.Color('#b2e9ef');
const HIGH=new THREE.Color('#ffc484');

function shellGeometry(latitudes, meridians){
 const segments=72,points=[];
 function ring(sample){
  for(let i=0;i<segments;i++){
   points.push(...sample(i/segments*Math.PI*2),...sample((i+1)/segments*Math.PI*2));
  }
 }
 for(const z of latitudes){
  const radius=Math.sqrt(1-z*z);
  ring(t=>[radius*Math.cos(t),radius*Math.sin(t),z]);
 }
 if(meridians){
  ring(t=>[Math.cos(t),0,Math.sin(t)]);
  ring(t=>[0,Math.cos(t),Math.sin(t)]);
 }
 return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(points,3));
}
function waveMesh(geometry){
 const material=new THREE.LineBasicMaterial({
  transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false
 });
 return new THREE.LineSegments(geometry,material);
}

// Display analogue of Antiterrastrae's age-dependent expanding wavefronts.
// The colour and envelope follow the audio analyser. Distances are view units.
export class OrcaSoundWaves{
 constructor(scene){
  this.layer=new THREE.Group();
  this.layer.name='Orca recording wavefronts';
  this.layer.visible=false;
  scene.add(this.layer);
  const shell=shellGeometry([-.42,0,.42],true);
  const wake=shellGeometry([-.2,.22],false);
  this.pulses=Array.from({length:8},()=>{
   const group=new THREE.Group();
   const ring=waveMesh(shell),inner=waveMesh(wake);
   inner.scale.setScalar(.84);
   group.add(ring,inner);
   group.visible=false;
   this.layer.add(group);
   return {group,ring,inner,born:-Infinity,energy:0};
  });
  this.cursor=0;
  this.lastEmit=-Infinity;
  this.lastSample=-Infinity;
  this.envelope=0;
  this.color=new THREE.Color();
  this.direction=new THREE.Vector3();
 }

 emit(position,direction,energy,bands,now){
  const pulse=this.pulses[this.cursor];
  this.cursor=(this.cursor+1)%this.pulses.length;
  pulse.born=now;
  pulse.energy=energy;
  pulse.group.position.copy(position);
  pulse.group.quaternion.identity();
  if(direction&&direction.lengthSq()>0){
   this.direction.copy(direction).normalize();
   pulse.group.quaternion.setFromUnitVectors(AXIS,this.direction);
  }
  const total=Math.max(.001,bands[0]+bands[1]+bands[2]);
  this.color.setRGB(
   (LOW.r*bands[0]+MID.r*bands[1]+HIGH.r*bands[2])/total,
   (LOW.g*bands[0]+MID.g*bands[1]+HIGH.g*bands[2])/total,
   (LOW.b*bands[0]+MID.b*bands[1]+HIGH.b*bands[2])/total
  );
  pulse.ring.material.color.copy(this.color);
  pulse.inner.material.color.copy(this.color);
  this.lastEmit=now;
 }

 update({position,direction,audibleSpectrum,now,visible,reducedMotion}){
  const audible=position&&audibleSpectrum?.playing&&audibleSpectrum.bandEnergy?.length===3;
  if(!visible||!audible){
   this.layer.visible=false;
   this.envelope=0;
   for(const pulse of this.pulses){pulse.born=-Infinity;pulse.group.visible=false;}
   return;
  }
  const {bandEnergy,spectrumTime}=audibleSpectrum;
  const fresh=Number.isFinite(spectrumTime)&&now-spectrumTime<430;
  if (spectrumTime!==this.lastSample&&fresh) {
   this.lastSample=spectrumTime;
   const energy=THREE.MathUtils.clamp(Math.max(bandEnergy[0],bandEnergy[1],bandEnergy[2]),0,1);
   const onset=energy>this.envelope+.105;
   this.envelope+=(energy-this.envelope)*.24;
   if(energy>ENERGY_FLOOR&&(now-this.lastEmit>(onset?110:245)))this.emit(position,direction,energy,bandEnergy,now);
  }
  this.layer.visible=true;
  if(reducedMotion){
   const last=this.pulses[(this.cursor+this.pulses.length-1)%this.pulses.length];
   for(const pulse of this.pulses)pulse.group.visible=false;
   if(fresh&&this.envelope>ENERGY_FLOOR){
    last.group.visible=true;
    last.group.position.copy(position);
    last.group.scale.setScalar(.62);
    last.ring.material.opacity=.34;
    last.inner.material.opacity=.16;
   }
   return;
  }
  for(const pulse of this.pulses){
   const age=now-pulse.born;
   pulse.group.visible=age<WAVE_LIFE;
   if(!pulse.group.visible)continue;
   const radius=.18+DISPLAY_SPEED*age/1000;
   const envelope=(1-age/WAVE_LIFE)**1.5;
   const amplitude=(.38+.62*Math.sqrt(pulse.energy))*envelope/Math.sqrt(Math.max(1,radius));
   pulse.group.scale.setScalar(radius);
   pulse.ring.material.opacity=amplitude*.8;
   pulse.inner.material.opacity=amplitude*.45;
  }
 }
}
