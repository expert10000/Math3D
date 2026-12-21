import { it, expect } from "vitest";
import {
  createEmptyGraph2DDocument,
  applyGraph2DAuthoring,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { calculateGraph } from "../kernel/graphExecution";
import {
  graphInput,
  graphIntent,
  graphPlot,
  type GraphOperation,
} from "../kernel/graphIntent";
import { local, defaults } from "../kernel/mathRuntime";
import { projectFunction, graphGeneration } from "./graphProjection";
import { projectLocus } from "./graphLocus";
import { graphReceipt, importGraphReceipt } from "./graphReceipt";
import { graphAgreement } from "./graphAgreement";

const make = () =>
  new Graph2DCommandAdapter(createEmptyGraph2DDocument("calc"));
const source = graphGeneration(make().document());
async function run(operation: GraphOperation) {
  const intent = graphIntent(graphPlot("x^2-1", "-2", "2"), operation);
  return calculateGraph(
    intent,
    { source, current: () => source },
    defaults,
    local,
    undefined,
    new AbortController().signal,
  );
}
it("GC-71 commits equivalent editable sine commands and replays verified snapshots", async () => {
  for (const input of [graphPlot("Sin[x]", "0", "2"), "Plot[Sin[x],{x,0,2}]"]) {
    const a = make();
    const doc = a.commitScene(
      applyGraph2DAuthoring(a.document(), {
        type: "create",
        draft: graphInput(input).draft,
      }),
      "create",
    );
    expect(doc.source.objects[0]).toMatchObject({
      expression: { source: "sin(x)" },
      domain: { min: 0, max: 2 },
    });
  }
  for (const op of ["differentiate", "integrate", "factor"] as const) {
    const adapter = make();
    const report = await run(op);
    const project = op === "factor" ? projectLocus : projectFunction;
    const action = project(report, report.rows[0], source);
    const output = adapter.commitScene(
      applyGraph2DAuthoring(adapter.document(), action),
      op === "factor" ? "create-implicit" : "create",
    );
    expect(adapter.undo()?.source.objects).toHaveLength(0);
    expect(adapter.redo()?.source.objects).toEqual(output.source.objects);
    const replay = JSON.parse(JSON.stringify(adapter.exportReplay()));
    if (op === "factor")
      expect(
        replay.transactions[0].commands[0].diagnostics.details.exactMembers.sort(),
      ).toEqual(["-1", "1"]);
    expect(
      Graph2DCommandAdapter.restore(replay).document().source.objects,
    ).toEqual(output.source.objects);
    expect(() =>
      project(report, report.rows[0], graphGeneration(output)),
    ).toThrow();
  }
});
it("GC-71 binds imported results and rejects stale and malformed claims", async () => {
  const r = await run("differentiate");
  const good = JSON.parse(graphReceipt(r, r.rows[0]));
  for (const provider of ["sage", "wolfram"]) {
    const imported = importGraphReceipt(
      r,
      JSON.stringify({ ...good, provider }),
      source,
    );
    expect(imported.rows[1].imported).toBe(true);
    expect(graphAgreement(imported)).toContain("No independent");
  }
  for (const changes of [
    { method: "factor" },
    { domain: ["0", "1"] },
    { coordinates: "polar" },
    { version: "" },
    { provider: "unknown" },
    { raw: ["9"] },
    { source: {} },
  ])
    expect(() =>
      importGraphReceipt(r, JSON.stringify({ ...good, ...changes }), source),
    ).toThrow();
});

it("GC-72 compares independent fixture jobs, verifies products and isolates wrong responses", async () => {
  const intent = graphIntent(graphPlot("x^2-1", "-2", "2"), "factor");
  const available = { available: true, version: "fixture" };
  const inventory = { ...local, sage: available, wolfram: available };
  const compare = (bad: boolean) =>
    calculateGraph(
      intent,
      { source, current: () => source },
      { ...defaults, offline: false },
      inventory,
      {
        probe: async () => available,
        cancel: async () => {},
        run: async (p) =>
          p === "sage"
            ? [["1"], ["1", "1"], ["-1", "1"]]
            : bad
              ? [["1"], ["0", "1"]]
              : [["-1"], ["1", "-1"], ["1", "1"]],
      },
      new AbortController().signal,
      true,
    );
  const good = await compare(false);
  expect(graphAgreement(good)).toContain("3 engines");
  expect(good.rows.every((r) => r.check.status === "proven")).toBe(true);
  const bad = await compare(true);
  expect(bad.rows[2].result).toBeUndefined();
  expect(() => projectFunction(bad, bad.rows[2], source)).toThrow();
});
