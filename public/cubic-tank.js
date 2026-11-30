import * as THREE from 'three';

const STEP = 1 / 20;
const clamp = THREE.MathUtils.clamp;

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
 void main() {
   vUv = uv;
   vNormal = normalize(normalMatrix * normal);
   vLocal = position;
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
 }`;
const wallFragment = `
 uniform float uTime;
 varying vec2 vUv;
 varying vec3 vNormal;
 varying vec3 vLocal;
 void main() {
   vec3 n = normalize(vNormal);
   float rim = pow(1.0 - abs(n.z), 2.5);
   float floorFace = 1.0 - step(-.499, vLocal.y);
   float topFace = step(.499, vLocal.y);
   vec2 grid = abs(fract(vUv * 10.0 + .5) - .5);
   float line = 1.0 - smoothstep(0.0, max(fwidth(vUv.x) * 12.0, .025), min(grid.x, grid.y));
   float wave = sin(38.0 * vUv.x + 17.0 * vUv.y - .7 * uTime + sin(vUv.y * 25.0 + .9 * uTime));
   float caustic = smoothstep(.89, 1.0, wave) * smoothstep(.30, .92, sin(vUv.y * 30.0 - .55 * uTime));
   float waterline = 1.0 - smoothstep(.001, .005, abs(vLocal.y - .466));
   float alpha = .020 + rim * .030 + line * (.012 + floorFace * .090) +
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
const tracerFragment = `
 varying float vStrength;
 void main() {
   float disk = 1.0 - smoothstep(.15, .5, length(gl_PointCoord - .5));
   vec3 color = mix(vec3(.22,.66,.76), vec3(.78,1.,.95), vStrength);
   gl_FragColor = vec4(color, disk * (.15 + .65 * vStrength));
 }`;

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
    this.stats = {edge: 0, cells: this.flow.n ** 3, steps: 0};
    this.sampledPose = [];
    this.previousPose = [];
    this.velocity = new THREE.Vector3();
    this.count = compact ? 450 : 1000;
    this.seed = 841;
    this.tracers = new Float32Array(this.count * 3);
    this.seeds = new Float32Array(this.tracers.length);
    this.trails = new Float32Array(this.count * 6);
    this.strength = new Float32Array(this.count);
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.wallMaterial = new THREE.ShaderMaterial({
      vertexShader: wallVertex, fragmentShader: wallFragment,
      uniforms: {uTime: {value: 0}},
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
    this.wake = new THREE.LineSegments(trailGeometry,
      new THREE.LineBasicMaterial({color: '#60e0da', transparent: true, opacity: .4, depthWrite: false}));
    this.wake.frustumCulled = false;
    walls.renderOrder = 3;
    edges.renderOrder = 4;
    corners.renderOrder = 5;
    this.group.add(walls, this.wake, this.points, edges, corners);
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
  }

  tick(dt, studio, reducedMotion) {
    if (!this.group.visible || !studio) return;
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
    this.wake.visible = true;
    this.stats.steps = this.flow.steps;
    this.wallMaterial.uniforms.uTime.value += STEP;
  }

  advectTracers() {
    const n = this.flow.n;
    const toCell = n;
    for (let i = 0; i < this.count; i++) {
      const at = i * 3, line = at * 2;
      const x = this.tracers[at], y = this.tracers[at + 1], z = this.tracers[at + 2];
      const px = (x + .5) * toCell, py = (y + .5) * toCell, pz = (z + .5) * toCell;
      const u = this.flow.sample(0, px, py, pz), v = this.flow.sample(1, px, py, pz), w = this.flow.sample(2, px, py, pz);
      this.strength[i] = clamp(Math.hypot(u, v, w) / 4.5, 0, 1);
      this.tracers[at] = clamp(x + u * STEP / n, -.494, .494);
      this.tracers[at + 1] = clamp(y + v * STEP / n, -.494, .494);
      this.tracers[at + 2] = clamp(z + w * STEP / n, -.494, .494);
      this.trails[line] = this.tracers[at];
      this.trails[line + 1] = this.tracers[at + 1];
      this.trails[line + 2] = this.tracers[at + 2];
      this.trails[line + 3] = clamp(x - u * .16 / n, -.494, .494);
      this.trails[line + 4] = clamp(y - v * .16 / n, -.494, .494);
      this.trails[line + 5] = clamp(z - w * .16 / n, -.494, .494);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.strength.needsUpdate = true;
    this.wake.geometry.attributes.position.needsUpdate = true;
  }
}
