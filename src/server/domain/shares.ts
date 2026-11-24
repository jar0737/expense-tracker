/**
 * Scales whole-percent shares to a new sum and keeps their proportions. What rounding leaves over
 * goes to the largest remainders, first come first served, so the result always adds up exactly.
 */
export function scaleShares(shares: number[], target: number): number[] {
  if (shares.length === 0) return [];
  const sum = shares.reduce((total, share) => total + share, 0);
  const exact = shares.map((share) => (sum > 0 ? (share * target) / sum : target / shares.length));
  const scaled = exact.map(Math.floor);

  const open = target - scaled.reduce((total, share) => total + share, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder.slice(0, open)) scaled[index]! += 1;
  return scaled;
}

/** A new goal takes an even part of 100; the others shrink in proportion. */
export function sharesWithNewGoal(existing: number[]): { existing: number[]; added: number } {
  const added = Math.round(100 / (existing.length + 1));
  return { existing: scaleShares(existing, 100 - added), added };
}
