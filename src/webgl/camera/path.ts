import { MathUtils, PerspectiveCamera, Vector3, type Camera } from 'three';
import { pointer } from '../../core/fx';

/**
 * Camera keyframe: hand-authored (Theatre.js-style) state per chapter.
 * `t` is chapter-local progress. Positions/targets are interpolated with
 * centripetal Catmull-Rom; fov/roll with smoothstep between neighbours.
 */
export type CamKey = { t: number; pos: [number, number, number]; tgt: [number, number, number]; fov?: number; roll?: number };

const _a = new Vector3();
const _b = new Vector3();
const _c = new Vector3();
const _d = new Vector3();

function catmull(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number, out: Vector3) {
  const t2 = t * t;
  const t3 = t2 * t;
  out.set(
    0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
    0.5 * (2 * p1.z + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3),
  );
  return out;
}

export type CamSample = { pos: Vector3; tgt: Vector3; fov: number; roll: number };

export function createSample(): CamSample {
  return { pos: new Vector3(), tgt: new Vector3(), fov: 45, roll: 0 };
}

export function samplePath(keys: CamKey[], p: number, out: CamSample, ease: (x: number) => number = linear) {
  const n = keys.length;
  if (p <= keys[0].t) return assign(keys[0], out);
  if (p >= keys[n - 1].t) return assign(keys[n - 1], out);
  let i = 0;
  while (i < n - 2 && p > keys[i + 1].t) i++;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k0 = keys[Math.max(0, i - 1)];
  const k3 = keys[Math.min(n - 1, i + 2)];
  const u = ease((p - k1.t) / (k2.t - k1.t));
  catmull(_a.fromArray(k0.pos), _b.fromArray(k1.pos), _c.fromArray(k2.pos), _d.fromArray(k3.pos), u, out.pos);
  catmull(_a.fromArray(k0.tgt), _b.fromArray(k1.tgt), _c.fromArray(k2.tgt), _d.fromArray(k3.tgt), u, out.tgt);
  out.fov = MathUtils.lerp(k1.fov ?? 45, k2.fov ?? 45, u);
  out.roll = MathUtils.lerp(k1.roll ?? 0, k2.roll ?? 0, u);
  return out;
}

function assign(k: CamKey, out: CamSample) {
  out.pos.fromArray(k.pos);
  out.tgt.fromArray(k.tgt);
  out.fov = k.fov ?? 45;
  out.roll = k.roll ?? 0;
  return out;
}

export const smooth = (x: number) => x * x * (3 - 2 * x);
export const linear = (x: number) => x;
export const easeInOutExpo = (x: number) =>
  x === 0 ? 0 : x === 1 ? 1 : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
export const smoothstep = (a: number, b: number, x: number) => {
  const t = MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const _off = new Vector3();
const _right = new Vector3();
const _up = new Vector3();
const _fwd = new Vector3();
let lastFov = -1;

/** Portrait framing: keep horizontal FOV close to a 1.45 aspect reference. */
export function effectiveFov(fov: number, aspect: number) {
  if (aspect >= 1.2) return fov;
  const h = 2 * Math.atan(Math.tan(MathUtils.degToRad(fov) / 2) * (1.45 / aspect));
  return Math.min(80, MathUtils.radToDeg(h) * 0.82 + fov * 0.18);
}
let lastSx = 0;
let lastSy = 0;

/**
 * Applies a sampled pose with subtle procedural handheld noise and desktop
 * mouse parallax, plus portrait-aware FOV so mobile gets a composed frame
 * (horizontal extent preserved instead of a cropped desktop view).
 */
export function applyCamera(
  camera: Camera,
  s: CamSample,
  time: number,
  opts: { life?: number; parallax?: number; near?: number; far?: number; aspect?: number; shiftX?: number; shiftY?: number } = {},
) {
  const cam = camera as PerspectiveCamera;
  const life = opts.life ?? 1;
  const dist = s.pos.distanceTo(s.tgt);
  _fwd.subVectors(s.tgt, s.pos).normalize();
  _right.crossVectors(_fwd, cam.up).normalize();
  _up.crossVectors(_right, _fwd).normalize();

  // Handheld noise: tiny, layered sines (no fast roll).
  const n = 0.0035 * life * dist;
  _off.set(0, 0, 0);
  _off.addScaledVector(_right, (Math.sin(time * 0.71) + Math.sin(time * 1.37) * 0.5) * n);
  _off.addScaledVector(_up, (Math.sin(time * 0.53 + 1.2) + Math.sin(time * 1.13) * 0.5) * n);
  // Mouse parallax (desktop only): ±~2°.
  if (pointer.fine) {
    const k = (opts.parallax ?? 1) * 0.035 * dist;
    _off.addScaledVector(_right, pointer.x * k);
    _off.addScaledVector(_up, pointer.y * k * 0.6);
  }
  cam.position.copy(s.pos).add(_off);
  cam.up.set(0, 1, 0);
  cam.lookAt(s.tgt);
  if (s.roll) cam.rotateZ(s.roll);

  // Portrait framing: keep horizontal FOV close to a 1.45 aspect reference.
  const aspect = opts.aspect ?? cam.aspect;
  const fov = effectiveFov(s.fov, aspect);
  const near = opts.near ?? 0.05;
  const far = opts.far ?? 1000;
  // Lens shift (off-axis projection): moves the look-at point to NDC (shiftX, shiftY) without
  // changing perspective, so a subject can sit beside a DOM card instead of under it.
  const sx = opts.shiftX ?? 0;
  const sy = opts.shiftY ?? 0;
  // Compare against the live matrix too: anything else calling updateProjectionMatrix() resets the shift.
  const e = cam.projectionMatrix.elements;
  const shiftChanged = Math.abs(sx - lastSx) > 1e-4 || Math.abs(sy - lastSy) > 1e-4 || Math.abs(e[8] + sx) > 1e-4 || Math.abs(e[9] + sy) > 1e-4;
  if (Math.abs(fov - lastFov) > 0.01 || cam.near !== near || cam.far !== far || shiftChanged) {
    cam.fov = fov;
    cam.near = near;
    cam.far = far;
    cam.updateProjectionMatrix();
    if (sx !== 0 || sy !== 0) {
      cam.projectionMatrix.elements[8] = -sx;
      cam.projectionMatrix.elements[9] = -sy;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    }
    lastFov = fov;
    lastSx = sx;
    lastSy = sy;
  }
}

/** NDC rectangle of the screen area left free by DOM cards. */
export type FreeRect = { x0: number; x1: number; y0: number; y1: number };

/**
 * Distance at which a sphere of `radius` fits inside `free` (NDC rect) for the
 * camera's current vertical FOV/aspect, plus the lens shift that centres it there.
 */
export function fitToFree(free: FreeRect, radius: number, fovDeg: number, aspect: number, margin = 1.12) {
  const tanV = Math.tan(MathUtils.degToRad(fovDeg) / 2);
  const tanH = tanV * aspect;
  const halfW = Math.max(0.05, (free.x1 - free.x0) / 2);
  const halfH = Math.max(0.05, (free.y1 - free.y0) / 2);
  const d = Math.max((radius * margin) / (tanH * halfW), (radius * margin) / (tanV * halfH));
  return { d, sx: (free.x0 + free.x1) / 2, sy: (free.y0 + free.y1) / 2 };
}
