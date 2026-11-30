const copy={
 en:{
  preparing:'Bringing the skeleton into view',
  ready:'Original detail is ready',
  preview:'The interactive preview is ready',
  revealing:'The stained skeleton fades to white. Opening the gallery…',
  failed:'The preview is ready. Original detail remains available to download.',
  fatal:'The viewer could not start. The exhibit and downloads remain available.',
  enter:'Explore the Skeleton'
 },
 zh:{
  preparing:'骨架正在浮现',
  ready:'原始精度已准备完成',
  preview:'交互预览已准备完成',
  revealing:'骨架正由染色淡为白色，即将进入展厅…',
  failed:'预览已准备完成，仍可下载完整原始数据。',
  fatal:'此设备暂未启动视图，仍可浏览展陈与下载数据。',
  enter:'探索骨架'
 }
};

const $=id=>document.getElementById(id);
const stainHold=550;
const fadeDuration=1050;
const whiteHold=180;
const leaveDuration=720;

function drawSkeleton(layers,data,width,height,ratio){
 const positions=data.rest;
 const colors=data.stainColors;
 const normals=data.finishedNormals||data.normals;
 const indices=data.geometry?.index?.array;
 const projected=new Float32Array(positions.length);
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(let i=0;i<positions.length;i+=3){
  const x=positions[i],y=positions[i+1],z=positions[i+2];
  const depth=-x*.17+z*.985;
  const horizontal=x*.985+z*.17;
  const vertical=y*.96-depth*.28;
  projected[i]=horizontal;
  projected[i+1]=vertical;
  projected[i+2]=depth;
  minX=Math.min(minX,horizontal);maxX=Math.max(maxX,horizontal);
  minY=Math.min(minY,vertical);maxY=Math.max(maxY,vertical);
 }

 const scale=Math.min(width*.86/(maxX-minX),height*.70/(maxY-minY));
 if(!Number.isFinite(scale)||scale<=0)return;
 const centerX=(minX+maxX)*.5,centerY=(minY+maxY)*.5;
 for(let i=0;i<projected.length;i+=3){
  projected[i]=width*.5+(projected[i]-centerX)*scale;
  projected[i+1]=height*.54-(projected[i+1]-centerY)*scale;
 }

 const faceCount=Math.floor((indices?.length??positions.length/3)/3);
 const depths=new Float32Array(faceCount);
 const order=Array.from({length:faceCount},(_,i)=>i);
 const vertex=i=>(indices?indices[i]:i)*3;
 for(let i=0;i<faceCount;i++){
  const start=i*3;
  depths[i]=projected[vertex(start)+2]+projected[vertex(start+1)+2]+projected[vertex(start+2)+2];
 }
 order.sort((a,b)=>depths[a]-depths[b]);

 for(const layer of layers){
  layer.setTransform(ratio,0,0,ratio,0,0);
  layer.clearRect(0,0,width,height);
  layer.lineJoin='round';
  layer.lineWidth=.35;
 }
 for(const face of order){
  const a=vertex(face*3),b=vertex(face*3+1),c=vertex(face*3+2);
  let light=.85;
  if(normals?.length===positions.length){
   const nx=(normals[a]+normals[b]+normals[c])/3;
   const ny=(normals[a+1]+normals[b+1]+normals[c+1])/3;
   const nz=(normals[a+2]+normals[b+2]+normals[c+2])/3;
   light=.58+.38*Math.max(0,nx*-.35+ny*.72+nz*.6)+.10*Math.max(0,nx*.4+ny*.2-nz*.8);
  }
  const red=colors?(colors[a]+colors[b]+colors[c])/3:215;
  const green=colors?(colors[a+1]+colors[b+1]+colors[c+1])/3:179;
  const blue=colors?(colors[a+2]+colors[b+2]+colors[c+2])/3:137;
  const shade=(r,g,b)=>`rgb(${Math.round(r*light)},${Math.round(g*light)},${Math.round(b*light)})`;
  const finishes=[shade(red,green,blue),shade(244,244,241)];
  for(let i=0;i<layers.length;i++){
   const layer=layers[i];
   layer.beginPath();
   layer.moveTo(projected[a],projected[a+1]);
   layer.lineTo(projected[b],projected[b+1]);
   layer.lineTo(projected[c],projected[c+1]);
   layer.closePath();
   layer.fillStyle=finishes[i];
   layer.strokeStyle=finishes[i];
   layer.fill();
   layer.stroke();
  }
 }
}

