import { describe, expect, it } from "vitest";
import {
  createEmptyGraph2DDocument, evaluateGraph2DExpression, GRAPH2D_MATH_INPUT_COMMANDS, parseGraph2DDocument,
  parseGraph2DMathInput, resolveGraph2DConstructions, serializeGraph2DDocument,
} from "@math3d/core";
import { Graph2DCommandAdapter } from "@math3d/kernel";

const example = [
  "a = 2", "f(x) = x³ − a×x", "g(x) = Derivative(f)", "A = Point(f, 1)",
  "T = Tangent(A, f)", "N = Normal(A, f)", "K = Curvature(A, f)",
  "R = Roots(f)", "I = Integral(f, −2, 2)", "C = OsculatingCircle(A, f)",
];

describe("Graph mathematical input", () => {
  it("uses one replayable transaction per entry and recomputes linked results after changes", () => {
    const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("math-input-example"));
    for (const input of example) adapter.commitMathInput(input);
    const document = adapter.document();
    expect(adapter.exportReplay().transactions).toHaveLength(example.length);
    expect(Graph2DCommandAdapter.restore(adapter.exportReplay()).document()).toEqual(document);
    expect(parseGraph2DDocument(serializeGraph2DDocument(document))).toEqual(document);
    expect(document.source.variables[0]).toMatchObject({ name: "a", value: 2, control: { min: -5, max: 5 } });
    const [f, g] = document.source.objects;
    expect(f).toMatchObject({ label: "f", kind: "explicit-cartesian" });
    expect(g).toMatchObject({ label: "g", derivativeOrigin: { sourceObjectId: f?.id } });
    expect(g?.kind === "explicit-cartesian" && evaluateGraph2DExpression(g.expression.ast, { x: 1, a: 2 }))
      .toMatchObject({ ok: true, value: 1 });
    const initial = resolveGraph2DConstructions(document).objects;
    expect(initial.find(item => item.label === "A")?.point).toEqual({ x: 1, y: -1 });
    expect(initial.find(item => item.label === "T")?.direction?.y).toBeCloseTo(1);
    const normal = initial.find(item => item.label === "N");
    const curvature = initial.find(item => item.label === "K");
    expect(normal).toMatchObject({ kind: "normal", state: "ready", point: { x: 1, y: -1 } });
    expect(Math.hypot(normal!.direction!.x, normal!.direction!.y)).toBeGreaterThan(0);
    expect(normal!.direction!.x + normal!.direction!.y).toBeCloseTo(0);
    expect(curvature).toMatchObject({ kind: "curvature", state: "ready", confidence: "approximate",
      measurement: { quantity: "signed-curvature", convention: "increasing-x", certifiedErrorBound: null } });
    expect(curvature?.measurement?.value).toBeCloseTo(6 / Math.pow(2, 1.5));
    expect(initial.find(item => item.label === "C")?.circle?.radius).toBeCloseTo(Math.SQRT2 / 3);
    expect(initial.find(item => item.label === "I")?.integral?.value).toBeCloseTo(0);
    const roots = initial.find(item => item.label === "R")?.roots;
    expect(roots).toHaveLength(3);
    expect(roots?.[0]?.x).toBeCloseTo(-Math.SQRT2);
    expect(roots?.[2]?.x).toBeCloseTo(Math.SQRT2);

    adapter.commitMathInput("a = -1");
    const updated = resolveGraph2DConstructions(adapter.document()).objects;
    expect(updated.find(item => item.label === "A")?.point).toEqual({ x: 1, y: 2 });
    expect(updated.find(item => item.label === "T")?.direction?.y).toBeCloseTo(4);
    const updatedNormal = updated.find(item => item.label === "N");
    expect(updatedNormal).toMatchObject({ id: normal?.id, state: "ready", point: { x: 1, y: 2 } });
    expect(updatedNormal!.direction!.x + 4 * updatedNormal!.direction!.y).toBeCloseTo(0);
    const updatedCurvature = updated.find(item => item.label === "K");
    expect(updatedCurvature).toMatchObject({ id: curvature?.id, state: "ready" });
    expect(updatedCurvature?.measurement?.value).toBeCloseTo(6 / Math.pow(17, 1.5));
    expect(updated.find(item => item.label === "R")?.roots).toEqual([{ x: 0, y: 0 }]);
    const updatedSource = adapter.document().source;
    adapter.commitMathInput("f(x) = x² + 2x");
    const editedDerivative = adapter.document().source.objects.find(item => item.id === g?.id);
    expect(editedDerivative?.kind === "explicit-cartesian" &&
      evaluateGraph2DExpression(editedDerivative.expression.ast, { x: 2, a: -1 }))
      .toMatchObject({ ok: true, value: 6 });
    expect(adapter.undo()?.source).toEqual(updatedSource);
    expect(adapter.undo()?.source).toEqual(document.source);
    expect(adapter.redo()?.source.variables[0]?.value).toBe(-1);
  });

  it("keeps every registered command example executable and validates point-source relations", () => {
    const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("math-input-registry"));
    adapter.commitMathInput("a = 2");
    adapter.commitMathInput("f(x) = x^3 - a*x");
    expect(new Set(GRAPH2D_MATH_INPUT_COMMANDS.map(command => command.name)).size)
      .toBe(GRAPH2D_MATH_INPUT_COMMANDS.length);
    for (const command of GRAPH2D_MATH_INPUT_COMMANDS) {
      expect(parseGraph2DMathInput(adapter.document(), command.example)).toMatchObject({ ok: true });
      adapter.commitMathInput(command.example);
    }
    const before = adapter.document();
    const history = adapter.exportReplay().transactions.length;
    expect(parseGraph2DMathInput(before, "N2 = normal(A, f)"))
      .toMatchObject({ ok: true, dependencies: ["A", "f"] });
    expect(() => adapter.commitMathInput("N2 = Normal(A, g)")).toThrow(/function that the point is on/i);
    expect(() => adapter.commitMathInput("K2 = Curvature(missing, f)")).toThrow(/unknown saved point/i);
    expect(() => adapter.commitMathInput("N2 = Normal(A)")).toThrow(/expects 2 argument/i);
    expect(() => adapter.commitMathInput("K(x) = Curvature(A, f)")).toThrow(/name without/i);
    expect(adapter.document()).toEqual(before);
    expect(adapter.exportReplay().transactions).toHaveLength(history);
  });

  it("maps errors through notation, resolves scalar dependencies, and rejects invalid input atomically", () => {
    const adapter = new Graph2DCommandAdapter(createEmptyGraph2DDocument("math-input-errors"));
    adapter.commitMathInput("a = 2");
    const preview = parseGraph2DMathInput(adapter.document(), "b = π + 2a");
    expect(preview).toMatchObject({ ok: true, dependencies: ["a"] });
    adapter.commitMathInput("b = π + 2a");
    const before = adapter.document();
    expect(before.source.variables[1]?.value).toBeCloseTo(Math.PI + 4);
    const draft = "f(x) = π×x³ − missing";
    const diagnostic = parseGraph2DMathInput(before, draft);
    expect(!diagnostic.ok && draft.slice(diagnostic.diagnostic.span.start, diagnostic.diagnostic.span.end)).toBe("missing");
    expect(() => adapter.commitMathInput("a = b")).toThrow(/cycle/i);
    expect(() => adapter.commitMathInput("A = Point(missing, 1)")).toThrow(/unknown explicit function/i);
    expect(() => adapter.commitMathInput("a = 1; b = 2")).toThrow();
    expect(adapter.document()).toEqual(before);
    expect(adapter.exportReplay().transactions).toHaveLength(2);
  });
});
