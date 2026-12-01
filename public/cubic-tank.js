import * as THREE from 'three';

const STEP = 1 / 20;
const clamp = THREE.MathUtils.clamp;
const SPEED_SCALE = 4;
const TRAIL_SAMPLES = 11;

// Velocities live on positive cell faces. The walls have zero normal flux.
// A semi-Lagrangian step transports momentum, then a Jacobi pressure solve
// reduces divergence. Grid resolution and coupling are for visual comparison.
export class TankFlow {
  constructor(size) {
    this.n = size;
    const cells = size ** 3;
    const field = () => new Float32Array(cells);
    this.velocity = [field(), field(), field()];
    this.nextVelocity = [field(), field(), field()];
    this.pressure = field();
    this.nextPressure = field();
    this.divergence = field();
    this.steps = 0;
  }

  reset() {
    for (const component of this.velocity) component.fill(0);
    this.steps = 0;
  }

  sample(axis, x, y, z) {
    const n = this.n, zStride = n * n;
    const field = this.velocity[axis];
    // Along the sampled component, the missing lower face is a zero wall
    // velocity. Tangential components extend to the wall with free slip.
    x = clamp(x - (axis === 0 ? 1 : .5), axis === 0 ? -1 : 0, n - 1);
    y = clamp(y - (axis === 1 ? 1 : .5), axis === 1 ? -1 : 0, n - 1);
    z = clamp(z - (axis === 2 ? 1 : .5), axis === 2 ? -1 : 0, n - 1);
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const dx = x - ix, dy = y - iy, dz = z - iz;
    const x0 = Math.max(0, ix), x1 = Math.min(n - 1, ix + 1);
    const y0 = Math.max(0, iy), y1 = Math.min(n - 1, iy + 1);
    const z0 = Math.max(0, iz), z1 = Math.min(n - 1, iz + 1);
    const row00 = y0 * n + z0 * zStride, row10 = y1 * n + z0 * zStride;
    const row01 = y0 * n + z1 * zStride, row11 = y1 * n + z1 * zStride;
    const lowerX = ix >= 0 ? 1 - dx : 0;
    const lowerY = iy >= 0 ? 1 - dy : 0;
    const lowerZ = iz >= 0 ? 1 - dz : 0;
    return lowerZ * (
      lowerY * (lowerX * field[row00 + x0] + dx * field[row00 + x1]) +
      dy * (lowerX * field[row10 + x0] + dx * field[row10 + x1])
    ) + dz * (
      lowerY * (lowerX * field[row01 + x0] + dx * field[row01 + x1]) +
      dy * (lowerX * field[row11 + x0] + dx * field[row11 + x1])
    );
  }

  drive(position, velocity, radius) {
    const n = this.n;
    if (velocity.lengthSq() < 1e-5) return;
    for (let z = Math.max(0, Math.floor(position.z - radius)); z < Math.min(n, position.z + radius); z++) {
      for (let y = Math.max(0, Math.floor(position.y - radius)); y < Math.min(n, position.y + radius); y++) {
        for (let x = Math.max(0, Math.floor(position.x - radius)); x < Math.min(n, position.x + radius); x++) {
          const cell = x + n * (y + n * z);
          for (let axis = 0; axis < 3; axis++) {
            if ((axis === 0 ? x : axis === 1 ? y : z) === n - 1) continue;
            const dx = x + (axis === 0 ? 1 : .5) - position.x;
            const dy = y + (axis === 1 ? 1 : .5) - position.y;
            const dz = z + (axis === 2 ? 1 : .5) - position.z;
            const falloff = Math.max(0, 1 - (dx * dx + dy * dy + dz * dz) / (radius * radius));
            const value = this.velocity[axis][cell];
            this.velocity[axis][cell] = value + (velocity.getComponent(axis) - value) * .34 * falloff;
          }
        }
      }
    }
  }

