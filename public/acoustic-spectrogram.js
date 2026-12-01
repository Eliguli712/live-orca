// Logarithmic Web Audio waterfall, with a circular image and raw level history.
const COLUMNS=120, ROWS=160;
const MIN_HZ=60, MAX_HZ=16000;
export const SPECTROGRAM_PALETTES={
  ocean:['#07101e','#123760','#165b93','#108eae','#29c9c1','#9ee9cc','#fff1bd'],
  thermal:['#120c26','#392364','#772889','#bd3f72','#f16f47','#ffc365','#fff7bd'],
  aurora:['#080c24','#222554','#4f3590','#895ed1','#4fa9d4','#5cdfaf','#e9ffa8'],
  grayscale:['#080d15','#252c39','#465365','#718093','#a4b1bc','#d7e0e4','#ffffff']
};

function formatHz(hz){
  return hz<1000 ? Math.round(hz)+' Hz' : (hz/1000).toFixed(hz%1000?1:0)+' kHz';
}

function paletteLookup(stops){
  const colors=stops.map(hex=>[1,3,5].map(offset=>parseInt(hex.slice(offset,offset+2),16)));
  const result=new Uint8ClampedArray(256*3);
  for(let level=0;level<=255;level++){
    const position=(level/255)**1.32*(colors.length-1);
    const index=Math.min(colors.length-2,Math.floor(position));
    const weight=position-index;
    for(let k=0;k<3;k++)result[level*3+k]=colors[index][k]*(1-weight)+colors[index+1][k]*weight;
  }
  return result;
}

export class AcousticSpectrogram{
  constructor(canvas){
    this.canvas=canvas;
    this.plot=canvas.getContext('2d');
    this.history=document.createElement('canvas');
    this.history.width=COLUMNS;
    this.history.height=ROWS;
    this.buffer=this.history.getContext('2d');
    this.column=this.buffer.createImageData(1,ROWS);
    this.levels=new Uint8Array(COLUMNS*ROWS);
    this.profile=new Uint8Array(ROWS);
    this.frequency=new Float32Array(ROWS);
    this.bins=new Uint16Array(ROWS);
    this.min=MIN_HZ;
    this.setFrequencyRange(MAX_HZ);
    this.setPalette('ocean');
    this.resize();
    if(typeof ResizeObserver==='function'){
      this.observer=new ResizeObserver(()=>this.resize());
      this.observer.observe(canvas);
    }
    this.setMode('live');
  }

  resize(){
    const {width,height}=this.canvas.getBoundingClientRect();
    if(!width||!height)return;
    const ratio=Math.min(devicePixelRatio||1,2), w=Math.round(width*ratio), h=Math.round(height*ratio);
    if(this.canvas.width===w&&this.canvas.height===h&&this.width===width&&this.height===height)return;
    this.canvas.width=w;
    this.canvas.height=h;
    this.plot.setTransform(ratio,0,0,ratio,0,0);
    this.background=null;
    this.width=width;
    this.height=height;
    this.draw();
  }

  setFrequencyRange(max){
    this.max=Math.min(MAX_HZ,max);
    for(let row=0;row<ROWS;row++)
      this.frequency[row]=this.min*(this.max/this.min)**((ROWS-1-row)/(ROWS-1));
  }

  setPalette(name){
    const stops=SPECTROGRAM_PALETTES[name];
    if(!stops||this.palette===name)return;
    this.palette=name;
    this.lookup=paletteLookup(stops);
    this.background=null;
    this.canvas.dataset.stftPalette=name;
    if(this.frames){
      for(let x=0;x<COLUMNS;x++)this.paintColumn(x);
    }
    this.draw();
  }

  paintColumn(x){
    const pixels=this.column.data, offset=x*ROWS;
    for(let row=0;row<ROWS;row++){
      const level=this.levels[offset+row], i=row*4, color=level*3;
      pixels[i]=this.lookup[color];
      pixels[i+1]=this.lookup[color+1];
      pixels[i+2]=this.lookup[color+2];
      // Transparent quiet bins let the background frequency grid remain visible.
      pixels[i+3]=level>7?Math.min(255,110+level):0;
    }
    this.buffer.putImageData(this.column,x,0);
  }

  setMode(mode){
    if(this.mode===mode)return;
    this.mode=mode;
    this.canvas.dataset.stftMode=mode;
    this.setFrequencyRange(mode==='demo'?MAX_HZ:(this.sampleRate||48000)/2);
    this.reset();
  }

  reset(){
    this.buffer.clearRect(0,0,COLUMNS,ROWS);
    this.levels.fill(0);
    this.writeX=0;
    this.frames=0;
    this.peak=0;
    this.canvas.dataset.stftFrames='0';
    this.draw();
  }

