type Estimate = Readonly<{ value: number; error: number }>;

const simpson = (a: number, b: number, fa: number, fm: number, fb: number) => (b - a) * (fa + 4 * fm + fb) / 6;

/** Integrate one cell. The caller owns sampling policy and the evaluation budget. */
export function integrateGraph2DSimpsonCell(evaluate: (x: number) => number | null,
  a: number, b: number, fa: number, fm: number, fb: number, tolerance: number): Estimate | null {
  const refine = (a: number, b: number, fa: number, fm: number, fb: number,
    coarse: number, allowedError: number, depth: number): Estimate | null => {
    const midpoint = a / 2 + b / 2;
    const leftMid = evaluate(a / 2 + midpoint / 2), rightMid = evaluate(midpoint / 2 + b / 2);
    if (leftMid === null || rightMid === null) return null;
    const left = simpson(a, midpoint, fa, leftMid, fm);
    const right = simpson(midpoint, b, fm, rightMid, fb);
    const delta = left + right - coarse;
    if (Math.abs(delta) <= 15 * allowedError)
      return { value: left + right + delta / 15, error: Math.abs(delta) / 15 };
    if (depth === 0 || !Number.isFinite(delta)) return null;
    const first = refine(a, midpoint, fa, leftMid, fm, left, allowedError / 2, depth - 1);
    if (!first) return null;
    const second = refine(midpoint, b, fm, rightMid, fb, right, allowedError / 2, depth - 1);
    return second ? { value: first.value + second.value, error: first.error + second.error } : null;
  };
  return refine(a, b, fa, fm, fb, simpson(a, b, fa, fm, fb), tolerance, 10);
}