  step(dt) {
    const n = this.n, plane = n * n;
    const stride = [1, n, plane];
    const damping = Math.exp(-.6 * dt);
    for (let axis = 0; axis < 3; axis++) {
      const destination = this.nextVelocity[axis];
      for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = x + y * n + z * plane;
        if ((axis === 0 ? x : axis === 1 ? y : z) === n - 1) {
          destination[i] = 0;
          continue;
        }
        const px = x + (axis === 0 ? 1 : .5);
        const py = y + (axis === 1 ? 1 : .5);
        const pz = z + (axis === 2 ? 1 : .5);
        destination[i] = damping * this.sample(axis,
          px - dt * this.sample(0, px, py, pz),
          py - dt * this.sample(1, px, py, pz),
          pz - dt * this.sample(2, px, py, pz)
        );
      }
    }
    [this.velocity, this.nextVelocity] = [this.nextVelocity, this.velocity];

    const [u, v, w] = this.velocity;
    const div = this.divergence;
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = x + y * n + z * plane;
      div[i] = u[i] + v[i] + w[i] - (x ? u[i - 1] : 0) - (y ? v[i - n] : 0) - (z ? w[i - plane] : 0);
    }
    let p = this.pressure, next = this.nextPressure;
    p.fill(0);
    for (let pass = 0; pass < 12; pass++) {
      for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = x + y * n + z * plane;
        const right = x < n - 1, top = y < n - 1, front = z < n - 1;
        const neighbors = (x > 0) + right + (y > 0) + top + (z > 0) + front;
        const sum = (x ? p[i - 1] : 0) + (right ? p[i + 1] : 0) +
          (y ? p[i - n] : 0) + (top ? p[i + n] : 0) +
          (z ? p[i - plane] : 0) + (front ? p[i + plane] : 0);
        next[i] = (sum - div[i]) / neighbors;
      }
      [p, next] = [next, p];
    }
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = x + y * n + z * plane;
      if (x < n - 1) u[i] -= p[i + stride[0]] - p[i];
      if (y < n - 1) v[i] -= p[i + stride[1]] - p[i];
      if (z < n - 1) w[i] -= p[i + stride[2]] - p[i];
    }
    this.steps++;
  }
}

const wallVertex = `
 varying vec2 vUv;
 varying vec3 vNormal;
 varying vec3 vLocal;
 varying float vBottom;
 void main() {
   vUv = uv;
   vNormal = normalize(normalMatrix * normal);
   vLocal = position;
   vBottom = step(.5, -normal.y);
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
 }`;
const wallFragment = `
 uniform float uTime;
 uniform float uShowBottom;
 varying vec2 vUv;
 varying vec3 vNormal;
 varying vec3 vLocal;
 varying float vBottom;
 void main() {
   if (vBottom > .5 && uShowBottom < .5) discard;
   vec3 n = normalize(vNormal);
   float rim = pow(1.0 - abs(n.z), 2.5);
   float topFace = step(.499, vLocal.y);
   vec2 grid = abs(fract(vUv * 10.0 + .5) - .5);
   float line = 1.0 - smoothstep(0.0, max(fwidth(vUv.x) * 12.0, .025), min(grid.x, grid.y));
   float wave = sin(38.0 * vUv.x + 17.0 * vUv.y - .7 * uTime + sin(vUv.y * 25.0 + .9 * uTime));
   float caustic = smoothstep(.89, 1.0, wave) * smoothstep(.30, .92, sin(vUv.y * 30.0 - .55 * uTime));
   float waterline = 1.0 - smoothstep(.001, .005, abs(vLocal.y - .466));
   float alpha = .020 + rim * .030 + line * (.012 + vBottom * .090) +
     topFace * (.022 + caustic * .110) + waterline * .095;
   vec3 deep = vec3(.03, .36, .45);
   vec3 nearSurface = vec3(.36, .81, .83);
   gl_FragColor = vec4(mix(deep, nearSurface, vLocal.y + .5), alpha);
 }`;
