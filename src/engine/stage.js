import * as THREE from 'three';
import { Engine } from './engine.js';

const FOV = 26;
const lerp = (a, b, t) => a + (b - a) * t;

/** Blends two camera views. A view = direction, target, frame size and screen region. */
export function mixView(a, b, t) {
  const v = {};
  for (const k of ['az', 'el', 'w', 'h']) v[k] = lerp(a[k], b[k], t);
  v.target = a.target.map((n, i) => lerp(n, b.target[i], t));
  v.region = a.region.map((n, i) => lerp(n, b.region[i], t));
  return v;
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
    this.renderer.localClippingEnabled = true;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.maxRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.ratio = this.maxRatio;

    this.scene = new THREE.Scene();
    this.scene.environment = studio(this.renderer);
    this.scene.environmentIntensity = 1.3;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 80);
    this.camera.layers.enableAll();

    this.key = new THREE.DirectionalLight('#fff4e0', 2.6);
    this.key.position.set(-5, 8, 6);
    this.key.target.position.set(0, 1.2, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    Object.assign(this.key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -6, near: 1, far: 24 });
    this.key.shadow.normalBias = 0.03;
    this.key.shadow.bias = -0.0004;
    this.rim = new THREE.DirectionalLight('#9fd8f2', 1.2);
    this.rim.position.set(6, 3, -6);
    this.scene.add(this.key, this.key.target, this.rim);

    this.engine = new Engine();
    this.scene.add(this.engine.root);

    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 8).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false, color: '#06202a', opacity: 0.34 }),
    );
    this.floor.position.y = -1.14;
    this.floor.renderOrder = -1;
    this.floor.raycast = () => {};
    this.scene.add(this.floor);

    this.view = null;
    this.orbit = { az: 0, el: 0, vaz: 0 };
    this.raycaster = new THREE.Raycaster();
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    // Height comes from the element (100lvh), so the mobile address bar does not jolt the frame.
    const h = this.canvas.clientHeight || window.innerHeight;
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
  }

  setQuality(ratio) {
    this.ratio = ratio;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.width, this.height, false);
  }

  aim(target, dt) {
    if (!this.view) this.view = structuredClone(target);
    this.view = mixView(this.view, target, 1 - Math.exp(-dt * 9));
    const v = this.view;
    const [x0, y0, x1, y1] = v.region;
    const tan = Math.tan((FOV / 2) * (Math.PI / 180));
    const aspect = this.width / this.height;
    const dist = Math.max(v.h / (2 * tan * (y1 - y0)), v.w / (2 * tan * aspect * (x1 - x0)));
    const az = v.az + this.orbit.az;
    const el = Math.min(1.35, Math.max(-0.5, v.el + this.orbit.el));
    const [tx, ty, tz] = v.target;
    this.camera.position.set(tx + Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, tz + Math.cos(az) * Math.cos(el) * dist);
    this.camera.lookAt(tx, ty, tz);
    const ox = ((x0 + x1) / 2 - 0.5) * this.width;
    const oy = ((y0 + y1) / 2 - 0.5) * this.height;
    this.camera.setViewOffset(this.width, this.height, -ox, -oy, this.width, this.height);
    this.engine.gas.pointUniforms.uScale.value = (this.height * this.ratio) / (2 * tan);
  }

  /** Screen position of a 3D point in pixels. */
  project(x, y, z, out) {
    const p = (this._p ??= new THREE.Vector3()).set(x, y, z).project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * this.width;
    out.y = (-p.y * 0.5 + 0.5) * this.height;
    return out;
  }

  pick(px, py) {
    this.raycaster.setFromCamera(new THREE.Vector2((px / this.width) * 2 - 1, -(py / this.height) * 2 + 1), this.camera);
    const hit = this.raycaster.intersectObject(this.engine.root, true).find((h) => h.object.visible && !h.object.isPoints && !h.object.isSprite);
    let o = hit?.object;
    while (o && !o.userData.part) o = o.parent;
    return o?.userData.part ?? null;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

/** Studio softboxes baked into an environment map. */
function studio(renderer) {
  const s = new THREE.Scene();
  const panel = (color, power, w, h, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: '#5f7680', side: THREE.BackSide })));
  panel('#ffffff', 7, 9, 5, [0, 11, 2]);
  panel('#fff1dc', 6, 2.4, 10, [-11, 3, 6]);
  panel('#d6f0ff', 5, 2, 11, [11, 3, 5]);
  panel('#ffffff', 4, 8, 1.6, [0, 2, 13]);
  panel('#ffe2b8', 3.5, 9, 2.5, [2, 4, -12]);
  panel('#101c21', 1, 22, 22, [0, -9, 0]);
  const p = new THREE.PMREMGenerator(renderer);
  const map = p.fromScene(s, 0.02).texture;
  p.dispose();
  return map;
}

function blob() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 10, 128, 128, 126);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.3, 'rgba(255,255,255,.6)');
  r.addColorStop(0.65, 'rgba(255,255,255,.14)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
