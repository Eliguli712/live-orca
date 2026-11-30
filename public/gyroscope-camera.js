import {Euler,MathUtils,Quaternion,Vector3} from 'three';

const axisX=new Vector3(1,0,0),axisZ=new Vector3(0,0,1);
const flatCamera=new Quaternion().setFromAxisAngle(axisX,-Math.PI/2);

export class GyroscopeCamera{
  constructor(onStatus,recover){
    this.onStatus=onStatus;
    this.recover=recover;
    this.orientation=new Quaternion();
    this.orientationBase=new Quaternion();
    this.cameraBase=new Quaternion();
    this.delta=new Quaternion();
    this.screenRotation=new Quaternion();
    this.euler=new Euler(0,0,0,'YXZ');
    this.offset=new Vector3();
    this.desired=new Vector3();
    this.generation=0;
    this.receive=event=>{
      if(![event.alpha,event.beta,event.gamma].every(Number.isFinite))return;
      const angle=screen.orientation?.angle??window.orientation??0;
      this.euler.set(MathUtils.degToRad(event.beta),MathUtils.degToRad(event.alpha),MathUtils.degToRad(-event.gamma),'YXZ');
      this.orientation.setFromEuler(this.euler).multiply(flatCamera);
      this.orientation.multiply(this.screenRotation.setFromAxisAngle(axisZ,MathUtils.degToRad(-angle)));
      if(angle!==this.screenAngle)this.recenter();
      this.screenAngle=angle;
      if(!this.available){
        this.available=true;
        clearTimeout(this.timer);
        this.onStatus('gyroReady');
      }
    };
  }

  async enable(){
    this.disable();
    const revision=this.generation;
    const Sensor=window.DeviceOrientationEvent;
    if(!window.isSecureContext||!Sensor){this.recover('gyroUnavailable');return;}
    try{
      if(typeof Sensor.requestPermission==='function'){
        const granted=await Sensor.requestPermission();
        if(revision!==this.generation)return;
        if(granted!=='granted'){this.recover('gyroDenied');return;}
      }
      if(revision!==this.generation)return;
      this.onStatus('gyroWaiting');
      window.addEventListener('deviceorientation',this.receive);
      this.timer=setTimeout(()=>{
        if(revision!==this.generation||this.available)return;
        this.disable();
        this.recover('gyroUnavailable');
      },4000);
    }catch{
      if(revision===this.generation)this.recover('gyroDenied');
    }
  }

  disable(){
    this.generation++;
    clearTimeout(this.timer);
    window.removeEventListener('deviceorientation',this.receive);
    this.available=false;
    this.recenter();
  }

  recenter(){this.calibrated=false;}

  update(camera,target,dt){
    if(!this.available)return;
    if(!this.calibrated){
      this.orientationBase.copy(this.orientation).invert();
      this.cameraBase.copy(camera.quaternion);
      this.calibrated=true;
    }
    this.offset.copy(camera.position).sub(target);
    const distance=this.offset.length();
    this.delta.copy(this.orientationBase).multiply(this.orientation);
    this.desired.set(0,0,distance).applyQuaternion(this.delta).applyQuaternion(this.cameraBase);
    this.offset.lerp(this.desired,-Math.expm1(-7*dt)).setLength(distance);
    camera.position.copy(target).add(this.offset);
  }
}
