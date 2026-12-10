// These study motions use the articulated display rig and its water-speed control.
export const locomotionModes = new Set(['swim', 'stand', 'smart']);

function blend(a, b, value) {
  const u = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

export function locomotionFrame(mode, time, settings) {
  if (!locomotionModes.has(mode)) return null;
  if (mode === 'stand') {
    const phase = time * 1.4;
    return {
      gain: .2, phase: phase % (2 * Math.PI),
      pitch: .025 * Math.sin(phase), yaw: .07 * Math.sin(.6 * phase),
      roll: .028 * Math.sin(.7 * phase), x: 0, z: 0,
    };
  }
  const smart = mode === 'smart';
  const course = time * (smart ? .42 : .3);
  const glide = smart ? blend(.18, .86, .5 + .5 * Math.cos(course)) : 0;
  const waterLoad = blend(0, 8, settings.waterSpeed || 0);
  const frequency = Math.max(0, settings.frequency || 0) * (smart ? .8 + .4 * waterLoad : 1);
  // Phase evolves continuously through the stroke/glide cycle.
  const phase = 2 * Math.PI * frequency * time - (smart ? .75 * Math.sin(course) : 0);
  return {
    gain: (1 - .88 * glide) * (smart ? 1 - .3 * waterLoad : 1), phase,
    pitch: .055 * Math.sin(phase) * (1 - glide),
    yaw: (smart ? .58 : .18) * Math.sin(course),
    roll: (smart ? .17 : .04) * Math.sin(course + .7),
    x: (smart ? .62 : .45) * Math.sin(course),
    z: (smart ? .53 : .16) * Math.sin(2 * course),
  };
}
