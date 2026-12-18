import { useEffect, useMemo, useRef, type Ref } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { Effect, ToneMappingMode, type BloomEffect } from 'postprocessing';
import { HalfFloatType, Vector2 } from 'three';
import { fx } from '../../core/fx';
import type { QualityTier } from '../../store/useExperience';

/**
 * Bloom (emissives + Signal), vignette, ACES tone mapping (full resolution on every tier:
 * a half-res composer read as pixelated frames). Film grain is a CSS overlay so
 * it also covers the DOM.
 */
/**
 * NaN/Inf guard. A single invalid pixel from any shader gets spread by the bloom mip chain
 * into large black squares — the "pixelated black frame" glitch. Clean it before bloom
 * reads the image (luminance pass) and in the final image.
 */
class SanitizeEffect extends Effect {
  constructor() {
    super('Sanitize', 'void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){ vec4 c = inputColor; if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); outputColor = min(c, vec4(64.0)); }');
  }
}
function guardBloom(b: BloomEffect | null) {
  const m = (b as unknown as { luminanceMaterial?: { fragmentShader: string; needsUpdate: boolean } } | null)?.luminanceMaterial;
  if (!m || m.fragmentShader.includes('isnan')) return;
  m.fragmentShader = m.fragmentShader.replace(
    'vec4 texel=texture2D(inputBuffer,vUv);',
    'vec4 texel=texture2D(inputBuffer,vUv);if(any(isnan(texel))||any(isinf(texel)))texel=vec4(0.0);texel=min(texel,vec4(64.0));',
  );
  m.needsUpdate = true;
}

/**
 * Bloom's luminance + mip-blur passes run at full resolution by default (resolutionScale is
 * ignored with mipmapBlur). Glow is soft by nature, so run them at half size: ~4× cheaper,
 * while the base image itself stays full resolution (no pixelation).
 */
type BloomInternals = BloomEffect & { luminancePass: { setSize(w: number, h: number): void }; mipmapBlurPass: { setSize(w: number, h: number): void }; __half?: boolean };
function halfResBloom(b: BloomEffect | null, size: Vector2) {
  const x = b as BloomInternals | null;
  if (!x || x.__half) return;
  x.__half = true;
  const orig = x.setSize.bind(x);
  x.setSize = (w: number, h: number) => {
    orig(w, h);
    const hw = Math.max(1, Math.round(w / 2));
    const hh = Math.max(1, Math.round(h / 2));
    x.luminancePass.setSize(hw, hh);
    x.mipmapBlurPass.setSize(hw, hh);
  };
  x.setSize(size.x, size.y);
}

export function PostFX({ tier }: { tier: QualityTier }) {
  const bloom = useRef<BloomEffect | null>(null);
  const gl = useThree((s) => s.gl);
  const size = useMemo(() => new Vector2(), []);
  const base = tier === 'high' ? 1.05 : tier === 'medium' ? 0.9 : 0.75;
  const sanitize = useMemo(() => new SanitizeEffect(), []);
  useEffect(() => () => sanitize.dispose(), [sanitize]);

  useFrame(() => {
    guardBloom(bloom.current);
    if (bloom.current && !(bloom.current as BloomInternals).__half) halfResBloom(bloom.current, gl.getDrawingBufferSize(size));
    if (bloom.current) bloom.current.intensity = base + fx.bloom;
  });

  if (tier === 'low') {
    return (
      <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
        <primitive object={sanitize} />
        <Bloom ref={bloom as unknown as Ref<typeof import('postprocessing').BloomEffect>} mipmapBlur levels={4} luminanceThreshold={0.85} luminanceSmoothing={0.2} intensity={base} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }

  const bloomEl = (
    <Bloom ref={bloom as unknown as Ref<typeof import('postprocessing').BloomEffect>} mipmapBlur levels={tier === 'high' ? 6 : 4} luminanceThreshold={0.8} luminanceSmoothing={0.25} intensity={base} radius={0.75} />
  );
  if (tier === 'medium') {
    return (
      <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
        <primitive object={sanitize} />
        {bloomEl}
        <Vignette offset={0.28} darkness={0.72} eskil={false} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
        <primitive object={sanitize} />
      {bloomEl}
      <Vignette offset={0.28} darkness={0.72} eskil={false} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
