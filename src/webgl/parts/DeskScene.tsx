import { useActiveFrame } from '../chapterContext';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, InstancedMesh, MeshStandardMaterial, Object3D, ShaderMaterial, SpotLight, SRGBColorSpace, BoxGeometry, Vector3 } from 'three';

export const SCREEN_CENTER = new Vector3(0, 0.885, -0.15);
export const SCREEN_SIZE: [number, number] = [0.34, 0.215];

/** Procedural IDE screenshot for the laptop screen. */
function makeIdeTexture(mode: 'ide' | 'realm') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const g = c.getContext('2d')!;
  if (mode === 'realm') {
    const grd = g.createLinearGradient(0, 0, 0, 640);
    grd.addColorStop(0, '#05070D');
    grd.addColorStop(0.55, '#14203d');
    grd.addColorStop(0.62, '#ffb547');
    grd.addColorStop(0.66, '#0b1020');
    g.fillStyle = grd;
    g.fillRect(0, 0, 1024, 640);
    g.strokeStyle = 'rgba(62,242,255,0.5)';
    for (let i = -20; i <= 20; i++) {
      g.beginPath();
      g.moveTo(512, 400);
      g.lineTo(512 + i * 80, 640);
      g.stroke();
    }
    for (let y = 410; y < 640; y += 18 + (y - 400) * 0.2) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(1024, y);
      g.stroke();
    }
    g.fillStyle = 'rgba(62,242,255,0.85)';
    [380, 600].forEach((x, i) => g.fillRect(x, 250 + i * 20, 46, 150 - i * 20));
    return c;
  }
  // Windows desktop with a dark code editor maximised.
  g.fillStyle = '#1e1f24';
  g.fillRect(0, 0, 1024, 640);
  // title bar with Windows-style controls on the right
  g.fillStyle = '#2b2d33';
  g.fillRect(0, 0, 1024, 30);
  g.fillStyle = '#c8ccd6';
  g.font = '13px sans-serif';
  g.fillText('portfolio — Code', 470, 20);
  g.strokeStyle = '#c8ccd6';
  g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(900, 15); g.lineTo(912, 15); g.stroke();
  g.strokeRect(940, 9, 11, 11);
  g.beginPath(); g.moveTo(980, 9); g.lineTo(991, 20); g.moveTo(991, 9); g.lineTo(980, 20); g.stroke();
  // activity bar + explorer
  g.fillStyle = '#25262c';
  g.fillRect(0, 30, 46, 560);
  g.fillStyle = '#8A93A8';
  for (let k = 0; k < 5; k++) g.fillRect(14, 50 + k * 44, 18, 18);
  g.fillStyle = '#212227';
  g.fillRect(46, 30, 170, 560);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.font = '12px sans-serif';
  ['src', '  components', '  webgl', '  content', 'public', 'package.json', 'vite.config.ts'].forEach((t, k) => {
    g.fillStyle = k === 2 ? '#3EF2FF' : '#a9b0bf';
    g.fillText(t, 60, 58 + k * 22);
  });
  // tabs
  g.fillStyle = '#1e1f24';
  g.fillRect(216, 30, 150, 30);
  g.fillStyle = '#e8ecf5';
  g.fillText('Experience.tsx', 232, 50);
  g.fillStyle = '#3EF2FF';
  g.fillRect(216, 30, 150, 2);
  // code
  const palette = ['#3EF2FF', '#FFB547', '#c792ea', '#8A93A8', '#E8ECF5', '#7fdbca', '#ff8095'];
  for (let line = 0; line < 19; line++) {
    const y = 76 + line * 19;
    g.fillStyle = 'rgba(138,147,168,0.5)';
    g.font = '12px monospace';
    g.fillText(String(line + 1).padStart(2, ' '), 226, y + 9);
    let x = 262 + Math.floor(rnd() * 4) * 24;
    const n = 1 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) {
      const w = 26 + rnd() * 110;
      g.fillStyle = palette[Math.floor(rnd() * palette.length)];
      g.globalAlpha = 0.85;
      g.fillRect(x, y, w, 9);
      x += w + 10;
    }
    g.globalAlpha = 1;
  }
  // terminal panel
  g.fillStyle = '#18191d';
  g.fillRect(216, 446, 808, 144);
  g.fillStyle = '#8A93A8';
  g.font = '12px monospace';
  g.fillText('TERMINAL', 232, 466);
  g.fillStyle = '#7fdbca';
  g.fillText('PS C:\\Users\\rajdeep\\portfolio> npm run build', 232, 492);
  g.fillStyle = '#a9b0bf';
  g.fillText('vite v5 building for production...', 232, 512);
  g.fillText('✓ built in 5.9s', 232, 532);
  g.fillStyle = '#3EF2FF';
  g.fillText('PS C:\\Users\\rajdeep\\portfolio> _', 232, 556);
  // taskbar: centred icons + tray clock
  g.fillStyle = 'rgba(30,32,40,0.96)';
  g.fillRect(0, 590, 1024, 50);
  const icons = ['#5b8cff', '#3EF2FF', '#FFB547', '#7fdbca', '#c792ea', '#e8ecf5'];
  icons.forEach((col, k) => {
    g.fillStyle = col;
    g.globalAlpha = 0.9;
    g.beginPath();
    const x = 392 + k * 42;
    g.roundRect(x, 602, 26, 26, 6);
    g.fill();
  });
  g.globalAlpha = 1;
  g.fillStyle = '#3EF2FF';
  g.fillRect(434, 634, 14, 3);
  g.fillStyle = '#e8ecf5';
  g.font = '12px sans-serif';
  g.fillText('13:45', 950, 612);
  g.fillText('30-11-2026', 930, 628);
  return c;
}

