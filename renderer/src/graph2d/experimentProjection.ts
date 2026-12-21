import {
  structuralHash,
  type Graph2DDocument,
  type Graph2DAuthoringAction,
  type Graph2DParametricDraft,
} from "@math3d/core";
import { experiment, type Experiment } from "../kernel/experiment";
export const sourceKey = (doc: Graph2DDocument) =>
  [doc.identity.id, doc.identity.revision, doc.identity.structuralHash].join(
    "/",
  );
export function verifyStudy(doc: Graph2DDocument, run: Experiment) {
  const source = sourceKey(doc);
  if (source !== run.source) throw Error("Graph changed. Recompute first.");
  const fresh = experiment(run.command, source);
  if (
    run.hash !== fresh.hash ||
    structuralHash(run.data) !== structuralHash(fresh.data)
  )
    throw Error("Mismatched study result.");
  return fresh.data;
}
const style = {
  color: "#087c82",
  lineWidth: 2,
  lineStyle: "solid" as const,
  visible: true,
};
const domain = { min: 0, max: 2 * Math.PI, includeMin: true, includeMax: true };
export function studyDraft(
  doc: Graph2DDocument,
  run: Experiment,
): Graph2DAuthoringAction {
  const d = verifyStudy(doc, run);
  const labOrigin = {
    source: run.command,
    iterator: "t",
    layer: 0,
    control: null,
    evidence: run.hash,
    sourceKey: run.source,
  };
  if (d.kind === "cubic") {
    const expression = "y^2-(x^3+(" + d.a + ")*x+(" + d.b + "))";
    return {
      type: "create-implicit",
      draft: {
        label: "Real cubic",
        expression,
        domain: { ...domain, min: -4, max: 4 },
        yDomain: { ...domain, min: -10, max: 10 },
        style,
        labOrigin: { ...labOrigin, iterator: "x" },
      },
    };
  }
  const draft: Graph2DParametricDraft = {
    label: d.kind === "ring" ? "Torus profile" : "Circular streamline",
    style,
    domain,
    labOrigin,
    xExpression: (d.kind === "ring" ? d.R + "+" : "") + d.r + "*cos(t)",
    yExpression: (d.kind === "rotation" ? d.orientation : 1) * d.r + "*sin(t)",
  };
  return { type: "create-parametric", draft };
}