const tracerVertex = `
 attribute float strength;
 varying float vStrength;
 void main() {
   vStrength = strength;
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
   gl_PointSize = 2.4 + 3.8 * strength;
 }`;
const flowPalette = `
 vec3 speedColor(float speed) {
   vec3 navy = vec3(23.0,54.0,116.0) / 255.0;
   vec3 blue = vec3(65.0,106.0,221.0) / 255.0;
   vec3 aqua = vec3(37.0,207.0,212.0) / 255.0;
   vec3 green = vec3(164.0,237.0,139.0) / 255.0;
   vec3 gold = vec3(255.0,195.0,95.0) / 255.0;
   vec3 coral = vec3(255.0,135.0,108.0) / 255.0;
   if (speed < .26) return mix(navy, blue, speed / .26);
   if (speed < .49) return mix(blue, aqua, (speed - .26) / .23);
   if (speed < .68) return mix(aqua, green, (speed - .49) / .19);
   if (speed < .86) return mix(green, gold, (speed - .68) / .18);
   return mix(gold, coral, (speed - .86) / .14);
 }`;
const tracerFragment = `
 varying float vStrength;
 ${flowPalette}
 void main() {
   float disk = 1.0 - smoothstep(.15, .5, length(gl_PointCoord - .5));
   gl_FragColor = vec4(speedColor(vStrength), disk * (.15 + .75 * sqrt(vStrength)));
 }`;
const trailVertex = `
 attribute vec2 flow;
 varying vec2 vFlow;
 void main() {
   vFlow = flow;
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
 }`;
const trailFragment = `
 varying vec2 vFlow;
 ${flowPalette}
 void main() {
   gl_FragColor = vec4(speedColor(vFlow.x), vFlow.y * (.4 + .5 * vFlow.x));
 }`;

function referenceBox(box) {
  const group = new THREE.Group();
  group.name = '1 m display reference';
  const fill = new THREE.Mesh(box, new THREE.MeshBasicMaterial({
    color: '#f7d694', transparent: true, opacity: .10, depthWrite: false
  }));
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(box),
    new THREE.LineBasicMaterial({color: '#fff3be', transparent: true, opacity: .94, depthWrite: false}));
  group.add(fill, outline);
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '600 38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#081d2a';
    ctx.fillStyle = '#fff3be';
    ctx.strokeText('1 m', 64, 32);
    ctx.fillText('1 m', 64, 32);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false
    }));
    label.position.y = .92;
    label.scale.set(1.8, .9, 1);
    group.add(label);
  }
  return group;
}

