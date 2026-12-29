import { describe, expect, it } from "vitest";
import {
  complexArithmetic, defaultRHStudy, evaluateRHStudy, rhDiscrepancy, rhEta, rhOrdinaryTail,
  rhPartialSums, rhPlanTail, rhZeta, type RHSample,
} from "@math3d/core";

const { C } = complexArithmetic;

function near(sample: RHSample | null, re: number, im = 0, tolerance = 1e-10) {
  if (sample?.status !== "ok") throw Error(JSON.stringify(sample));
  expect(Math.hypot(sample.value.re - re, sample.value.im - im)).toBeLessThanOrEqual(tolerance);
}

describe("RH Laboratory series and continuation", () => {
  it("RH-S05 distinguishes the analytic tail from measured differences and budgets", () => {
    expect(rhOrdinaryTail(2, 100)).toEqual({ status: "bounded", bound: .01 });
    expect(rhOrdinaryTail(1.001, 100).bound!).toBeGreaterThan(.01);
    for (const sigma of [1, .5, -2]) expect(rhOrdinaryTail(sigma, 100)).toEqual({ status: "not_applicable", bound: null });
    expect(rhPlanTail(2, .01, 100)).toEqual({ status: "bounded", n: 100 });
    expect(rhPlanTail(2, .00001)).toEqual({ status: "budget", n: 10000 });
    for (const sign of [-1, 1]) {
      const sample = rhPartialSums(C(2, sign * 3), 100).result!;
      // mpmath 1.3.0, 50 decimal digits.
      const reference = { value: C(.7980219851462757206, sign * -.1137443080529385002), status: "ok",
        modulus: 0, phase: null, unwrappedPhase: null } as const;
      const delta = rhDiscrepancy(sample, reference);
      expect(delta).toBeGreaterThanOrEqual(0);
      expect(delta).toBeLessThanOrEqual(.01 + 1e-14);
    }
    const result = evaluateRHStudy({ ...defaultRHStudy("RH-S05"), sigma: ".5" });
    expect(result.details).toMatchObject({ "Tail applicability": "NOT_APPLICABLE", "Absolute truncation bound": null,
      "Measured ζ difference": null });
  });

  it("RH-S06 evaluates accelerated eta with guarded quotient and reports independent finite sums", () => {
    near(rhEta(C(1)).eta, Math.LN2);
    near(rhEta(C(2)).eta, Math.PI ** 2 / 12);
    near(rhEta(C(2)).quotient, Math.PI ** 2 / 6);
    expect(rhEta(C(1)).quotient.status).toBe("pole");
    for (const sign of [-1, 1]) {
      const root = sign * 2 * Math.PI / Math.LN2;
      expect(rhEta(C(1, root)).quotient.status).toBe("unresolved");
      expect(rhEta(C(1 + 1e-11, root + 1e-11)).quotient.status).toBe("unresolved");
      near(rhEta(C(.5, sign * 8)).eta, .2851624644299393461, sign * -1.198054788824768181);
    }
    const result = evaluateRHStudy({ ...defaultRHStudy("RH-S06"), sigma: ".5", t: "8", selected: 2 });
    expect(result.probe?.comparison).toEqual(rhPartialSums(C(.5, 8), 2).result);
    expect(result.probe?.sample).toEqual(rhPartialSums(C(.5, 8), 2, { alternating: true }).result);
    expect(result.details).toMatchObject({ "Selected eta pair": "1 and 2", "Pair status": "computed" });
    expect(evaluateRHStudy({ ...defaultRHStudy("RH-S06"), selected: 5, end: 5 }).details)
      .toMatchObject({ "Selected eta pair": "5 and 6", "Pair status": "incomplete" });
  });

  it("RH-S07 qualifies Euler–Maclaurin at independent points and distinguishes singularities", () => {
    for (const [s, expected] of [[2, Math.PI ** 2 / 6], [4, Math.PI ** 4 / 90], [0, -.5], [-1, -1 / 12], [-2, 0],
      [.5, -1.4603545088095868129]]) near(rhZeta(C(s)).sample, expected);
    expect(rhZeta(C(1)).sample.status).toBe("pole");
    expect(rhZeta(C(1, 201)).sample.status).toBe("unsupported");
    expect(rhZeta(C(2), { budget: 10 }).sample.status).toBe("budget");
    expect(rhZeta(C(2), { signal: AbortSignal.abort() }).sample.status).toBe("unresolved");
    const epsilon = 1.00000001 - 1;
    const almostPole = rhZeta(C(1 + epsilon)).sample;
    if (almostPole.status !== "ok") throw Error("missing near-pole sample");
    expect(almostPole.value.re * epsilon).toBeCloseTo(1, 7);
    for (const sign of [-1, 1]) {
      const point = C(1, sign * 2 * Math.PI / Math.LN2);
      // The reference uses the average of mpmath values at tₖ ± 10⁻¹².
      // Direct calls at this eta denominator zero are unstable in mpmath 1.3.0.
      near(rhZeta(point).sample, 1.3465795428363171, sign * .1098831367962695);
      near(rhZeta(C(2, sign * 3)).sample, .7980219851462757206, sign * -.1137443080529385002);
    }
    expect(rhDiscrepancy(rhZeta(C(.5, 8)).sample, rhEta(C(.5, 8)).quotient)).toBeLessThan(1e-10);
    expect(rhZeta(C(2)).numericEnclosure).toBe("not_certified");
  });
});
