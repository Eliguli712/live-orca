import {locomotionFrame} from './locomotion.js';

// Reduced-order articulation in anatomical coordinates: X longitudinal,
// Y dorsoventral, Z lateral. Geometry supplies estimated, editable anchors.
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export const smoothstep=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u);};
export const rotateZ=(p,a)=>{const c=Math.cos(a),s=Math.sin(a);return[c*p[0]-s*p[1],s*p[0]+c*p[1],p[2]];};
export const add=(a,b)=>a.map((v,i)=>v+b[i]);
export const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const length=p=>Math.hypot(...p);
export const worldPoint=(p,upright)=>upright?[p[1],-p[0],p[2]]:[...p];

export function targetAngle(s,time,settings,motion=locomotionFrame(settings.mode,time,settings)){
  if(settings.mode==='rest')return 0;
  if(settings.mode==='recorded'){const u=clamp((s-.32)/.68,0,1),envelope=u*u*u*(10-15*u+6*u*u);return clamp((settings.recordedStroke||0)*2,-.42,.42)*envelope;}
  if(settings.mode==='arc')return (settings.arcDegrees||0)*Math.PI/180*s;
  const w=smoothstep(.28,1,s),dw=s>.28&&s<1?6*((s-.28)/.72)*(1-(s-.28)/.72)/.72:0;
  const env=w*w,denv=2*w*dw,k=2*Math.PI/(settings.wavelength||1.5);
  const phase=k*s-(motion?.phase??2*Math.PI*(settings.frequency||0)*time);
  // Derivative of y/L=(A_pp/2L) E(s)sin(ks-wt). Integrating tangent
  // orientations below preserves every link length instead of stretching bone.
  const amplitude=(settings.amplitude||0)*(motion?.gain??1)/2;
  return Math.atan(amplitude*(denv*Math.sin(phase)+env*k*Math.cos(phase)));
}

