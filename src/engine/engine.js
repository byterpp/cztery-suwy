import * as THREE from 'three';
import * as G from './geometry.js';
import { capMaterial, cutPlane, makeMaterial, stencilPair } from './materials.js';
import { Gas } from './gas.js';
import {
  CAM_Y, CAM_Z, CYL_OFFSET, CYL_X, DEG, EXHAUST_CENTER, INTAKE_CENTER, ROD, SEAT_Y, SEAT_Z, THROW, TILT, pinHeight, valveLift,
} from './kinematics.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Exploded offset of every group and the moment it starts moving (0..1).
const EXPLODE = {
  coils: { to: [0, 3.2, 0], at: 0 },
  cover: { to: [0, 2.15, 0], at: 0.06 },
  intake: { to: [0, 0.3, 1.8], at: 0.12 },
  exhaust: { to: [0, -0.1, -1.6], at: 0.12 },
  timing: { to: [-1.7, 0, 0], at: 0.16 },
  cams: { to: [0, 1.4, 0], at: 0.2 },
  head: { to: [0, 0.85, 0], at: 0.26 },
  gasket: { to: [0, 0.42, 0], at: 0.32 },
  flywheel: { to: [0.9, -2.65, 0], at: 0.3 },
  clutch: { to: [1.6, -2.65, 0], at: 0.3 },
  filter: { to: [0.5, -3.7, 1.5], at: 0.3 },
  pistons: { to: [0, -2.65, 0], at: 0.36 },
  pan: { to: [0, -3.3, 0], at: 0.36 },
  block: { to: [0, 0, 0], at: 0 },
};

export class Engine {
  constructor() {
    this.root = new THREE.Group();
    this.parts = {};
    this.stencils = [];
    this.spinners = [];
    for (const name of Object.keys(EXPLODE)) {
      const g = new THREE.Group();
      g.userData.part = name;
      this.parts[name] = { group: g, show: 1, center: new THREE.Vector3() };
      this.root.add(g);
    }
    this.build();
    this.gas = new Gas();
    this.root.add(this.gas.group);
    this.setCut(null);
    this.explode(0);
    this.pose(0);
    const bounds = new THREE.Box3();
    for (const p of Object.values(this.parts)) bounds.setFromObject(p.group).getCenter(p.center);
  }

  add(part, geometry, material, { cut = true, cap = 0, parent, shadow = true } = {}) {
    const p = this.parts[part];
    const m = typeof material === 'string' ? makeMaterial(material, { cut }) : material;
    const mesh = new THREE.Mesh(geometry, m);
    mesh.castShadow = mesh.receiveShadow = shadow;
    (parent ?? p.group).add(mesh);
    if (cut && cap) {
      for (const s of stencilPair(geometry, cap)) {
        (parent ?? p.group).add(s);
        this.stencils.push(s);
      }
    }
    return mesh;
  }

