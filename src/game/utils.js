import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Small deterministic RNG so that the village looks the same on every visit.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const range = (rng, a, b) => a + (b - a) * rng();
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => THREE.MathUtils.damp(a, b, lambda, dt);
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

export function dampAngle(current, target, lambda, dt) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * (1 - Math.exp(-lambda * dt));
}

// ---------------------------------------------------------------------------
// Geometry cache & merge helpers
// ---------------------------------------------------------------------------
const geoCache = new Map();
function cached(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}

export const G = {
  box: (w, h, d) => cached(`b${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`, () => new THREE.BoxGeometry(w, h, d)),
  cyl: (rt, rb, h, seg = 12) =>
    cached(`c${rt.toFixed(3)}_${rb.toFixed(3)}_${h.toFixed(3)}_${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)),
  cone: (r, h, seg = 8) => cached(`k${r.toFixed(3)}_${h.toFixed(3)}_${seg}`, () => new THREE.ConeGeometry(r, h, seg)),
  sphere: (r, seg = 12, rings = 8) =>
    cached(`s${r.toFixed(3)}_${seg}_${rings}`, () => new THREE.SphereGeometry(r, seg, rings)),
  ico: (r, detail = 1) => cached(`i${r.toFixed(3)}_${detail}`, () => new THREE.IcosahedronGeometry(r, detail)),
  torus: (r, tube, radial = 8, tubular = 20, arc = Math.PI * 2) =>
    cached(`t${r.toFixed(3)}_${tube.toFixed(3)}_${radial}_${tubular}_${arc.toFixed(3)}`, () =>
      new THREE.TorusGeometry(r, tube, radial, tubular, arc),
    ),
  plane: (w, h) => cached(`p${w.toFixed(3)}_${h.toFixed(3)}`, () => new THREE.PlaneGeometry(w, h)),
  circle: (r, seg = 24) => cached(`o${r.toFixed(3)}_${seg}`, () => new THREE.CircleGeometry(r, seg)),
};

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();

/**
 * Piece descriptor for merged static geometry.
 * All fields except geo are optional.
 */
export function piece(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return { geo, x, y, z, rx, ry, rz, sx, sy, sz };
}

export function matrixFor(p) {
  _pos.set(p.x || 0, p.y || 0, p.z || 0);
  _euler.set(p.rx || 0, p.ry || 0, p.rz || 0, 'XYZ');
  _quat.setFromEuler(_euler);
  _scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
  return new THREE.Matrix4().compose(_pos, _quat, _scale);
}

export function mergeParts(parts) {
  const geos = [];
  for (const p of parts) {
    const geo = p.geo.clone();
    geo.applyMatrix4(p.matrix || matrixFor(p));
    geos.push(geo);
  }
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

export function mergedMesh(parts, material, { cast = true, receive = true } = {}) {
  const mesh = new THREE.Mesh(mergeParts(parts), material);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/**
 * Collapse all static meshes under `root` into one mesh per material.
 * Groups / meshes marked with userData.noBake (and their descendants) are kept
 * untouched so that animated bits (speaker cones, player limbs, etc.) survive.
 * Geometry is baked into root-local space, so the root keeps its transform.
 */
export function bakeStatic(root, { skip = null, minBucket = 2 } = {}) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const remove = [];
  const buckets = new Map();
  const visit = (o) => {
    if (o !== root && o.userData && o.userData.noBake) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.isBatchedMesh) {
      if (o.geometry && o.material && !Array.isArray(o.material) && !(skip && skip(o))) {
        const key = o.material.uuid;
        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = { material: o.material, meshes: [], geos: [] };
          buckets.set(key, bucket);
        }
        let g = o.geometry.clone();
        if (g.index) g = g.toNonIndexed();
        for (const name of Object.keys(g.attributes)) {
          if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv && g.attributes.position) {
          g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        g.morphAttributes = {};
        const rel = new THREE.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
        g.applyMatrix4(rel);
        bucket.meshes.push(o);
        bucket.geos.push(g);
        remove.push(o);
      }
    }
    for (const child of o.children.slice()) visit(child);
  };
  visit(root);

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length < minBucket) {
      // single mesh — leave it in place
      for (const g of bucket.geos) g.dispose();
      continue;
    }
    const merged = mergeGeometries(bucket.geos, false);
    bucket.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const m = new THREE.Mesh(merged, bucket.material);
    const anyCast = bucket.meshes.some((x) => x.castShadow);
    m.castShadow = anyCast && !bucket.material.transparent;
    m.receiveShadow = bucket.meshes.some((x) => x.receiveShadow);
    m.userData.baked = true;
    root.add(m);
    for (const o of bucket.meshes) {
      if (o.parent) o.parent.remove(o);
      o.geometry?.dispose?.();
    }
  }
  // remove meshes that were merged (already removed from parents); clean empty groups left untouched
  return root;
}

export function mesh(geo, material, x = 0, y = 0, z = 0, opts = {}) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (opts.rx) m.rotation.x = opts.rx;
  if (opts.ry) m.rotation.y = opts.ry;
  if (opts.rz) m.rotation.z = opts.rz;
  if (opts.scale) {
    if (Array.isArray(opts.scale)) m.scale.set(...opts.scale);
    else m.scale.setScalar(opts.scale);
  }
  if (opts.sx !== undefined) m.scale.x = opts.sx;
  if (opts.sy !== undefined) m.scale.y = opts.sy;
  if (opts.sz !== undefined) m.scale.z = opts.sz;
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.receive ?? true;
  if (opts.name) m.name = opts.name;
  return m;
}

export function roundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function formatTime(seconds) {
  if (seconds == null) return '—';
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry && !o.userData.keepGeometry) o.geometry.dispose?.();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => m.dispose?.());
    }
  });
}
