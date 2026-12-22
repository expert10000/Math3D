import { it, expect } from "vitest";
import { continueEquation, traceSections } from "@math3d/core";
import { verifySection, radiusComparison } from "../kernel/sectionVerification";
import { defaults, local } from "../kernel/mathRuntime";
it("N127 adapts after excessive curvature and keeps monotone accepted arc lengths", () => {
  for (const sign of [1, -1]) {
    const p = continueEquation("x^2+y^2-1", 1, 0, sign, 24);
    expect(p.attempts.length).toBeGreaterThan(0);
    expect(
      p.samples
        .slice(1)
        .every(
          (q, i) => q.arc > p.samples[i].arc && Math.sign(q.step) === sign,
        ),
    ).toBe(true);
    expect(p.maxResidual).toBeLessThan(1e-9);
  }
  expect(() =>
    continueEquation("x", 0, 0, 0.01, 20, AbortSignal.abort()),
  ).toThrow();
});
it("N128 refines a regular fold without inventing folds at a singularity or flat inflection", () => {
  for (const sign of [1, -1]) {
    const p = continueEquation("y-x^2", -sign, 1, 0.08 * sign, 42);
    expect(p.folds).toHaveLength(1);
    expect(Math.abs(p.folds[0].x)).toBeLessThan(1e-8);
    expect(p.events[0].condition).toBeGreaterThan(0.5);
  }
  expect(continueEquation("x*y", 0, 0, 0.1, 20).events[0].kind).toBe(
    "singular",
  );
  expect(continueEquation("y-x^3", -0.5, -0.125, 0.05, 30).folds).toHaveLength(
    0,
  );
});
it("N129 retains both ordered loops, no pole bridges and unresolved tangencies", () => {
  const t = traceSections("(x^2+y^2-1)*(x^2+y^2-4)", "0", 3, 48);
  expect(t.paths.map((p) => p.closed)).toEqual([true, true]);
  const q = traceSections("x^2+y^2", "1+x", 3, 32);
  expect(q.paths).toHaveLength(1);
  expect(q.paths[0].maxResidual).toBeLessThan(1e-7);
  expect(
    traceSections("x^2+y^2", "0", 2, 32).isolatedCandidates,
  ).toBeGreaterThan(0);
  expect(traceSections("1/x", "0", 2, 15).paths).toHaveLength(0);
});
it("N130 records separate jobs and refuses to infer radius agreement", async () => {
  const engine = { available: true, version: "fixture" };
  const v = await verifySection(
    1,
    0.6,
    { ...defaults, offline: false },
    { ...local, sage: engine, wolfram: engine },
    {
      probe: async () => engine,
      cancel: async () => {},
      run: async (p, id, q) =>
        q.method === "determinant"
          ? "16/25"
          : p === "sage"
            ? ["-4/5", "4/5"]
            : [],
    },
    new AbortController().signal,
    3,
  );
  expect(v.rows.map((p) => p.status)).toEqual(["match", "match"]);
  expect(v.rows.map((p) => p.radii[0].status)).toEqual(["match", "unverified"]);
  expect(
    radiusComparison(3, [2.2, 3.7], ["-4/5", "4/5"]).map((p) => p.status),
  ).toEqual(["match", "mismatch"]);
});
