import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BORE, CAM, CAM_Y, CAM_Z, CYL_X, DECK, HEAD, HEAD_TOP, ROD, THROW, TILT, DEG,
} from './kinematics.js';

// ---------------------------------------------------------------- helpers

function strip(g, keep = []) {
  const out = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(out.attributes)) {
    if (k !== 'position' && k !== 'normal' && !keep.includes(k)) out.deleteAttribute(k);
  }
  return out;
}

/** Merges solids into one mesh and smooths normals below the given angle. */
export function fuse(list, crease = 0.6) {
  return toCreasedNormals(mergeGeometries(list.map((g) => strip(g))), crease);
}

const toShape = (pts, flip) => new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(flip ? -a : a, b)));

function extrude(shape, depth, bevel) {
  const b = Math.min(bevel, depth / 3);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * b,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: -b,
    bevelSegments: 1,
    curveSegments: 22,
  });
  g.translate(0, 0, b);
  return g;
}

/** A [z, y] profile extruded along X. */
function alongX(pts, x0, x1, { bevel = 0.012, holes = [] } = {}) {
  const s = toShape(pts, true);
  for (const h of holes) s.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(-z, y))));
  const g = extrude(s, x1 - x0, bevel);
  g.rotateY(Math.PI / 2);
  g.translate(x0, 0, 0);
  return g;
}

/** A [x, z] profile extruded along Y. */
function alongY(shape, y0, y1, bevel = 0.012) {
  const g = extrude(shape, y1 - y0, bevel);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return g;
}

const arc = (cx, cy, r, a0, a1, n = 24) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
const circle = (cx, cy, r, n = 32) => arc(cx, cy, r, 0, Math.PI * 2, n).slice(0, -1);

function box(x0, x1, y0, y1, z0, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}
function cylX(r, x0, x1, y = 0, z = 0, n = 32) {
  const g = new THREE.CylinderGeometry(r, r, x1 - x0, n);
  g.rotateZ(Math.PI / 2);
  g.translate((x0 + x1) / 2, y, z);
  return g;
}
function cylY(r, y0, y1, x = 0, z = 0, n = 24, r2 = r) {
  const g = new THREE.CylinderGeometry(r2, r, y1 - y0, n);
  g.translate(x, (y0 + y1) / 2, z);
  return g;
}
function cylZ(r, z0, z1, x = 0, y = 0, n = 24) {
  const g = new THREE.CylinderGeometry(r, r, z1 - z0, n);
  g.rotateX(Math.PI / 2);
  g.translate(x, y, (z0 + z1) / 2);
  return g;
}

/** Gear outline as a list of points. */
function gear(r, teeth, depth, cz = 0, cy = 0) {
  const out = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const w = (Math.PI * 2) / teeth;
    for (const [k, rr] of [[0, r - depth], [0.22, r - depth], [0.34, r], [0.66, r], [0.78, r - depth]]) {
      out.push([cz + Math.cos(a + k * w) * rr, cy + Math.sin(a + k * w) * rr]);
    }
  }
  return out;
}

export function convexHull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}

