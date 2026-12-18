import { useExperience, type QualityTier } from '../store/useExperience';

/** Picks a value per quality tier (high / medium / low). */
export function useTierValue<T>(values: Record<QualityTier, T>): T {
  const tier = useExperience((s) => s.tier) ?? 'medium';
  return values[tier];
}

export const useTier = () => useExperience((s) => s.tier) ?? 'medium';
