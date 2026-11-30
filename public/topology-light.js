import {Vector3} from 'three';

const frequency = .47;
const tau = 2 * Math.PI;
const colours = {edge: '94, 216, 209', head: '208, 253, 245', tail: '255, 219, 143'};
const rgba = (colour, opacity) => `rgba(${colour}, ${opacity})`;
const pulse = (ctx, x, y, radius, colour, opacity) => {
  const gradient = ctx.createRadialGradient(x,y,0,x,y,radius);
  gradient.addColorStop(0, rgba(colour,opacity));
  gradient.addColorStop(.28, rgba(colour,opacity*.54));
  gradient.addColorStop(1, rgba(colour,0));
  ctx.fillStyle = gradient;
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
};

export class TopologyLight {
  constructor(mount) {
    this.mount = mount;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'topology-light-layer';
    this.canvas.setAttribute('aria-hidden','true');
    this.canvas.hidden = true;
    this.context = this.canvas.getContext('2d');
    this.vector = new Vector3();
    this.projections = new Map();
    this.edges = [];
    mount.append(this.canvas);
    new ResizeObserver(() => this.resize()).observe(mount);
    this.resize();
  }

  resize() {
    this.width = this.mount.clientWidth;
    this.height = this.mount.clientHeight;
    this.ratio = Math.min(devicePixelRatio || 1, 1.75);
    this.canvas.width = Math.round(this.width*this.ratio);
    this.canvas.height = Math.round(this.height*this.ratio);
  }

  draw(studio, camera, time, enabled, reduced) {
    const ctx = this.context;
    const visible = Boolean(ctx && this.height && studio?.nodePoints && !studio.rawMode && enabled);
    if (this.canvas.hidden === visible) this.canvas.hidden = !visible;
    if (!visible) return;
    const nodes = studio.manifest.nodes;
    if (nodes !== this.nodes) {
      this.nodes = nodes;
      this.edges = nodes.filter(node => node.parent !== null).map(node => [node.parent,node.id]);
      this.projections = new Map(nodes.map(node => [node.id,{x:0,y:0,inView:false}]));
    }
    const allowed = studio.visibleJointIds();
    const positions = studio.nodePoints.attributes.position.array;
    const w = this.width, h = this.height;
    let visibleNodes = 0;
    for (const [index,node] of nodes.entries()) {
      const point = this.vector.fromArray(positions,index*3).applyMatrix4(studio.bodyFrame.matrixWorld).project(camera);
      const screen = this.projections.get(node.id);
      screen.x = (point.x+1)*w/2;
      screen.y = (1-point.y)*h/2;
      screen.inView = (!allowed || allowed.has(node.id)) && Math.abs(point.z)<=1 &&
        screen.x>=-24 && screen.x<=w+24 && screen.y>=-24 && screen.y<=h+24;
      if (screen.inView) visibleNodes++;
    }

    ctx.setTransform(this.ratio,0,0,this.ratio,0,0);
    ctx.clearRect(0,0,w,h);
    const seconds = reduced ? 1.1 : time/1000;
    const scale = w<580 ? .72 : 1;
    const resonance = (Math.sin(tau*seconds*.64)+1)/2;
    let visibleEdges = 0;
    ctx.lineCap = 'round';
    for (const [from,to] of this.edges) {
      const a = this.projections.get(from), b = this.projections.get(to);
      if (!a.inView || !b.inView) continue;
      visibleEdges++;
      const dx = b.x-a.x, dy = b.y-a.y;
      const phase = (seconds*frequency+to*.052)%2;
      const f = 1-Math.abs(1-phase);
      const opacity = .55+.27*Math.sin(tau*(seconds*.57-to*.036))+.16*resonance;
      ctx.beginPath();
      ctx.moveTo(a.x,a.y);
      ctx.lineTo(b.x,b.y);
      ctx.lineWidth = 3.6*scale;
      ctx.strokeStyle = 'rgba(6, 32, 45, .78)';
      ctx.stroke();
      ctx.lineWidth = (1.15+.45*resonance)*scale;
      ctx.strokeStyle = rgba(colours.edge,.54+.29*opacity);
      ctx.stroke();
      if (dx*dx+dy*dy>16) {
        pulse(ctx,a.x+dx*f,a.y+dy*f,5.4*scale,colours.head,opacity);
        pulse(ctx,b.x-dx*f,b.y-dy*f,4.4*scale,colours.tail,opacity*.79);
      }
    }

    for (const [id,point] of this.projections) {
      if (!point.inView) continue;
      const {x,y}=point;
      const bloom = (1+Math.sin(tau*(seconds*.7+id*.086)))/2;
      const radius = (4.5+bloom*2)*scale;
      pulse(ctx,x,y,radius,colours.edge,.30+bloom*.17);
      ctx.beginPath();
      ctx.arc(x,y,2.25*scale,0,tau);
      ctx.fillStyle = 'rgba(10, 46, 58, .9)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x,y,(.95+.55*bloom)*scale,0,tau);
      ctx.fillStyle = rgba(colours.head,.78+.2*bloom);
      ctx.fill();
      if (id%4===0) {
        ctx.beginPath();
        const arm=(3.2+2*bloom)*scale;
        ctx.moveTo(x-arm,y);ctx.lineTo(x+arm,y);
        ctx.moveTo(x,y-arm);ctx.lineTo(x,y+arm);
        ctx.lineWidth=.7;
        ctx.strokeStyle=rgba(colours.head,.32+bloom*.45);
        ctx.stroke();
      }
    }
    if (this.canvas.dataset.visibleNodes !== String(visibleNodes)) this.canvas.dataset.visibleNodes = String(visibleNodes);
    if (this.canvas.dataset.visibleEdges !== String(visibleEdges)) this.canvas.dataset.visibleEdges = String(visibleEdges);
  }
}