const screenFrag = /* glsl */ `
uniform sampler2D uMap; uniform float uPixel; uniform float uTime; uniform float uBright;
varying vec2 vUv;
void main(){
  vec2 res = vec2(1024.0, 640.0);
  vec2 px = vec2(uPixel) / res;
  vec2 uv = uPixel > 1.0 ? (floor(vUv / px) + 0.5) * px : vUv;
  vec3 c = texture2D(uMap, uv).rgb;
  float scan = 0.94 + 0.06 * sin(vUv.y * 900.0 + uTime * 4.0);
  vec2 cell = fract(vUv / px);
  float grid = uPixel > 6.0 ? smoothstep(0.0, 0.08, cell.x) * smoothstep(0.0, 0.08, cell.y) : 1.0;
  gl_FragColor = vec4(c * scan * grid * uBright, 1.0);
}`;

/** Windows-style laptop: dark chassis, full keyboard (function row → space bar), trackpad, hinge, ports, bezel + webcam. */
function Laptop({ screenMat }: { screenMat: ShaderMaterial }) {
  const keysRef = useRef<InstancedMesh>(null);
  const keys = useMemo(() => {
    // [x, z, w] per key in metres; deck spans x ±0.145, rows from back (z=-0.098) to front.
    const out: [number, number, number][] = [];
    const u = 0.0185;
    const gap = 0.0032;
    const row = (z: number, widths: number[]) => {
      const total = widths.reduce((a, w) => a + w * u + gap, -gap);
      let x = -total / 2;
      widths.forEach((w) => {
        out.push([x + (w * u) / 2, z, w * u]);
        x += w * u + gap;
      });
    };
    row(-0.098, Array(14).fill(0.92));
    row(-0.079, [...Array(13).fill(1), 1.5]);
    row(-0.0585, [1.5, ...Array(12).fill(1), 1]);
    row(-0.038, [1.8, ...Array(11).fill(1), 1.75]);
    row(-0.0175, [2.3, ...Array(10).fill(1), 2.3]);
    row(0.003, [1.2, 1, 1.2, 6.2, 1.2, 1, 1, 1]);
    return out;
  }, []);
  const keyGeo = useMemo(() => new BoxGeometry(1, 0.0028, 0.0165), []);
  const keyMat = useMemo(() => new MeshStandardMaterial({ color: '#15171c', roughness: 0.55, metalness: 0.1 }), []);
  useLayoutEffect(() => {
    const o = new Object3D();
    keys.forEach(([x, z, w], i) => {
      o.position.set(x, 0.7665, z);
      o.scale.set(w, 1, i < 14 ? 0.62 : 1);
      o.updateMatrix();
      keysRef.current?.setMatrixAt(i, o.matrix);
    });
    if (keysRef.current) keysRef.current.instanceMatrix.needsUpdate = true;
  }, [keys]);
  useEffect(() => () => (keyGeo.dispose(), keyMat.dispose()), [keyGeo, keyMat]);
  const chassis = { color: '#2c3038', metalness: 0.55, roughness: 0.42 } as const;
  return (
    <group>
      {/* base */}
      <mesh position={[0, 0.757, 0]}>
        <boxGeometry args={[0.35, 0.016, 0.245]} />
        <meshStandardMaterial {...chassis} />
      </mesh>
      {/* keyboard well (slightly recessed, faint backlight) */}
      <mesh position={[0, 0.7652, -0.047]}>
        <boxGeometry args={[0.296, 0.0006, 0.122]} />
        <meshStandardMaterial color="#0b0c10" emissive="#123a48" emissiveIntensity={0.55} roughness={0.8} />
      </mesh>
      <instancedMesh ref={keysRef} args={[keyGeo, keyMat, keys.length]} />
      {/* speaker grille + power button */}
      <mesh position={[0, 0.7653, -0.112]}>
        <boxGeometry args={[0.24, 0.0004, 0.006]} />
        <meshStandardMaterial color="#111317" roughness={0.9} />
      </mesh>
      <mesh position={[0.158, 0.7662, -0.112]}>
        <boxGeometry args={[0.012, 0.0014, 0.007]} />
        <meshStandardMaterial color="#1a1c22" emissive="#3EF2FF" emissiveIntensity={0.35} />
      </mesh>
      {/* trackpad */}
      <mesh position={[0, 0.7652, 0.068]}>
        <boxGeometry args={[0.112, 0.0007, 0.068]} />
        <meshStandardMaterial color="#363b45" roughness={0.28} metalness={0.4} />
      </mesh>
      <mesh position={[0, 0.7653, 0.0335]}>
        <boxGeometry args={[0.112, 0.0006, 0.0008]} />
        <meshStandardMaterial color="#4a505c" />
      </mesh>
      {/* palm-rest edge highlight */}
      <mesh position={[0, 0.7652, 0.1215]}>
        <boxGeometry args={[0.35, 0.001, 0.002]} />
        <meshStandardMaterial color="#5a6170" metalness={0.8} roughness={0.25} />
      </mesh>
      {/* ports */}
      {[-0.06, -0.035, 0.0].map((z, k) => (
        <mesh key={k} position={[-0.1752, 0.757, z]}>
          <boxGeometry args={[0.001, 0.005, k === 2 ? 0.006 : 0.012]} />
          <meshStandardMaterial color="#07080a" />
        </mesh>
      ))}
      <mesh position={[0.1752, 0.757, -0.04]}>
        <boxGeometry args={[0.001, 0.005, 0.012]} />
        <meshStandardMaterial color="#07080a" />
      </mesh>
      {/* hinge */}
      <mesh position={[0, 0.768, -0.121]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.0055, 0.0055, 0.3, 16]} />
        <meshStandardMaterial color="#1d2026" metalness={0.7} roughness={0.35} />
      </mesh>
      {/* lid */}
      <mesh position={[0, 0.885, -0.157]}>
        <boxGeometry args={[0.35, 0.235, 0.008]} />
        <meshStandardMaterial {...chassis} />
      </mesh>
      {/* bezel */}
      <mesh position={[0, 0.885, -0.1525]}>
        <boxGeometry args={[0.346, 0.231, 0.0012]} />
        <meshStandardMaterial color="#0a0b0e" roughness={0.25} metalness={0.2} />
      </mesh>
      {/* webcam + LED */}
      <mesh position={[0, 0.9965, -0.1515]}>
        <circleGeometry args={[0.0022, 16]} />
        <meshStandardMaterial color="#1b2a3a" roughness={0.1} metalness={0.6} />
      </mesh>
      <mesh position={[0.005, 0.9965, -0.1514]}>
        <circleGeometry args={[0.0007, 8]} />
        <meshBasicMaterial color="#3a1010" />
      </mesh>
      <mesh position={SCREEN_CENTER} material={screenMat}>
        <planeGeometry args={SCREEN_SIZE} />
      </mesh>
    </group>
  );
}