  build() {
    // castings, cut faces in red lead paint
    this.add('block', G.blockGeometry(), 'cast', { cap: 1 });
    this.add('block', G.plugsGeometry(), 'zinc');
    this.add('gasket', G.gasketGeometry(), 'copper', { cap: 1 });
    this.add('head', G.headGeometry(), 'cast', { cap: 1 });
    this.add('cover', G.coverGeometry(), 'wrinkleRed', { cap: 1 });
    this.add('cover', G.coverTrimGeometry(), 'machined');
    this.add('cover', G.oilCapGeometry(), 'plastic');
    const plate = badge();
    plate.clippingPlanes = [cutPlane];
    this.add('cover', new THREE.PlaneGeometry(3.0, 0.36).rotateX(-Math.PI / 2).translate(-0.45, 3.628, 0.57), plate, { shadow: false, cut: false });
    this.add('coils', G.coilGeometry(), 'plastic', { cut: false });
    this.add('coils', G.plugCeramicGeometry(), 'ceramic', { cut: false });
    this.add('coils', G.plugMetalGeometry(), 'zinc', { cut: false });
    this.add('coils', G.loomGeometry(), 'rubber', { cut: false });
    this.add('block', G.dipstickTubeGeometry(), 'steel');
    this.add('block', G.dipstickHandleGeometry(), 'filter');
    this.add('intake', G.intakeGeometry(), 'castDark', { cap: 1 });
    this.add('intake', G.throttleGeometry(), 'machined');
    this.exhaustMaterial = this.add('exhaust', G.exhaustGeometry(), 'heat', { cap: 1 }).material;
    this.add('pan', G.panGeometry(), 'pan', { cap: 1 });
    this.add('pan', G.panBoltsGeometry(), 'zinc');
    this.oil = this.add('pan', G.oilGeometry(), 'oil', { cut: false, shadow: false });
    this.add('filter', G.filterGeometry(), 'filter');
    this.add('filter', G.filterCapGeometry(), 'plastic');

    // crankshaft, flywheel, clutch
    const spin = (part) => {
      const g = new THREE.Group();
      this.parts[part].group.add(g);
      this.spinners.push(g);
      return g;
    };
    this.add('pistons', G.crankGeometry(), 'steel', { cap: 2, parent: spin('pistons') });
    this.add('flywheel', G.flywheelGeometry(), 'machined', { parent: spin('flywheel') });
    const clutch = spin('clutch');
    this.add('clutch', G.clutchDiscGeometry(), 'copper', { parent: clutch });
    this.add('clutch', G.clutchHubGeometry(), 'darkSteel', { parent: clutch });

    // pistons and rods stay whole
    const share = (part, geo, mat) => {
      const m = makeMaterial(mat, { cut: false });
      return (parent) => {
        const mesh = new THREE.Mesh(geo, m);
        mesh.castShadow = mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
    };
    const piston = share('pistons', G.pistonGeometry(), 'machined');
    const rings = share('pistons', G.ringsGeometry(), 'darkSteel');
    const wrist = share('pistons', G.wristPinGeometry(), 'steel');
    const rod = share('pistons', G.rodGeometry(), 'darkSteel');
    const valve = share('head', G.valveGeometry(), 'steel');
    const bucket = share('head', G.bucketGeometry(), 'zinc');
    const spring = share('head', G.springGeometry(), 'darkSteel');

    this.cylinders = CYL_X.map((x, i) => {
      const p = new THREE.Group();
      p.position.x = x;
      piston(p);
      rings(p);
      wrist(p);
      const r = new THREE.Group();
      r.position.x = x;
      rod(r);
      this.parts.pistons.group.add(p, r);
      const valves = [1, -1].map((s) => {
        const axis = new THREE.Group();
        axis.position.set(x, SEAT_Y, SEAT_Z * s);
        axis.rotation.x = TILT * s;
        const move = new THREE.Group();
        valve(move);
        bucket(move);
        axis.add(move);
        const sp = spring(axis);
        sp.position.y = 0.56;
        this.parts.head.group.add(axis);
        return { move, spring: sp, center: s > 0 ? INTAKE_CENTER : EXHAUST_CENTER };
      });
      return { piston: p, rod: r, valves, offset: CYL_OFFSET[i] };
    });

    // camshafts: lobe phases derived from the moments of peak lift
    this.cams = [1, -1].map((s) => {
      const phases = CYL_OFFSET.map((o) => Math.PI + TILT * s - (((s > 0 ? INTAKE_CENTER : EXHAUST_CENTER) + o) / 2) * DEG);
      const g = new THREE.Group();
      g.position.set(0, CAM_Y, CAM_Z * s);
      this.parts.cams.group.add(g);
      this.add('cams', G.camGeometry(phases), 'steel', { cap: 2, parent: g });
      const sp = new THREE.Group();
      sp.position.copy(g.position);
      this.parts.timing.group.add(sp);
      this.add('timing', G.camSprocketGeometry(), 'zinc', { parent: sp });
      return [g, sp];
    }).flat();

    // timing drive
    const front = spin('timing');
    this.add('timing', G.crankSprocketGeometry(), 'steel', { parent: front });
    this.add('timing', G.crankPulleyGeometry(), 'darkSteel', { parent: front });
    this.add('timing', G.tensionerGeometry(), 'machined');
    this.add('timing', G.beltGeometry(), 'rubber');
    this.belt = G.beltPath(0.036, 400);
    const ribs = 130;
    const rib = makeMaterial('rubber');
    this.beltRibs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.014, 0.03), rib, ribs);
    this.beltRibs.frustumCulled = false;
    for (let i = 0; i < ribs; i++) this.beltRibs.setColorAt(i, new THREE.Color(i % 26 < 2 ? '#ffd21f' : '#5a666b'));
    rib.color.set('#ffffff');
    this.parts.timing.group.add(this.beltRibs);