/** Thick-walled pipe closed at both ends, so it can be cut correctly. */
export function pipe(points, R, r, { segments = 48, radial = 22 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal');
  const outer = new THREE.TubeGeometry(curve, segments, R, radial, false);
  const inner = new THREE.TubeGeometry(curve, segments, r, radial, false);
  const flip = inner.index.array;
  for (let i = 0; i < flip.length; i += 3) [flip[i], flip[i + 1]] = [flip[i + 1], flip[i]];
  const nr = inner.attributes.normal;
  for (let i = 0; i < nr.array.length; i++) nr.array[i] *= -1;

  const cap = [];
  const o = outer.attributes.position;
  const n = inner.attributes.position;
  const v = (attr, i) => new THREE.Vector3().fromBufferAttribute(attr, i);
  for (const end of [0, segments]) {
    const dir = curve.getTangentAt(end ? 1 : 0).multiplyScalar(end ? 1 : -1);
    for (let j = 0; j < radial; j++) {
      const a = end * (radial + 1) + j;
      const quad = [v(o, a), v(n, a), v(o, a + 1), v(n, a + 1)];
      for (const t of [[0, 1, 2], [2, 1, 3]]) {
        const [p, q, s] = t.map((k) => quad[k]);
        const face = q.clone().sub(p).cross(s.clone().sub(p));
        cap.push(...(face.dot(dir) > 0 ? [p, q, s] : [p, s, q]));
      }
    }
  }
  const capG = new THREE.BufferGeometry().setFromPoints(cap);
  capG.computeVertexNormals();
  return { curve, geometry: mergeGeometries([strip(outer), strip(inner), strip(capG)]) };
}

// ---------------------------------------------------------------- parts

function roundedRect(x, z, r) {
  const s = new THREE.Shape();
  s.moveTo(-x + r, -z);
  s.lineTo(x - r, -z);
  s.quadraticCurveTo(x, -z, x, -z + r);
  s.lineTo(x, z - r);
  s.quadraticCurveTo(x, z, x - r, z);
  s.lineTo(-x + r, z);
  s.quadraticCurveTo(-x, z, -x, z - r);
  s.lineTo(-x, -z + r);
  s.quadraticCurveTo(-x, -z, -x + r, -z);
  return s;
}
const hole = (x, z, r, n = 48) => new THREE.Path(circle(x, z, r, n).map((p) => new THREE.Vector2(...p)));

export function blockGeometry() {
  const top = roundedRect(2.12, 0.64, 0.12);
  for (const x of CYL_X) {
    top.holes.push(hole(x, 0, BORE));
    // water jacket: two slots around the liner
    for (const side of [0, Math.PI]) {
      const c = Math.PI / 2 + side;
      const ring = [...arc(x, 0, 0.465, c - 0.75, c + 0.75, 14), ...arc(x, 0, 0.54, c + 0.75, c - 0.75, 14)];
      top.holes.push(new THREE.Path(ring.map((p) => new THREE.Vector2(...p))));
    }
  }
  const parts = [alongY(top, 0.74, DECK)];
  const wall = (s) => [[0.52 * s, 0.76], [0.64 * s, 0.76], [0.82 * s, 0.18], [0.82 * s, -0.26], [0.9 * s, -0.26], [0.9 * s, -0.34], [0.72 * s, -0.34], [0.72 * s, 0.12]];
  parts.push(alongX(wall(1), -2.12, 2.12), alongX(wall(-1), -2.12, 2.12));
  const plate = [[-0.62, 0.76], [0.62, 0.76], [0.76, 0.2], [0.76, -0.33], [-0.76, -0.33], [-0.76, 0.2]];
  const bearing = [circle(0, 0, 0.152, 28)];
  for (const [a, b] of [[-2.12, -2.0], [-1.06, -0.94], [-0.06, 0.06], [0.94, 1.06], [2.0, 2.12]]) {
    parts.push(alongX(plate, a, b, { holes: bearing }));
  }
  // ribs on both sides
  for (const s of [-1, 1]) {
    for (const x of [-2, -1, 0, 1, 2]) {
      parts.push(alongX([[0.62 * s, 0.7], [0.62 * s, 1.95], [0.71 * s, 1.9], [0.74 * s, 0.7], [0.88 * s, 0.1], [0.8 * s, 0.1]], x - 0.045, x + 0.045));
    }
    parts.push(box(-2.08, 2.08, 1.62, 1.7, s > 0 ? 0.62 : -0.71, s > 0 ? 0.71 : -0.62));
  }
  return fuse(parts);
}

export function plugsGeometry() {
  const parts = [];
  for (const s of [-1, 1]) {
    for (const x of CYL_X) {
      const g = cylZ(0.15, 0, 0.05, 0, 0, 28);
      const lip = cylZ(0.11, 0.045, 0.06, 0, 0, 28);
      for (const q of [g, lip]) {
        if (s < 0) q.rotateY(Math.PI);
        q.translate(x, 1.2, 0.635 * s);
        parts.push(q);
      }
    }
  }
  return fuse(parts);
}

export function gasketGeometry() {
  const s = roundedRect(2.12, 0.67, 0.12);
  for (const x of CYL_X) s.holes.push(hole(x, 0, BORE + 0.025));
  for (const x of [-2, -1, 0, 1, 2]) for (const z of [-0.54, 0.54]) s.holes.push(hole(x, z, 0.05, 16));
  return fuse([alongY(s, DECK, HEAD, 0.004)]);
}

const bezier = (a, b, c, d, n = 14) =>
  new THREE.CubicBezierCurve(...[a, b, c, d].map((p) => new THREE.Vector2(...p))).getPoints(n).map((p) => [p.x, p.y]);

export function headGeometry() {
  const t = Math.tan(TILT);
  const roof = (z) => HEAD + (BORE - Math.abs(z)) * t;
  const mirror = (pts) => pts.map(([z, y]) => [-z, y]);
  const lower = [
    [BORE, HEAD], [0.68, HEAD],
    ...bezier([0.82, 2.38], [0.6, 2.38], [0.4, 2.32], [0.325, roof(0.325)]),
  ];
  const upper = [
    [0.045, roof(0.045)],
    ...bezier([0.075, roof(0.075)], [0.187, 2.51], [0.5, 2.64], [0.95, 2.64]),
    [1.0, HEAD_TOP], [0.1, HEAD_TOP], [0.1, 2.5], [0.045, 2.44],
  ];
  const side = [[0.68, HEAD], [1.0, HEAD_TOP], [-1.0, HEAD_TOP], [-0.68, HEAD]];
  const chamber = [...side, [-BORE, HEAD], [0, roof(0)], [BORE, HEAD]];
  const parts = [];
  for (const x of CYL_X) {
    for (const p of [lower, upper]) {
      parts.push(alongX(p, x - 0.17, x + 0.17, { bevel: 0 }), alongX(mirror(p), x - 0.17, x + 0.17, { bevel: 0 }));
    }
    parts.push(alongX(chamber, x - 0.41, x - 0.17, { bevel: 0 }), alongX(chamber, x + 0.17, x + 0.41, { bevel: 0 }));
  }
  const gaps = [[-2.12, -1.91], [-1.09, -0.91], [-0.09, 0.09], [0.91, 1.09], [1.91, 2.12]];
  for (const [a, b] of gaps) parts.push(alongX(side, a, b, { bevel: 0 }));
  // camshaft bearings
  for (const x of [-2, -1, 0, 1, 2]) {
    for (const s of [-1, 1]) {
      const z = CAM_Z * s;
      parts.push(alongX([[z - 0.17, HEAD_TOP - 0.02], [z + 0.17, HEAD_TOP - 0.02], [z + 0.17, CAM_Y], ...arc(z, CAM_Y, 0.17, 0, Math.PI, 12), [z - 0.17, CAM_Y]],
        x - 0.05, x + 0.05, { holes: [circle(z, CAM_Y, 0.112, 20)] }));
    }
  }
  return fuse(parts);
}

export function coverGeometry() {
  const hump = (o) => {
    const top = 3.62 - o;
    const w = 1.03 - o;
    const r = 0.26;
    const i = 0.3 + o;
    const val = 3.4 - o;
    const right = [
      [w, HEAD_TOP], [w, top - r], ...arc(w - r, top - r, r, 0, Math.PI / 2, 10),
      [i + 0.1, top], [i, val],
    ];
    return [...right, ...right.map(([z, y]) => [-z, y]).reverse()];
  };
  const outer = hump(0);
  const inner = hump(0.07);
  const shell = [...outer, ...inner.reverse()];
  const cams = [circle(CAM_Z, CAM_Y, 0.13, 24), circle(-CAM_Z, CAM_Y, 0.13, 24)];
  const parts = [
    alongX(shell, -2.12, 2.12, { bevel: 0.02 }),
    alongX(outer, -2.12, -2.05, { holes: cams, bevel: 0.02 }),
    alongX(outer, 2.05, 2.12, { bevel: 0.02 }),
  ];
  for (const s of [-1, 1]) {
    parts.push(box(-2.16, 2.16, HEAD_TOP, HEAD_TOP + 0.07, s > 0 ? 0.98 : -1.1, s > 0 ? 1.1 : -0.98));
  }
  return fuse(parts, 0.75);
}

/** Polished ribs on the cover humps. */
export function coverTrimGeometry() {
  const parts = [];
  for (let i = 0; i < 5; i++) parts.push(box(-1.95, 1.95, 3.61, 3.645, -0.76 + i * 0.075, -0.73 + i * 0.075));
  for (const x of [-2, -1, 0, 1, 2]) for (const z of [-1.045, 1.045]) parts.push(hexBolt(x, HEAD_TOP + 0.07, z));
  return fuse(parts, 0.4);
}
function hexBolt(x, y, z, r = 0.05, h = 0.055) {
  const g = fuseRaw([cylY(r, y, y + h, 0, 0, 6), cylY(r * 1.25, y - 0.012, y + 0.012, 0, 0, 18)]);
  g.translate(x, 0, z);
  return g;
}
const fuseRaw = (list) => mergeGeometries(list.map((g) => strip(g)));

export function oilCapGeometry() {
  const g = alongX(gear(0.17, 14, 0.02), 0, 0.1, { bevel: 0.015 });
  g.rotateZ(Math.PI / 2);
  g.translate(1.45, 3.61, 0.58);
  const grip = box(1.32, 1.58, 3.7, 3.76, 0.55, 0.61);
  return fuse([g, grip]);
}

export function coilGeometry() {
  const parts = [];
  for (const x of CYL_X) {
    parts.push(cylY(0.085, 2.86, 3.46, x, 0), box(x - 0.17, x + 0.17, 3.42, 3.56, -0.13, 0.13), box(x + 0.1, x + 0.3, 3.45, 3.53, -0.07, 0.07));
  }
  return fuse(parts);
}
export function plugCeramicGeometry() {
  return fuse(CYL_X.flatMap((x) => [cylY(0.05, 2.55, 2.9, x, 0), cylY(0.022, 2.2, 2.3, x, 0, 12)]));
}
export function plugMetalGeometry() {
  return fuse(CYL_X.flatMap((x) => [
    cylY(0.045, 2.24, 2.44, x, 0, 18), cylY(0.092, 2.45, 2.56, x, 0, 6), cylY(0.075, 2.42, 2.455, x, 0, 20),
    box(x - 0.012, x + 0.012, 2.16, 2.25, 0.03, 0.044), box(x - 0.012, x + 0.012, 2.155, 2.168, -0.012, 0.044),
  ]), 0.3);
}

const tube = (points, r, segments = 40) =>
  strip(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), segments, r, 10, false));

