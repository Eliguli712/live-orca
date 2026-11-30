import * as THREE from 'three';

// Small weakly-compressible SPH experiment in the animal's display frame.
// Poly6 density, spiky pressure gradient, viscosity and hashed neighbours.
export class ParticleFluid{
 constructor(count=768){this.reset(count);}
 reset(count=this.count,span=10){
  this.count=count;this.span=span;this.box=[-span*.68,span*.68,-span*.23,span*.23,-span*.19,span*.19];this.h=span*.11;this.h2=this.h*this.h;this.restDensity=1;this.mass=(this.box[1]-this.box[0])*(this.box[3]-this.box[2])*(this.box[5]-this.box[4])/count;this.position=new Float32Array(count*3);this.velocity=new Float32Array(count*3);this.density=new Float32Array(count);this.pressure=new Float32Array(count);this.force=new Float32Array(count*3);this.steps=0;
  const nx=Math.ceil(Math.cbrt(count*2)),ny=Math.ceil(Math.sqrt(count/nx)),nz=Math.ceil(count/nx/ny);let seed=712;const jitter=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed/4294967296-.5)*.72;};
  for(let i=0;i<count;i++){this.position[i*3]=this.box[0]+(i%nx+.5+jitter())/nx*(this.box[1]-this.box[0]);this.position[i*3+1]=this.box[2]+(Math.floor(i/nx)%ny+.5+jitter())/ny*(this.box[3]-this.box[2]);this.position[i*3+2]=this.box[4]+(Math.floor(i/nx/ny)+.5+jitter())/nz*(this.box[5]-this.box[4]);}
 }
 key(x,y,z){return `${x},${y},${z}`;}
 step(dt,speed=1,solids=[]){
  const substeps=Math.max(1,Math.ceil(Math.min(dt,.04)/.008)),hdt=Math.min(dt,.04)/substeps;
  for(let step=0;step<substeps;step++)this.integrate(hdt,speed,solids);
 }
 integrate(dt,speed,solids){
  if(dt<=0)return;const n=this.count,p=this.position,v=this.velocity,h=this.h,h2=this.h2,m=this.mass,bins=new Map(),cells=new Int32Array(n*3),pairs=[];
  for(let i=0;i<n;i++){const at=i*3,x=Math.floor(p[at]/h),y=Math.floor(p[at+1]/h),z=Math.floor(p[at+2]/h);cells.set([x,y,z],at);const key=this.key(x,y,z);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(i);}
  const poly=315/(64*Math.PI*h**9),spiky=45/(Math.PI*h**6);this.density.fill(m*poly*h2**3);
  for(let i=0;i<n;i++)for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)for(const j of bins.get(this.key(cells[i*3]+x,cells[i*3+1]+y,cells[i*3+2]+z))||[]){if(j<=i)continue;const dx=p[i*3]-p[j*3],dy=p[i*3+1]-p[j*3+1],dz=p[i*3+2]-p[j*3+2],r2=dx*dx+dy*dy+dz*dz;if(r2>=h2||r2<1e-12)continue;const d=m*poly*(h2-r2)**3;this.density[i]+=d;this.density[j]+=d;pairs.push([i,j,dx,dy,dz,Math.sqrt(r2)]);}
  for(let i=0;i<n;i++)this.pressure[i]=2.5*Math.max(0,this.density[i]-this.restDensity);this.force.fill(0);
  for(const [i,j,dx,dy,dz,r] of pairs){const pi=this.pressure[i],pj=this.pressure[j],ri=Math.max(.1,this.density[i]),rj=Math.max(.1,this.density[j]),a=m*(pi/ri**2+pj/rj**2)*spiky*(h-r)**2/r,mu=.12*m*spiky*(h-r)/(ri*rj);for(let k=0;k<3;k++){const force=a*[dx,dy,dz][k]+mu*(v[j*3+k]-v[i*3+k]);this.force[i*3+k]+=force;this.force[j*3+k]-=force;}}
  const speedLimit=Math.max(this.span*.3,Math.abs(speed)*2);
  for(let i=0;i<n;i++){const at=i*3;for(let k=0;k<3;k++){const drive=k===0?(speed-v[at])*.9:-v[at+k]*.12;v[at+k]+=dt*(this.force[at+k]+drive);}const norm=Math.hypot(v[at],v[at+1],v[at+2]);if(norm>speedLimit)for(let k=0;k<3;k++)v[at+k]*=speedLimit/norm;for(let k=0;k<3;k++)p[at+k]+=v[at+k]*dt;
   for(const s of solids){const dx=p[at]-s[0],dy=p[at+1]-s[1],dz=p[at+2]-s[2],r=Math.hypot(dx,dy,dz),limit=s[3];if(r<limit&&r>1e-7){const normal=[dx/r,dy/r,dz/r];let dot=0;for(let k=0;k<3;k++){p[at+k]=s[k]+normal[k]*(limit+.002);dot+=v[at+k]*normal[k];}if(dot<0)for(let k=0;k<3;k++)v[at+k]-=dot*normal[k];}}
   if(p[at]>this.box[1])p[at]=this.box[0];if(p[at]<this.box[0])p[at]=this.box[1];for(let k=1;k<3;k++){const lo=this.box[k*2],hi=this.box[k*2+1];if(p[at+k]<lo||p[at+k]>hi){p[at+k]=Math.max(lo,Math.min(hi,p[at+k]));v[at+k]*=-.35;}}
  }this.steps++;
 }
}
export class FluidParticles{
 constructor(parent){this.simulation=new ParticleFluid();this.geometry=new THREE.BufferGeometry();this.geometry.setAttribute('position',new THREE.BufferAttribute(this.simulation.position,3));this.material=new THREE.PointsMaterial({color:'#8bd9da',size:.025,transparent:true,opacity:.58,sizeAttenuation:true,depthWrite:false});this.points=new THREE.Points(this.geometry,this.material);this.points.frustumCulled=false;this.points.visible=false;parent.add(this.points);}
 reset(span){this.simulation.reset(this.simulation.count,span);this.geometry.setAttribute('position',new THREE.BufferAttribute(this.simulation.position,3));this.material.size=span*.0028;}
 update(dt,solver,upright=false,metresPerUnit=null){this.points.rotation.z=upright?-Math.PI/2:0;if(!this.points.visible||!solver)return;const solids=solver.nodes.map(n=>[...solver.transforms[n.id].position,n.radius*.65]);this.simulation.step(dt,solver.settings.waterSpeed/(metresPerUnit||solver.settings.bodyLength/solver.length),solids);this.geometry.attributes.position.needsUpdate=true;}
}
