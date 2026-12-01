const words={
 en:{
  loading:'Bringing the skeleton into view', ready:'The interactive preview is ready',
  reveal:'Tracing the edges of the skeleton…', failed:'The 3D viewer could not start. The exhibit and downloads remain available.',
  enter:'Explore the Skeleton', progress:'Preparing the specimen'
 },
 zh:{
  loading:'骨架正在浮现', ready:'交互预览已准备完成',
  reveal:'正在照亮骨架轮廓…', failed:'此设备暂未启动视图，仍可浏览展陈与下载数据。',
  enter:'探索骨架', progress:'标本加载进度'
 }
};
const $=id=>document.getElementById(id);
const REVEAL_MS=1250;
const LEAVE_MS=720;

// Rasterize all visible triangle boundaries once per layout. The alpha border
// picks up the outside silhouette as well as holes in the skull and rib cage.
function traceOutline(mask,outline,width,height){
 const pixels=mask.getImageData(0,0,width,height).data;
 const contour=outline.createImageData(width,height);
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
  const i=(y*width+x)*4,alpha=pixels[i+3];
  if(!alpha)continue;
  const adjacent=Math.min(pixels[i-1],pixels[i+7],pixels[i-4*width+3],pixels[i+4*width+3]);
  if(adjacent>=alpha)continue;
  contour.data[i]=186;
  contour.data[i+1]=255;
  contour.data[i+2]=235;
  contour.data[i+3]=alpha-adjacent;
 }
 outline.putImageData(contour,0,0);
}

export class Entrance{
 constructor(){
  this.root=$('entrance');
  this.active=Boolean(this.root)&&!location.hash;
  this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.phase='loading';
  this.language='en';
  if(!this.root)return;
  if(!this.active){
   this.root.hidden=true;
   document.body.classList.remove('entrance-active');
   return;
  }
  this.canvas=$('entrance-canvas');
  this.context=this.canvas.getContext('2d');
  this.layer=document.createElement('canvas');
  this.whiteLayer=document.createElement('canvas');
  this.outline=document.createElement('canvas');
  this.root.hidden=false;
  document.body.classList.add('entrance-active');
  this.underlay=[...document.querySelectorAll('main,.site-header,footer,.skip-link')];
  this.underlay.forEach(element=>element.inert=true);
  $('entrance-enter').addEventListener('click',()=>this.enter('explore'));
  $('entrance-become').addEventListener('click',()=>this.enter('explore',true));
  $('entrance-support').addEventListener('click',()=>this.enter('support'));
  $('entrance-skip').addEventListener('click',()=>this.enter(null));
  this.keyboard=event=>{
   if(event.key==='Escape')this.enter(null);
   if(event.key==='Tab'){this.manualNavigation=true;clearTimeout(this.autoEnter);}
  };
  document.addEventListener('keydown',this.keyboard);
  this.observer=new ResizeObserver(()=>this.paint());
  this.observer.observe(this.canvas);
 }

 setLanguage(language){this.language=language;this.status();}
 status(){
  if(!this.root)return;
  const text=words[this.language]||words.en;
  $('entrance-phase').textContent=text[this.phase];
  $('entrance-meter').setAttribute('aria-label',text.progress);
  $('entrance-enter').textContent=text.enter;
 }
 setProgress(fraction){
  const percent=Math.round(fraction*100);
  $('entrance-percent').textContent=percent+'%';
  $('entrance-meter').setAttribute('aria-valuenow',String(percent));
  $('entrance-meter').style.setProperty('--progress',fraction);
 }
 progress({fraction},native=true){
  if(this.active&&!this.modelReady&&!native)
   this.setProgress(Math.min(.99,Math.max(0,Number(fraction)||0)));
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
  this.phase=this.reduced?'ready':'reveal';
  this.status();
  this.setProgress(1);
  this.enableEntry();
  this.revealStart=performance.now();
  this.draw(this.revealStart);
  if(!this.manualNavigation)this.autoEnter=setTimeout(()=>this.enter('explore',false,true),this.reduced?150:REVEAL_MS+300);
 }
 enableEntry(){
  $('entrance-enter').disabled=false;
  $('entrance-become').disabled=false;
 }
 fail(){
  if(!this.active||this.modelReady)return;
  this.phase='failed';
  this.status();
  this.enableEntry();
 }

