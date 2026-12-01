import { useState, type FormEvent } from "react";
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

export const SURFACE_HANDBOOK_URL_KEY = "math3d.surface-handbook-url.v1";

function parseHandbookBase(value?: string | null): URL | null {
  const text = value?.trim();
  if (!text || !URL.canParse(text)) return null;
  const url = new URL(text);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
  url.pathname = url.pathname.replace(/\/*$/, "/");
  return url;
}

function readLocalHandbookUrl(): string {
  try {
    return globalThis.localStorage?.getItem(SURFACE_HANDBOOK_URL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function SurfaceFormulaReference({ field, representation }: {
  field: SurfaceCurvatureScalar;
  representation: SurfaceRepresentation;
}) {
  const [handbookUrl, setHandbookUrl] = useState(readLocalHandbookUrl);
  const [message, setMessage] = useState("");

  function saveHandbookUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const raw = String(new FormData(event.currentTarget).get("handbook-url") ?? "").trim();
    const base = parseHandbookBase(raw);
    if (raw && !base) {
      setMessage("Enter an HTTPS handbook URL without sign-in details, a query, or a page fragment.");
      return;
    }
    const value = base?.href ?? "";
    setHandbookUrl(value);
    try {
      if (value) localStorage.setItem(SURFACE_HANDBOOK_URL_KEY, value);
      else localStorage.removeItem(SURFACE_HANDBOOK_URL_KEY);
      setMessage(value ? "Handbook URL saved on this device." : "Custom handbook URL cleared.");
    } catch {
      setMessage("The setting applies to this session only.");
    }
  }

  if (representation === "mesh-backed") return null;

  const formulaId = representation === "implicit" && (field === "K" || field === "H")
    ? "F-GEO-006-04" : formulaByField[field];
  if (!formulaId) return null;
  const formula = snapshot.formulas[formulaId];
  const base = parseHandbookBase(handbookUrl) ?? parseHandbookBase(import.meta.env.VITE_SURFACE_HANDBOOK_URL);
  const url = base ? new URL(formula.theoryPath, base) : null;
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
    {url && <a href={url.href} target="_blank" rel="noopener noreferrer">Read the handbook derivation</a>}
    <details className="surface-report-handbook-settings">
      <summary>Handbook URL</summary>
      <form onSubmit={saveHandbookUrl}>
        <label>Handbook home URL <input name="handbook-url" type="url" defaultValue={handbookUrl}
          placeholder={base?.href ?? "https://…"} /></label>
        <button type="submit">Save URL</button>
      </form>
      {message && <p role="status">{message}</p>}
    </details>
  </details>;
}
