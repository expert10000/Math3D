import { describe, expect, it } from 'vitest';
import { C, abs, div, log, sqrt, powReal } from './complex';
import { compileComplexExpression } from './complexExpr';

describe('complex arithmetic across floating-point ranges', () => {
  it('preserves finite magnitudes, ratios, logarithms and roots at large and small scales', () => {
    for (const n of [1e200, 1e-200, 1e308, Number.MIN_VALUE]) {
      expect(abs(C(n)) / n).toBeCloseTo(1, 12);
      expect(div(C(n, n), C(n, n))).toEqual(C(1, 0));
      expect(log(C(n)).re).toBeCloseTo(Math.log(n), 12);
      expect(sqrt(C(n)).re / Math.sqrt(n)).toBeCloseTo(1, 12);
    }
    const z = log(C(Number.MAX_VALUE, Number.MAX_VALUE));
    expect(z.re).toBeCloseTo(Math.log(Number.MAX_VALUE) + Math.log(2) / 2, 12);
    const root = sqrt(C(Number.MAX_VALUE, Number.MAX_VALUE));
    expect(Number.isFinite(root.re) && Number.isFinite(root.im)).toBe(true);
  });

  it('avoids overflow in the numerator sum and quotient normalization', () => {
    expect(div(C(1e308, 1e308), C(1, 1))).toEqual(C(1e308, 0));
    const quotient = div(C(1e308), C(.5, .5));
    expect(quotient.re / 1e308).toBeCloseTo(1, 12);
    expect(quotient.im / 1e308).toBeCloseTo(-1, 12);
    expect(Number.isNaN(div(C(1), C()).re)).toBe(true);
  });

  it('keeps ordinary expressions defined when exponential intermediates are representable', () => {
    for (const re of [460, -460]) {
      expect(compileComplexExpression('exp(z)/exp(z)').fn!({ z: C(re) }).re).toBeCloseTo(1, 12);
      expect(compileComplexExpression('log(exp(z))').fn!({ z: C(re) }).re).toBeCloseTo(re, 12);
    }
    expect(powReal(C(), 0)).toEqual(C(1));
    expect(powReal(C(), 2)).toEqual(C());
    expect(compileComplexExpression('z^0').fn!({ z: C() })).toEqual(C(1));
    expect(Number.isNaN(compileComplexExpression('(1/z)^0').fn!({ z: C() }).re)).toBe(true);
  });
});