export class PoseSolver{
  constructor(manifest){
    this.manifest=manifest;this.nodes=manifest.nodes;
    this.byId=new Map(this.nodes.map(n=>[n.id,n]));
    this.axial=manifest.axialNodeIds.map(id=>this.byId.get(id));
    this.root=this.byId.get(0);this.count=Math.max(...this.nodes.map(n=>n.id))+1;
    this.axialIds=new Set(manifest.axialNodeIds);
    this.linkById=new Map(this.nodes.map(node=>[
      node.id,length(sub(node.restPosition,(this.byId.get(node.parent)||this.root).restPosition)),
    ]));
    const firstX=this.root.restPosition[0], span=this.axial.at(-1).restPosition[0]-firstX;
    this.axialInputs=this.axial.map(node=>({
      id:node.id, s:clamp((node.restPosition[0]-firstX)/span,0,1),
      regional:node.region.toLowerCase().includes('lumbar')?1.8:node.region.toLowerCase().includes('caud')?.75:1.15,
    }));
    this.angles=new Float64Array(this.count);this.rates=new Float64Array(this.count);
    this.manualAngles=new Float64Array(this.count);this.positions=new Array(this.count);
    this.previous=new Array(this.count);this.transforms=new Array(this.count);
    this.velocities=new Array(this.count).fill(null).map(()=>[0,0,0]);
    this.forces=new Array(this.count).fill(null).map(()=>[0,0,0]);
    this.dragTorques=new Float64Array(this.count);this.driveTorques=new Float64Array(this.count);
    this.length=manifest.displayBounds[1][0]-manifest.displayBounds[0][0];this.initialized=false;
    this.settings={mode:'rest',amplitude:.18,frequency:.7,wavelength:1.5,arcDegrees:40,jawDegrees:0,
      dynamics:true,waterSpeed:3,waterDensity:1025,bodyLength:5.96,bodyMass:4000,dragGain:.03,stiffness:1};
    this.regionOffsets=new Map();this.time=0;this.step(0,0,true);
  }
  reset(){this.angles.fill(0);this.rates.fill(0);this.manualAngles.fill(0);this.regionOffsets.clear();this.time=0;this.initialized=false;}
  offset(region){return this.regionOffsets.get(String(region))||[0,0,0];}
  setOffset(region,axis,value){const p=[...this.offset(region)];p[axis]=value;this.regionOffsets.set(String(region),p);}
  step(dt,time,immediate=false){
    const o=this.settings;this.time=time;
    const weights=this.axialInputs;
    const count=Math.max(1,Math.ceil(dt/.004)),h=dt/count;
    for(let n=0;n<count;n++){
      const localTime=time-dt+h*(n+1);
      const motion=locomotionFrame(o.mode,localTime,o);
      for(const {id,s,regional} of weights){
        const desired=targetAngle(s,localTime,o,motion)+this.manualAngles[id];
        if(immediate||!o.dynamics||o.mode==='recorded'){this.angles[id]=desired;this.rates[id]=0;continue;}
        const ds=this.linkById.get(id)*o.bodyLength/this.length;
        const m=o.bodyMass*Math.max(.003,ds/o.bodyLength);
        const inertia=Math.max(.01,m*ds*ds/12);
        const k=inertia*(2*Math.PI*3.2)**2*regional*o.stiffness;
        const damping=1.4*Math.sqrt(k*inertia);
        // Stable implicit spring/damper step. Fluid feedback is explicitly a
        // bounded demonstration gain, with uncalibrated envelope/material data.
        const fluid=clamp(this.dragTorques[id]*o.dragGain,-k*.20,k*.20);
        const rate=(inertia*this.rates[id]+h*(k*(desired-this.angles[id])+fluid))/(inertia+h*damping+h*h*k);
        this.rates[id]=rate;this.angles[id]+=h*rate;this.driveTorques[id]=k*(desired-this.angles[id]);
      }
    }
    this.angles[0]=this.manualAngles[0];this.positions[0]=[...this.root.restPosition];
    for(let i=0;i<this.axial.length;i++){
      const node=this.axial[i],parent=i?this.axial[i-1]:this.root;
      this.angles[node.id]=clamp(this.angles[node.id],this.angles[parent.id]-.24,this.angles[parent.id]+.24);
      const v=sub(node.restPosition,parent.restPosition),a=(this.angles[parent.id]+this.angles[node.id])/2;
      this.positions[node.id]=add(this.positions[parent.id],rotateZ(v,a));
    }
    for(const node of this.nodes){
      if(node.id===0||this.axialIds.has(node.id))continue;
      const parent=this.byId.get(node.parent)||this.root;
      this.positions[node.id]=add(this.positions[parent.id],rotateZ(sub(node.restPosition,parent.restPosition),this.angles[parent.id]));
      this.angles[node.id]=this.angles[parent.id]+this.manualAngles[node.id]+(node.id===1?o.jawDegrees*Math.PI/180:0);
    }
    const referenceScale=o.bodyLength/this.length;
    for(const node of this.nodes){
      const id=node.id,offset=this.offset(node.regionId);
      const inheritedParent=this.byId.get(node.parent);
      const inheritHead=id>0&&!this.axialIds.has(node.id)&&inheritedParent?this.offset(inheritedParent.regionId):[0,0,0];
      const target=add(add(this.positions[id],offset),inheritHead);
      const a=this.angles[id],c=Math.cos(a),s=Math.sin(a),rest=node.restPosition;
      const tr=[target[0]-c*rest[0]+s*rest[1],target[1]-s*rest[0]-c*rest[1],target[2]-rest[2]];
      this.transforms[id]={angle:a,c,s,translation:tr,position:target};
      const velocity=this.initialized&&dt>0?sub(target,this.previous[id]).map(v=>clamp(v/dt*referenceScale,-30,30)):[0,0,0];
      this.velocities[id]=velocity;this.previous[id]=[...target];
      const ds=Math.max(.04,this.linkById.get(id)*referenceScale);
      const globalS=clamp((node.restPosition[0]-this.manifest.displayBounds[0][0])/this.length,0,1);
      const radius=Math.max(.025,.11*o.bodyLength*Math.sin(Math.PI*globalS)**.75);
      const normalArea=2*radius*ds,tangent=[c,s,0],vr=[-o.waterSpeed-velocity[0],-velocity[1],-velocity[2]];
      const dot=vr[0]*tangent[0]+vr[1]*tangent[1],vt=tangent.map(v=>v*dot),vn=sub(vr,vt);
      const normalForce=.4*o.waterDensity*normalArea*length(vn),tangentForce=.02*o.waterDensity*normalArea*length(vt);
      const force=vn.map((v,i)=>normalForce*v+tangentForce*vt[i]);
      this.forces[id]=force;this.dragTorques[id]=ds*.5*(-s*force[0]+c*force[1]);
    }
    this.initialized=true;
  }
  transform(p,id){const a=this.transforms[id]||this.transforms[0];return[a.c*p[0]-a.s*p[1]+a.translation[0],a.s*p[0]+a.c*p[1]+a.translation[1],p[2]+a.translation[2]];}
  deform(rest,normals,joints,positions,outNormals,upright){
    const ts=this.transforms;
    for(let i=0;i<joints.length;i++){
      const j=i*3,a=ts[joints[i]]||ts[0],x=rest[j],y=rest[j+1],z=rest[j+2];
      const px=a.c*x-a.s*y+a.translation[0],py=a.s*x+a.c*y+a.translation[1];
      positions[j]=upright?py:px;positions[j+1]=upright?-px:py;positions[j+2]=z+a.translation[2];
      const nx=a.c*normals[j]-a.s*normals[j+1],ny=a.s*normals[j]+a.c*normals[j+1];
      outNormals[j]=upright?ny:nx;outNormals[j+1]=upright?-nx:ny;outNormals[j+2]=normals[j+2];
    }
  }
  export(upright){return{
    schema:'live-orca-rig-v3',calibration:'Measured body orientation available separately; local joint angles and loads are reconstructions',
    units:{positions:'normalized display units',velocity:'m/s at reference body length',force:'N on uncalibrated fusiform envelope',torque:'N m proxy'},
    time:this.time,displayOrientation:upright?'longitudinal axis vertical to ground':'horizontal swimming display',parameters:{...this.settings},
    model:'Implicit angular spring/damper drive plus bounded local quadratic-drag feedback; not CFD or validated whole-animal FSI',
    nodes:this.nodes.map(node=>{
      const id=node.id,a=this.transforms[id];return{id,parentId:node.parent,name:node.name,region:node.region,estimated:true,
        restPosition:[...node.restPosition],position:[...a.position],worldPosition:worldPoint(a.position,upright),
        quaternion:[0,0,Math.sin(a.angle/2),Math.cos(a.angle/2)],velocity:this.velocities[id],angularVelocity:[0,0,this.rates[id]],
        driveTorqueNm:this.driveTorques[id],fluidTorqueNm:this.dragTorques[id],dragForceN:this.forces[id],
        hydro:{boundary:'estimated body-envelope proxy, not skeleton wet area',normalDragCoefficient:.8,tangentDragCoefficient:.04,calibration:'unassigned'},
        joint:{relativeStiffness:node.region.toLowerCase().includes('lumbar')?1.8:1,calibration:'unassigned'}};
    })};}
}
