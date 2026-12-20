import { parseGraph2DExpression } from "@math3d/core";
import type { Graph2DDomain, Graph2DParametricObject } from "@math3d/core";

/** Analytical reference inputs. See docs/graph2d-parametric-singularity-analysis-roadmap.md. */
export const singularityFixtures = [
  { id: "F01", x: "t^2-1", y: "t*(t^2-1)", bounds: [-2, 2], expected: "transverse", parameters: [-1, 1] },
  { id: "F02", x: "(t-.137)^2-1", y: "(t-.137)*((t-.137)^2-1)", bounds: [-2, 2], expected: "transverse", parameters: [-.863, 1.137] },
  { id: "F03", x: "t^2-1", y: "t*(t^2-1)^2", bounds: [-2, 2], expected: "tangential-touch", parameters: [-1, 1] },
  { id: "F04", x: "t^2-1", y: "t*(t^2-1)^3", bounds: [-2, 2], expected: "higher-order-contact", parameters: [-1, 1] },
  { id: "F05", x: "t^2-1", y: "t*(t^2-1)^4", bounds: [-2, 2], expected: "higher-order-contact", parameters: [-1, 1] },
  { id: "F06", x: "t^2", y: "t^3", bounds: [-1, 1], expected: "ordinary-cusp", parameters: [0] },
  { id: "F07", x: "2+3*(t-.137)^2", y: "-1+5*(t-.137)^3", bounds: [-1, 1], expected: "ordinary-cusp", parameters: [.137] },
  { id: "F08", x: "t^2", y: "t^5", bounds: [-1, 1], expected: "higher-cusp", parameters: [0] },
  { id: "F09", x: "t^3", y: "t^6", bounds: [-1, 1], expected: "stationary", parameters: [0] },
  { id: "F10", x: "t^2", y: "0", bounds: [-1, 1], expected: "retracing", parameters: [0] },
  { id: "F11", x: "t^2", y: "t^4", bounds: [-1, 1], expected: "retracing", parameters: [0] },
  { id: "F12", x: "t-sin(t)", y: "1-cos(t)", bounds: [-Math.PI, Math.PI], expected: "ordinary-cusp", parameters: [0] },
  { id: "F13", x: "cos(t)", y: "sin(t)", bounds: [0, 2*Math.PI], expected: "closure-seam", parameters: [] },
  { id: "F14", x: "cos(t)", y: "sin(t)", bounds: [0, 4*Math.PI], expected: "retracing", parameters: [] },
  { id: "F15", x: "t^2-1", y: "t*((t^2-1)^2+0.01)", bounds: [-2, 2], expected: "near-miss", parameters: [] },
  { id: "F16", x: "t*(t^2-1)", y: "t^2*(t^2-1)", bounds: [-2, 2], expected: "triple-visit", parameters: [-1, 0, 1] },
  { id: "F17", x: "t^2*(t-1)", y: "t^3*(t-1)", bounds: [-.5, 1.5], expected: "mixed-branch", parameters: [0, 1] },
  { id: "F18", x: "t", y: "t^3", bounds: [-1, 1], expected: "regular", parameters: [] },
  { id: "F19", x: "t^2-1", y: "t*(t^2-1)^2+0/(t-1)", bounds: [-2, 2], expected: "domain-hole", parameters: [] },
  { id: "F20", x: "t", y: "abs(t)", bounds: [-1, 1], expected: "corner", parameters: [] },
  { id: "F21", x: "sin(t)", y: "sin(2*t)", bounds: [0, 2*Math.PI], expected: "seam-and-crossing", parameters: [0, Math.PI, 2*Math.PI] },
  { id: "F22", x: "t^2", y: "t^3", bounds: [0, 1], expected: "stationary-endpoint", parameters: [0] },
] as const;

export function singularityCurve(x: string, y: string, min = -2, max = 2,
  flags: Partial<Pick<Graph2DDomain, "includeMin" | "includeMax">> = {}): Graph2DParametricObject {
  const xx = parseGraph2DExpression(x, ["t"]), yy = parseGraph2DExpression(y, ["t"]);
  if (!xx.ok || !yy.ok) throw new Error("Invalid analytical fixture expression");
  return { id: "reference-curve", label: "Reference curve", kind: "parametric",
    xExpression: { source: x, variable: "t", ast: xx.ast }, yExpression: { source: y, variable: "t", ast: yy.ast },
    domain: { min, max, includeMin: true, includeMax: true, ...flags } };
}
