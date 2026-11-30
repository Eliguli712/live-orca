export const BASE_BODY_METRES=5.96;
export const BASE_SKELETON_METRES=5.45;
export function scalingProfile(manifest,mode='source',positiveExponent=1.10){
 if(!['source','isometric9','allometric9','positive9'].includes(mode)||!Number.isFinite(positiveExponent)||positiveExponent<1||positiveExponent>1.35)throw Error('Invalid growth profile');
 const bounds=manifest.displayBounds,anchor=manifest.nodes[0].restPosition.slice(),span=bounds[1][0]-bounds[0][0],target=mode==='source'?BASE_BODY_METRES:9,q=target/BASE_BODY_METRES;
 const exponents=mode==='positive9'?{length:positiveExponent,height:positiveExponent,width:positiveExponent*1.13}:mode==='allometric9'?{length:.78,height:.78*1.15,width:.78*1.13}:{length:1,height:1,width:1};
 const head=[q**exponents.length,q**exponents.height,q**exponents.width];
 const left=anchor[0]-bounds[0][0],right=bounds[1][0]-anchor[0],trunk=[(span*q-left*head[0])/right,q,q];
 return {mode,sourceBodyMetres:BASE_BODY_METRES,sourceSkeletonMetres:BASE_SKELETON_METRES,targetBodyMetres:target,targetSkeletonMetres:BASE_SKELETON_METRES*q,displayMetresPerUnit:BASE_SKELETON_METRES/span,ratio:q,anchor,head,trunk,sourceSpan:span,targetSpan:span*q,cranialExponents:exponents,positiveExponent,postcranialAxialClosure:trunk[0]/q,scope:mode==='positive9'?'Adjustable positive-growth scenario: body-to-cranial-length exponent defaults to 1.10 as an explicit scenario assumption, distinct from the published fit 0.78. Width-to-cranial-length exponent 1.13 follows Takahashi et al. (2021). Height follows cranial length. Axial closure preserves the 9 m body reference.':'Cranial growth coefficients from Takahashi et al. (2021), applied as a 9 m scenario; postcranial dimensions use isometry and an explicit axial-span closure. Not a measured nine-metre specimen.'};
}
export function morphPoint(point,joint,profile){const scale=joint<2?profile.head:profile.trunk;return point.map((v,k)=>profile.anchor[k]+(v-profile.anchor[k])*scale[k]);}
export function morphNormal(normal,joint,profile){const s=joint<2?profile.head:profile.trunk,n=normal.map((v,k)=>v/s[k]),length=Math.hypot(...n)||1;return n.map(v=>v/length);}
export function morphArrays(rest,normals,joints,profile){
 const positions=new Float32Array(rest.length),normal=new Float32Array(normals.length);
 for(let i=0;i<joints.length;i++){const at=i*3,s=joints[i]<2?profile.head:profile.trunk;let length=0;for(let k=0;k<3;k++){positions[at+k]=profile.anchor[k]+(rest[at+k]-profile.anchor[k])*s[k];normal[at+k]=normals[at+k]/s[k];length+=normal[at+k]**2;}length=Math.sqrt(length)||1;for(let k=0;k<3;k++)normal[at+k]/=length;}
 return {positions,normals:normal};
}
export function morphManifest(base,profile){
 const m=structuredClone(base);m.nodes=m.nodes.map(n=>({...n,restPosition:morphPoint(n.restPosition,n.id,profile),radius:n.radius*(n.id<2?profile.head[1]:profile.trunk[1]),gap:n.gap*profile.trunk[0]}));
 m.jawHinge.position=morphPoint(m.jawHinge.position,1,profile);
 m.cartilage=m.cartilage.map(d=>({...d,center:morphPoint(d.center,4,profile),radiusY:d.radiusY*profile.trunk[1],radiusZ:d.radiusZ*profile.trunk[2],thickness:d.thickness*profile.trunk[0]}));
 m.displayBounds=[morphPoint(base.displayBounds[0],0,profile),morphPoint(base.displayBounds[1],4,profile)];m.scaling=profile;return m;
}
