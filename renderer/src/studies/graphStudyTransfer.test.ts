import { expect, test } from "vitest";
import { createEmptyGraph2DDocument } from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";
import { graphStudyAction } from "./graphStudyModel";
import { transferGraphStudy } from "./graphStudyTransfer";

const settings = { example: "cubic" as const, coefficient: 2, expression: "", min: -1, max: 1, tolerance: 1e-6, seed: 1 };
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
