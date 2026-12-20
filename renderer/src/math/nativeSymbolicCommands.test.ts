import { expect, it } from "vitest";
import { runNativeCommand } from "../../../packages/core/src/nativeCommands";
import { exploreCommands, planCommand } from "../../../packages/core/src/languageRegistry";
import { probeSymbolic } from "../../../packages/core/src/nativeSymbolicCommands";

function evaluate(source: string) {
  const value = runNativeCommand(source);
  if (!value || typeof value !== "object" || !("kind" in value) || value.kind !== "Symbolic")
    throw Error("Expected symbolic result");
  return value;
}
it("WL032–033 share the native differentiator with the planner and explorer", () => {
  const plan = planCommand({ head: "D", arity: 2 });
  expect(plan.entry).toBe(exploreCommands("D").find((e) => e.head === "D"));
  expect(plan.provider).toBe("native");
  expect(plan.entry.operation).toBe("math.symbolic.differentiate");
  expect(evaluate("D[Sin[x],x]").display).toBe("Cos[x]");
  expect(evaluate("D[x^4,{x,2}]").display).toBe("12*x^2");
  expect(evaluate("D[-x^2,x]").display).toBe("-2*x");
  const chain = evaluate("D[Sin[x^2],x]");
  expect(probeSymbolic(chain, 2)).toBeCloseTo(4 * Math.cos(4), 12);
  for (const s of ["D[Log[x],x]", "D[x,{x,5}]", "D[x,y]", "D[x,{x,0}]", "D[x,x];Run[1]", "d[x,x]", "D[1.1*x,x]"])
    expect(() => evaluate(s)).toThrow();
  expect(() => evaluate("D[x]")).toThrow(/LANG002/);
  expect(() => evaluate("D[x,x,Foo->True]")).toThrow(/LANG003/);
});
it("WL034 collects rational coefficients and round-trips the displayed polynomial", () => {
  const v = evaluate("Expand[(x+1)^3]");
  expect(probeSymbolic(v, -3)).toBe(-8);
  expect(evaluate("Expand[" + v.display + "]").display).toBe(v.display);
  expect(() => evaluate("Expand[x/x]")).toThrow();
});
it("WL041–042 integrate polynomials exactly, respecting orientation and rejecting poles", () => {
  expect(evaluate("Integrate[x^2,{x,0,1}]").display).toBe("1/3");
  expect(evaluate("Integrate[x^2,{x,1,-1/2}]").display).toBe("-3/8");
  expect(evaluate("Integrate[1,{x,1,1}]").display).toBe("0");
  const primitive = evaluate("Integrate[x^2-3*x,x]");
  expect(probeSymbolic(evaluate("D[" + primitive.display + ",x]"), 2)).toBeCloseTo(-2, 12);
  for (const s of [
    "Integrate[1/x,{x,-1,1}]",
    "Integrate[x,{x,1/0,2}]",
    "Integrate[Sin[x],x]",
    "Integrate[x,{x,1 2,3}]",
  ])
    expect(() => evaluate(s)).toThrow();
});
