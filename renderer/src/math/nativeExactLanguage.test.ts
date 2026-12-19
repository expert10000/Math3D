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
