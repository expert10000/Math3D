import { useState } from "react";
import { createGraphComplexLabDocument, type ComplexAnalysisDocument,
  type Graph2DDocument, type GraphComplexLabBranch } from "@math3d/core";
import { Graph2DComplexMappingPanel } from "./Graph2DComplexMappingPanel";
import "./graph2dScienceLabs.css";

export type GraphComplexView = "color" | "conformal" | "branch" | "contour";
const examples = {
  polynomial: { label: "Polynomial", expression: "z^3-1", branch: "none", unitCircle: false },
  mobius: { label: "Möbius transformation", expression: "(z-1)/(z+1)", branch: "none", unitCircle: false },
  root: { label: "Square-root surface", expression: "sqrt(z)", branch: "sqrt", unitCircle: false },
  logarithm: { label: "Logarithm sheets", expression: "log(z)", branch: "log", unitCircle: false },
  reciprocal: { label: "Reciprocal and unit circle", expression: "1/z", branch: "none", unitCircle: true },
} as const;

export function Graph2DComplexFunctionExplorer({ document, onOpen, onPlace, onClose }: {
  document: Graph2DDocument;
  onOpen?: (target: ComplexAnalysisDocument | null, view: GraphComplexView) => void;
  onPlace?: (target: ComplexAnalysisDocument) => void;
  onClose(): void;
}) {
  const [recipe, setRecipe] = useState<{ expression: string; branch: GraphComplexLabBranch; unitCircle: boolean }>(examples.polynomial);
  const [example, setExample] = useState<keyof typeof examples | "custom">("polynomial");
  const [error, setError] = useState("");
  const object = document.source.objects.find(item => item.id === document.selection.objectId);
  const compatible = object?.kind === "parametric" || object?.kind === "explicit-cartesian" ||
    object?.kind === "point-series" && object.origin?.component === "real" && !!object.origin.slice;
  const open = (view: GraphComplexView, current = false) => {
    try { onOpen?.(current ? null : createGraphComplexLabDocument(recipe), view); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)); }
  };
  return <aside id="graph2d-complex-explorer" className="graph2d-tools-panel graph2d-science-lab" aria-label="Complex Function Explorer" data-testid="graph2d-complex-explorer">
    <header><h2>Complex Function Explorer</h2><button type="button" onClick={onClose}>Close explorer</button></header>
    <div className="graph2d-science-lab__form">
      <label>Example<select value={example} onChange={event => {
        const name = event.currentTarget.value as keyof typeof examples | "custom";
        setExample(name); if (name !== "custom") setRecipe(examples[name]); setError("");
      }}>
        <option value="custom">Custom</option>
        {Object.entries(examples).map(([id, entry]) => <option key={id} value={id}>{entry.label}</option>)}
      </select></label>
      <label>Function f(z)<input value={recipe.expression} maxLength={2048} onChange={event => {
        const expression = event.currentTarget.value;
        setRecipe(previous => ({ ...previous, expression })); setExample("custom"); setError("");
      }} /></label>
      <label>Branch model<select value={recipe.branch} onChange={event => {
        const branch = event.currentTarget.value as GraphComplexLabBranch;
        setRecipe(previous => ({ ...previous, branch })); setExample("custom");
      }}>
        <option value="none">Single-valued</option><option value="sqrt">Square root</option><option value="log">Logarithm</option>
      </select></label>
    </div>
    <label className="graph2d-science-lab__option">
      <input type="checkbox" checked={recipe.unitCircle} onChange={event => {
        const unitCircle = event.currentTarget.checked;
        setRecipe(previous => ({ ...previous, unitCircle })); setExample("custom"); setError("");
      }} />
      Include a unit circle when opening a function
    </label>
    <div className="graph2d-science-lab__actions">
      <button type="button" disabled={!onOpen} onClick={() => open("color")}>Domain coloring</button>
      <button type="button" disabled={!onOpen} onClick={() => open("conformal")}>Conformal map</button>
      <button type="button" disabled={!onOpen || recipe.branch === "none"} onClick={() => open("branch")}>Riemann surfaces</button>
      <button type="button" disabled={!onOpen} onClick={() => open("contour")}>Contour integration</button>
      <button type="button" disabled={!onOpen} onClick={() => open("color", true)}>Open current Complex function</button>
    </div>
    <small>These views open the native Complex Analysis or Complex Map workspace with the same function and branch model.</small>
    {error && <p role="alert">{error}</p>}
    {compatible ? <details>
      <summary>Use the selected Graph as a contour</summary>
      <Graph2DComplexMappingPanel document={document} functionLabel={`${recipe.expression} · ${recipe.branch === "none" ? "single-valued" : recipe.branch}`}
        configureTarget={contour => createGraphComplexLabDocument(recipe, contour)} onPlace={onPlace} />
    </details> : <small>Select a parametric path or paired Graph functions to supply a contour.</small>}
  </aside>;
}
