import katex from "katex";
import type { SurfaceRepresentation } from "../surfaceAnalysis/contracts";
import snapshot from "../surfaceAnalysis/surfaceReference.snapshot.json";
import type { SurfaceCurvatureScalar } from "./SurfaceAnalysisWorkspacePanels";
import "katex/dist/katex.min.css";

const formulaByField: Partial<Record<SurfaceCurvatureScalar, keyof typeof snapshot.formulas>> = {
  K: "F-GEO-006-01",
  H: "F-GEO-006-02",
  k1: "F-GEO-006-03",
  k2: "F-GEO-006-03",
};

export function SurfaceFormulaReference({ field, representation }: {
  field: SurfaceCurvatureScalar;
  representation: SurfaceRepresentation;
}) {
  if (representation === "mesh-backed") return null;

  const formulaId = representation === "implicit" && (field === "K" || field === "H")
    ? "F-GEO-006-04" : formulaByField[field];
  if (!formulaId) return null;
  const formula = snapshot.formulas[formulaId];
  const base = import.meta.env.VITE_SURFACE_HANDBOOK_URL?.trim();
  const url = base?.startsWith("https://") && URL.canParse(base)
    ? new URL(formula.theoryPath, base.replace(/\/?$/, "/")) : null;
  const formulaMarkup = katex.renderToString(formula.latex, { throwOnError: false, trust: false });
  return <details className="surface-report-formula" data-testid="surface-report-formula">
    <summary>Formula reference · {formulaId}</summary>
    <p><strong>{formula.name}</strong> · Reference v{snapshot.version}</p>
    <div className="surface-report-formula-math" dangerouslySetInnerHTML={{ __html: formulaMarkup }} />
    <ul>{formula.conditions.map(condition => <li key={condition}>{condition}</li>)}</ul>
    {formula.orientation && <p>Handbook orientation: {formula.orientation}.</p>}
    {(formulaId === "F-GEO-006-01" || formulaId === "F-GEO-006-02") &&
      <p>E, F, G are the metric coefficients. e, f, g are normal components of the second derivatives, in uu, uv, vv order.</p>}
    <p>Compare signed curvatures using the same normal and shape operator convention. The report records its numerical method separately.</p>
    <ul>{formula.sources.map(source => <li key={source.title + source.locator}>{source.title} · {source.locator}</li>)}</ul>
    {url?.protocol === "https:" &&
      <a href={url.href} target="_blank" rel="noopener noreferrer">Read the handbook derivation</a>}
  </details>;
}
