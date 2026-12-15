import { describe, expect, it } from "vitest";
import {
  createEmptyGraph2DDocument, inspectGraph2DFunctionPoint, inspectGraph2DFunctionRange, type Graph2DDocument,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";

function graph(...commands: string[]): Graph2DDocument {
  const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("function-inspector"));
  commands.forEach(command => adapter.commitMathInput(command));
  return adapter.document();
}

describe("Dynamic Function Inspector", () => {
  it("measures the cubic at the slider coordinate without committing a probe", () => {
    const document = graph("f(x) = x^3 - 3x");
    const point = inspectGraph2DFunctionPoint(document, "function_1", 1.2)!;
    expect(point.value).toBeCloseTo(-1.872);
    expect(point.differential?.slope).toBeCloseTo(1.32);
    expect(point.differential?.derivatives[1].value).toBeCloseTo(7.2);
    expect(point.differential?.curvature).toBeCloseTo(1.585, 3);
    expect(point.radius).toBeCloseTo(0.631, 3);
    expect(point.angleDegrees).toBeCloseTo(52.853, 3);
    expect(point.continuity).toBe("consistent-with-continuity");
    expect(point.left).toMatchObject({ status: "estimated" });
    expect(point.right.value).toBeCloseTo(-1.872);
    expect(point.differential?.overlays.map(overlay => overlay.kind)).toEqual(["tangent", "normal"]);
    expect(document.selection.probe).toBeNull();
  });

  it("distinguishes sampled jumps, removable holes, and possible poles", () => {
    const atOrigin = (expression: string) => inspectGraph2DFunctionPoint(graph(`f(x) = ${expression}`), "function_1", 0)!;
    expect(atOrigin("floor(x)")).toMatchObject({ value: 0, continuity: "possible-jump",
      left: { value: -1 }, right: { value: 0 } });
    expect(atOrigin("sin(x)/x")).toMatchObject({ value: null, continuity: "possible-removable-discontinuity" });
    expect(atOrigin("1/x")).toMatchObject({ value: null, continuity: "possible-unbounded-behavior",
      left: { direction: "negative" }, right: { direction: "positive" } });
    const edge = inspectGraph2DFunctionPoint(graph("f(x) = x^2"), "function_1", -10);
    expect(edge?.left.status).toBe("outside-domain");
    expect(edge?.right.status).toBe("estimated");
  });

  it("includes derived parameter effects and withholds an unresolved cusp sensitivity", () => {
    const document = graph("a = 2", "b = 3a", "f(x) = b*x");
    const point = inspectGraph2DFunctionPoint(document, "function_1", 2);
    expect(point?.sensitivities).toHaveLength(1);
    expect(point?.sensitivities[0]).toMatchObject({ name: "a", method: "centered" });
    expect(point?.sensitivities[0]?.value).toBeCloseTo(6);
    const cusp = inspectGraph2DFunctionPoint(graph("a = 0", "f(x) = abs(a) + x"), "function_1", 1);
    expect(cusp?.sensitivities[0]?.value).toBeNull();
  });

  it("reports the scope and completeness of interval, region and global analysis", () => {
    const document = graph("f(x) = x");
    const interval = { min: -2, max: 2 };
    const objectId = "function_1";
    const local = inspectGraph2DFunctionRange(document, { mode: "interval", interval, objectId });
    expect(local).toMatchObject({ mode: "interval", interval, partitions: { status: "complete" },
      arcLength: { status: "complete" } });
    if (local.mode === "region") throw new Error("Expected interval analysis.");
    expect(local.arcLength.value).toBeCloseTo(4 * Math.SQRT2);
    expect(local.partitions.partitions[0]).toMatchObject({ monotonicity: "increasing", concavity: "linear" });
    const region = inspectGraph2DFunctionRange(document, { mode: "region", interval, objectId });
    if (region.mode !== "region") throw new Error("Expected region analysis.");
    expect(region.area.value).toBeCloseTo(4);
    expect(region.signedArea.value).toBeCloseTo(0);
    const global = inspectGraph2DFunctionRange(graph("f(x) = 1/x"), { mode: "global", objectId });
    expect(global).toMatchObject({ mode: "global", interval: { min: -10, max: 10 },
      critical: { status: "incomplete" }, arcLength: { status: "unavailable", value: null } });
    expect(() => inspectGraph2DFunctionRange(document, { mode: "interval", interval: { min: -11, max: 2 }, objectId }))
      .toThrow(/saved domain/);
  });
});