export function loomGeometry() {
  const parts = [tube([[-1.12, 3.45, 0.2], [0, 3.44, 0.21], [1.7, 3.45, 0.2], [2.12, 3.42, 0.2], [2.26, 3.2, 0.2], [2.28, 2.8, 0.22]], 0.032, 60)];
  for (const x of CYL_X) parts.push(tube([[x + 0.28, 3.49, 0], [x + 0.36, 3.49, 0.05], [x + 0.4, 3.46, 0.15], [x + 0.5, 3.45, 0.2]], 0.02, 14));
  for (const x of [-0.75, 0.25, 1.25]) parts.push(cylX(0.044, x - 0.05, x + 0.05, 3.445, 0.206, 14));
  return fuse(parts, 0.8);
}
export const dipstickTubeGeometry = () =>
  fuse([tube([[1.8, 0.3, 0.8], [1.8, 0.7, 0.98], [1.8, 1.6, 1.12], [1.8, 2.4, 1.2], [1.8, 2.92, 1.22]], 0.03), cylY(0.045, 2.88, 2.96, 1.8, 1.221, 14)], 0.8);
export function dipstickHandleGeometry() {
  const ring = new THREE.TorusGeometry(0.09, 0.022, 12, 32);
  ring.translate(1.8, 3.13, 1.225);
  return fuse([ring, cylY(0.03, 2.94, 3.05, 1.8, 1.224, 12)], 0.8);
}