 paint(){
  const src=this.data?.rest;
  if(!this.active||!src?.length||!this.context)return;
  const rect=this.canvas.getBoundingClientRect();
  const w=Math.round(rect.width),h=Math.round(rect.height);
  if(!w||!h||(this.width===w&&this.height===h))return;
  const ratio=Math.min(devicePixelRatio||1,2);
  this.width=w;this.height=h;this.ratio=ratio;
  this.canvas.width=this.layer.width=this.whiteLayer.width=Math.round(w*ratio);
  this.canvas.height=this.layer.height=this.whiteLayer.height=Math.round(h*ratio);
  this.outline.width=w;this.outline.height=h;
  const maskCanvas=document.createElement('canvas');
  maskCanvas.width=w;maskCanvas.height=h;
  const mask=maskCanvas.getContext('2d',{willReadFrequently:true});
  const outline=this.outline.getContext('2d');
  const points=this.layer.getContext('2d');
  const whitePoints=this.whiteLayer.getContext('2d');
  const scale=Math.min(w/11.4,h/3.9);
  const projected=new Float32Array(src.length);
  for(let i=0;i<src.length;i+=3){
   const x=src[i],y=src[i+1],z=src[i+2],depth=-.17*x+.985*z;
   projected[i]=w*.5+(.985*x+.17*z)*scale;
   projected[i+1]=h*.52-(.96*y-.28*depth)*scale;
   projected[i+2]=depth;
  }
  const index=this.data.geometry?.index?.array;
  mask.fillStyle='#fff';
  if(index){
   for(let i=0;i<index.length;i+=3){
    const a=index[i]*3,b=index[i+1]*3,c=index[i+2]*3;
    mask.beginPath();
    mask.moveTo(projected[a],projected[a+1]);
    mask.lineTo(projected[b],projected[b+1]);
    mask.lineTo(projected[c],projected[c+1]);
    mask.closePath();
    mask.fill();
   }
  }
  traceOutline(mask,outline,w,h);
  this.canvas.dataset.edgeLighting='silhouette-and-gaps';
  points.setTransform(ratio,0,0,ratio,0,0);
  whitePoints.setTransform(ratio,0,0,ratio,0,0);
  whitePoints.fillStyle='#f3f5ee';
  const order=[];
  const stride=Math.max(1,Math.ceil(src.length/54000));
  for(let i=0;i<src.length;i+=3*stride)order.push(i);
  order.sort((a,b)=>projected[a+2]-projected[b+2]);
  const stain=this.data.stainColors;
  for(const i of order){
   const alpha=Math.max(.22,Math.min(.9,.55+projected[i+2]*.24));
   points.fillStyle=stain?`rgba(${stain[i]},${stain[i+1]},${stain[i+2]},${alpha})`:`rgba(212,178,136,${alpha})`;
   points.fillRect(projected[i],projected[i+1],1.15,1.15);
   whitePoints.globalAlpha=alpha;
   whitePoints.fillRect(projected[i],projected[i+1],1.15,1.15);
  }
  if(this.reduced&&this.modelReady)this.draw(performance.now());
 }

 draw(time){
  if(!this.active)return;
  if(!this.reduced)this.frame=requestAnimationFrame(t=>this.draw(t));
  if(!this.width||!this.modelReady)return;
  const ctx=this.context,w=this.width,h=this.height,r=this.ratio;
  const t=this.reduced?1:Math.min(1,(time-this.revealStart)/REVEAL_MS);
  const edge=w*(.12+.86*t);
  ctx.setTransform(r,0,0,r,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,0,t===1?w:edge,h);
  ctx.clip();
  const fade=Math.min(1,Math.max(0,(t-.2)/.76));
  const white=fade*fade*(3-2*fade);
  ctx.globalAlpha=.94*(1-white);
  ctx.drawImage(this.layer,0,0,w,h);
  ctx.globalAlpha=.94*white;
  ctx.drawImage(this.whiteLayer,0,0,w,h);
  ctx.globalCompositeOperation='lighter';
  ctx.filter='blur(3px)';
  ctx.globalAlpha=.8;
  ctx.drawImage(this.outline,0,0,w,h);
  ctx.filter='none';
  ctx.globalAlpha=this.reduced?.65:.64+.16*Math.sin(time*.0032);
  ctx.drawImage(this.outline,0,0,w,h);
  ctx.restore();
  if(t<1){
   const ray=ctx.createLinearGradient(edge-54,0,edge+10,0);
   ray.addColorStop(0,'#b1ffdc00');
   ray.addColorStop(.86,'#b1ffdc55');
   ray.addColorStop(1,'#b1ffdc00');
   ctx.fillStyle=ray;
   ctx.fillRect(edge-54,h*.1,64,h*.8);
  }
 }

 enter(target,become=false,automatic=false){
  if(!this.active)return;
  this.active=false;
  clearTimeout(this.autoEnter);
  cancelAnimationFrame(this.frame);
  this.observer.disconnect();
  document.removeEventListener('keydown',this.keyboard);
  this.data=null;
  this.root.classList.add('entrance-leaving');
  window.dispatchEvent(new CustomEvent('orca-entrance-enter',{detail:{target,automatic}}));
  document.body.classList.remove('entrance-active');
  this.underlay.forEach(element=>element.inert=false);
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
  else setTimeout(complete,LEAVE_MS);
 }
}
