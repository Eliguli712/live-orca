const maximumSeconds = 120;
const modelIntervalMs = 1000 / 30;
const axes = ['x', 'y', 'z'];
const angles = ['alpha', 'beta', 'gamma'];
const values = (sample, keys) => keys.map(key => Number.isFinite(sample?.[key]) ? sample[key] : null);

export class MotionSensors {
  constructor({onStatus, onFrame, now = () => performance.now(), target = window}) {
    this.onStatus = onStatus;
    this.onFrame = onFrame;
    this.now = now;
    this.target = target;
  }

  start({device, definition}) {
    if (this.recording) return;
    const started = this.now();
    const session = this.recording = {
      schema: 'live-orca-motion-session-1',
      startedAt: new Date().toISOString(),
      definition,
      model: {
        sampleRateLimitHz: 30,
        channels: ['elapsedSeconds', 'pose', 'motionSeconds', 'upright', 'playing', 'bodyQuaternionXYZW', 'bodyOffset', 'joints', 'tagReplay'],
        jointChannels: ['x', 'y', 'z', 'angleRad', 'rateRadPerSecond', 'vx', 'vy', 'vz', 'Fx', 'Fy', 'Fz', 'driveTorqueNm', 'fluidTorqueNm'],
        frames: [],
      },
      device: {
        requested: device,
        motionChannels: ['elapsedSeconds', 'intervalMs', 'accelerationXYZ', 'accelerationIncludingGravityXYZ', 'rotationRateAlphaBetaGamma'],
        orientationChannels: ['elapsedSeconds', 'absolute', 'alphaBetaGamma', 'compassHeadingDegrees', 'compassAccuracyDegrees', 'screenAngleDegrees'],
        motion: [],
        orientation: [],
        permissions: {},
      },
    };
    this.started = started;
    this.nextModel = started;
    this.nextStatus = started;
    this.timer = this.target.setTimeout(() => this.stop(), maximumSeconds * 1000);
    this.onStatus(session, 0, true);
    if (!device) return;
    if (!this.target.isSecureContext) {
      session.device.permissions = {motion:'unavailable', orientation:'unavailable'};
      return;
    }

    const observe = async (key, interfaceName, events) => {
      try {
        const Sensor = this.target[interfaceName];
        const permission = !Sensor ? 'unavailable'
          : typeof Sensor.requestPermission === 'function' ? await (key==='orientation' ? Sensor.requestPermission(true) : Sensor.requestPermission()) : 'granted';
        if (this.recording !== session) return;
        session.device.permissions[key] = permission;
        if (permission !== 'granted') return;
        for (const [name, listener] of events) this.target.addEventListener(name, listener, {signal:this.listeners.signal});
      } catch {
        if (this.recording === session) session.device.permissions[key] = 'denied';
      }
    };
    const stamp = () => (this.now() - started) / 1000;
    this.listeners = new AbortController();
    const orientation = event => session.device.orientation.push([
      stamp(), event.absolute, values(event, angles),
      ...values(event, ['webkitCompassHeading', 'webkitCompassAccuracy']),
      this.target.screen?.orientation?.angle ?? this.target.orientation ?? null,
    ]);
    void observe('orientation', 'DeviceOrientationEvent', [['deviceorientation', orientation], ['deviceorientationabsolute', orientation]]);
    void observe('motion', 'DeviceMotionEvent', [['devicemotion', event => session.device.motion.push([
      stamp(), Number.isFinite(event.interval) ? event.interval : null,
      values(event.acceleration, axes), values(event.accelerationIncludingGravity, axes), values(event.rotationRate, angles),
    ])]]);
  }

  sample(timestamp) {
    const session = this.recording;
    if (!session || timestamp < this.nextModel) return;
    this.nextModel = timestamp + modelIntervalMs;
    const elapsed = (timestamp - this.started) / 1000;
    const frame = this.onFrame();
    if (frame) session.model.frames.push([elapsed, ...frame]);
    if (timestamp >= this.nextStatus) {
      this.nextStatus = timestamp + 500;
      this.onStatus(session, elapsed, true);
    }
  }

  stop() {
    if (!this.recording) return;
    this.target.clearTimeout(this.timer);
    this.listeners?.abort();
    this.listeners = null;
    this.last = this.recording;
    this.recording = null;
    this.last.durationSeconds = Math.min(maximumSeconds, (this.now() - this.started) / 1000);
    this.onStatus(this.last, this.last.durationSeconds, false);
  }
}

export function measuredClipCsv(motion) {
  const {meta, clip, data, width} = motion;
  const first = Math.max(0, Math.ceil(clip.start * meta.sampleRateHz - 1e-9));
  const last = Math.min(meta.samples - 1, Math.floor(clip.end * meta.sampleRateHz + 1e-9));
  const rows = [['source_sample_index', 'source_seconds', ...meta.channels].join(',')];
  for (let sample = first; sample <= last; sample++) {
    rows.push([sample, sample / meta.sampleRateHz, ...data.subarray(sample * width, (sample + 1) * width)].join(','));
  }
  return rows.join('\n') + '\n';
}