export function crankGeometry() {
  const parts = [cylX(0.15, -2.15, 2.3), cylX(0.1, -2.95, -2.1)];
  const web = (sign) => {
    const y = THROW * sign;
    const up = sign > 0 ? 0 : Math.PI;
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / 14;
      pts.push([Math.sin(a + up) * 0.2, y + Math.cos(a + up) * 0.2]);
    }
    for (let i = 0; i <= 18; i++) {
      const a = 105 * DEG + (150 * DEG * i) / 18;
      pts.push([Math.sin(a + up) * 0.57, Math.cos(a + up) * 0.57]);
    }
    return pts;
  };
  CYL_X.forEach((x, i) => {
    const sign = i === 0 || i === 3 ? 1 : -1;
    parts.push(alongX(web(sign), x - 0.3, x - 0.17, { bevel: 0.02 }), alongX(web(sign), x + 0.17, x + 0.3, { bevel: 0.02 }));
    parts.push(cylX(0.13, x - 0.19, x + 0.19, THROW * sign, 0));
  });
  return fuse(parts);
}

export function rodGeometry() {
  const beam = [[-0.1, 0.15], [0.1, 0.15], [0.06, ROD - 0.1], [-0.06, ROD - 0.1]];
  return fuse([
    alongX(circle(0, 0, 0.21, 36), -0.085, 0.085, { bevel: 0.015 }),
    alongX(circle(0, ROD, 0.125, 28), -0.085, 0.085, { bevel: 0.015 }),
    alongX(beam, -0.032, 0.032, { bevel: 0.008 }),
    alongX([[-0.1, 0.15], [-0.07, 0.15], [-0.036, ROD - 0.1], [-0.06, ROD - 0.1]], -0.07, 0.07, { bevel: 0.006 }),
    alongX([[0.07, 0.15], [0.1, 0.15], [0.06, ROD - 0.1], [0.036, ROD - 0.1]], -0.07, 0.07, { bevel: 0.006 }),
    box(-0.05, 0.05, -0.12, 0.12, 0.18, 0.27), box(-0.05, 0.05, -0.12, 0.12, -0.27, -0.18),
  ]);
}