export class CubicTank {
  constructor(scene, {compact = false} = {}) {
    this.group = new THREE.Group();
    this.group.name = 'Cubic tank and fluid tracers';
    this.group.visible = false;
    scene.add(this.group);
    this.flow = new TankFlow(compact ? 10 : 14);
    this.wallSize = 1;
    this.elapsed = 0;
    this.poseElapsed = 0;
    this.frameBounds = null;
    this.reflectionBounds = null;
    this.stats = {edge: 0, cells: this.flow.n ** 3, steps: 0, referenceMetres: 1,
      maxSpeedMetresPerSecond: 0, speedScaleMetresPerSecond: SPEED_SCALE, trailCount: 0};
    this.options = {showBottom: true, showReference: true, showTrails: true};
    this.sampledPose = [];
    this.previousPose = [];
    this.velocity = new THREE.Vector3();
    this.count = compact ? 450 : 1000;
    this.seed = 841;
    this.tracers = new Float32Array(this.count * 3);
    this.seeds = new Float32Array(this.tracers.length);
    this.strength = new Float32Array(this.count);
    this.trailSeeds = new Uint16Array(compact ? 32 : 72);
    const nearCount = this.trailSeeds.length / 2;
    this.trailSeeds.forEach((_, i) => {
      this.trailSeeds[i] = Math.floor(this.count * (i < nearCount
        ? .35 * i / nearCount : .35 + .65 * (i - nearCount) / nearCount));
    });
    const historySize = this.trailSeeds.length * TRAIL_SAMPLES;
    this.history = new Float32Array(historySize * 4);
    this.historySize = 0;
    this.historyNext = 0;
    const trailVertices = this.trailSeeds.length * (TRAIL_SAMPLES - 1) * 2;
    this.trails = new Float32Array(trailVertices * 3);
    this.trailAppearance = new Float32Array(trailVertices * 2);
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.wallMaterial = new THREE.ShaderMaterial({
      vertexShader: wallVertex, fragmentShader: wallFragment,
      uniforms: {uTime: {value: 0}, uShowBottom: {value: 1}},
      side: THREE.DoubleSide, transparent: true, depthWrite: false
    });
    // The same material also renders in the compatibility canvas renderer.
    this.wallMaterial.color = new THREE.Color('#2a9ba8');
    this.wallMaterial.opacity = .035;
    const walls = new THREE.Mesh(box, this.wallMaterial);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box),
      new THREE.LineBasicMaterial({color: '#90e5e4', transparent: true, opacity: .65, depthWrite: false}));
    const corners = new THREE.Points(edges.geometry,
      new THREE.PointsMaterial({color: '#cfefdf', size: 3, sizeAttenuation: false, transparent: true, opacity: .7, depthWrite: false}));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.tracers, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('strength', new THREE.BufferAttribute(this.strength, 1).setUsage(THREE.DynamicDrawUsage));
    const material = new THREE.ShaderMaterial({
      vertexShader: tracerVertex, fragmentShader: tracerFragment,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    material.color = new THREE.Color('#61bdcb');
    material.opacity = .42;
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    const trailGeometry = new THREE.BufferGeometry();
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(this.trails, 3).setUsage(THREE.DynamicDrawUsage));
    trailGeometry.setAttribute('flow', new THREE.BufferAttribute(this.trailAppearance, 2).setUsage(THREE.DynamicDrawUsage));
    trailGeometry.setDrawRange(0, 0);
    this.wake = new THREE.LineSegments(trailGeometry,
      new THREE.ShaderMaterial({vertexShader: trailVertex, fragmentShader: trailFragment, transparent: true,
        depthWrite: false, blending: THREE.AdditiveBlending}));
    this.wake.frustumCulled = false;
    this.reference = referenceBox(box);
    this.reference.visible = false;
    walls.renderOrder = 3;
    edges.renderOrder = 4;
    corners.renderOrder = 5;
    this.group.add(walls, this.wake, this.points, edges, corners, this.reference);
  }

  setOptions({showBottom = this.options.showBottom, showReference = this.options.showReference,
    showTrails = this.options.showTrails} = {}) {
    if (showTrails !== this.options.showTrails) this.clearTrails();
    this.options = {showBottom, showReference, showTrails};
    this.wallMaterial.uniforms.uShowBottom.value = Number(showBottom);
    this.reference.visible = showReference && Number.isFinite(this.displayMetresPerUnit) &&
      this.reference.scale.x < .8;
    this.wake.visible = showTrails && !this.reducedMotion;
  }

  updateReference(metresPerUnit) {
    if (!(metresPerUnit > 0 && Number.isFinite(metresPerUnit))) {
      this.displayMetresPerUnit = null;
      this.reference.visible = false;
      return;
    }
    if (metresPerUnit === this.displayMetresPerUnit) return;
    this.displayMetresPerUnit = metresPerUnit;
    const side = 1 / (this.wallSize * metresPerUnit);
    this.reference.scale.setScalar(side);
    const outer = .46 - side / 2;
    this.reference.position.set(outer, -outer, outer);
    this.reference.visible = this.options.showReference && side < .8;
  }

  setActive(enabled, studio) {
    this.group.visible = Boolean(enabled && studio);
    this.frameBounds = this.reflectionBounds = null;
    this.elapsed = 0;
    this.poseElapsed = 0;
    this.reducedMotion = null;
    if (!this.group.visible) return;
    const bounds = studio.getBounds('full');
    const nodeIds = studio.manifest?.axialNodeIds || [];
    this.sources = [0, ...nodeIds.filter((_, i) => i === nodeIds.length - 1 || !(i % 5))];
    const positions = studio.nodePoints?.attributes.position.array;
    if (positions && studio.bodyFrame) {
      studio.bodyFrame.updateWorldMatrix(true, false);
      const point = new THREE.Vector3();
      for (const id of this.sources) bounds.expandByPoint(point.fromArray(positions, id * 3).applyMatrix4(studio.bodyFrame.matrixWorld));
    }
    const width = bounds.getSize(new THREE.Vector3());
    // The tank stays fixed as the whale swims, including through a camera orbit.
    this.wallSize = Math.max(width.x, width.y, width.z, studio.solver?.length || 0) * 1.32;
    bounds.getCenter(this.group.position);
    this.group.position.y = Math.max(this.group.position.y, this.wallSize * .47);
    this.group.scale.setScalar(this.wallSize);
    const span = new THREE.Vector3().setScalar(this.wallSize);
    this.frameBounds = new THREE.Box3().setFromCenterAndSize(this.group.position, span);
    this.reflectionBounds = this.frameBounds;
    this.stats.edge = this.wallSize;
    this.stats.steps = 0;
    this.displayMetresPerUnit = null;
    this.updateReference(studio.metresPerUnit);
    this.flow.reset();
    this.seed = 841;
    const random = () => {
      this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
      return this.seed / 4294967296;
    };
    for (let i = 0; i < this.count; i++) {
      const half = i < this.count * .35;
      this.seeds[i * 3] = (random() - .5) * .94;
      this.seeds[i * 3 + 1] = (random() - .5) * (half ? .32 : .94);
      this.seeds[i * 3 + 2] = (random() - .5) * (half ? .38 : .94);
    }
    this.resetTracers();
    this.sampledPose = this.sources.map(() => new THREE.Vector3());
    this.previousPose = this.sources.map(() => new THREE.Vector3());
    this.hasPreviousPose = false;
  }

  resetTracers() {
    this.tracers.set(this.seeds);
    this.strength.fill(0);
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.strength.needsUpdate = true;
    this.stats.maxSpeedMetresPerSecond = 0;
    this.clearTrails();
  }

  clearTrails() {
    this.historySize = 0;
    this.historyNext = 0;
    this.wake.geometry.setDrawRange(0, 0);
    this.stats.trailCount = 0;
  }

  tick(dt, studio, reducedMotion) {
    if (!this.group.visible || !studio) return;
    this.updateReference(studio.metresPerUnit);
    if (reducedMotion) {
      if (this.reducedMotion !== true) {
        this.resetTracers();
        this.wake.visible = false;
        this.wallMaterial.uniforms.uTime.value = 0;
      }
      this.reducedMotion = true;
      this.hasPreviousPose = false;
      this.poseElapsed = 0;
      return;
    }
    this.reducedMotion = false;
    this.elapsed += Math.min(dt, STEP);
    this.poseElapsed += dt;
    if (this.elapsed < STEP) return;
    const interval = this.poseElapsed;
    this.elapsed -= STEP;
    this.poseElapsed = 0;
    const positions = studio.rawMode ? null : studio.nodePoints?.attributes.position.array;
    if (positions && studio.bodyFrame) {
      studio.bodyFrame.updateWorldMatrix(true, false);
      const scale = this.flow.n / this.wallSize;
      this.sources.forEach((id, i) => {
        const position = this.sampledPose[i].fromArray(positions, id * 3)
          .applyMatrix4(studio.bodyFrame.matrixWorld).sub(this.reflectionBounds.min).multiplyScalar(scale);
        if (this.hasPreviousPose) {
          this.velocity.copy(position).sub(this.previousPose[i]).divideScalar(interval).clampLength(0, 16);
          this.flow.drive(position, this.velocity, i === 0 ? 1.75 : 1.3);
        }
        this.previousPose[i].copy(position);
      });
      this.hasPreviousPose = true;
    } else {
      this.hasPreviousPose = false;
    }
    this.flow.step(STEP);
    this.advectTracers();
    this.wake.visible = this.options.showTrails;
    if (this.wake.visible && this.flow.steps % 2 === 0) this.recordTrails();
    this.stats.steps = this.flow.steps;
    this.wallMaterial.uniforms.uTime.value += STEP;
  }

  advectTracers() {
    const n = this.flow.n;
    const metresPerCell = this.wallSize / n * (this.displayMetresPerUnit || 0);
    let peak = 0;
    for (let i = 0; i < this.count; i++) {
      const at = i * 3;
      const x = this.tracers[at], y = this.tracers[at + 1], z = this.tracers[at + 2];
      const px = (x + .5) * n, py = (y + .5) * n, pz = (z + .5) * n;
      const u = this.flow.sample(0, px, py, pz), v = this.flow.sample(1, px, py, pz), w = this.flow.sample(2, px, py, pz);
      const speed = Math.hypot(u, v, w) * metresPerCell;
      peak = Math.max(peak, speed);
      this.strength[i] = clamp(speed / SPEED_SCALE, 0, 1);
      this.tracers[at] = clamp(x + u * STEP / n, -.494, .494);
      this.tracers[at + 1] = clamp(y + v * STEP / n, -.494, .494);
      this.tracers[at + 2] = clamp(z + w * STEP / n, -.494, .494);
    }
    this.stats.maxSpeedMetresPerSecond = peak;
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.strength.needsUpdate = true;
  }

  recordTrails() {
    const count = this.trailSeeds.length;
    const slot = this.historyNext;
    this.historyNext = (slot + 1) % TRAIL_SAMPLES;
    this.historySize = Math.min(TRAIL_SAMPLES, this.historySize + 1);
    let vertices = 0, activeTracks = 0;
    for (let i = 0; i < count; i++) {
      const at = this.trailSeeds[i] * 3;
      const current = (slot * count + i) * 4;
      for (let k = 0; k < 3; k++) this.history[current + k] = this.tracers[at + k];
      this.history[current + 3] = this.strength[this.trailSeeds[i]];
      const start = vertices;
      for (let age = 0; age < this.historySize - 1; age++) {
        const a = (((slot + TRAIL_SAMPLES - age) % TRAIL_SAMPLES) * count + i) * 4;
        const b = (((slot + TRAIL_SAMPLES - age - 1) % TRAIL_SAMPLES) * count + i) * 4;
        if (Math.max(this.history[a + 3], this.history[b + 3]) < .008) continue;
        for (let k = 0; k < 3; k++) {
          this.trails[vertices * 3 + k] = this.history[a + k];
          this.trails[(vertices + 1) * 3 + k] = this.history[b + k];
        }
        this.trailAppearance[vertices * 2] = this.history[a + 3];
        this.trailAppearance[vertices * 2 + 1] = 1 - age / (TRAIL_SAMPLES - 1);
        this.trailAppearance[vertices * 2 + 2] = this.history[b + 3];
        this.trailAppearance[vertices * 2 + 3] = 1 - (age + 1) / (TRAIL_SAMPLES - 1);
        vertices += 2;
      }
      if (vertices > start) activeTracks++;
    }
    this.wake.geometry.setDrawRange(0, vertices);
    this.wake.geometry.attributes.position.needsUpdate = true;
    this.wake.geometry.attributes.flow.needsUpdate = true;
    this.stats.trailCount = activeTracks;
  }
}
