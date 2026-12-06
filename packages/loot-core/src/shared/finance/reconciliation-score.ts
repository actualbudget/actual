import type { NativeReconciliationCandidate } from '#types/finance';

export const minimumReconciliationScore = 80;
export const maximumReconciliationScore = 120;

export function isReconciliationScoreThreshold(
  value: unknown,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimumReconciliationScore &&
    value <= maximumReconciliationScore
  );
}

export function qualifiesForReconciliationScoreMerge(
  candidate: NativeReconciliationCandidate,
  minimumScore: number,
): boolean {
  return (
    candidate.score >= minimumScore &&
    candidate.hasCompetingSuggestion === false &&
    !candidate.reasons.includes('both-imported')
  );
}
