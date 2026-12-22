import { it, expect } from "vitest";
import { createStableDocumentId, structuralHash } from "@math3d/core";
import { graphIntent, graphPlot, graphInput } from "./graphIntent";
import { calculateGraph } from "./graphExecution";
import { defaults, local } from "./mathRuntime";
import { graphValue } from "./graphValue";

const source = {
  documentId: createStableDocumentId("graph", "sample"),
  revision: 1,
  generation: 1,
  structuralHash: structuralHash("sample"),
};
const binding = { source, current: () => source };
const signal = new AbortController().signal;
const diff = graphIntent("Plot[x^3-3*x+1,{x,-2,2}]", "differentiate");
it("unifies GUI and typed inputs and rejects unsupported plot shapes", () => {
  expect(graphInput(graphPlot("Sin[x]", "0", "2"))).toEqual(
    graphInput("Plot[Sin[x],{x,0,2}]"),
  );
  for (const f of [
    "Run[foo]",
    "x,{x,0,1},PlotPoints->3",
    "{x,x}",
    "x;1",
    "1/x",
  ])
    expect(() => graphIntent(graphPlot(f, "0", "2"), "integrate")).toThrow();
});
it("verifies derivatives and computes exact definite values", async () => {
  for (const [intent, want] of [
    [diff, "3*x^2-3"],
    [graphIntent(graphPlot("x^2", "0", "2"), "integrate"), "8/3"],
    [graphIntent(graphPlot("x", "-0.5", "1"), "integrate"), "3/8"],
    [graphIntent(graphPlot("Sin[x]", "0", "2"), "differentiate"), "(1)*cos(x)"],
  ] as const) {
    const report = await calculateGraph(
      intent,
      binding,
      defaults,
      local,
      undefined,
      signal,
    );
    expect(report.rows[0].result?.value).toBe(want);
  }
  expect(() => graphValue(diff, ["3"])).toThrow();
});
it("respects strict pins, cancellation, generation and unavailable engines", async () => {
  await expect(
    calculateGraph(
      diff,
      binding,
      { ...defaults, provider: "sage" },
      local,
      undefined,
      signal,
    ),
  ).rejects.toThrow();
  const { rows } = await calculateGraph(
    diff,
    binding,
    defaults,
    local,
    undefined,
    signal,
    true,
  );
  expect(rows.map((r) => r.check.status)).toEqual([
    "proven",
    "unavailable",
    "unavailable",
  ]);
  await expect(
    calculateGraph(
      diff,
      { source, current: () => null },
      defaults,
      local,
      undefined,
      signal,
      true,
    ),
  ).rejects.toThrow();
  await expect(
    calculateGraph(
      diff,
      binding,
      defaults,
      local,
      undefined,
      AbortSignal.abort(),
    ),
  ).rejects.toThrow();
});