  appendColumn(render=true){
    this.levels.set(this.profile,this.writeX*ROWS);
    this.paintColumn(this.writeX);
    this.writeX=(this.writeX+1)%COLUMNS;
    this.peak=0;
    this.peakRow=0;
    for(let row=0;row<ROWS;row++){
      if(this.profile[row]<=this.peak)continue;
      this.peak=this.profile[row];
      this.peakRow=row;
    }
    this.frames++;
    if(render){
      this.canvas.dataset.stftFrames=String(this.frames);
      this.draw();
    }
  }

  update(analyser,sampleRate){
    const count=analyser.frequencyBinCount,nyquist=sampleRate/2;
    if(this.spectrum?.length!==count||this.sampleRate!==sampleRate){
      this.sampleRate=sampleRate;
      this.spectrum=new Uint8Array(count);
      this.setFrequencyRange(nyquist);
      for(let row=0;row<ROWS;row++)
        this.bins[row]=Math.min(count-1,Math.floor(this.frequency[row]*count/nyquist));
    }
    analyser.getByteFrequencyData(this.spectrum);
    for(let row=0;row<ROWS;row++)this.profile[row]=this.spectrum[this.bins[row]];
    this.appendColumn();
  }

  demonstrate(seconds,render=true){
    if(this.mode!=='demo')return;
    const phase=(seconds%5)/5;
    const chirp=160*55**phase;
    const sweepGain=.73+.22*Math.sin(2*Math.PI*(phase+.15))**2;
    const pulse=Math.max(0,Math.cos(seconds*2.4))**9;
    for(let row=0;row<ROWS;row++){
      const f=this.frequency[row];
      const distance=Math.log2(f/chirp);
      const fundamental=Math.exp(-36*distance*distance)*sweepGain;
      const harmonic=Math.exp(-28*(distance-1)**2)*.62*sweepGain;
      const low=Math.exp(-3.7*Math.log2(f/260)**2)*.58;
      const click=Math.exp(-1.7*Math.log2(f/4800)**2)*.51*pulse;
      const texture=.032*(1+Math.cos(row*.61+seconds*5));
      this.profile[row]=Math.round(Math.min(1,low+fundamental+harmonic+click+texture)*255);
    }
    this.appendColumn(render);
  }

  draw(){
    if(!this.width||!this.height)return;
    const ctx=this.plot,margin=57,w=Math.max(1,this.width-margin-9),h=Math.max(1,this.height-14);
    if(!this.background){
      const colors=SPECTROGRAM_PALETTES[this.palette];
      this.background=ctx.createLinearGradient(0,7,0,h+7);
      this.background.addColorStop(0,colors[1]);
      this.background.addColorStop(1,colors[0]);
    }
    ctx.fillStyle=this.background;
    ctx.fillRect(0,0,this.width,this.height);
    if(this.frames){
      const first=COLUMNS-this.writeX,split=first/COLUMNS*w;
      ctx.drawImage(this.history,this.writeX,0,first,ROWS,margin,7,split,h);
      if(this.writeX)ctx.drawImage(this.history,0,0,this.writeX,ROWS,margin+split,7,w-split,h);
    }
    ctx.font='11px ui-monospace, monospace';
    ctx.textBaseline='middle';
    const axis=[60,250,1000,4000,this.max];
    for(const f of new Set(axis.filter(f=>f<=this.max))){
      const y=7+(1-Math.log(f/this.min)/Math.log(this.max/this.min))*h;
      ctx.strokeStyle='rgba(166,203,208,.24)';
      ctx.beginPath();
      ctx.moveTo(margin,y);
      ctx.lineTo(margin+w,y);
      ctx.stroke();
      ctx.fillStyle='#cbdee4';
      ctx.fillText(formatHz(f),6,Math.max(10,Math.min(this.height-9,y)));
    }
    if(!this.frames)return;
    ctx.strokeStyle='rgba(239,251,255,.72)';
    ctx.beginPath();
    for(let row=0;row<ROWS;row+=3){
      const x=margin+2+this.profile[row]/255*(w-4);
      const y=7+row/(ROWS-1)*h;
      if(row===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
    if(this.peak>30){
      const y=7+this.peakRow/(ROWS-1)*h;
      ctx.fillStyle='#ffe4b4';
      ctx.fillRect(margin,y-.5,w,1);
      const text=formatHz(this.frequency[this.peakRow]);
      const x=margin+w-ctx.measureText(text).width-4;
      ctx.fillText(text,x,y>18?y-8:y+9);
    }
  }
}
