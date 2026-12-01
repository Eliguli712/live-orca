import {CatmullRomCurve3, Vector3} from 'three';

const tau = 2 * Math.PI;
const samplesPerSegment = 3;

function makeLightSprite(stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  for (const [offset, colour] of stops) gradient.addColorStop(offset, colour);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 48, 48);
  return canvas;
}

function makeProjection() {
  return {x: 0, y: 0, inDepth: false, inView: false};
}

function placeOnEdge(points, progress, out) {
  const last = points.length - 1;
  const distance = progress * last;
  const index = Math.min(last - 1, Math.floor(distance));
  const fraction = distance - index;
  const a = points[index], b = points[index + 1];
  out.x = a.x + (b.x - a.x) * fraction;
  out.y = a.y + (b.y - a.y) * fraction;
}

export class TopologyLight {
  constructor(mount) {
    this.mount = mount;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'topology-light-layer';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.hidden = true;
    this.context = this.canvas.getContext('2d');
    this.vector = new Vector3();
    this.wavePoint = {x: 0, y: 0};
    if (this.context) {
      this.mint = makeLightSprite([
        [0, '#edfff9'], [.19, '#bcfff1'], [.38, '#6ff0dc85'], [.68, '#48d9ce35'], [1, '#48d9ce00'],
      ]);
      this.amber = makeLightSprite([
        [0, '#fff9df'], [.19, '#ffe5a5'], [.42, '#ffd17790'], [.69, '#ffc77835'], [1, '#ffc77800'],
      ]);
      this.ivory = makeLightSprite([
        [0, '#ffffff'], [.18, '#f1fffd'], [.45, '#b7ffe4a8'], [.72, '#65ebdd30'], [1, '#65ebdd00'],
      ]);
    }
    mount.append(this.canvas);
    new ResizeObserver(() => this.resize()).observe(mount);
    this.resize();
  }

  resize() {
    this.width = this.mount.clientWidth;
    this.height = this.mount.clientHeight;
    this.ratio = Math.min(devicePixelRatio || 1, 1.75);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
  }

  setManifest(manifest) {
    this.manifest = manifest;
    const guides = new Map(manifest.nodes.map(node => [node.id, {
      ...makeProjection(), node, pose: new Vector3(), allowed: true,
    }]));
    this.guides = [...guides.values()];
    const axialGuides = manifest.axialNodeIds.map(id => guides.get(id));
    const neck = guides.get(axialGuides[0]?.node.parent);
    if (neck) axialGuides.unshift(neck);
    this.spineCurve = new CatmullRomCurve3(axialGuides.map(guide => guide.pose), false, 'centripetal');
    const axialEdges = new Map(axialGuides.slice(1).map((to, index) => [to, index]));
    this.spine = [];
    this.branches = [];
    for (const to of this.guides) {
      const from = guides.get(to.node.parent);
      if (!from) continue;
      const index = axialEdges.get(to);
      if (index === undefined || axialGuides[index] !== from) {
        this.branches.push({from, to, points: [from, to]});
        continue;
      }
      const samples = Array.from({length: samplesPerSegment}, (_, sample) => ({
        ...makeProjection(),
        t: (index + (sample + 1) / (samplesPerSegment + 1)) / (axialGuides.length - 1),
      }));
      this.spine.push({from, to, samples, points: [from, ...samples, to]});
    }
  }

  project(pose, point, bodyMatrix, camera) {
    const projected = this.vector.copy(pose).applyMatrix4(bodyMatrix).project(camera);
    point.x = (projected.x + 1) * this.width / 2;
    point.y = (1 - projected.y) * this.height / 2;
    point.inDepth = Math.abs(projected.z) <= 1;
    point.inView = point.inDepth && point.x >= -24 && point.x <= this.width + 24 &&
      point.y >= -24 && point.y <= this.height + 24;
  }

  stamp(sprite, x, y, radius, opacity) {
    this.context.globalAlpha = opacity;
    this.context.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  }

  drawWavePair(edge, seconds, scale, reduced) {
    const {from, to, points} = edge;
    if (!from.inView || !to.inView) return false;
    const separation = Math.hypot(to.x - from.x, to.y - from.y);
    if (separation < 4) return false;
    const phase = seconds * .76 - to.node.id * .053;
    const travel = reduced ? .28 : phase - Math.floor(phase);
    const envelope = reduced ? .65 : .45 + .55 * Math.sin(Math.PI * travel);
    const radius = Math.min(9.5, 4.8 + separation * .07) * scale;
    placeOnEdge(points, travel, this.wavePoint);
    this.stamp(this.mint, this.wavePoint.x, this.wavePoint.y, radius, .83 * envelope);
    placeOnEdge(points, 1 - travel, this.wavePoint);
    this.stamp(this.amber, this.wavePoint.x, this.wavePoint.y, radius, .83 * envelope);

    // The meeting point brightens smoothly as both fronts cross.
    const overlap = Math.exp(-((travel - .5) ** 2) / .006);
    if (!reduced && overlap >= .025) {
      placeOnEdge(points, .5, this.wavePoint);
      this.stamp(this.ivory, this.wavePoint.x, this.wavePoint.y, radius * (1 + .75 * overlap), overlap * .9);
    }
    return true;
  }

