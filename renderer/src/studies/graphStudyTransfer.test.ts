import { expect, test } from "vitest";
import { createEmptyGraph2DDocument } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { graphStudyAction, runGraphStudy } from "./graphStudyModel";
import { openCalculusScene, transferGraphStudy } from "./graphStudyTransfer";

const settings = { example: "cubic" as const, coefficient: 2, expression: "", min: -1, max: 1, tolerance: 1e-6, seed: 1 };
test("the prepared calculus scene preserves manual objects and undoes its viewport and exact probe together", () => {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("calculus"));
  const before = adapter.commitMathInput("y=x^2");
  const prepared = runGraphStudy(settings);
  if (prepared.kind !== "function") throw Error("Expected cubic");
  expect(prepared.integral.value).toBeCloseTo(0, 8);
  // On [0, 1], the antiderivative t^4/4 - t^2 gives -3/4.
  expect(prepared.area.value).toBeCloseTo(1.5, 6);
  const x = 0.375;
  const after = openCalculusScene(adapter, prepared, x);
  expect(after.source.objects[0]).toEqual(before.source.objects[0]);
  expect(after.selection.probe).toEqual({ objectId: after.selection.objectId, x, y: x ** 3 - 2 * x });
  expect(after.display.viewport).toEqual(prepared.document.display.viewport);
  expect(adapter.undo()).toMatchObject({ source: before.source, selection: before.selection, display: before.display });
  expect(adapter.redo()).toMatchObject({ source: after.source, selection: after.selection, display: after.display });
});
test("the native pole comparison selects the function and withholds an undefined probe", () => {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("pole-comparison"));
  const prepared = runGraphStudy({ ...settings, example: "pole", coefficient: 0 });
  if (prepared.kind !== "function") throw Error("Expected reciprocal");
  const after = openCalculusScene(adapter, prepared, 0);
  expect(after.selection).toMatchObject({ objectId: after.source.objects[0].id, probe: null });
});
test("Graph promotions use the committed source and reuse its identity without a second edit", () => {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("transfer"));
  const before = adapter.commitMathInput("y=x^2");
  const action = graphStudyAction(settings);
  const geometry = transferGraphStudy(adapter, action, "Geometry");
  const after = adapter.document();
  expect(geometry.document.format).toBe("math3d.geometry-document");
  expect(geometry.trace).toMatchObject({ sourceDocumentId: after.identity.id, sourceRevision: after.identity.revision });
  expect(after.source.objects).toHaveLength(2);
  const curve = transferGraphStudy(adapter, action, "Curves");
  expect(curve.document.format).toBe("math3d.curve-document");
  expect(adapter.document()).toEqual(after);
  expect(adapter.undo()?.source).toEqual(before.source);
});
test("an invalid function cannot leave a partial promotion in the graph", () => {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("invalid-transfer"));
  const before = adapter.document();
  expect(() => transferGraphStudy(adapter, graphStudyAction({ ...settings, example: "pole" }), "Geometry")).toThrow();
  expect(adapter.document()).toEqual(before);
  expect(adapter.undo()).toBeNull();
});
