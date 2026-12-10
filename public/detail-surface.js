// Factored indexed surface: shared subtriangle patterns and precomputed PN weights.
// Counts below refer to the complete expansion, independently of view-dependent draws.
export const NATIVE_FACES=2486130;
export const TWO_BILLION=2000000000;
export const EXTRA_PATCHES=(TWO_BILLION-NATIVE_FACES*804)/2;
export const DETAIL_CAP=.00237;
export const DETAIL_LEVELS=[
 {id:'native',frequency:1,triangles:NATIVE_FACES},
 {id:'4',frequency:2,triangles:NATIVE_FACES*4},
 {id:'16',frequency:4,triangles:NATIVE_FACES*16},
 {id:'64',frequency:8,triangles:NATIVE_FACES*64},
 {id:'256',frequency:16,triangles:NATIVE_FACES*256},
 {id:'2b',frequency:28,triangles:TWO_BILLION}
];
export function detailTemplate(frequency,extra=0){
 const points=[],triangles=[],ids=new Map();
 for(let a=0;a<=frequency;a++)for(let b=0;b<=frequency-a;b++){ids.set(a+','+b,points.length/3);points.push(a/frequency,b/frequency,1-(a+b)/frequency);}
 const id=(a,b)=>ids.get(a+','+b);
 for(let a=0;a<frequency;a++)for(let b=0;b<frequency-a;b++){
  triangles.push([id(a,b),id(a+1,b),id(a,b+1)]);
  if(a+b<frequency-1)triangles.push([id(a+1,b),id(a+1,b+1),id(a,b+1)]);
 }
 // Deterministic interior-centroid splits retain every boundary edge of the grid.
 const order=triangles.map((t,i)=>({i,d:Math.min(...t.flatMap(v=>points.slice(v*3,v*3+3)))})).sort((a,b)=>b.d-a.d||a.i-b.i);
 const chosen=new Set(order.slice(0,extra).map(x=>x.i)),indices=[];
 triangles.forEach((t,i)=>{
  if(!chosen.has(i)){indices.push(...t);return;}
  const v=points.length/3;for(let k=0;k<3;k++)points.push((points[t[0]*3+k]+points[t[1]*3+k]+points[t[2]*3+k])/3);
  indices.push(t[0],t[1],v,t[1],t[2],v,t[2],t[0],v);
 });
 return {frequency,extra,barycentric:new Float32Array(points),indices:new Uint16Array(indices),triangles:indices.length/3};
}
export function detailDisplacementLimit(positions,indices,cap=DETAIL_CAP){
 const a=indices[0]*3,b=indices[1]*3,c=indices[2]*3;
 const abx=positions[b]-positions[a],aby=positions[b+1]-positions[a+1],abz=positions[b+2]-positions[a+2];
 const acx=positions[c]-positions[a],acy=positions[c+1]-positions[a+1],acz=positions[c+2]-positions[a+2];
 const twiceArea=Math.hypot(aby*acz-abz*acy,abz*acx-abx*acz,abx*acy-aby*acx);
 const longestEdge=Math.max(Math.hypot(abx,aby,abz),Math.hypot(acx,acy,acz),Math.hypot(acx-abx,acy-aby,acz-abz));
 // A thin source face gets less influence from the interpolated normals.
 return longestEdge>0?Math.min(cap,.12*twiceArea/longestEdge):0;
}
export function evaluateDetail(a,b,c,na,nb,nc,weights,bary,cap=DETAIL_CAP){
 const [u,v,w]=bary,ns=[na,nb,na,nc,nb,nc],basis=[3*u*u*v,3*u*v*v,3*u*u*w,3*u*w*w,3*v*v*w,3*v*w*w];
 const delta=[0,0,0],center=[0,0,0];
 for(let j=0;j<6;j++)for(let k=0;k<3;k++){const d=-weights[j]*ns[j][k];delta[k]+=basis[j]*d;center[k]+=d*.25;}
 for(let k=0;k<3;k++)delta[k]+=6*u*v*w*center[k];
 const edge=Math.max(0,Math.min(1,Math.min(u,v,w)/.08)),fade=edge*edge*(3-2*edge),size=Math.hypot(...delta),bound=Math.min(1,detailDisplacementLimit([...a,...b,...c],[0,1,2],cap)/Math.max(size,1e-20));
 return a.map((x,k)=>u*x+v*b[k]+w*c[k]+delta[k]*bound*fade);
}
export function pnWeights(a,b,c,na,nb,nc){const p=[a,b,c],n=[na,nb,nc];return [[0,1],[1,0],[0,2],[2,0],[1,2],[2,1]].map(([i,j])=>p[i].reduce((s,x,k)=>s+(p[j][k]-x)*n[i][k]/3,0));}
export const DETAIL_GLSL=`
uniform highp sampler2D uPatchData;
uniform vec3 uDetailAnchor;
uniform vec3 uDetailHead;
uniform vec3 uDetailTrunk;
uniform vec4 uRigXY[44];
uniform float uRigZ[44];
uniform float uRigUpright;
vec4 patchTexel(int k){int at=gl_InstanceID*16+k;return texelFetch(uPatchData,ivec2(at%64,at/64),0);}
void orcaDetail(vec3 uv,out vec3 p,out vec3 n,out vec3 color){
 vec4 pa=patchTexel(0),pb=patchTexel(1),pc=patchTexel(2),na=patchTexel(3),nb=patchTexel(4),nc=patchTexel(5),ca=patchTexel(6),cb=patchTexel(7),cc=patchTexel(8);
 float u=uv.x,v=uv.y,w=uv.z;
 vec3 e0=-pb.w*na.xyz,e1=-pc.w*nb.xyz,e2=-na.w*na.xyz,e3=-nb.w*nc.xyz,e4=-nc.w*nb.xyz,e5=-ca.w*nc.xyz;
 vec3 d=3.*(u*u*v*e0+u*v*v*e1+u*u*w*e2+u*w*w*e3+v*v*w*e4+v*w*w*e5)+1.5*u*v*w*(e0+e1+e2+e3+e4+e5);
 d*=min(1.,patchTexel(12).x/max(length(d),1.e-20))*smoothstep(0.,.08,min(u,min(v,w)));
 p=u*pa.xyz+v*pb.xyz+w*pc.xyz+d;
 int joint=int(pa.w+.5);vec3 scale=joint<2?uDetailHead:uDetailTrunk;
 p=uDetailAnchor+scale*(p-uDetailAnchor);
 n=(u*patchTexel(9).xyz+v*patchTexel(10).xyz+w*patchTexel(11).xyz)/scale;n/=max(length(n),1.e-20);
 vec4 q=uRigXY[joint];p=vec3(q.x*p.x-q.y*p.y+q.z,q.y*p.x+q.x*p.y+q.w,p.z+uRigZ[joint]);n=vec3(q.x*n.x-q.y*n.y,q.y*n.x+q.x*n.y,n.z);
 if(uRigUpright>.5){p=vec3(p.y,-p.x,p.z);n=vec3(n.y,-n.x,n.z);}
 color=u*ca.xyz+v*cb.xyz+w*cc.xyz;
}`;
