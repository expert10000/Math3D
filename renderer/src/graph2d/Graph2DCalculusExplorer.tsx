import { useCallback, useEffect, useRef, useState } from "react";
import type { Graph2DCalculusPreview, Graph2DDocument, Graph2DExplicitObject } from "@math3d/core";
import { Graph2DApproximationLab } from "./Graph2DApproximationLab";
import { Graph2DDifferentialGeometryLab, Graph2DSecantLab } from "./Graph2DCalculusDifferentialLabs";
import { Graph2DNativeRootLab } from "./Graph2DNativeRootLab";
import { Graph2DIntegrationLab } from "./Graph2DIntegrationLab";
import type { CalculusLabProps } from "./graph2dCalculusControls";

const labs = [
  { id: "approximation", label: "Approximation", component: Graph2DApproximationLab },
  { id: "integral", label: "Integral", component: Graph2DIntegrationLab },
  { id: "differential", label: "Differential", component: Graph2DSecantLab },
  { id: "geometry", label: "Geometry", component: Graph2DDifferentialGeometryLab },
  { id: "roots", label: "Roots", component: Graph2DNativeRootLab },
] as const;
export type CalculusPlotState = Readonly<{ objectId: string; sourceHash: string; preview: Graph2DCalculusPreview;
  onBoundaryDrag?: Parameters<CalculusLabProps["onPreview"]>[1] }>;

export function Graph2DCalculusExplorer({ document, onPreview, onSelect, onDemo, onClose }: {
  document: Graph2DDocument;
  onPreview: (plot: CalculusPlotState | null) => void;
  onSelect?: (id: string) => void;
  onDemo?: (name: "taylor" | "integration") => void;
  onClose: () => void;
}) {
  const [lab, setLab] = useState<(typeof labs)[number]["id"]>("approximation");
  const [preferredId, setPreferredId] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const functions = document.source.objects.filter((entry): entry is Graph2DExplicitObject => entry.kind === "explicit-cartesian");
  const object = functions.find(item => item.id === document.selection.objectId) ??
    functions.find(item => item.id === preferredId) ?? functions[0];
  const objectId = object?.id, sourceHash = document.identity.structuralHash;
  const publish = useCallback<CalculusLabProps["onPreview"]>((preview, onBoundaryDrag) => {
    onPreview(objectId && preview ? { objectId, sourceHash, preview, onBoundaryDrag } : null);
  }, [objectId, sourceHash, onPreview]);
  useEffect(() => {
    heading.current?.focus();
    heading.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  const Component = labs.find(item => item.id === lab)!.component;
  return <section className="graph2d-tools-panel graph2d-calculus-explorer" aria-label="Calculus Explorer"
    data-testid="graph2d-calculus-explorer" onKeyDown={event => {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
    }}>
    <header><h2 tabIndex={-1} ref={heading}>Calculus Explorer</h2>
      <button type="button" aria-label="Close Calculus Explorer" onClick={onClose}>Close</button></header>
    <div className="graph2d-calculus-buttons" role="group" aria-label="Calculus section">
      {labs.map(item => <button key={item.id} type="button" aria-pressed={lab === item.id}
        onClick={() => setLab(item.id)}>{item.label}</button>)}
    </div>
    {object ? <>
      <label className="graph2d-calculus-field">Source function<select value={object.id}
        onChange={event => { setPreferredId(event.target.value); onSelect?.(event.target.value); }}>
        {functions.map(item => <option key={item.id} value={item.id}>{item.label}(x)</option>)}
      </select></label>
      <p className="graph2d-calculus-formula"><code>{object.label}(x) = {object.expression.source}</code></p>
      {!document.display.objects.some(item => item.objectId === object.id && item.visible) &&
        <p className="graph2d-calculus-note">Show the source function to see its calculus overlays.</p>}
      <Component key={`${lab}:${object.id}`} document={document} object={object} onPreview={publish} />
    </> : <>
      <p>Add an explicit function in the Graph input bar or start from an example.</p>
      {onDemo && <div className="graph2d-calculus-buttons">
        <button type="button" onClick={() => { setLab("approximation"); onDemo("taylor"); }}>Try sin(x)</button>
        <button type="button" onClick={() => { setLab("integral"); onDemo("integration"); }}>Try x²</button>
      </div>}
    </>}
  </section>;
}