export class Entrance{
 constructor(){
  this.root=$('entrance');
  this.active=Boolean(this.root)&&!location.hash;
  this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.phase='preparing';
  this.language='en';
  this.modelReady=false;
  if(!this.root)return;
  if(!this.active){
   this.root.hidden=true;
   document.body.classList.remove('entrance-active');
   return;
  }

  this.canvas=$('entrance-canvas');
  this.whiteCanvas=document.createElement('canvas');
  this.whiteCanvas.className='entrance-canvas entrance-canvas-white';
  this.whiteCanvas.setAttribute('aria-hidden','true');
  this.canvas.after(this.whiteCanvas);
  this.layers=[this.canvas.getContext('2d'),this.whiteCanvas.getContext('2d')];
  this.root.style.setProperty('--bone-fade-duration',fadeDuration+'ms');
  this.root.hidden=false;
  document.body.classList.add('entrance-active');
  this.underlay=[...document.querySelectorAll('main,.site-header,footer,.skip-link')];
  this.underlay.forEach(el=>el.inert=true);

  $('entrance-enter').addEventListener('click',()=>this.enter('explore'));
  $('entrance-become').addEventListener('click',()=>this.enter('explore',true));
  $('entrance-support').addEventListener('click',()=>this.enter('support'));
  $('entrance-skip').addEventListener('click',()=>this.enter(null));
  this.keyboard=event=>{
   if(event.key==='Escape')this.enter(null);
   if(event.key==='Tab')clearTimeout(this.openTimer);
  };
  document.addEventListener('keydown',this.keyboard);
  if(typeof ResizeObserver==='function'){
   this.observer=new ResizeObserver(()=>this.paint());
   this.observer.observe(this.canvas);
  }
 }

 setLanguage(language){
  this.language=language;
  this.status();
 }

 status(){
  if(!this.root)return;
  const t=copy[this.language]||copy.en;
  $('entrance-phase').textContent=t[this.phase];
  $('entrance-enter').textContent=t.enter;
  $('entrance-meter').setAttribute('aria-label',this.language==='zh'?'标本加载进度':'Preparing the specimen');
 }

 setProgress(fraction){
  const percent=Math.round(100*fraction);
  $('entrance-percent').textContent=percent+'%';
  $('entrance-meter').setAttribute('aria-valuenow',String(percent));
  $('entrance-meter').style.setProperty('--progress',fraction);
 }

 progress({fraction},native=true){
  if(!this.active||this.modelReady||native)return;
  this.setProgress(Math.max(0,Math.min(.99,Number(fraction)||0)));
 }

 preview(data){
  if(!this.active||this.modelReady)return;
  this.data=data;
  this.paint();
  this.ready(false);
 }

 ready(full=true){
  if(!this.active)return;
  this.root.dataset.ready=full?'original':'preview';
  if(this.modelReady)return;
  this.modelReady=true;
  this.phase=full?'ready':'preview';
  this.status();
  this.setProgress(1);
  this.enableEntry();
  this.fadeTimer=setTimeout(()=>{
   if(!this.active)return;
   this.phase='revealing';
   this.status();
   this.root.classList.add('entrance-white');
   window.dispatchEvent(new CustomEvent('orca-entrance-fade',{detail:{duration:this.reduced?0:fadeDuration}}));
  },this.reduced?0:stainHold);
  this.openTimer=setTimeout(()=>this.enter('explore',false,true),
   this.reduced?whiteHold:stainHold+fadeDuration+whiteHold);
 }

 enableEntry(){
  $('entrance-enter').disabled=false;
  $('entrance-become').disabled=false;
 }

 fail(fatal=false){
  if(!this.active||this.modelReady)return;
  this.phase=fatal?'fatal':'failed';
  this.status();
  this.enableEntry();
 }

 paint(){
  if(!this.active||!this.data?.rest?.length||this.layers.some(layer=>!layer))return;
  const {width,height}=this.canvas.getBoundingClientRect();
  if(!width||!height)return;
  const ratio=Math.min(devicePixelRatio||1,1.75);
  const pixelsWide=Math.round(width*ratio),pixelsHigh=Math.round(height*ratio);
  if(this.painted&&this.canvas.width===pixelsWide&&this.canvas.height===pixelsHigh)return;
  for(const canvas of [this.canvas,this.whiteCanvas]){
   canvas.width=pixelsWide;
   canvas.height=pixelsHigh;
  }
  drawSkeleton(this.layers,this.data,width,height,ratio);
  this.painted=true;
 }

 enter(target,become=false,automatic=false){
  if(!this.active)return;
  this.active=false;
  clearTimeout(this.fadeTimer);
  clearTimeout(this.openTimer);
  this.observer?.disconnect();
  document.removeEventListener('keydown',this.keyboard);
  this.data=null;
  this.root.classList.add('entrance-leaving');
  window.dispatchEvent(new CustomEvent('orca-entrance-enter',{detail:{target,automatic}}));
  document.body.classList.remove('entrance-active');
  this.underlay.forEach(el=>el.inert=false);
  const complete=()=>{
   this.root.hidden=true;
   const destination=automatic&&target==='explore'?$('viewport'):target?$(target):document.querySelector('.site-header a');
   if(target&&destination){
    destination.tabIndex=-1;
    destination.scrollIntoView({block:'start',behavior:this.reduced?'auto':'smooth'});
   }
   destination?.focus({preventScroll:true});
   if(become)$('become-orca')?.click();
  };
  if(this.reduced)complete();
  else setTimeout(complete,leaveDuration);
 }
}
