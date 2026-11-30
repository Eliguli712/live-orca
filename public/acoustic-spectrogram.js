// Antiterrastrae's live waterfall: sliding Web Audio FFT, logarithmic bins,
// direct ImageData columns and a circular history canvas.
const WIDTH=240, ROWS=160, COLUMN_WIDTH=2;
const MIN_HZ=60, MAX_HZ=16000;

function formatHz(hz){
  return hz<1000 ? Math.round(hz)+' Hz' : (hz/1000).toFixed(hz%1000?1:0)+' kHz';
}

export class AcousticSpectrogram{
  constructor(canvas){
    this.canvas=canvas;
    this.plot=canvas.getContext('2d');
    this.history=document.createElement('canvas');
    this.history.width=WIDTH;
    this.history.height=ROWS;
    this.buffer=this.history.getContext('2d');
    this.column=this.buffer.createImageData(COLUMN_WIDTH,ROWS);
    this.frequency=new Float32Array(ROWS);
    this.bins=new Uint16Array(ROWS);
    this.min=MIN_HZ;
    this.max=MAX_HZ;
    this.resize();
    if(typeof ResizeObserver==='function'){
      this.observer=new ResizeObserver(()=>this.resize());
      this.observer.observe(canvas);
    }
    this.reset();
  }

  resize(){
    const {width,height}=this.canvas.getBoundingClientRect();
    if(!width||!height)return;
    const ratio=Math.min(devicePixelRatio||1,2);
    this.canvas.width=Math.round(width*ratio);
    this.canvas.height=Math.round(height*ratio);
    this.plot.setTransform(ratio,0,0,ratio,0,0);
    this.width=width;
    this.height=height;
    this.draw();
  }

  reset(){
    this.buffer.clearRect(0,0,WIDTH,ROWS);
    this.writeX=0;
    this.frames=0;
    this.peak=0;
    this.canvas.dataset.stftFrames='0';
    this.draw();
  }

  update(analyser,sampleRate){
    const count=analyser.frequencyBinCount,nyquist=sampleRate/2;
    if(this.spectrum?.length!==count||this.sampleRate!==sampleRate){
      this.sampleRate=sampleRate;
      this.spectrum=new Uint8Array(count);
      this.max=Math.min(MAX_HZ,nyquist);
      for(let row=0;row<ROWS;row++){
        const f=this.min*(this.max/this.min)**((ROWS-1-row)/(ROWS-1));
        this.frequency[row]=f;
        this.bins[row]=Math.min(count-1,Math.floor(f*count/nyquist));
      }
    }
    analyser.getByteFrequencyData(this.spectrum);

    const pixels=this.column.data;
    this.peak=0;
    for(let row=0;row<ROWS;row++){
      const value=this.spectrum[this.bins[row]]/255;
      if(value>this.peak){this.peak=value;this.peakRow=row;}
      const gamma=value*value*Math.sqrt(value);
      const red=gamma<.62 ? gamma*54 : 54+(gamma-.62)*330;
      const alpha=value<.03 ? 0 : Math.min(.95,.16+gamma*.8)*255;
      for(let x=0;x<COLUMN_WIDTH;x++){
        const i=(row*COLUMN_WIDTH+x)*4;
        pixels[i]=Math.min(245,red);
        pixels[i+1]=46+gamma*180;
        pixels[i+2]=96+gamma*140;
        pixels[i+3]=alpha;
      }
    }
    this.buffer.putImageData(this.column,this.writeX,0);
    this.writeX=(this.writeX+COLUMN_WIDTH)%WIDTH;
    this.canvas.dataset.stftFrames=String(++this.frames);
    this.draw();
  }

  draw(){
    if(!this.width||!this.height)return;
    const ctx=this.plot,margin=57,w=Math.max(1,this.width-margin-9),h=Math.max(1,this.height-14);
    ctx.fillStyle='#04080e';
    ctx.fillRect(0,0,this.width,this.height);
    if(this.frames){
      const first=WIDTH-this.writeX,split=first/WIDTH*w;
      ctx.drawImage(this.history,this.writeX,0,first,ROWS,margin,7,split,h);
      if(this.writeX)ctx.drawImage(this.history,0,0,this.writeX,ROWS,margin+split,7,w-split,h);
    }
    ctx.font='11px ui-monospace, monospace';
    ctx.textBaseline='middle';
    const axis=[60,250,1000,4000,this.max];
    for(const f of new Set(axis.filter(f=>f<=this.max))){
      const y=7+(1-Math.log(f/this.min)/Math.log(this.max/this.min))*h;
      ctx.strokeStyle='rgba(83,145,161,.23)';
      ctx.beginPath();
      ctx.moveTo(margin,y);
      ctx.lineTo(margin+w,y);
      ctx.stroke();
      ctx.fillStyle='#a6cbd0';
      ctx.fillText(formatHz(f),6,Math.max(10,Math.min(this.height-9,y)));
    }
    if(!this.frames)return;
    ctx.strokeStyle='rgba(234,255,255,.62)';
    ctx.beginPath();
    for(let row=0;row<ROWS;row+=3){
      const x=margin+2+this.spectrum[this.bins[row]]/255*(w-4);
      const y=7+row/(ROWS-1)*h;
      if(row===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
    if(this.peak>.12){
      const y=7+this.peakRow/(ROWS-1)*h;
      ctx.fillStyle='#ffc478';
      ctx.fillRect(margin,y-.5,w,1);
      const text=formatHz(this.frequency[this.peakRow]);
      const x=margin+w-ctx.measureText(text).width-4;
      ctx.fillText(text,x,y>18?y-8:y+9);
    }
  }
}
