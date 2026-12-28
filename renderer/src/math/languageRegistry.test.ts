import { it, expect } from "vitest";
import {
  commandRegistry,
  exploreCommands,
  planCommand,
  validateCommandRegistry,
} from "../../../packages/core/src/languageRegistry";
import { runNativeCommand } from "../../../packages/core/src/nativeCommands";
it("validates links and refuses ambiguous overloads, aliases and untrusted handler names", () => {
  const entry = exploreCommands("Det").find((d) => d.head === "Det")!;
  for (const patch of [
    { id: entry.id, head: "Other" },
    { id: "two" },
    { id: "two", head: "Other", aliases: ["det"] },
  ]) {
    expect(() => validateCommandRegistry([entry, { ...entry, ...patch }])).toThrow();
  }
  for (const patch of [{ handler: "fake" }, { handler: "graph" }, { fixtures: ["WL999"] }, { operation: "bad" }])
    expect(() => validateCommandRegistry([{ ...entry, ...patch } as typeof entry])).toThrow();
  for (const extra of [{ handler: "numeric" }, { source: "return 1" }, { implementationId: "math3d.test" }])
    expect(() => planCommand({ head: "Det", arity: 1, ...extra })).toThrow(/LANG001/);
  expect(commandRegistry.flatMap((e) => e.fixtures)).toHaveLength(89);
});
it("distinguishes discovery from admissibility", () => {
  expect(exploreCommands("notebookput")[0].handler).toBeNull();
  expect(() => runNativeCommand("NotebookPut[1]")).toThrow(/unavailable/);
  expect(() => planCommand({ head: "det", arity: 1 })).toThrow(/LANG001/);
  expect(() => planCommand({ head: "Plot", arity: 1 })).toThrow(/LANG002/);
  expect(() => planCommand({ head: "Plot", arity: 2, options: { Fake: 1 } })).toThrow(/LANG003/);
  expect(planCommand({ head: "Plot", arity: 2 }).options).toEqual({});
});
// Give each executable example its own timeout so the full command catalog
// does not share one budget on the Windows renderer test worker.
it.each(commandRegistry.filter((entry) => entry.handler))(
  "runs the $head example ($id) without context or an external engine",
  ({ example }) => {
    expect(example).toBeTruthy();
    expect(() => runNativeCommand(example)).not.toThrow();
  },
);

it("keeps numeric command results and validation on the native path", () => {
  expect(runNativeCommand("Total[Range[5]]")).toBe(15);
  expect(runNativeCommand("Plus[Power[2,3],Times[2,4]]")).toBe(16);
  expect(runNativeCommand("Log[Exp[Abs[-1]]]")).toBeCloseTo(1);
  expect(() => runNativeCommand("Range[17]")).toThrow();
  expect(() => runNativeCommand("Log[0]")).toThrow();
});
