import { previewDerivedCurve, type DerivedCurvePreview, type DerivedCurveRequest, type DerivedCurveWarning } from "@math3d/core";
import { analyzeCurveContacts } from "./curveNumericalWorkflows";

/** Review the actual evaluated offset when an author requests or regenerates a preview. */
export function inspectDerivedCurvePreview(request: DerivedCurveRequest): DerivedCurvePreview {
  const preview = previewDerivedCurve(request);
  const offset = preview.branches[0];
  if (request.operation !== "offset" || !offset) return preview;

  const warnings: DerivedCurveWarning[] = [];
  const budget = 129;
  const tolerance = request.parameters?.tolerance ?? 1e-5;
  try {
    const scan = analyzeCurveContacts(offset, offset, { mode: "self", budget, tolerance });
    const hit = scan.contacts.find(contact => contact.kind === "crossing" || contact.kind === "overlap" ||
      contact.kind === "tangent" || contact.kind === "singular-contact");
    if (hit) warnings.push({ code: "offset-contact", parameter: hit.tA,
      message: `Possible offset ${hit.kind} between t = ${Number(hit.tA.toPrecision(8))} and ${Number(hit.tB.toPrecision(8))} (separation ${hit.residual.toExponential(3)}, tolerance ${tolerance}).` });
    if (scan.coverageA < 1 || scan.samplingLimited || scan.warnings.some(warning => warning.includes("candidate limit"))) {
      warnings.push({ code: "offset-contact-coverage",
        message: `Offset contact coverage is incomplete at the ${budget}-sample limit. Other contacts may remain.` });
    }
  } catch (error) {
    warnings.push({ code: "offset-contact-coverage", message: `Offset contact scan unavailable. ${(error as Error).message}` });
  }
  return warnings.length ? { ...preview, status: "warning", warnings: [...preview.warnings, ...warnings] } : preview;
}
