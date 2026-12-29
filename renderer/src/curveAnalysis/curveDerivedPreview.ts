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
  const source = request.sources[0].curve;
  const check = (first: typeof source, mode: "self" | "pair", label: string) => {
    try {
      const scan = analyzeCurveContacts(first, offset, { mode, budget, tolerance });
      const hits = scan.contacts.filter(contact => contact.kind === "crossing" || contact.kind === "overlap" ||
        contact.kind === "tangent" || contact.kind === "singular-contact");
      for (const hit of hits.slice(0, 3)) {
        const description = mode === "self" ? `offset ${hit.kind} between` : `source–offset ${hit.kind} at`;
        warnings.push({ code: "offset-contact", parameter: mode === "self" ? hit.tA : hit.tB,
          message: `Possible ${description} t = ${Number(hit.tA.toPrecision(8))} and ${Number(hit.tB.toPrecision(8))} (separation ${hit.residual.toExponential(3)}, tolerance ${tolerance}).` });
      }
      if (hits.length > 3) warnings.push({ code: "offset-contact-coverage",
        message: `${label} lists 3 of ${hits.length} contact candidates. Narrow the source interval to inspect other branches.` });
      if (scan.coverageA < 1 || scan.coverageB < 1 || scan.samplingLimited || scan.warnings.some(warning => warning.includes("candidate limit"))) {
        warnings.push({ code: "offset-contact-coverage",
          message: `${label} contact coverage is incomplete at the ${budget}-sample limit. Other contacts may remain.` });
      }
    } catch (error) {
      warnings.push({ code: "offset-contact-coverage", message: `${label} contact scan unavailable. ${(error as Error).message}` });
    }
  };
  check(offset, "self", "Offset self");
  if (request.parameters?.distance === 0) {
    warnings.push({ code: "offset-contact", message: "A zero offset coincides with the source at regular parameters." });
  } else {
    check(source, "pair", "Source–offset");
  }
  return warnings.length ? { ...preview, status: "warning", warnings: [...preview.warnings, ...warnings] } : preview;
}
