import { describe, expect, it } from "vitest";
import {
  complexArithmetic, createRHStudyReport, defaultRHStudy, evaluateRHStudy, readRHStudyReport,
  rhComplexPower, rhDirichletTerm, rhPartialSums, rhRealPower, rhStudyExpression, type RHSample,
} from "@math3d/core";
import { createLanguageSession } from "../../../packages/core/src/languageSession";

const { C } = complexArithmetic;

function near(sample: RHSample | null, re: number, im = 0, tolerance = 1e-10) {
  if (sample?.status !== "ok") throw Error(JSON.stringify(sample));
  expect(Math.hypot(sample.value.re - re, sample.value.im - im)).toBeLessThanOrEqual(tolerance);
}

describe("RH Laboratory foundations", () => {
  it("RH-S01 classifies exact real exponents and evaluates the positive-base derivatives", () => {
    for (const [a, b, expected] of [[2, "3", 8], [2, "-3", .125], [4, "1/2", 2], [1, "-40.1", 1],
      [-2, "3", -8], [-8, "2/6", -2], [-32, ".2", -2]] as const) near(rhRealPower(a, b).sample, expected);
    for (const [a, b] of [[0, "-1"], [0, "0"], [-2, "1/2"], [-2, "3.00000000000000001"]] as const)
      expect(rhRealPower(a, b).sample.status).toBe("domain");
    const power = rhRealPower(2, "3");
    expect(power.baseDerivative).toBeCloseTo(12, 12);
    expect(power.exponentDerivative).toBeCloseTo(8 * Math.log(2), 12);
    const sweep = evaluateRHStudy({ ...defaultRHStudy("RH-S01"), b: "-1" });
    expect(sweep.rows.find(row => row.x === 0)?.sample.status).toBe("domain");
  });

  it("RH-S02 applies the boundary value and follows explicitly continued arguments", () => {
    near(rhComplexPower(C(2), C(1, Math.PI / Math.log(2)), 0, "positive-base"), -2);
    near(rhComplexPower(C(2), C(0, 2 * Math.PI / Math.log(2)), 0, "positive-base"), 1);
    near(rhComplexPower(C(-1, -0), C(.5), 0), 0, 1);
    near(rhComplexPower(C(-1), C(.5), 1), 0, -1);
    near(rhComplexPower(C(-1, -1e-7), C(.5), 0), 5e-8, -1);
    near(rhComplexPower(C(-1, -1e-7), C(.5), 0, "logarithm-sheet", Math.PI + Math.atan(1e-7)), -5e-8, 1);
    expect(rhComplexPower(C(), C(1))).toMatchObject({ status: "ok", phase: null, unwrappedPhase: null });
    expect(rhComplexPower(C(), C(-1)).status).toBe("domain");
    expect(rhComplexPower(C(), C(1, 1)).status).toBe("domain");
    expect(rhComplexPower(C(-1, 2), C(3), 15)).toEqual(rhComplexPower(C(-1, 2), C(3), 0));
  });

  it("RH-S03 preserves exact indices, reference phases, conjugation and amplitude", () => {
    near(rhDirichletTerm(1, C(999, 1e100)), 1);
    near(rhDirichletTerm(4, C(.5)), .5);
    near(rhDirichletTerm(2, C(1, Math.PI / Math.log(2))), -.5);
    near(rhDirichletTerm(2, C(0, Math.PI / (2 * Math.log(2)))), 0, -1);
    for (const n of [2, 19, 1000]) {
      const theta = 3 * Math.log(n);
      near(rhDirichletTerm(n, C(-1, 3)), n * Math.cos(theta), -n * Math.sin(theta));
      near(rhDirichletTerm(n, C(0, -3)), Math.cos(theta), Math.sin(theta));
      expect(rhDirichletTerm(n, C(2, 3))).toEqual(rhComplexPower(C(n), C(-2, -3), 0, "positive-base"));
    }
    expect(rhDirichletTerm(2, C(1, 1e100)).status).toBe("unsupported");
    for (const n of [-1, 0, .5, Infinity]) expect(rhDirichletTerm(n, C(2)).status).toBe("domain");
    const source = { ...defaultRHStudy("RH-S03"), selected: 11 };
    const before = evaluateRHStudy(source);
    expect(before.probe?.key).toBe(11);
    expect(evaluateRHStudy({ ...source, start: 12 }).probe).toBeNull();
    expect(evaluateRHStudy({ ...source, display: "log" }).probe).toEqual(before.probe);
  });

  it("RH-S04 qualifies recurrence, tail, growth, cancellation and reproducible export", () => {
    near(rhPartialSums(C(1), 0).result, 0);
    near(rhPartialSums(C(1), 1).result, 1);
    near(rhPartialSums(C(1), 3).result, 11 / 6);
    near(rhPartialSums(C(2), 3).result, 49 / 36);
    near(rhPartialSums(C(2), 1000).result, Math.PI ** 2 / 6, 0, .001);
    expect(rhPartialSums(C(1), 1000).result).toMatchObject({ status: "ok", value: { re: expect.closeTo(7.48547086055, 10) } });
    const s = C(.5, 5);
    const a = rhPartialSums(s, 100), b = rhPartialSums(C(.5, -5), 100);
    for (const [i, row] of a.rows.entries()) {
      const mirror = b.rows[i].sum;
      if (mirror.status !== "ok") throw Error("conjugate unavailable");
      near(row.sum, mirror.value.re, -mirror.value.im, 1e-13);
      const prev = a.rows[i - 1]?.sum;
      if (prev?.status !== "ok" || row.sum.status !== "ok") continue;
      const n = row.n, theta = -5 * Math.log(n);
      near({ ...row.sum, value: C(row.sum.value.re - prev.value.re, row.sum.value.im - prev.value.im) },
        Math.cos(theta) / Math.sqrt(n), Math.sin(theta) / Math.sqrt(n), 1e-14);
    }
    expect(rhPartialSums(C(2), 10_001).status).toBe("budget");
    expect(rhPartialSums(C(2), 100, { signal: AbortSignal.abort() }).status).toBe("cancelled");
    const state = { ...defaultRHStudy("RH-S04"), sigma: "1/2", t: "5", start: 11, selected: 11, view: "full" } as const;
    const result = evaluateRHStudy(state);
    expect(result.predecessor?.key).toBe(10);
    const report = createRHStudyReport(state, result);
    expect(report.source).toBe("M3DDirichletPartialSum[11,{1/2,5}]");
    const replay = readRHStudyReport(JSON.parse(JSON.stringify(report)));
    expect(replay).toEqual(state);
    expect(evaluateRHStudy(replay!)).toEqual(result);
    expect(readRHStudyReport({ ...report, state: { ...state, t: "4" } })).toBeNull();
    expect(() => createRHStudyReport({ ...state, t: "4" }, result)).toThrow(/stale/i);
  });

  it("dispatches all four selected probes through the regular Notebook command session", () => {
    for (const id of ["RH-S01", "RH-S02", "RH-S03", "RH-S04"] as const) {
      const state = defaultRHStudy(id);
      const result = createLanguageSession().run(rhStudyExpression(state)!);
      expect(result).toMatchObject({ value: { kind: "Scientific", precision: "binary64" } });
      const value = (result as unknown as { value: { data: Record<string, unknown> } }).value;
      const selected = id === "RH-S01" ? value.data.sample : id === "RH-S04"
        ? (value.data.selected as { sum: RHSample }).sum : value.data;
      expect(selected).toEqual(evaluateRHStudy(state).probe?.sample);
    }
  });
});
