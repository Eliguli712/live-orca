// Cosmetic ivory/ochre patina, anchored to the unposed scan. No geometry changes.
export const WHITE_BONE = '#f4f4f1';
export const STAIN_LINEAR = Float32Array.from({length:256},(_,i)=>{
  const c=i/255; return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);
});
const clamp=x=>Math.max(0,Math.min(1,x));
const pale=[247,241,224],ochre=[174,124,70],umber=[111,73,39];
export function patinaAmount(x,y,z,cavity=0,joint=0){
  const cloud=clamp(.5+.23*Math.sin(2.8*x+1.1*y-.7*z)+.15*Math.sin(7.2*y+4.9*z+1.3*Math.sin(3*x))+.12*Math.sin(12.7*x-5.3*z+4.1*y));
  return clamp(.07+Math.pow(cloud,2.1)*(joint<2?.66:.82)+clamp(cavity)*.65);
}
export function patinaRGB(amount,out,at=0){
  const t=clamp(amount),deep=clamp((t-.62)/.38);
  for(let k=0;k<3;k++)out[at+k]=Math.round((pale[k]+(ochre[k]-pale[k])*t)*(1-deep)+(umber[k])*deep);
}
export function makeBoneStain(rest,normals,joints,indices,dental){
  const nv=rest.length/3,sum=new Float32Array(nv),lengths=new Float32Array(nv);
  if(indices)for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    edge(a,b);edge(b,c);edge(c,a);
  }
  function edge(a,b){
    const aa=a*3,bb=b*3,x=rest[bb]-rest[aa],y=rest[bb+1]-rest[aa+1],z=rest[bb+2]-rest[aa+2],l=Math.hypot(x,y,z);
    sum[a]+=x*normals[aa]+y*normals[aa+1]+z*normals[aa+2];sum[b]-=x*normals[bb]+y*normals[bb+1]+z*normals[bb+2];lengths[a]+=l;lengths[b]+=l;
  }
  const colors=new Uint8Array(nv*3);
  for(let i=0;i<nv;i++){
    const at=i*3,cavity=clamp(sum[i]/Math.max(lengths[i],1e-10)*5),crown=dental?dental[at]/255:0,margin=dental?dental[at+1]/255:0;
    const amount=clamp(patinaAmount(rest[at],rest[at+1],rest[at+2],cavity,joints?.[i]??0)*(1-.38*crown)+margin*.12);
    patinaRGB(amount,colors,at);
  }
  return colors;
}
export const PATINA_GLSL = `
float patinaAmount(vec3 p,float cavity,float joint){
 float cloud=clamp(.5+.23*sin(2.8*p.x+1.1*p.y-.7*p.z)+.15*sin(7.2*p.y+4.9*p.z+1.3*sin(3.0*p.x))+.12*sin(12.7*p.x-5.3*p.z+4.1*p.y),0.,1.);
 return clamp(.07+pow(cloud,2.1)*(joint<2.0?.66:.82)+clamp(cavity,0.,1.)*.65,0.,1.);
}
vec3 patinaColor(vec3 p,float cavity,float joint){
 float t=patinaAmount(p,cavity,joint),deep=clamp((t-.62)/.38,0.,1.);
 vec3 srgb=mix(mix(vec3(247.,241.,224.),vec3(174.,124.,70.),t),vec3(111.,73.,39.),deep)/255.;
 return mix(srgb/12.92,pow((srgb+.055)/1.055,vec3(2.4)),step(vec3(.04045),srgb));
}`;
