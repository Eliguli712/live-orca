import * as THREE from 'three';

// Canvas2D renders the same transformed, colored mesh patches when WebGL2 is absent.
export class SoftwareRenderer {
  constructor(){
    this.domElement=document.createElement('canvas');this.context=this.domElement.getContext('2d',{alpha:true});
    if(!this.context)throw new Error('Canvas rendering unavailable');
    this.info={render:{calls:0}};this.ratio=1;this.signature='';this.compatibility=true;this.cache=new WeakMap();
    this.matrix=new THREE.Matrix4();this.localMatrix=new THREE.Matrix4();
    this.palette=new Map();
  }
  setPixelRatio(r){this.ratio=Math.min(r,2.5);}
  setClearColor(){}
  setSize(w,h){this.width=w;this.height=h;this.domElement.width=Math.round(w*this.ratio);this.domElement.height=Math.round(h*this.ratio);this.domElement.style.width=w+'px';this.domElement.style.height=h+'px';this.signature='';}
  render(scene,camera){
    scene.updateMatrixWorld();camera.updateMatrixWorld();const objects=[],lines=[],points=[];
    scene.traverseVisible(o=>{if(o.isMesh)objects.push(o);else if(o.isLineSegments||o.isLine)lines.push(o);else if(o.isPoints)points.push(o);});
    const sig=camera.matrixWorld.elements.join(',')+camera.zoom+this.width+objects.map(o=>`${o.geometry.id}:${o.geometry.attributes.position.version}:${o.geometry.attributes.color?.version}:${o.geometry.index?.count}:${o.material.wireframe}:${o.matrixWorld.elements.join(',')}`).join('|')+lines.map(o=>o.geometry.attributes.position.version).join(',');
    if(sig===this.signature)return;this.signature=sig;
    const ctx=this.context,w=this.width,h=this.height;ctx.setTransform(this.ratio,0,0,this.ratio,0,0);ctx.clearRect(0,0,w,h);ctx.lineJoin='round';
    this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const project=o=>{
      const g=o.geometry,a=g.attributes.position.array;let cache=this.cache.get(o);
      if(!cache||cache.projected.length!==a.length){cache={projected:new Float32Array(a.length)};this.cache.set(o,cache);}
      this.localMatrix.multiplyMatrices(this.matrix,o.matrixWorld);const m=this.localMatrix.elements,p=cache.projected;
      for(let j=0;j<a.length;j+=3){const x=a[j],y=a[j+1],z=a[j+2],iw=1/(m[3]*x+m[7]*y+m[11]*z+m[15]);p[j]=((m[0]*x+m[4]*y+m[8]*z+m[12])*iw+1)*w*.5;p[j+1]=(1-(m[1]*x+m[5]*y+m[9]*z+m[13])*iw)*h*.5;p[j+2]=(m[2]*x+m[6]*y+m[10]*z+m[14])*iw;}
      return p;
    };
    for(const o of lines){
      const p=project(o),g=o.geometry,idx=g.index?.array,cc=g.attributes.color?.array,mat=Array.isArray(o.material)?o.material[0]:o.material;
      ctx.globalAlpha=mat.opacity??1;ctx.lineWidth=mat.linewidth||1;
      const count=idx?idx.length:p.length/3;
      for(let i=0;i<count-1;i+=o.isLineSegments?2:1){const a=(idx?idx[i]:i)*3,b=(idx?idx[i+1]:i+1)*3;if(p[a+2]<-1||p[b+2]>1)continue;
        ctx.strokeStyle=cc?`rgb(${Math.round(Math.pow(cc[a],1/2.2)*255)},${Math.round(Math.pow(cc[a+1],1/2.2)*255)},${Math.round(Math.pow(cc[a+2],1/2.2)*255)})`:'#'+mat.color.getHexString();
        ctx.beginPath();ctx.moveTo(p[a],p[a+1]);ctx.lineTo(p[b],p[b+1]);ctx.stroke();}
    }
    const projected=objects.map(project),records=[];
    for(let k=0;k<objects.length;k++){
      const o=objects[k],g=o.geometry,idx=g.index?.array,p=projected[k],count=Math.min(idx?idx.length:p.length/3,g.drawRange.count);
      for(let i=0;i<count;i+=3){const a=(idx?idx[i]:i)*3,b=(idx?idx[i+1]:i+1)*3,c=(idx?idx[i+2]:i+2)*3,z=(p[a+2]+p[b+2]+p[c+2])/3;
        if(z<-1||z>1||Math.max(p[a],p[b],p[c])<0||Math.min(p[a],p[b],p[c])>w||Math.max(p[a+1],p[b+1],p[c+1])<0||Math.min(p[a+1],p[b+1],p[c+1])>h)continue;
        records.push({z,k,a,b,c});}
    }
    records.sort((a,b)=>b.z-a.z);
    for(const {k,a,b,c} of records){
      const o=objects[k],g=o.geometry,p=projected[k],n=g.attributes.normal?.array,colors=g.attributes.color?.array,mat=Array.isArray(o.material)?o.material[0]:o.material;
      ctx.globalAlpha=mat.opacity??1;ctx.beginPath();ctx.moveTo(p[a],p[a+1]);ctx.lineTo(p[b],p[b+1]);ctx.lineTo(p[c],p[c+1]);ctx.closePath();
      if(mat.wireframe){ctx.strokeStyle='#9de0c9';ctx.lineWidth=.45;ctx.stroke();continue;}
      let light=.82;
      if(n){const nx=(n[a]+n[b]+n[c])/3,ny=(n[a+1]+n[b+1]+n[c+1])/3,nz=(n[a+2]+n[b+2]+n[c+2])/3;light=.43+.46*Math.max(0,nx*-.35+ny*.72+nz*.6)+.11*Math.max(0,nx*.4+ny*.2-nz*.8);}
      const col=colors?[colors[a],colors[a+1],colors[a+2]]:[mat.color.r,mat.color.g,mat.color.b];
      const rgb=col.map(v=>Math.min(255,Math.round(Math.pow(Math.max(0,v),1/2.2)*255*light)));
      ctx.fillStyle=`rgb(${rgb.join(',')})`;ctx.fill();ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.28;ctx.stroke();
    }
    for(const o of points){const p=project(o),mat=o.material;ctx.globalAlpha=mat.opacity??1;ctx.fillStyle='#'+mat.color.getHexString();for(let i=0;i<p.length;i+=3){if(p[i+2]<-1||p[i+2]>1)continue;ctx.beginPath();ctx.arc(p[i],p[i+1],3,0,Math.PI*2);ctx.fill();}}
    ctx.globalAlpha=1;this.info.render.calls++;
  }
}
