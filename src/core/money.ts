export function isSatang(n: unknown, min: number): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= min;
}

export function sumSatang(values: number[]): number {
  let total = 0n;
  for (const v of values) total += BigInt(v);
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Total exceeds the safe integer range');
  return Number(total);
}

/** Round-half-up division for non-negative n and positive d. */
export function roundDiv(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

/** a / b as a percentage with 2 decimals (half up on magnitude), exact integer arithmetic. */
export function percentOf(a: number, b: number): number {
  if (b <= 0) throw new RangeError('Denominator must be positive');
  const neg = a < 0;
  const q = roundDiv(BigInt(Math.abs(a)) * 10000n, BigInt(b));
  const v = Number(q) / 100;
  return neg && v !== 0 ? -v : v;
}
