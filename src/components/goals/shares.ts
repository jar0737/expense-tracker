/** Why a set of shares cannot be saved, in German; null when they add up to 100. */
export function sharesProblem(values: (number | null)[]): string | null {
  if (
    values.some((value) => value === null || !Number.isInteger(value) || value < 0 || value > 100)
  ) {
    return "Bitte gib für jedes Ziel eine ganze Zahl zwischen 0 und 100 ein.";
  }
  const sum = values.reduce<number>((total, value) => total + (value ?? 0), 0);
  if (sum === 100) return null;
  return sum < 100 ? `Es fehlen noch ${100 - sum} %.` : `Das sind ${sum - 100} % zu viel.`;
}

/** Reads a share field: whole numbers only, empty is null. */
export function parseShare(text: string): number | null {
  const trimmed = text.trim();
  return /^\d{1,3}$/.test(trimmed) ? Number(trimmed) : null;
}
