import { it, expect } from "vitest";
import { runLanguageCommand, runNativeCommand } from "../../../packages/core/src/nativeCommands";
import { probeSymbolic } from "../../../packages/core/src/nativeSymbolicCommands";
export function exact(s: string) {
  const x = runLanguageCommand(s);
  if (!x || typeof x !== "object" || !("kind" in x) || x.kind !== "Symbolic")
    throw Error("Expected exact value");
  return x;
}
it("MK-N64 keeps integer arithmetic and rational constants exact", () => {
  for (const [input, output] of [
    ["Rational[2,4]", "1/2"],
    ["1/3+1/6", "1/2"],
    ["Rational[2,-4]+3", "5/2"],
    ["9007199254740993+2", "9007199254740995"],
    ["2 Pi", "2*Pi"],
    ["2^3^2", "512"],
    ["-2^2", "-4"],
  ])
    expect(exact(input).display).toBe(output);
  expect(runNativeCommand("Rational[6,9]")).toMatchObject({ display: "2/3" });
  expect(probeSymbolic(exact("2 Pi"), 0)).toBeCloseTo(2 * Math.PI);
  expect(runLanguageCommand("1.0/2")).toBe(0.5);
  expect(runLanguageCommand("N[Rational[1,3]]")).toBeCloseTo(1 / 3);
  for (const input of ["Rational[1,0]", "Rational[.5,2]", "1/0", "2^99999", "Rational[1,2];Run[1]"])
    expect(() => runLanguageCommand(input)).toThrow();
});
it("MK-N65 preserves rational units and multiplicities and rejects partial factorizations", () => {
  const f = exact("Factor[3/2*(x-1)^2*(x+2)]");
  expect(f.expression.root.kind).toBe("multiply");
  expect(f.display).toContain("^2");
  for (const x of [-3, -2, 0, 1, 1.5, 2])
    expect(probeSymbolic(f, x)).toBeCloseTo(1.5 * (x - 1) ** 2 * (x + 2));
  expect(exact("Factor[x^2-1]").display).toContain("*");
  expect(probeSymbolic(exact("Factor[2*x^2+2]"), 2)).toBe(10);
  for (const input of ["Factor[0]", "Factor[Sin[x]]", "Factor[x^4+1]", "Factor[1/x]"])
    expect(() => exact(input)).toThrow();
});
it("MK-N66 uses domain-guarded simplification and retains assumptions during probes", () => {
  expect(exact("Simplify[Sin[x]^2+Cos[x]^2]").display).toBe("1");
  expect(exact("Simplify[2*x+3*x]").display).toBe("5*x");
  expect(exact("Simplify[Sqrt[x^2]]").display).toBe("Abs[x]");
  const positive = exact("Simplify[Sqrt[x^2],x>0]");
  expect(positive.display).toBe("x");
  expect(probeSymbolic(positive, 3)).toBe(3);
  expect(() => probeSymbolic(positive, 0)).toThrow();
  expect(probeSymbolic(exact("Simplify[Sqrt[x^2],x>=0]"), 0)).toBe(0);
  expect(exact("Simplify[x/x]").display).not.toBe("1");
  expect(() => exact("Simplify[Sqrt[x^2],y>0]")).toThrow();
  expect(() => exact("Simplify[1/0]")).toThrow();
});
