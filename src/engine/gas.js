import * as THREE from 'three';
import { BORE, CROWN, CYL_X, HEAD, SEAT_Y, SEAT_Z, TILT, mod, pinHeight } from './kinematics.js';
import { RUNNER } from './geometry.js';

const X = CYL_X[0];
const N = 340;
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Mixture and exhaust gas in the first cylinder.
 * Every particle is a pure function of the crank angle, so scrolling up rewinds the process.
 */
export class Gas {
  constructor() {
    this.group = new THREE.Group();

    this.uniforms = {
      uTime: { value: 0 }, uFlame: { value: 0 }, uHeat: { value: 0 }, uSmoke: { value: 0 },
      uCold: { value: 0 }, uTop: { value: 2 }, uAlpha: { value: 1 },
    };
    this.volume = new THREE.Mesh(
      new THREE.CylinderGeometry(BORE - 0.012, BORE - 0.012, 1, 48, 1),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec3 vP; varying vec3 vN; varying vec3 vV;
          void main(){ vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; vN = normalize(mat3(modelMatrix)*normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vP; varying vec3 vN; varying vec3 vV;
          uniform float uTime, uFlame, uHeat, uSmoke, uCold, uAlpha;
          float h(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
          float n(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
            return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                       mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
          void main(){
            float t = n(vP*7. + vec3(0., uTime*1.3, uTime*.4))*.65 + n(vP*15. - vec3(uTime*.7))*.35;
            float d = distance(vP, vec3(${X.toFixed(2)}, 2.2, 0.));
            float front = 1. - smoothstep(uFlame-.16, uFlame+.02, d + (t-.5)*.34);
            float heat = clamp(uHeat*1.15 - d*.32 + (t-.5)*.7, 0., 1.);
            vec3 fire = mix(vec3(.62,.08,.02), vec3(1.,.36,.03), smoothstep(.0,.35,heat));
            fire = mix(fire, vec3(1.,.78,.2), smoothstep(.3,.65,heat));
            fire = mix(fire, vec3(1.,.98,.86), smoothstep(.65,1.,heat));
            vec3 cold = mix(vec3(.55,.83,.95), vec3(.12,.55,.72), uCold);
            vec3 smoke = mix(vec3(.36,.33,.38), vec3(.56,.53,.58), t);
            float facing = abs(dot(vN, vV));
            vec3 col = mix(cold, fire, front);
            col = mix(col, smoke, uSmoke);
            float a = mix(mix(.16,.5,uCold)*(.6+t*.7), .95, front);
            a = mix(a, .3 + t*.35, uSmoke);
            gl_FragColor = vec4(col, a * mix(.75, 1., facing) * uAlpha);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.volume.position.x = X;
    this.volume.renderOrder = 5;
    this.group.add(this.volume);

    const s = Math.sin(TILT);
    const c = Math.cos(TILT);
    const path = (dir) => {
      const pts = [...RUNNER].reverse().map(([y, z]) => new THREE.Vector3(X, y, z * dir));
      pts.push(new THREE.Vector3(X, 2.45, 0.5 * dir), new THREE.Vector3(X, SEAT_Y + c * 0.16, (SEAT_Z + s * 0.16) * dir), new THREE.Vector3(X, SEAT_Y - 0.1, SEAT_Z * dir));
      if (dir < 0) {
        pts.splice(0, 5, new THREE.Vector3(X + 1.16, 1.72, -1.52), new THREE.Vector3(X + 0.25, 2.28, -1.42), new THREE.Vector3(X, 2.49, -1.12), new THREE.Vector3(X, 2.51, -0.86));
      }
      return new THREE.CatmullRomCurve3(pts, false, 'centripetal').getSpacedPoints(80);
    };
    this.inPath = path(1);
    this.outPath = path(-1);

    this.seeds = Array.from({ length: N }, () => ({
      enter: 8 + Math.random() * 178,
      leave: 548 + Math.random() * 165,
      a: Math.random() * Math.PI * 2,
      r: Math.sqrt(Math.random()) * 0.35,
      h: 0.04 + Math.random() * 0.92,
      jx: (Math.random() - 0.5) * 0.17,
      jy: (Math.random() - 0.5) * 0.17,
      fuel: Math.random() < 0.28,
      size: 0.6 + Math.random() * 0.8,
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(N), 1));
    this.pointUniforms = { uScale: { value: 400 }, uAlpha: { value: 1 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.pointUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float size; attribute vec3 color; varying vec3 vC; uniform float uScale;
        void main(){ vC = color; vec4 m = modelViewMatrix * vec4(position,1.); gl_PointSize = size * uScale / -m.z; gl_Position = projectionMatrix * m; }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; uniform float uAlpha;
        void main(){ float d = length(gl_PointCoord-.5); if (d > .5) discard; gl_FragColor = vec4(vC, smoothstep(.5,.32,d) * .92 * uAlpha);
          #include <colorspace_fragment>
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.group.add(this.points);

    this.light = new THREE.PointLight('#ff7a14', 0, 5, 1.6);
    this.light.position.set(X - 0.55, 2.0, 0);
    this.group.add(this.light);
    this.spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTexture(), depthTest: false, transparent: true, toneMapped: false }));
    this.spark.position.set(X - 0.05, 2.17, 0.0);
    this.spark.renderOrder = 8;
    this.group.add(this.spark);
  }

  update(cycle, time, alpha) {
    const c = mod(cycle, 720);
    this.group.visible = alpha > 0.01;
    if (!this.group.visible) return;
    const pistonTop = pinHeight(c) + CROWN;
    const top = HEAD + 0.03;
    const h = Math.max(0.02, top - pistonTop);
    this.volume.scale.y = h;
    this.volume.position.y = pistonTop + h / 2;

    const u = this.uniforms;
    u.uTime.value = time;
    u.uAlpha.value = alpha;
    u.uCold.value = smooth(170, 345, c);
    u.uFlame.value = c < 352 || c > 700 ? 0 : 0.05 + (c - 352) * 0.024;
    u.uHeat.value = 1 - smooth(372, 545, c) * 0.72;
    u.uSmoke.value = smooth(505, 575, c);
    this.volume.visible = c > 12 && c < 712;

    const pop = Math.max(0, 1 - Math.abs(c - 356) / 13);
    this.spark.scale.setScalar(0.001 + pop * 1.5);
    this.spark.material.rotation = time * 3;
    this.spark.material.opacity = alpha;
    this.light.intensity = alpha * (c < 350 ? 0 : (1 - smooth(365, 560, c)) * 8 * smooth(350, 360, c));

    const p = this.points.geometry.attributes.position.array;
    const col = this.points.geometry.attributes.color.array;
    const sz = this.points.geometry.attributes.size.array;
    const travel = 62;
    const burn = smooth(356, 392, c);
    const cool = smooth(500, 580, c);
    this.seeds.forEach((s, i) => {
      let x, y, z;
      let size = s.size;
      const swirl = s.a + c * 0.012 + time * 0.25;
      const ix = X + Math.cos(swirl) * s.r;
      const iz = Math.sin(swirl) * s.r;
      const iy = pistonTop + 0.015 + s.h * (h - 0.03);
      if (c < s.enter) {
        const k = 1 - (s.enter - c) / travel;
        size *= smooth(0, 0.12, k);
        const q = this.inPath[Math.max(0, Math.min(80, Math.round(k * 80)))];
        const f = this.inPath[Math.max(0, Math.min(80, Math.floor(k * 80) + 1))];
        const t = k * 80 - Math.floor(k * 80);
        const spread = 1 - smooth(0.72, 0.95, k) * 0.4;
        x = q.x + s.jx * spread;
        y = q.y + (f.y - q.y) * t * 0.5 + s.jy * spread;
        z = q.z + (f.z - q.z) * t * 0.5;
      } else if (c < s.leave) {
        const b = smooth(0, 26, c - s.enter);
        const q = this.inPath[80];
        x = (q.x + s.jx) * (1 - b) + ix * b;
        y = q.y * (1 - b) + iy * b;
        z = q.z * (1 - b) + iz * b;
        const o = smooth(-22, 0, c - s.leave);
        if (o > 0) {
          const e = this.outPath[80];
          x += (e.x + s.jx - x) * o;
          y += (e.y - y) * o;
          z += (e.z - z) * o;
        }
      } else {
        const k = (c - s.leave) / travel;
        const q = this.outPath[Math.max(0, Math.min(80, Math.round((1 - k) * 80)))];
        size *= 1 - smooth(0.85, 1, k);
        x = q.x + s.jx * 0.8;
        y = q.y + s.jy * 0.8;
        z = q.z;
      }
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
      sz[i] = size * 0.042 * (1 + burn * (1 - cool) * 0.5);
      const cold = s.fuel ? [1, 0.7, 0.05] : [0.9, 0.97, 1];
      const hot = s.h > 0.5 ? [1, 0.95, 0.7] : [1, 0.6, 0.1];
      const ash = s.fuel ? [0.2, 0.18, 0.22] : [0.38, 0.35, 0.4];
      for (let k = 0; k < 3; k++) {
        const w = cold[k] + (hot[k] - cold[k]) * burn;
        col[i * 3 + k] = w + (ash[k] - w) * cool;
      }
    });
    for (const k of ['position', 'color', 'size']) this.points.geometry.attributes[k].needsUpdate = true;
  }
}

function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  const glow = g.createRadialGradient(0, 0, 0, 0, 0, 62);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.2, 'rgba(255,240,180,.85)');
  glow.addColorStop(1, 'rgba(255,190,40,0)');
  g.fillStyle = glow;
  g.fillRect(-64, -64, 128, 128);
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 9 : i % 4 ? 38 : 60;
    g.lineTo(Math.cos((i * Math.PI) / 8) * r, Math.sin((i * Math.PI) / 8) * r);
  }
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
