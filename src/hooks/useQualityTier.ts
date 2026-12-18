import { useEffect } from 'react';
import { useExperience, type QualityTier } from '../store/useExperience';

/**
 * Detects the GPU tier once (benchmarks are self-hosted in /public/benchmarks,
 * so no third-party request is made). Never upgrades at runtime.
 */
export function useQualityTier() {
  const setTier = useExperience((s) => s.setTier);
  const webgl = useExperience((s) => s.webgl);
  useEffect(() => {
    if (!webgl) {
      setTier('low');
      return;
    }
    let cancelled = false;
    const forced = new URLSearchParams(window.location.search).get('tier') as QualityTier | null;
    if (forced && ['high', 'medium', 'low'].includes(forced)) {
      setTier(forced);
      return;
    }
    const timeout = window.setTimeout(() => !cancelled && useExperience.getState().tier === null && setTier('medium'), 3000);
    import('detect-gpu')
      .then(({ getGPUTier }) => getGPUTier({ benchmarksURL: '/benchmarks' }))
      .then((r) => {
        if (cancelled) return;
        window.clearTimeout(timeout);
        let tier: QualityTier = 'low';
        if (r.isMobile) tier = r.tier >= 3 ? 'medium' : 'low';
        else if (r.tier >= 3) tier = 'high';
        else if (r.tier === 2) tier = 'medium';
        else if (r.tier === 1) tier = 'low';
        else tier = r.type === 'FALLBACK' ? 'medium' : 'low';
        // Integrated laptop GPUs (shared memory) benchmark well but stutter at high DPR + full effects: cap at medium.
        if (tier === 'high' && /intel|iris|uhd|radeon(\(tm\))? graphics|radeon vega|vega \d/i.test(r.gpu ?? '')) tier = 'medium';
        setTier(tier);
      })
      .catch(() => !cancelled && setTier('medium'));
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [setTier, webgl]);
}