  draw(studio, camera, time, enabled, reduced, opacity = .5) {
    const ctx = this.context;
    const visible = Boolean(ctx && this.width && this.height && studio?.nodePoints && !studio.rawMode && enabled);
    if (this.canvas.hidden === visible) this.canvas.hidden = !visible;
    if (!visible) return;
    const alpha = Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : .5;
    if (this.opacity !== alpha) {
      this.canvas.style.opacity = String(alpha);
      this.opacity = alpha;
    }
    if (!alpha) return;
    if (studio.manifest !== this.manifest) this.setManifest(studio.manifest);

    const allowed = studio.visibleJointIds();
    const positions = studio.nodePoints.attributes.position.array;
    const bodyMatrix = studio.bodyFrame.matrixWorld;
    let visibleNodes = 0;
    for (const [index, guide] of this.guides.entries()) {
      guide.pose.fromArray(positions, index * 3);
      guide.allowed = !allowed || allowed.has(guide.node.id);
      this.project(guide.pose, guide, bodyMatrix, camera);
      guide.inView &&= guide.allowed;
      if (guide.inView) visibleNodes++;
    }

    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    const seconds = reduced ? 1.1 : time / 1000;
    const scale = this.width < 580 ? .76 : 1;
    ctx.globalAlpha = 1;
    ctx.lineCap = ctx.lineJoin = 'round';

    let visibleEdges = 0;
    ctx.beginPath();
    for (const {from, to, samples, points} of this.spine) {
      if (!from.allowed || !to.allowed) continue;
      for (const point of samples) {
        this.spineCurve.getPoint(point.t, this.vector);
        this.project(this.vector, point, bodyMatrix, camera);
      }
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        if (!a.inDepth || !b.inDepth) continue;
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      if (from.inView && to.inView) visibleEdges++;
    }
    ctx.lineWidth = 6 * scale;
    ctx.strokeStyle = '#55e5d642';
    ctx.stroke();
    ctx.lineWidth = 3.3 * scale;
    ctx.strokeStyle = '#0b454fe8';
    ctx.stroke();
    ctx.lineWidth = 1.35 * scale;
    ctx.strokeStyle = '#89f7e7df';
    ctx.stroke();

    ctx.beginPath();
    for (const {from, to} of this.branches) {
      if (!from.inView || !to.inView) continue;
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      visibleEdges++;
    }
    ctx.lineWidth = 3 * scale;
    ctx.strokeStyle = '#0b454fd9';
    ctx.stroke();
    ctx.lineWidth = 1.1 * scale;
    ctx.strokeStyle = '#8de6d3ca';
    ctx.stroke();

    let visibleSpineLights = 0;
    for (const {from, to, samples} of this.spine) {
      if (!from.allowed || !to.allowed) continue;
      for (const point of samples) {
        if (!point.inView) continue;
        visibleSpineLights++;
        const wave = (.5 + .5 * Math.cos(tau * (point.t * 2.7 - seconds * .66))) ** 14;
        const warm = (.5 + .5 * Math.cos(tau * (point.t * 1.4 + seconds * .49))) ** 20;
        const glint = Math.max(wave, warm);
        this.stamp(warm > wave ? this.amber : this.mint, point.x, point.y,
          (3.1 + 3.5 * glint) * scale, .53 + .47 * glint);
      }
    }
    let visibleWavePairs = 0;
    for (const edge of this.spine) if (this.drawWavePair(edge, seconds, scale, reduced)) visibleWavePairs++;
    for (const edge of this.branches) if (this.drawWavePair(edge, seconds, scale, reduced)) visibleWavePairs++;
    for (const guide of this.guides) {
      if (!guide.inView) continue;
      const {x, y, node: {id}} = guide;
      const shimmer = .5 + .5 * Math.cos(tau * (seconds * .69 - id * .09));
      this.stamp(this.mint, x, y, (6 + 2.5 * shimmer) * scale, .68 + .32 * shimmer);

      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y, 2.35 * scale, 0, tau);
      ctx.fillStyle = '#0e535c';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, (1.2 + .4 * shimmer) * scale, 0, tau);
      ctx.fillStyle = '#e4fff4';
      ctx.fill();
      if (id % 4 === 0) {
        const arm = (3.8 + 2.5 * shimmer) * scale;
        ctx.beginPath();
        ctx.moveTo(x - arm, y);
        ctx.lineTo(x + arm, y);
        ctx.moveTo(x, y - arm);
        ctx.lineTo(x, y + arm);
        ctx.lineWidth = .75 * scale;
        ctx.strokeStyle = '#dcffefbb';
        ctx.stroke();
      }
    }
    const counts = {visibleNodes, visibleEdges, visibleSpineLights, visibleWavePairs};
    for (const [key, count] of Object.entries(counts)) {
      const value = String(count);
      if (this.canvas.dataset[key] !== value) this.canvas.dataset[key] = value;
    }
  }
}
