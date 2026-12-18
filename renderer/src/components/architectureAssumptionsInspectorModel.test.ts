import { describe, expect, it } from "vitest";
import {
  architectureAssumptionPredicateText, inspectArchitectureAssumptions,
  type AssumptionDraft, type AssumptionInspection,
} from "./architectureAssumptionsInspectorModel";
import type { MathematicalDomain, MathematicalRelation } from "@math3d/core";

const scope = "s_x:x";
const domain = (value: MathematicalDomain, symbolId = "s_x"): AssumptionDraft =>
  ({ kind: "domain", symbolId, domain: value });
const comparison = (relation: MathematicalRelation, exact: string): AssumptionDraft =>
  ({ kind: "comparison", symbolId: "s_x", relation, exact });
function ok(result: AssumptionInspection) {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.message);
  return result;
}
function stage(result: AssumptionInspection) {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error("Expected diagnostic");
  return result.stage;
}
describe("MK-ARCH-14 core-backed assumptions inspection", () => {
  it("uses the actual real-square-root rule and distinguishes nonnegative x", () => {
    const real = ok(inspectArchitectureAssumptions("sqrt(x^2)", scope, [domain("real")]));
    expect(real.rewrite.status).toBe("value");
    expect(real.rewrite.rule).toBe("real-square-root");
    expect(real.candidateText).toBe("abs(x)");
    expect(ok(inspectArchitectureAssumptions("sqrt(x^2)", scope, [comparison("ge", "0")])).candidateText).toBe("x");
  });
  it("preserves unknown membership and does not add a query to facts", () => {
    const result = ok(inspectArchitectureAssumptions("sqrt(x^2)", scope, [], "principal", domain("real")));
    expect(result.rewrite.status).toBe("unchanged");
    expect(result.rewrite.context.branchPolicy).toBe("principal");
    expect(result.query?.truth).toBe("unknown");
    expect(result.context.assumptions).toHaveLength(0);
    expect(result.domains[0].membership).toEqual({ integer: "unknown", rational: "unknown", real: "unknown", complex: "unknown" });
  });
  it("reports conditional cancellation and retains the excluded source point", () => {
    const result = ok(inspectArchitectureAssumptions("(x^2-1)/(x-1)", scope, [domain("real")]));
    expect(result.rewrite.status).toBe("conditional");
    expect(result.rewrite.rule).toBe("difference-of-squares");
    expect(result.rewrite.conditions.some(c => c.role === "source-domain" && c.truth === "unknown"
      && architectureAssumptionPredicateText(c.predicate) === "s_x ≠ 1")).toBe(true);
  });
  it("retains a proved source exclusion and reports undefined at the excluded point", () => {
    const result = ok(inspectArchitectureAssumptions("(x^2-1)/(x-1)", scope, [comparison("gt", "1")]));
    expect(result.rewrite.status).toBe("value");
    expect(result.rewrite.conditions.some(c => c.role === "source-domain" && c.truth === "true")).toBe(true);
    const undefinedResult = ok(inspectArchitectureAssumptions("(x^2-1)/(x-1)", scope, [comparison("eq", "1")]));
    expect(undefinedResult.rewrite.status).toBe("undefined");
    expect(undefinedResult.rewrite.conditions.some(c => c.role === "source-domain" && c.truth === "false")).toBe(true);
    expect(undefinedResult.candidateText).toBe(undefinedResult.sourceText);
  });
  it("keeps exact rational comparisons and independent true/false/unknown queries", () => {
    const facts = [comparison("gt", "1/3"), comparison("lt", "1/2")];
    const yes = ok(inspectArchitectureAssumptions("x", scope, facts, "unspecified", comparison("gt", "1/4")));
    expect(yes.query?.truth).toBe("true");
    expect(yes.context.assumptions).toHaveLength(2);
    expect(ok(inspectArchitectureAssumptions("x", scope, facts, "unspecified", comparison("lt", "1/4"))).query?.truth).toBe("false");
    expect(ok(inspectArchitectureAssumptions("x", scope, facts, "unspecified", comparison("gt", "2/5"))).query?.truth).toBe("unknown");
  });
  it("uses scoped integer inclusion and does not infer a converse for another symbol", () => {
    const result = ok(inspectArchitectureAssumptions("x+y", "s_x:x,s_y:y", [domain("integer"), domain("complex", "s_y")]));
    expect(result.domains.find(row => row.symbolId === "s_x")?.membership)
      .toEqual({ integer: "true", rational: "true", real: "true", complex: "true" });
    expect(result.domains.find(row => row.symbolId === "s_y")?.membership)
      .toEqual({ integer: "unknown", rational: "unknown", real: "unknown", complex: "true" });
    expect(result.context.symbols).toEqual([{ id: "s_x", name: "x" }, { id: "s_y", name: "y" }]);
  });
  it("does not round exact integers or rationals to binary64 in the UI projection", () => {
    const result = ok(inspectArchitectureAssumptions("x", scope, [comparison("eq", "9007199254740993")],
      "unspecified", comparison("eq", "9007199254740992")));
    expect(result.query?.truth).toBe("false");
    expect(architectureAssumptionPredicateText(result.context.assumptions[0])).toBe("s_x = 9007199254740993");
    const rational = ok(inspectArchitectureAssumptions("x", scope, [comparison("eq", "2/6")]));
    expect(architectureAssumptionPredicateText(rational.context.assumptions[0])).toBe("s_x = 1/3");
    expect(rational.domains[0].membership.integer).toBe("false");
  });
  it("rejects contradictory facts, out-of-scope symbols and invalid scope", () => {
    expect(stage(inspectArchitectureAssumptions("x", scope, [comparison("lt", "0"), comparison("ge", "0")]))).toBe("assumptions");
    expect(stage(inspectArchitectureAssumptions("x", scope, [domain("real", "missing")]))).toBe("assumptions");
    expect(stage(inspectArchitectureAssumptions("x", "x,x", []))).toBe("symbols");
  });
  it("fails closed on malformed exact bounds including denominator zero and excessive digits", () => {
    for (const bad of ["0.1", "x", "1/0", "1;throw()", "9".repeat(1000)]) {
      expect(stage(inspectArchitectureAssumptions("x", scope, [comparison("eq", bad)]))).toBe("assumptions");
    }
  });
  it("distinguishes malformed expression and invalid query from contradictory facts", () => {
    expect(stage(inspectArchitectureAssumptions("x +", scope, []))).toBe("expression");
    expect(stage(inspectArchitectureAssumptions("x", scope, [], "unspecified", comparison("eq", "1/0")))).toBe("query");
    expect(stage(inspectArchitectureAssumptions("x", scope, [], "unspecified", domain("real", "missing")))).toBe("query");
  });
});
