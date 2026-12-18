import { useActiveFrame } from '../chapterContext';
import { forwardRef, useEffect, useMemo, useRef } from 'react';

import { useTexture } from '@react-three/drei';
import {
  AdditiveBlending,
  BackSide,
  Color,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoColorSpace,
  Quaternion,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from 'three';
import { profile } from '../../content/profile';
import { NOISE } from '../shaders/noise';
import { useTier } from '../useTier';

/** lat/lon → unit vector, matching three.js SphereGeometry UV layout. */
export function latLonToVec3(lat: number, lon: number, r = 1, out = new Vector3()) {
  const theta = ((90 - lat) * Math.PI) / 180;
  const phi = ((lon + 180) * Math.PI) / 180;
  return out.set(-Math.cos(phi) * Math.sin(theta) * r, Math.cos(theta) * r, Math.sin(phi) * Math.sin(theta) * r);
}

export const KOLKATA_LOCAL = latLonToVec3(profile.location.lat, profile.location.lon);
/** World direction Kolkata faces after the Earth is aligned. */
export const KOLKATA_DIR = new Vector3(0.12, 0.6, 1).normalize();
export const EARTH_ALIGN = new Quaternion().setFromUnitVectors(KOLKATA_LOCAL, KOLKATA_DIR);
/**
 * Sun sits just behind the Earth's upper-right limb from the hero camera:
 * the facing hemisphere is night (city lights), a thin sunrise crescent burns on the rim.
 */
export const SUN_DIR = new Vector3(0.2, 0.16, -0.97).normalize();

/* ------------------------------------------------------------------ */

const earthVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main(){
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position,1.0);
  vPosW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const earthFrag = /* glsl */ `
uniform sampler2D uDay;
uniform sampler2D uData;
uniform sampler2D uClouds;
uniform vec3 uSun;
uniform float uTime;
uniform float uCloudShift;
uniform vec2 uTexel;
uniform vec2 uCloudTexel;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;

// Smooth B-spline (bicubic) sampling from 4 bilinear taps: no texel squares when magnified.
vec4 cubicW(float v){
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  float x = s.x; float y = s.y - 4.0 * s.x; float z = s.z - 4.0 * s.y + 6.0 * s.x; float w = 6.0 - x - y - z;
  return vec4(x, y, z, w) * (1.0 / 6.0);
}
vec4 bicubic(sampler2D tex, vec2 uv, vec2 texel){
  vec2 size = 1.0 / texel;
  uv = uv * size - 0.5;
  vec2 f = fract(uv);
  uv -= f;
  vec4 xc = cubicW(f.x); vec4 yc = cubicW(f.y);
  vec4 c = uv.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 o = (c + vec4(xc.yw, yc.yw) / s) * texel.xxyy;
  vec4 s0 = texture2D(tex, o.xz); vec4 s1 = texture2D(tex, o.yz);
  vec4 s2 = texture2D(tex, o.xw); vec4 s3 = texture2D(tex, o.yw);
  float sx = s.x / (s.x + s.y); float sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
}

${NOISE}

void main(){
  float near = smoothstep(2.6, 1.08, length(cameraPosition));
  // Close to the surface the maps are magnified: switch to bicubic so texels never show as squares.
  bool close = near > 0.02;
  vec3 data = close ? bicubic(uData, vUv, uTexel).rgb : texture2D(uData, vUv).rgb;
  float land = data.r;
  float lights = data.g;
  vec3 n = normalize(vNormalW);
  vec3 v = normalize(cameraPosition - vPosW);

  // Bump from the height channel (tangent frame on the sphere).
  float hL = texture2D(uData, vUv - vec2(uTexel.x, 0.0)).b;
  float hR = texture2D(uData, vUv + vec2(uTexel.x, 0.0)).b;
  float hD = texture2D(uData, vUv - vec2(0.0, uTexel.y)).b;
  float hU = texture2D(uData, vUv + vec2(0.0, uTexel.y)).b;
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), n) + vec3(1e-4));
  vec3 B = cross(n, T);
  vec3 nb = normalize(n - (T * (hR - hL) + B * (hU - hD)) * 2.2 * land);

  float NdL = dot(n, uSun);
  float NdLb = dot(nb, uSun);
  float day = smoothstep(-0.08, 0.22, NdL);

  // Cloud cover + cloud shadow (shadow sampled slightly toward the sun).
  vec2 cuv = vec2(vUv.x + uCloudShift, vUv.y);
  float cloud = close ? bicubic(uClouds, cuv, uCloudTexel).r : texture2D(uClouds, cuv).r;
  float shadow = texture2D(uClouds, cuv + vec2(0.0015, 0.0008)).r;

  vec3 albedo = close ? bicubic(uDay, vUv, uTexel).rgb : texture2D(uDay, vUv).rgb;
  vec3 dayCol = albedo * (0.04 + 1.1 * max(NdLb, 0.0)) * (1.0 - shadow * 0.55);

  // Ocean: sun glint + broad sheen.
  vec3 hv = normalize(uSun + v);
  float spec = pow(max(dot(n, hv), 0.0), 90.0) * 1.6 + pow(max(dot(n, hv), 0.0), 10.0) * 0.08;
  dayCol += vec3(1.0, 0.86, 0.62) * spec * (1.0 - land) * (1.0 - cloud) * day;

  // Terminator: warm scattered band.
  float term = exp(-pow(NdL * 5.5, 2.0));
  dayCol += vec3(1.0, 0.42, 0.16) * term * 0.08 * (0.4 + land * 0.6);

  // Night: city lights. Close to the surface a fine sparkle breaks up the texel blur.
  // Close up: jittered round dots (street lights) carve the smoothed glow.
  vec2 g = vUv * vec2(11000.0, 5500.0);
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  float r = hash21(id);
  vec2 jit = vec2(hash21(id + 7.1), hash21(id + 3.3)) - 0.5;
  float dots = smoothstep(0.2 + r * 0.22, 0.0, length(f - jit * 0.45)) * step(0.3, r);
  // Final approach (inside texel scale): drop the dot cells, soften the glow into haze.
  float veryClose = smoothstep(1.13, 1.04, length(cameraPosition));
  float spark = mix(1.0, 0.7 + dots * 0.75, near * 0.6 * (1.0 - veryClose));
  float flicker = 0.94 + 0.06 * sin(uTime * 2.3 + vUv.x * 1200.0 + vUv.y * 700.0);
  vec3 cityCol = mix(vec3(1.0, 0.55, 0.2), vec3(1.0, 0.78, 0.48), lights);
  vec3 night = cityCol * pow(lights, 1.25) * mix(3.0, 0.85, near * near) * (1.0 - veryClose * 0.45) * spark * flicker * (1.0 - cloud * 0.75);
  night += mix(vec3(0.002, 0.006, 0.018), vec3(0.006, 0.01, 0.016), land);
  // Moonlit clouds on the night side.
  night += vec3(0.05, 0.07, 0.11) * cloud * 0.25;

  vec3 col = mix(night, dayCol, day);

  // Rayleigh haze at grazing angles.
  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.6);
  float lit = smoothstep(-0.35, 0.45, NdL);
  col = mix(col, vec3(0.22, 0.52, 1.0) * (0.12 + lit * 0.9), fres * (0.25 + 0.55 * lit));
  col += vec3(1.0, 0.45, 0.18) * fres * term * 0.6;
  gl_FragColor = vec4(col, 1.0);
}`;

const cloudVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main(){
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position,1.0);
  vPosW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const cloudFrag = /* glsl */ `
uniform sampler2D uClouds;
uniform vec3 uSun;
uniform float uCloudShift;
uniform float uOpacity;
uniform vec2 uCloudTexel;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;

// Smooth B-spline (bicubic) sampling from 4 bilinear taps: no texel squares when magnified.
vec4 cubicW(float v){
  vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
  vec4 s = n * n * n;
  float x = s.x; float y = s.y - 4.0 * s.x; float z = s.z - 4.0 * s.y + 6.0 * s.x; float w = 6.0 - x - y - z;
  return vec4(x, y, z, w) * (1.0 / 6.0);
}
vec4 bicubic(sampler2D tex, vec2 uv, vec2 texel){
  vec2 size = 1.0 / texel;
  uv = uv * size - 0.5;
  vec2 f = fract(uv);
  uv -= f;
  vec4 xc = cubicW(f.x); vec4 yc = cubicW(f.y);
  vec4 c = uv.xxyy + vec2(-0.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 o = (c + vec4(xc.yw, yc.yw) / s) * texel.xxyy;
  vec4 s0 = texture2D(tex, o.xz); vec4 s1 = texture2D(tex, o.yz);
  vec4 s2 = texture2D(tex, o.xw); vec4 s3 = texture2D(tex, o.yw);
  float sx = s.x / (s.x + s.y); float sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
}

void main(){
  vec2 uv = vec2(vUv.x + uCloudShift, vUv.y);
  float c = length(cameraPosition) < 1.6 ? bicubic(uClouds, uv, uCloudTexel).r : texture2D(uClouds, uv).r;
  float c2 = texture2D(uClouds, uv - vec2(0.002, 0.001)).r;
  vec3 n = normalize(vNormalW);
  float NdL = dot(n, uSun);
  float lit = smoothstep(-0.12, 0.35, NdL);
  float self = clamp(1.0 - (c2 - c) * 2.5, 0.55, 1.15);
  float term = exp(-pow(NdL * 5.0, 2.0));
  vec3 col = vec3(0.97, 0.98, 1.0) * lit * self + vec3(1.0, 0.5, 0.22) * term * 0.55 * c;
  col += vec3(0.03, 0.045, 0.08) * (1.0 - lit);
  // Thin out where the camera is about to fly through, so the dive reads as a plunge.
  float d = length(cameraPosition - vPosW);
  float plunge = smoothstep(0.004, 0.05, d);
  gl_FragColor = vec4(col, c * (0.22 + 0.78 * lit) * uOpacity * plunge);
}`;

const atmoVert = /* glsl */ `
varying vec3 vNormalW;
varying vec3 vPosW;
void main(){
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position,1.0);
  vPosW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const atmoFrag = /* glsl */ `
uniform vec3 uSun;
uniform float uH;
uniform float uGain;
varying vec3 vNormalW;
varying vec3 vPosW;
void main(){
  // Earth at origin, r = 1. Density from the ray's closest approach to the planet.
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vPosW - ro);
  float tc = max(-dot(ro, rd), 0.0);
  vec3 p = ro + rd * tc;
  float d = length(p);
  float dens = exp(-max(d - 1.0, 0.0) / uH);
  vec3 sp = normalize(p);
  float NdL = dot(sp, uSun);
  float lit = smoothstep(-0.35, 0.45, NdL);
  float term = exp(-pow(NdL * 3.0, 2.0));
  float fwd = pow(max(dot(rd, uSun), 0.0), 14.0);
  vec3 blue = vec3(0.22, 0.58, 1.0);
  vec3 dusk = vec3(1.0, 0.46, 0.18);
  vec3 col = blue * (0.06 + lit * 1.0) + dusk * term * 0.7 + vec3(1.0, 0.82, 0.6) * fwd * 0.35;
  gl_FragColor = vec4(col * dens * uGain, 1.0);
}`;

type EarthProps = { segments?: number; clouds?: boolean; cloudOpacity?: number };

function prep(t: Texture, srgb: boolean, repeatX = false) {
  t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  t.anisotropy = 8;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  if (repeatX) t.wrapS = RepeatWrapping;
  t.needsUpdate = true;
}

/** Earth: biome day map, bump, ocean glint, cloud shadows, terminator scattering, city lights, layered atmosphere. */
export const Earth = forwardRef<Group, EarthProps>(function Earth({ segments = 128, clouds = true, cloudOpacity = 1 }, ref) {
  const tier = useTier();
  // Resolution is chosen once: a runtime tier downgrade must never swap textures mid-scroll.
  const hiRef = useRef<boolean | null>(null);
  if (hiRef.current === null) hiRef.current = tier === 'high' || tier === 'medium';
  const hi = hiRef.current;
  const [day, data, cloudTex] = useTexture(
    hi ? ['/textures/earth-day.webp', '/textures/earth-data.webp', '/textures/earth-clouds.webp'] : ['/textures/earth-day-2k.webp', '/textures/earth-data-2k.webp', '/textures/earth-clouds.webp'],
  );
  useEffect(() => {
    prep(day, true);
    prep(data, false);
    prep(cloudTex, false, true);
  }, [day, data, cloudTex]);

  const mats = useMemo(() => {
    const texel = hi ? [1 / 4096, 1 / 2048] : [1 / 2048, 1 / 1024];
    const earth = new ShaderMaterial({
      vertexShader: earthVert,
      fragmentShader: earthFrag,
      uniforms: {
        uDay: { value: day },
        uData: { value: data },
        uClouds: { value: cloudTex },
        uSun: { value: SUN_DIR },
        uTime: { value: 0 },
        uCloudShift: { value: 0 },
        uTexel: { value: texel },
        uCloudTexel: { value: [1 / 2048, 1 / 1024] },
      },
    });
    const cloud = new ShaderMaterial({
      vertexShader: cloudVert,
      fragmentShader: cloudFrag,
      transparent: true,
      depthWrite: false,
      uniforms: { uClouds: { value: cloudTex }, uSun: { value: SUN_DIR }, uCloudShift: { value: 0 }, uOpacity: { value: cloudOpacity }, uCloudTexel: { value: [1 / 2048, 1 / 1024] } },
    });
    const atmo = (power: number, gain: number) => // power = scale height
      new ShaderMaterial({
        vertexShader: atmoVert,
        fragmentShader: atmoFrag,
        side: BackSide,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        uniforms: { uSun: { value: SUN_DIR }, uH: { value: power }, uGain: { value: gain } },
      });
    return { earth, cloud, atmoOuter: atmo(0.045, 0.75), atmoInner: atmo(0.012, 0.45) };
  }, [day, data, cloudTex, hi]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    mats.cloud.uniforms.uOpacity.value = cloudOpacity;
  }, [cloudOpacity, mats]);
  useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);

  useActiveFrame((_, dt) => {
    mats.earth.uniforms.uTime.value += dt;
    const s = (mats.earth.uniforms.uCloudShift.value + dt * 0.0012) % 1;
    mats.earth.uniforms.uCloudShift.value = s;
    mats.cloud.uniforms.uCloudShift.value = s;
  });

  return (
    <group ref={ref}>
      <group quaternion={EARTH_ALIGN}>
        <mesh material={mats.earth}>
          <sphereGeometry args={[1, segments, segments / 2]} />
        </mesh>
        {clouds && (
          <mesh material={mats.cloud} scale={1.008} renderOrder={2}>
            <sphereGeometry args={[1, segments, segments / 2]} />
          </mesh>
        )}
      </group>
      <mesh material={mats.atmoInner} scale={1.035} renderOrder={3}>
        <sphereGeometry args={[1, 96, 48]} />
      </mesh>
      <mesh material={mats.atmoOuter} scale={1.16} renderOrder={4}>
        <sphereGeometry args={[1, 96, 48]} />
      </mesh>
    </group>
  );
});

/* ------------------------------------------------------------------ */

/**
 * Screen-space sun flare: glow + anamorphic streak + lens ghosts, occluded by the
 * Earth (ray/sphere test), so the sun "peeks" over the limb as the camera moves.
 */
export function SunFlare({ intensity = 1 }: { intensity?: number }) {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uSun: { value: [0, 0] }, uVis: { value: 0 }, uAspect: { value: 1 }, uGain: { value: intensity } },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: `uniform vec2 uSun; uniform float uVis; uniform float uAspect; uniform float uGain; varying vec2 vP;
          float disc(vec2 p, vec2 c, float r, float soft){ return smoothstep(r, r - soft, length(p - c)); }
          void main(){
            vec2 a = vec2(uAspect, 1.0);
            vec2 p = vP * a; vec2 s = uSun * a;
            float d = length(p - s);
            vec3 col = vec3(1.0, 0.9, 0.75) * (0.018 / (d + 0.01)) ;
            col += vec3(1.0, 0.75, 0.45) * exp(-d * 5.0) * 0.35;
            // anamorphic streak
            float st = exp(-abs(p.y - s.y) * 140.0) * exp(-abs(p.x - s.x) * 1.1);
            col += vec3(0.45, 0.8, 1.0) * st * 0.9;
            // ghosts along the sun → centre axis
            vec2 axis = -s;
            for (int i = 1; i <= 4; i++) {
              float k = float(i) * 0.42;
              vec2 g = s + axis * k * 1.25;
              float r = 0.03 + float(i) * 0.018;
              col += vec3(0.3, 0.7, 1.0) * disc(p, g, r, r * 0.6) * 0.025 / float(i);
              col += vec3(1.0, 0.55, 0.3) * (disc(p, g, r * 1.6, 0.01) - disc(p, g, r * 1.5, 0.01)) * 0.012;
            }
            gl_FragColor = vec4(col * uVis * uGain, 1.0);
          }`,
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const tmp = useMemo(() => ({ p: new Vector3(), c: new Vector3(), fwd: new Vector3() }), []);
  useActiveFrame((state) => {
    const cam = state.camera;
    const { p, c, fwd } = tmp;
    // Occlusion: closest approach of the camera→sun ray to the Earth (r = 1 at origin).
    c.copy(cam.position);
    const t = -c.dot(SUN_DIR);
    const closest = t > 0 ? p.copy(c).addScaledVector(SUN_DIR, t).length() : c.length();
    let vis = t > 0 ? Math.min(1, Math.max(0, (closest - 0.985) / 0.09)) : 1;
    // Off-screen / behind camera
    p.copy(cam.position).addScaledVector(SUN_DIR, 100).project(cam);
    cam.getWorldDirection(fwd);
    if (fwd.dot(SUN_DIR) < 0) vis = 0;
    const edge = Math.max(Math.abs(p.x), Math.abs(p.y));
    vis *= 1 - Math.min(1, Math.max(0, (edge - 1.0) / 0.6));
    mat.uniforms.uSun.value = [p.x, p.y];
    mat.uniforms.uVis.value = vis;
    mat.uniforms.uAspect.value = state.size.width / state.size.height;
    if (mesh.current) mesh.current.visible = vis > 0.001;
  });
  return (
    <mesh ref={mesh} material={mat} frustumCulled={false} renderOrder={20}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */

/** Pulsing marker ring on the surface at Kolkata (world space after alignment). */
export function KolkataMarker({ scale = 1, fade }: { scale?: number; fade?: { current: number } }) {
  const q = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), KOLKATA_DIR), []);
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uColor: { value: new Color('#3EF2FF') } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform float uTime; uniform float uFade; uniform vec3 uColor; varying vec2 vUv;
        void main(){ vec2 c = vUv - 0.5; float r = length(c) * 2.0;
          float t1 = fract(uTime * 0.45); float t2 = fract(uTime * 0.45 + 0.5);
          float ring = smoothstep(0.035, 0.0, abs(r - t1)) * (1.0 - t1) + smoothstep(0.035, 0.0, abs(r - t2)) * (1.0 - t2);
          float cross_ = (smoothstep(0.012, 0.0, abs(c.x)) + smoothstep(0.012, 0.0, abs(c.y))) * smoothstep(0.5, 0.3, r) * step(0.12, r) * 0.25;
          float dot_ = smoothstep(0.08, 0.0, r);
          gl_FragColor = vec4(uColor * (ring * 1.8 + dot_ * 5.0 + cross_) * uFade, 1.0); }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useActiveFrame((_, dt) => {
    mat.uniforms.uTime.value += dt;
    if (fade) mat.uniforms.uFade.value = fade.current;
  });
  return (
    <mesh position={KOLKATA_DIR.clone().multiplyScalar(1.0035)} quaternion={q} material={mat} scale={0.11 * scale}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}

/** Small geostationary satellite with a blinking beacon. */
export function Satellite(props: JSX.IntrinsicElements['group']) {
  const beacon = useRef<Mesh>(null);
  useActiveFrame((s) => {
    if (beacon.current) beacon.current.visible = Math.sin(s.clock.elapsedTime * 3.2) > 0.6;
  });
  return (
    <group {...props}>
      <mesh>
        <boxGeometry args={[0.03, 0.03, 0.05]} />
        <meshStandardMaterial color="#d7c08a" metalness={0.9} roughness={0.35} emissive="#2a1d08" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[s * 0.06, 0, 0]}>
            <boxGeometry args={[0.075, 0.002, 0.032]} />
            <meshStandardMaterial color="#1b3a7a" emissive="#0d2a66" emissiveIntensity={0.8} metalness={0.4} roughness={0.3} />
          </mesh>
          <mesh position={[s * 0.02, 0, 0]}>
            <boxGeometry args={[0.012, 0.002, 0.002]} />
            <meshStandardMaterial color="#9aa3b5" metalness={0.9} roughness={0.3} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.022, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.012, 0.012, 16, 1, true]} />
        <meshStandardMaterial color="#e8ecf5" metalness={0.6} roughness={0.3} side={2} />
      </mesh>
      <mesh ref={beacon} position={[0, 0, 0.032]}>
        <sphereGeometry args={[0.005, 8, 8]} />
        <meshBasicMaterial color={new Color(4, 0.6, 0.3)} toneMapped={false} />
      </mesh>
    </group>
  );
}