export function pistonGeometry() {
  const R = BORE - 0.008;
  const g = R - 0.03;
  const p = [
    [0, 0.21], [0.26, 0.21], [0.29, 0.23], [R - 0.01, 0.23], [R, 0.22],
    [R, 0.19], [g, 0.19], [g, 0.165], [R, 0.165], [R, 0.135], [g, 0.135], [g, 0.11], [R, 0.11],
    [R, 0.075], [g, 0.075], [g, 0.035], [R, 0.035], [R, -0.2], [R - 0.05, -0.2], [R - 0.05, 0.1], [0, 0.13],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return toCreasedNormals(strip(new THREE.LatheGeometry(p.reverse(), 56)), 0.5);
}
export function ringsGeometry() {
  const R = BORE - 0.003;
  return fuse([[0.167, 0.188], [0.112, 0.133], [0.038, 0.072]].map(([a, b]) => cylY(R, a, b, 0, 0, 56)), 0.4);
}
export const wristPinGeometry = () => fuse([cylX(0.07, -0.33, 0.33, 0, 0, 24)]);

export function valveGeometry() {
  const p = [[0, -0.012], [0.135, -0.012], [0.15, 0.01], [0.15, 0.02], [0.09, 0.05], [0.045, 0.1], [0.026, 0.2], [0.026, 0.95], [0, 0.95]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  return toCreasedNormals(strip(new THREE.LatheGeometry(p, 28)), 0.6);
}
export const bucketGeometry = () => fuse([cylY(0.125, 0.9, 1.02, 0, 0, 28), cylY(0.1, 0.87, 0.9, 0, 0, 24)]);
export function springGeometry() {
  class Helix extends THREE.Curve {
    getPoint(t, v = new THREE.Vector3()) {
      const a = t * Math.PI * 2 * 5;
      return v.set(Math.cos(a) * 0.088, t, Math.sin(a) * 0.088);
    }
  }
  return new THREE.TubeGeometry(new Helix(), 110, 0.014, 7);
}

/** Camshaft with lobes rotated by the given angles. */
export function camGeometry(phases) {
  const lobe = convexHull([...circle(0, 0, CAM.base, 48), ...circle(0, CAM.reach, CAM.nose, 32)]);
  const parts = [cylX(0.065, -2.42, 2.06, 0, 0, 24)];
  for (const x of [-2, -1, 0, 1, 2]) parts.push(cylX(0.108, x - 0.07, x + 0.07, 0, 0, 28));
  CYL_X.forEach((x, i) => {
    const g = alongX(lobe, x - 0.09, x + 0.09, { bevel: 0.008 });
    g.rotateX(phases[i]);
    parts.push(g);
  });
  return fuse(parts);
}

export const camSprocketGeometry = () => {
  const holes = Array.from({ length: 5 }, (_, i) => circle(Math.cos((i * 72 + 18) * DEG) * 0.2, Math.sin((i * 72 + 18) * DEG) * 0.2, 0.068, 18));
  return fuse([alongX(gear(0.38, 40, 0.03), -2.44, -2.28, { holes }), cylX(0.09, -2.48, -2.24), cylX(0.05, -2.52, -2.46, 0, 0, 6)], 0.35);
};
export const crankSprocketGeometry = () => fuse([alongX(gear(0.19, 20, 0.03), -2.44, -2.28)], 0.35);
export function crankPulleyGeometry() {
  const p = [[0.1, -0.09], [0.36, -0.09]];
  for (let i = 0; i < 5; i++) p.push([0.36, -0.07 + i * 0.028], [0.33, -0.056 + i * 0.028]);
  p.push([0.36, 0.07], [0.36, 0.09], [0.26, 0.09], [0.24, 0.05], [0.14, 0.05], [0.12, 0.09], [0.1, 0.09], [0.1, -0.09]);
  const g = new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), 48);
  g.rotateZ(Math.PI / 2);
  g.translate(-2.68, 0, 0);
  const bolt = cylX(0.075, -2.98, -2.7, 0, 0, 6);
  return fuse([g, bolt], 0.4);
}

