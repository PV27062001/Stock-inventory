const FRACTIONS: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

/** 1.5 → "1½", 0.25 → "¼", 2.3 → "2.3" */
export const litreText = (n: number) => {
  const whole = Math.floor(n);
  const frac = Math.round((n - whole) * 100) / 100;
  if (frac === 0) return String(whole);
  if (FRACTIONS[frac]) return `${whole || ''}${FRACTIONS[frac]}`;
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
};

export const litres = (n: number) => `${litreText(n)} L`;
