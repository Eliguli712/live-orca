import {AcousticSpectrogram,SPECTROGRAM_PALETTES} from './acoustic-spectrogram.js';

const $=id=>document.getElementById(id);
const WAVE_BANDS=[60,500,2400,16000];
const spectrogramWords={
 en:{
  palette:'STFT palette',ocean:'Ocean',thermal:'Thermal',aurora:'Aurora',grayscale:'Grayscale',
  demo:'Show silent sweep demo',stop:'Return to live STFT',
  demoCaption:'Simulated frequency sweep and harmonics. Silent illustration of how the STFT chart reads.',
  liveCaption:'Live STFT · 4,096-point FFT · logarithmic frequency. Colour and the white trace show relative recording level in dBFS.',
  scale:'Relative level'
 },
 zh:{
  palette:'STFT 色阶',ocean:'深海',thermal:'热谱',aurora:'极光',grayscale:'灰度',
  demo:'查看静音扫频演示',stop:'返回实时 STFT',
  demoCaption:'模拟扫频和谐波，用于静音演示如何阅读 STFT 图。',
  liveCaption:'实时 STFT · 4,096 点 FFT · 对数频率轴。色阶和白色曲线表示录音的相对电平（dBFS）。',
  scale:'相对电平'
 }
};
export function motionGroupAt(model,seconds,dive){let best=null,distance=Infinity;for(const row of model.motionWindows){if(dive!=null&&row.dive!==String(dive))continue;const d=Math.abs((row.start+row.end)/2-seconds);if(d<distance){best=row;distance=d;}}return best&&distance<=4?best:null;}
export function transportGroup(model,group,quantile=.5){const row=model.motionToAcoustic[group];if(!row||quantile<0||quantile>=1)throw Error('Invalid group transport');let sum=0;for(let i=0;i<row.length;i++){sum+=row[i];if(quantile<sum+1e-12)return i;}return row.length-1;}
const words={en:{title:'Listen to Orcinus orca',play:'Recording + swimming',pause:'Pause recording',follow:'Follow learned movement groups',group:'Acoustic group',recording:'Field recording',auto:'Follow movement',all:'All acoustic groups',gain:'Listening volume',scope:'Bremer Canyon audio and the DTAG movement track are separate datasets. Group coupling is exploratory, without synchronized sound–motion training pairs. Vocalization does not drive jaw opening.',methods:'Acoustics, training data & research',off:'Sound is off until you start playback.',source:'Source',unpaired:'unpaired group coupling',independent:'Independent listening · static or research pose',spectrum:'Live STFT · 4,096-point FFT · logarithmic frequency in Hz. Colours and the current spectrum trace show relative level in dBFS.',waves:'The 3D rings follow recording intensity in three frequency bands.',groups:['A0 · lower modulation rank','A1 · middle modulation rank','A2 · higher modulation rank']},zh:{title:'聆听 Orcinus orca',play:'录音＋游动回放',pause:'暂停录音',follow:'跟随学习后的游动分组',group:'声学分组',recording:'野外录音',auto:'跟随游动分组',all:'全部声学分组',gain:'收听音量',scope:'Bremer Canyon 录音与 DTAG 游动轨迹来自不同数据集；分组联动属于初步探索，目前没有同步声音—运动训练对。发声不驱动张颌。',methods:'声学研究、训练数据与方法',off:'声音默认关闭，点击后播放。',source:'来源',unpaired:'未同步数据的分组联动',independent:'独立收听 · 静态或研究姿态',spectrum:'实时 STFT · 4,096 点 FFT · 对数频率轴（Hz）。色阶和当前频谱曲线表示相对电平（dBFS）。',waves:'三维声波环的强度随录音的三个频带变化。',groups:['A0 · 较低调制排序','A1 · 中等调制排序','A2 · 较高调制排序']}};
export class AcousticLink{
 constructor(studio){
  this.studio=studio;this.audio=$('orca-audio');this.serial=0;this.enabled=false;this.lastDraw=0;this.lastChoice=0;this.selectedGroup=null;
  this.spectrogram=new AcousticSpectrogram($('acoustic-spectrum'));
  this.audibleSpectrum={bandEnergy:new Float32Array(3),peakHz:0,spectrumTime:0,playing:false};
  this.addSpectrumControls();
  $('listen-orca')?.addEventListener('click',()=>this.toggle().catch(e=>this.error(e)));
  $('acoustic-group')?.addEventListener('change',()=>{this.choose(true);if(this.enabled)this.audio.play().catch(e=>this.error(e));});
  $('acoustic-recording')?.addEventListener('change',()=>{this.setClip($('acoustic-recording').value);$('acoustic-follow').checked=false;if(this.enabled)this.audio.play().catch(e=>this.error(e));});
  $('acoustic-volume')?.addEventListener('input',()=>{this.audio.volume=Number($('acoustic-volume').value);});this.audio.volume=Number($('acoustic-volume')?.value||.35);
  this.audio.addEventListener('play',()=>{
   this.stopDemo();
   this.enabled=true;this.switching=false;this.translate();
   this.prepareSpectrum().catch(error=>console.warn('Live STFT unavailable:',error.message));
   this.startSpectrum();
  });
  this.audio.addEventListener('pause',()=>{
   if(!this.switching&&!this.audio.ended)this.enabled=false;
   this.stopSpectrum();this.translate();
  });
  this.audio.addEventListener('seeking',()=>this.resetSpectrum());
  this.audio.addEventListener('ended',()=>{if(this.enabled){this.choose(true);this.audio.play().catch(e=>this.error(e));}});
  this.audio.addEventListener('error',()=>{if(this.audio.src)this.error(Error(this.studio.language==='zh'?'录音加载失败，请选择另一段。':'Recording unavailable; choose another excerpt.'));});this.translate();
 }
 addSpectrumControls(){
  const controls=document.createElement('div');
  controls.className='acoustic-controls';
  const label=document.createElement('label');
  label.htmlFor='stft-palette';
  this.paletteLabel=label;
  const select=document.createElement('select');
  this.paletteSelect=select;
  select.id='stft-palette';
  select.replaceChildren(...Object.keys(SPECTROGRAM_PALETTES).map(name=>new Option(name,name)));
  select.addEventListener('change',()=>{
   this.spectrogram.setPalette(select.value);
   this.syncSpectrumControls();
  });
  this.demoButton=document.createElement('button');
  this.demoButton.id='stft-demo';
  this.demoButton.type='button';
  this.demoButton.addEventListener('click',()=>this.demoActive?this.stopDemo():this.startDemo());
  this.levelCaption=document.createElement('span');
  this.gradient=document.createElement('span');
  this.gradient.setAttribute('aria-hidden','true');
  Object.assign(this.gradient.style,{
   width:'7rem',height:'.65rem',minWidth:'3rem',alignSelf:'center',borderRadius:'.15rem'
  });
  const legend=document.createElement('div');
  Object.assign(legend.style,{display:'flex',gap:'.5rem',alignItems:'center',flexWrap:'wrap',fontSize:'.83rem'});
  const low=document.createElement('span'),high=document.createElement('span');
  low.textContent='−100';
  high.textContent='−30 dBFS';
  legend.append(this.levelCaption,low,this.gradient,high);
  controls.append(label,select,this.demoButton,legend);
  this.spectrogram.canvas.before(controls);
 }
 syncSpectrumControls(){
  const text=spectrogramWords[this.studio.language]||spectrogramWords.en;
  this.paletteLabel.textContent=text.palette;
  for(const option of this.paletteSelect.options)option.textContent=text[option.value];
  this.demoButton.textContent=this.demoActive?text.stop:text.demo;
  this.demoButton.setAttribute('aria-pressed',String(Boolean(this.demoActive)));
  this.levelCaption.textContent=text.scale;
  const stops=SPECTROGRAM_PALETTES[this.paletteSelect.value];
  this.gradient.style.background=`linear-gradient(90deg,${stops.map((color,index)=>`${color} ${100*(index/(stops.length-1))**(1/1.32)}%`).join(',')})`;
  $('acoustic-spectrum-caption').textContent=this.demoActive?text.demoCaption:text.liveCaption;
 }
 startDemo(){
  this.audio.pause();
  this.stopSpectrum();
  this.enabled=false;
  this.synchronized=false;
  this.demoActive=true;
  this.spectrogram.setMode('demo');
  this.translate();
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){
   for(let i=0;i<120;i++)this.spectrogram.demonstrate(i/30,i===119);
   return;
  }
  const start=performance.now();
  let last=start-34;
  const frame=now=>{
   if(!this.demoActive)return;
   if(now-last>=31){
    this.spectrogram.demonstrate((now-start)/1000);
    last=now;
   }
   this.demoRequest=requestAnimationFrame(frame);
  };
  this.demoRequest=requestAnimationFrame(frame);
 }
 stopDemo(){
  if(!this.demoActive)return;
  this.demoActive=false;
  cancelAnimationFrame(this.demoRequest);
  this.spectrogram.setMode('live');
  this.syncSpectrumControls();
 }
 async load(){const r=await fetch('./assets/acoustics/groups.json');if(!r.ok)throw Error('Acoustic grouping data unavailable');const m=await r.json();if(m.schema!=='orca-acoustic-motion-groups-1'||m.pairedSoundMotionSamples!==0||m.recordings.length!==144)throw Error('Acoustic model metadata differs');this.model=m;$('listen-orca').disabled=false;$('acoustic-group').disabled=false;$('acoustic-recording').disabled=false;this.translate();this.choose(true);}
 translate(){const w=words[this.studio.language]||words.en;document.querySelectorAll('[data-acoustic]').forEach(e=>{e.textContent=w[e.dataset.acoustic]||e.dataset.acoustic;});if($('listen-orca'))$('listen-orca').textContent=this.enabled?w.pause:w.play;if($('acoustic-group'))for(const o of $('acoustic-group').options)o.textContent=o.value==='auto'?w.auto:o.value==='all'?w.all:w.groups[Number(o.value)];if(this.model){const value=$('acoustic-recording').value;$('acoustic-recording').replaceChildren(...this.model.recordings.map(r=>new Option(`${r.id.padStart(3,'0')} · A${r.group} · ${r.duration.toFixed(2)} s`,r.id)));if(value)$('acoustic-recording').value=value;}this.syncSpectrumControls();this.readout();}
 currentMovement(){const s=this.studio;return s.solver?.settings.mode==='recorded'&&s.recordedSample?motionGroupAt(this.model,s.recordedSample.seconds,s.measured.clip.id):null;}
 choose(force=false){if(!this.model)return;const movement=this.currentMovement(),value=$('acoustic-group').value,group=value==='all'?null:value==='auto'?(movement?transportGroup(this.model,movement.group,(this.serial*.61803398875+.5)%1):0):Number(value);if(!force&&group===this.selectedGroup)return;this.selectedGroup=group;const choices=this.model.recordings.filter(r=>group===null||r.group===group),row=choices[this.serial++%choices.length];this.setClip(row.id);this.lastChoice=performance.now();}
 setClip(id){const row=this.model.recordings.find(r=>r.id===String(id));if(!row)return;this.recording=row;this.switching=true;this.resetSpectrum();this.audio.src=new URL(row.url,document.baseURI).href;$('acoustic-recording').value=row.id;this.readout();}
 async toggle(){
  if(!this.model)return;
  if(!this.audio.paused){this.audio.pause();return;}
  this.stopDemo();
  $('acoustic-panel').open=true;
  this.prepareSpectrum().catch(error=>console.warn('Live STFT unavailable:',error.message));
  if($('acoustic-follow').checked&&this.studio.measured.data&&!this.studio.playing){
   $('recorded-motion').click();this.synchronized=true;
  }
  this.choose(true);
  await this.audio.play();
 }
 prepareSpectrum(){
  if(this.spectrumSetup)return this.spectrumSetup;
  this.spectrumSetup=(async()=>{
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   this.context??=new Audio();
   // Keep native audio connected directly until the browser grants playback.
   if(this.context.state!=='running')await this.context.resume();
   if(this.analyser)return;
   const analyser=this.context.createAnalyser();
   analyser.fftSize=4096;
   analyser.smoothingTimeConstant=.55;
   const source=this.context.createMediaElementSource(this.audio);
   source.connect(analyser);
   analyser.connect(this.context.destination);
   this.analyser=analyser;
  })().finally(()=>this.spectrumSetup=null);
  return this.spectrumSetup;
 }
 resetSpectrum(){
  this.lastSpectrumTime=-1;
  if(!this.demoActive)this.spectrogram.reset();
  const state=this.audibleSpectrum;
  state.bandEnergy.fill(0);
  state.peakHz=0;
  state.playing=false;
 }
 startSpectrum(){
  if(this.spectrumFrame)return;
  const sample=now=>{
   this.spectrumFrame=0;
   if(this.audio.paused||this.audio.ended)return;
   if(this.analyser&&this.context.state==='running'&&!this.audio.seeking
      &&this.audio.currentTime!==this.lastSpectrumTime&&now-(this.lastSpectrumAt||0)>24){
    this.lastSpectrumAt=now;
    this.lastSpectrumTime=this.audio.currentTime;
    this.spectrogram.update(this.analyser,this.context.sampleRate);
    this.updateWaveSignal(now);
   }
   if(now-(this.lastSpectrumAt||0)>220)this.audibleSpectrum.playing=false;
   this.spectrumFrame=requestAnimationFrame(sample);
  };
  this.spectrumFrame=requestAnimationFrame(sample);
 }
 stopSpectrum(){
  if(this.spectrumFrame)cancelAnimationFrame(this.spectrumFrame);
  this.spectrumFrame=0;
  this.audibleSpectrum.playing=false;
 }
 updateWaveSignal(now){
  const state=this.audibleSpectrum,values=this.spectrogram.spectrum;
  const resolution=this.context.sampleRate/this.analyser.fftSize;
  let peak=0;
  state.peakHz=0;
  for(let band=0;band<state.bandEnergy.length;band++){
   const start=Math.ceil(WAVE_BANDS[band]/resolution);
   const end=Math.min(values.length,Math.ceil(WAVE_BANDS[band+1]/resolution));
   let bandPeak=0;
   for(let bin=start;bin<end;bin++){
    const strength=values[bin]/255;
    bandPeak=Math.max(bandPeak,strength);
    if(strength>peak){peak=strength;state.peakHz=bin*resolution;}
   }
   state.bandEnergy[band]=bandPeak*bandPeak;
  }
  state.spectrumTime=now;
  state.playing=true;
 }
 readout(){if(!$('acoustic-status'))return;const zh=this.studio.language==='zh',w=words[this.studio.language]||words.en;if(!this.model){$('acoustic-status').textContent=w.off;return;}const motion=this.currentMovement(),r=this.recording;let state=motion?`${zh?'游动组':'Movement group'} M${motion.group} → ${r?'A'+r.group:'—'} · ${w.unpaired}`:w.independent;if(r)state+=`\nBremer Canyon ${r.id.padStart(3,'0')} · ${r.duration.toFixed(2)} s · ${w.source} ${r.sourceSampleRate/1000} kHz · ${zh?'收听':'listening'} 48 kHz`;$('acoustic-status').textContent=state;this.studio.viewport.dataset.acousticRecording=r?.id||'';this.studio.viewport.dataset.acousticGroup=r?String(r.group):'';this.studio.viewport.dataset.movementGroup=motion?String(motion.group):'';this.studio.viewport.dataset.acousticPaired='false';}
 error(error){this.enabled=false;this.stopSpectrum();$('acoustic-status').textContent=error.message;this.studio.onToast?.(error.message);}
 tick(now){
  if(!this.model||now-this.lastDraw<100)return;this.lastDraw=now;this.readout();if(this.synchronized&&this.enabled&&!this.studio.playing){this.audio.pause();this.synchronized=false;}
  if(this.enabled&&$('acoustic-follow').checked&&$('acoustic-group').value==='auto'&&now-this.lastChoice>6000){const motion=this.currentMovement();if(motion&&transportGroup(this.model,motion.group)!==this.selectedGroup){this.choose();this.audio.play().catch(e=>this.error(e));}}

 }
}