    // cut faces
    const plane = new THREE.PlaneGeometry(14, 14).rotateY(-Math.PI / 2);
    this.caps = [[ '#d8281c', 1.1, 0 ], [ '#f0c43c', 2.1, -0.002 ]].map(([color, order, dx]) => {
      const m = new THREE.Mesh(plane, capMaterial(color));
      m.renderOrder = order;
      m.userData.dx = dx;
      m.receiveShadow = true;
      m.raycast = () => {};
      m.onAfterRender = (r) => r.clearStencil();
      this.root.add(m);
      return m;
    });
  }

  /** x of the cut, or null for a whole engine. */
  setCut(x) {
    const on = x !== null;
    cutPlane.constant = on ? -x : 50;
    for (const s of this.stencils) s.visible = on;
    for (const c of this.caps) {
      c.visible = on;
      if (on) c.position.x = x + c.userData.dx;
    }
  }

  /** Poses the whole mechanism for a crank angle in degrees (one cycle = 720). */
  pose(deg) {
    this.angle = deg;
    const a = deg * DEG;
    for (const s of this.spinners) s.rotation.x = a;
    for (const c of this.cams) c.rotation.x = a / 2;
    for (const c of this.cylinders) {
      const cyc = deg - c.offset;
      const y = pinHeight(cyc);
      c.piston.position.y = y;
      const s = Math.sin(cyc * DEG) * THROW;
      c.rod.position.y = Math.cos(cyc * DEG) * THROW;
      c.rod.position.z = s;
      c.rod.rotation.x = Math.asin(-s / ROD);
      for (const v of c.valves) {
        const lift = valveLift(cyc, v.center);
        v.move.position.y = -lift;
        v.spring.scale.y = 0.34 - lift;
      }
    }
    const { pts, total } = this.belt;
    const n = this.beltRibs.count;
    const shift = (((a * 0.19) / total) % 1 + 1) % 1;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const one = new THREE.Vector3(1, 1, 1);
    const pos = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const f = ((i / n + shift) % 1) * pts.length;
      const k = Math.floor(f) % pts.length;
      const [A, B] = [pts[k], pts[(k + 1) % pts.length]];
      const t = f - Math.floor(f);
      pos.set(-2.36, A[1] + (B[1] - A[1]) * t, A[0] + (B[0] - A[0]) * t);
      e.set(Math.atan2(-(B[1] - A[1]), B[0] - A[0]), 0, 0);
      m.compose(pos, q.setFromEuler(e), one);
      this.beltRibs.setMatrixAt(i, m);
    }
    this.beltRibs.instanceMatrix.needsUpdate = true;
  }

  explode(t) {
    this.exploded = t;
    for (const [name, { to, at }] of Object.entries(EXPLODE)) {
      const k = ease(clamp((t - at) / 0.62));
      this.parts[name].group.position.set(to[0] * k, to[1] * k, to[2] * k);
    }
  }

  /** Keeps only the given groups, the rest shrink into their centres. null = whole engine. */
  focus(names, dt) {
    for (const [name, p] of Object.entries(this.parts)) {
      const target = !names || names.includes(name) ? 1 : 0;
      p.show += (target - p.show) * (1 - Math.exp(-dt * 11));
      if (Math.abs(p.show - target) < 0.003) p.show = target;
      const s = p.show * p.show * (3 - 2 * p.show);
      p.group.visible = s > 0.001;
      p.group.scale.setScalar(Math.max(0.001, s));
      p.group.position.addScaledVector(p.center, 1 - s);
    }
  }
}

function badge() {
  const c = document.createElement('canvas');
  c.width = 1536;
  c.height = 184;
  const g = c.getContext('2d');
  const m = new THREE.MeshStandardMaterial({ color: '#eef1f2', metalness: 0.9, roughness: 0.28, transparent: true });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const draw = () => {
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.font = "800 150px 'Anybody Variable', sans-serif";
    try { g.fontStretch = 'expanded'; } catch { /* older browsers */ }
    g.textBaseline = 'middle';
    const text = 'Cztery Suwy 8V';
    const w = g.measureText(text).width;
    g.save();
    g.scale(Math.min(1.5, (c.width - 40) / w), 1);
    g.fillText(text, 14, 98);
    g.restore();
    t.needsUpdate = true;
  };
  draw();
  document.fonts?.load("800 150px 'Anybody Variable'", 'Cztery').then(draw, () => {});
  m.map = t;
  m.alphaTest = 0.35;
  m.depthWrite = false;
  return m;
}