const TENSIONER = [0.52, 1.35, 0.15];
export function beltPath(offset = 0, n = 220) {
  const c = [[0, 0, 0.19], [CAM_Z, CAM_Y, 0.38], [-CAM_Z, CAM_Y, 0.38], [...TENSIONER]];
  const hull = convexHull(c.flatMap(([z, y, r]) => circle(z, y, r + offset, 90)));
  // even spacing, direction matching crank rotation (top towards +Z)
  hull.reverse();
  const len = [0];
  for (let i = 0; i < hull.length; i++) {
    const [a, b] = [hull[i], hull[(i + 1) % hull.length]];
    len.push(len[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = len[len.length - 1];
  const pts = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const s = (i / n) * total;
    while (len[k + 1] < s) k++;
    const [a, b] = [hull[k], hull[(k + 1) % hull.length]];
    const t = (s - len[k]) / (len[k + 1] - len[k]);
    pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { pts, total };
}
export function beltGeometry() {
  return fuse([alongX(beltPath(0.03).pts, -2.43, -2.29, { bevel: 0, holes: [beltPath(0.0).pts] })], 0.7);
}
export function tensionerGeometry() {
  const [z, y, r] = TENSIONER;
  return fuse([cylX(r, -2.45, -2.27, y, z, 36), cylX(0.05, -2.52, -2.1, y, z, 6)], 0.4);
}

export function flywheelGeometry() {
  const holes = Array.from({ length: 6 }, (_, i) => circle(Math.cos(i * 60 * DEG) * 0.33, Math.sin(i * 60 * DEG) * 0.33, 0.06, 16));
  return fuse([alongX(gear(0.98, 110, 0.035), 2.3, 2.38, { bevel: 0.006 }), alongX(circle(0, 0, 0.9, 72), 2.28, 2.46, { holes, bevel: 0.02 })], 0.4);
}
export function clutchDiscGeometry() {
  const parts = [];
  for (let i = 0; i < 12; i++) {
    const a = i * 30 * DEG + 0.03;
    const b = a + 30 * DEG - 0.06;
    parts.push(alongX([...arc(0, 0, 0.78, a, b, 8), ...arc(0, 0, 0.46, b, a, 8)], 2.49, 2.56, { bevel: 0.006 }));
  }
  return fuse(parts, 0.4);
}
export function clutchHubGeometry() {
  const parts = [alongX(circle(0, 0, 0.47, 48), 2.5, 2.54, { bevel: 0.004, holes: [circle(0, 0, 0.08, 20)] }), alongX(gear(0.16, 16, 0.03), 2.46, 2.66)];
  for (let i = 0; i < 4; i++) {
    const g = cylZ(0.055, -0.11, 0.11, 0, 0, 16);
    g.translate(2.54, 0.3, 0);
    g.rotateX(i * 90 * DEG + 0.4);
    parts.push(g);
  }
  return fuse(parts, 0.4);
}

export function panGeometry() {
  const outer = [[-0.9, -0.35], [-0.9, -0.42], [-0.8, -0.44], [-0.66, -1.0], [-0.6, -1.05], [0.6, -1.05], [0.66, -1.0], [0.8, -0.44], [0.9, -0.42], [0.9, -0.35]];
  const inner = [[0.75, -0.35], [0.74, -0.44], [0.6, -0.98], [-0.6, -0.98], [-0.74, -0.44], [-0.75, -0.35]];
  const parts = [alongX([...outer, ...inner], -2.1, 2.1), alongX(outer, -2.1, -2.04), alongX(outer, 2.04, 2.1)];
  for (let i = 0; i < 9; i++) parts.push(box(-1.8 + i * 0.45 - 0.02, -1.8 + i * 0.45 + 0.02, -1.085, -1.04, -0.56, 0.56));
  return fuse(parts);
}
export function panBoltsGeometry() {
  const parts = [];
  for (const x of [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.8]) {
    for (const s of [-1, 1]) {
      const g = hexBolt(0, 0, 0, 0.042, 0.045);
      g.rotateX(Math.PI);
      g.translate(x, -0.42, 0.855 * s);
      parts.push(g);
    }
  }
  const drain = cylZ(0.07, 0, 0.09, 0, 0, 6);
  drain.rotateX(0.24);
  drain.translate(0.9, -0.88, 0.66);
  parts.push(drain);
  return fuse(parts, 0.4);
}
export const oilGeometry = () => fuse([alongX([[-0.585, -0.97], [0.585, -0.97], [0.655, -0.72], [-0.655, -0.72]], -1.49, 2.03, { bevel: 0 })]);

export function filterGeometry() {
  const p = [[0, 0], [0.19, 0], [0.215, 0.03], [0.215, 0.5], [0.19, 0.55], [0.12, 0.56], [0, 0.56]].map((q) => new THREE.Vector2(...q));
  const body = new THREE.LatheGeometry(p, 40);
  body.rotateX(Math.PI / 2);
  body.translate(0.95, 0.42, 0.78);
  return fuse([body], 0.6);
}
export function filterCapGeometry() {
  const g = alongX(gear(0.15, 12, 0.02), 0, 0.05);
  g.rotateY(-Math.PI / 2);
  g.translate(0.95, 0.42, 1.32);
  return fuse([g, cylZ(0.17, 0.66, 0.8, 0.95, 0.42)]);
}

const PLENUM = [1.72, 1.8];
export const RUNNER = [[2.51, 0.86], [2.56, 1.12], [2.5, 1.5], [2.26, 1.74], [1.9, 1.8]];
export function intakeGeometry() {
  const parts = [];
  for (const x of CYL_X) {
    parts.push(pipe(RUNNER.map(([y, z]) => [x, y, z]), 0.17, 0.125).geometry);
    parts.push(alongX([[0.83, 2.36], [0.93, 2.36], [1.02, 2.66], [0.96, 2.72]], x - 0.24, x + 0.24, { bevel: 0 }));
  }
  const [y, z] = PLENUM;
  parts.push(alongX(circle(z, y, 0.33, 48), -2.0, 2.0, { holes: [circle(z, y, 0.275, 48)], bevel: 0.02 }));
  parts.push(alongX(circle(z, y, 0.33, 48), -2.05, -1.98), alongX(circle(z, y, 0.33, 48), 1.98, 2.05));
  for (const x of [-1, 0, 1]) parts.push(alongX(circle(z, y, 0.355, 48), x - 0.03, x + 0.03));
  return fuse(parts, 0.7);
}
export function throttleGeometry() {
  const [y, z] = PLENUM;
  return fuse([
    alongX(circle(z, y, 0.24, 36), 2.05, 2.45, { holes: [circle(z, y, 0.19, 36)] }),
    alongX(circle(z, y, 0.29, 36), 2.05, 2.11), cylX(0.02, 2.2, 2.3, y, z), box(2.16, 2.36, y + 0.2, y + 0.4, z - 0.12, z + 0.12),
  ]);
}

export function exhaustGeometry() {
  const parts = [];
  const colors = [];
  const straw = new THREE.Color('#b98a4e');
  const violet = new THREE.Color('#6d5a86');
  const blue = new THREE.Color('#5f7f9c');
  const steel = new THREE.Color('#a9a7a2');
  const tint = (u) => {
    const c = new THREE.Color();
    if (u < 0.2) return c.lerpColors(straw, violet, u / 0.2);
    if (u < 0.45) return c.lerpColors(violet, blue, (u - 0.2) / 0.25);
    return c.lerpColors(blue, steel, Math.min(1, (u - 0.45) / 0.3));
  };
  const paint = (g, fn) => {
    const p = g.attributes.position;
    const arr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) fn(p.getX(i), p.getY(i), p.getZ(i)).toArray(arr, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  };
  CYL_X.forEach((x, i) => {
    const ex = 0.7 + (i % 2 ? 0.09 : -0.09);
    const ez = -1.42 + (i > 1 ? 0.09 : -0.09);
    const { geometry } = pipe([
      [x, 2.51, -0.86], [x, 2.49, -1.12], [x + (ex - x) * 0.12, 2.28, -1.42], [x + (ex - x) * 0.55, 1.72, -1.52], [ex, 1.15, ez], [ex, 0.8, ez],
    ], 0.14, 0.11);
    parts.push(paint(geometry, (_, y) => tint(1 - Math.min(1, Math.max(0, (y - 0.8) / 1.72)))));
    parts.push(paint(strip(alongX([[-0.83, 2.36], [-0.9, 2.36], [-0.99, 2.66], [-0.95, 2.7]], x - 0.22, x + 0.22, { bevel: 0 })), () => steel));
  });
  const col = new THREE.LatheGeometry([[0.26, 0.86], [0.26, 0.7], [0.17, 0.35], [0.17, -0.3], [0.14, -0.3], [0.14, 0.35], [0.23, 0.7], [0.23, 0.86], [0.26, 0.86]].reverse().map((q) => new THREE.Vector2(...q)), 36);
  col.translate(0.7, 0, -1.42);
  parts.push(paint(strip(col), () => steel));
  const tail = pipe([[0.7, -0.28, -1.42], [0.75, -0.62, -1.4], [1.15, -0.85, -1.35], [2.0, -0.88, -1.3], [2.75, -0.88, -1.3]], 0.17, 0.14).geometry;
  parts.push(paint(tail, () => steel));
  const g = mergeGeometries(parts.map((q) => strip(q, ['color'])));
  return toCreasedNormals(g, 0.6);
}