/** Desk workstation: Windows laptop (hero light), mug + steam, plant, notebook, lamp. */
export function DeskScene({ pixel, mode = 'ide', signalDraw }: { pixel?: { current: number }; mode?: 'ide' | 'realm'; signalDraw?: { current: number } }) {
  const screenMat = useMemo(() => {
    const tex = new CanvasTexture(makeIdeTexture(mode));
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    return new ShaderMaterial({
      toneMapped: false,
      uniforms: { uMap: { value: tex }, uPixel: { value: 1 }, uTime: { value: 0 }, uBright: { value: 1.35 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: screenFrag,
    });
  }, [mode]);
  useEffect(
    () => () => {
      (screenMat.uniforms.uMap.value as CanvasTexture).dispose();
      screenMat.dispose();
    },
    [screenMat],
  );

  const spot = useRef<SpotLight>(null);
  useEffect(() => {
    if (!spot.current) return;
    spot.current.target.position.set(0.05, 0.75, 0.05);
    spot.current.target.updateMatrixWorld();
  }, []);

  // Steam particles
  const steam = useMemo(() => {
    const n = 60;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 0.03, Math.random() * 0.25, (Math.random() - 0.5) * 0.03], i * 3);
      seed[i] = Math.random();
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new BufferAttribute(seed, 1));
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(2, window.devicePixelRatio) } },
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPx; varying float vA;
        void main(){ vec3 p = position; float t = fract(uTime * 0.12 + aSeed); p.y = t * 0.28;
          p.x += sin(t * 8.0 + aSeed * 20.0) * 0.02 * t; p.z += cos(t * 6.0 + aSeed * 10.0) * 0.02 * t;
          vA = sin(t * 3.1416) * 0.35; vec4 mv = modelViewMatrix * vec4(p,1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = (0.03 + t * 0.08) * 260.0 / -mv.z * uPx; }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.8,0.85,0.95) * smoothstep(0.5,0.0,d) * vA, 1.0); }`,
    });
    return { geo, mat };
  }, []);
  useEffect(() => () => (steam.geo.dispose(), steam.mat.dispose()), [steam]);

  useActiveFrame((_, dt) => {
    screenMat.uniforms.uTime.value += dt;
    screenMat.uniforms.uPixel.value = pixel ? pixel.current : 1;
    steam.mat.uniforms.uTime.value += dt;
  });

  return (
    <group>
      {/* room */}
      <mesh position={[0, 1.4, -0.9]}>
        <planeGeometry args={[6, 3]} />
        <meshStandardMaterial color="#0d1120" roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[8, 8]} />
        <meshStandardMaterial color="#080a12" roughness={0.8} />
      </mesh>
      {/* desk */}
      <mesh position={[0, 0.735, 0]}>
        <boxGeometry args={[1.8, 0.03, 0.85]} />
        <meshStandardMaterial color="#2a1d14" roughness={0.55} metalness={0.05} />
      </mesh>
      {[-0.85, 0.85].map((x) => (
        <mesh key={x} position={[x, 0.36, 0]}>
          <boxGeometry args={[0.04, 0.72, 0.75]} />
          <meshStandardMaterial color="#1a130d" roughness={0.7} />
        </mesh>
      ))}
      {/* Windows laptop */}
      <Laptop screenMat={screenMat} />
      <pointLight position={[0, 0.9, 0.15]} color="#7fd8ff" intensity={0.5} distance={1.6} decay={2} />
      {/* mug + steam */}
      <mesh position={[0.36, 0.8, 0.08]}>
        <cylinderGeometry args={[0.04, 0.036, 0.1, 24]} />
        <meshStandardMaterial color="#d8d2c8" roughness={0.4} />
      </mesh>
      <mesh position={[0.36, 0.848, 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.036, 24]} />
        <meshStandardMaterial color="#2a160b" roughness={0.2} />
      </mesh>
      <points geometry={steam.geo} material={steam.mat} position={[0.36, 0.86, 0.08]} frustumCulled={false} />
      {/* notebook */}
      <mesh position={[-0.33, 0.756, 0.1]} rotation={[0, 0.18, 0]}>
        <boxGeometry args={[0.2, 0.012, 0.27]} />
        <meshStandardMaterial color="#1c2b4a" roughness={0.8} />
      </mesh>
      <mesh position={[-0.33, 0.763, 0.1]} rotation={[0, 0.18, 0]}>
        <boxGeometry args={[0.19, 0.002, 0.26]} />
        <meshStandardMaterial color="#e9e4d8" roughness={0.9} />
      </mesh>
      {/* plant */}
      <mesh position={[-0.62, 0.8, -0.22]}>
        <cylinderGeometry args={[0.06, 0.045, 0.12, 20]} />
        <meshStandardMaterial color="#3b2a20" roughness={0.8} />
      </mesh>
      {Array.from({ length: 9 }).map((_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return (
          <mesh key={i} position={[-0.62 + Math.cos(a) * 0.04, 0.93 + (i % 3) * 0.03, -0.22 + Math.sin(a) * 0.04]} rotation={[Math.sin(a) * 0.6, a, Math.cos(a) * 0.6]} scale={[0.03, 0.12, 0.008]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial color="#1f4a2c" roughness={0.6} />
          </mesh>
        );
      })}
      {/* lamp */}
      <group position={[0.6, 0.75, -0.26]}>
        <mesh position={[0, 0.01, 0]}>
          <cylinderGeometry args={[0.07, 0.08, 0.02, 24]} />
          <meshStandardMaterial color="#1b1f2a" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-0.05, 0.2, 0.02]} rotation={[0, 0, 0.35]}>
          <cylinderGeometry args={[0.008, 0.008, 0.4, 8]} />
          <meshStandardMaterial color="#1b1f2a" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[-0.14, 0.38, 0.06]} rotation={[0.3, 0, -0.9]}>
          <coneGeometry args={[0.06, 0.1, 24, 1, true]} />
          <meshStandardMaterial color="#1b1f2a" metalness={0.6} roughness={0.4} side={2} />
        </mesh>
        <mesh position={[-0.16, 0.355, 0.07]}>
          <sphereGeometry args={[0.018, 12, 12]} />
          <meshBasicMaterial color={new Color('#FFB547').multiplyScalar(4)} toneMapped={false} />
        </mesh>
        <spotLight ref={spot} position={[-0.16, 0.36, 0.07]} angle={0.75} penumbra={0.8} intensity={3.2} distance={2.5} decay={2} color="#FFB547" />
      </group>
      <ambientLight intensity={0.08} color="#8aa0ff" />
    </group>
  );
}
