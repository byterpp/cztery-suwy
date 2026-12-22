import * as THREE from 'three';

// One clipping plane for the whole engine: everything with x above the cut is visible.
export const cutPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 10);

const NOISE = /* glsl */ `
varying vec3 vObj;
float h31(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
}`;

/** Casting grain or wrinkle paint: 3D noise perturbs the normals, no textures or UVs. */
function grain(material, scale, strength) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 gp = vObj * ${scale.toFixed(1)};
        float g0 = vnoise(gp);
        float fade = ${strength.toFixed(3)} / (1. + length(fwidth(gp)) * 1.6);
        normal = normalize(normal + (vec3(vnoise(gp+vec3(.35,0,0)),vnoise(gp+vec3(0,.35,0)),vnoise(gp+vec3(0,0,.35))) - g0) * fade);`);
  };
  material.customProgramCacheKey = () => `grain-${scale}-${strength}`;
  return material;
}

const RECIPES = {
  cast: () => grain(new THREE.MeshStandardMaterial({ color: '#c9cfd1', metalness: 0.7, roughness: 0.46 }), 84, 0.42),
  castDark: () => grain(new THREE.MeshStandardMaterial({ color: '#97a4aa', metalness: 0.72, roughness: 0.48 }), 84, 0.42),
  machined: () => new THREE.MeshStandardMaterial({ color: '#d9dee0', metalness: 0.95, roughness: 0.24 }),
  steel: () => new THREE.MeshStandardMaterial({ color: '#b3bbc0', metalness: 0.95, roughness: 0.32 }),
  darkSteel: () => new THREE.MeshStandardMaterial({ color: '#5f6a70', metalness: 0.85, roughness: 0.42 }),
  wrinkleRed: () => grain(new THREE.MeshStandardMaterial({ color: '#cf141c', metalness: 0.05, roughness: 0.46 }), 92, 1.3),
  pan: () => new THREE.MeshStandardMaterial({ color: '#17475a', metalness: 0.35, roughness: 0.42 }),
  rubber: () => new THREE.MeshStandardMaterial({ color: '#1b2225', metalness: 0, roughness: 0.82 }),
  plastic: () => new THREE.MeshStandardMaterial({ color: '#20292d', metalness: 0.05, roughness: 0.5 }),
  ceramic: () => new THREE.MeshStandardMaterial({ color: '#f4f2ea', metalness: 0, roughness: 0.2 }),
  copper: () => new THREE.MeshStandardMaterial({ color: '#c8703a', metalness: 0.9, roughness: 0.36 }),
  zinc: () => new THREE.MeshStandardMaterial({ color: '#d8b45e', metalness: 0.9, roughness: 0.34 }),
  filter: () => new THREE.MeshStandardMaterial({ color: '#ffb400', metalness: 0.1, roughness: 0.36 }),
  heat: () => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.92, roughness: 0.3, emissive: '#ff3a08', emissiveIntensity: 0 }),
  oil: () => new THREE.MeshPhysicalMaterial({ color: '#c97a06', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.86, emissive: '#7a3c00', emissiveIntensity: 0.35 }),
};

export function makeMaterial(name, { cut = true } = {}) {
  const m = RECIPES[name]();
  m.side = THREE.DoubleSide;
  if (cut) {
    m.clippingPlanes = [cutPlane];
    m.clipShadows = true;
  } else {
    m.side = THREE.FrontSide;
  }
  return m;
}

/** Painted cut face, like on cutaway engines in technical schools. */
export const capMaterial = (color) =>
  new THREE.MeshStandardMaterial({
    color, metalness: 0, roughness: 0.62, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
  });

export function stencilPair(geometry, order) {
  return [
    [THREE.BackSide, THREE.IncrementWrapStencilOp],
    [THREE.FrontSide, THREE.DecrementWrapStencilOp],
  ].map(([side, op]) => {
    const m = new THREE.MeshBasicMaterial({
      side, depthWrite: false, depthTest: false, colorWrite: false,
      stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: op, stencilZFail: op, stencilZPass: op, clippingPlanes: [cutPlane],
    });
    const mesh = new THREE.Mesh(geometry, m);
    mesh.renderOrder = order;
    mesh.userData.stencil = true;
    mesh.raycast = () => {};
    return mesh;
  });
}
