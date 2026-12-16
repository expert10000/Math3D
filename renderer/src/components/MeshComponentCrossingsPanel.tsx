import type { MeshFaceComponent } from "../mesh/meshFaceComponents";
import type { MeshComponentIntersectionResult, MeshFacePair } from "../mesh/meshComponentCrossings";

export type MeshComponentCrossingsControls = {
  first?: MeshFaceComponent;
  second?: MeshFaceComponent;
  result: MeshComponentIntersectionResult | null;
  highlight: MeshFacePair | null;
  running: boolean;
  error: string | null;
  self: boolean;
  selfCrossingsIncluded: boolean;
  onChoose: (side: "first" | "second", component: MeshFaceComponent) => void;
  onRun: () => void;
  onRunSelf: () => void;
  onRunCoplanarOverlaps: () => void;
  onIncludeSelfCrossings: () => void;
  onCancel: () => void;
  onInspect: (pair: MeshFacePair) => void;
  onClear: () => void;
};

export function MeshComponentCrossingsPanel({ components, selected, controls }: {
  components: readonly MeshFaceComponent[];
  selected?: MeshFaceComponent;
  controls: MeshComponentCrossingsControls;
}) {
  const { first, second, result, highlight, running, error, self, onChoose, onRun, onRunSelf, onCancel, onInspect, onClear } = controls;
  const checkingUnavailable = !selected || selected.faceCount < 2 || running;
  const overlaps = result && "kind" in result;
  const label = (component: MeshFaceComponent | undefined) =>
    component ? `Component ${components.indexOf(component) + 1}` : "Choose a component";
  return <section data-testid="mesh-component-crossings" style={{ display: "grid", gap: 5, marginTop: 6 }}>
    {components.length > 1 && <>
      <strong>Crossings between components</strong>
      <div>First · {label(first)} · Second · {label(second)}</div>
      {selected && <div>
        <button type="button" disabled={selected === first || selected === second}
          onClick={() => onChoose("first", selected)}>Use selected as first</button>{" "}
        <button type="button" disabled={selected === first || selected === second}
          onClick={() => onChoose("second", selected)}>Use selected as second</button>
      </div>}
      <div><button type="button" disabled={!first || !second || running} onClick={onRun}>Check crossings</button></div>
    </>}
    <div>
      <button type="button" disabled={checkingUnavailable} onClick={onRunSelf}>Check self-crossings</button>{" "}
      <button type="button" disabled={checkingUnavailable} onClick={controls.onRunCoplanarOverlaps}>Check coplanar overlaps</button>{" "}
      {running && <button type="button" onClick={onCancel}>Cancel crossing check</button>}
    </div>
    {self && <div>Within {label(selected)}</div>}
    {running && <div role="status">Checking component face pairs…</div>}
    {error && <div role="alert">{error}</div>}
    {result && <>
      <div role="status">
        {result.count.toLocaleString()} {overlaps
          ? `coplanar ${result.count === 1 ? "overlap" : "overlaps"}`
          : `proper ${result.count === 1 ? "crossing" : "crossings"}`} ·{" "}
        {result.complete ? "Coverage complete" : "Coverage incomplete (check limit reached)"}
        {" · "}{(result.resolvedPairs ?? result.checkedPairs).toLocaleString()} of {result.totalPairs.toLocaleString()}{" "}
        face pairs {result.resolvedPairs === undefined ? "checked" : "resolved"}
      </div>
      {result.examples.length > 0 && <ul style={{ margin: 0, maxHeight: 140, overflow: "auto", paddingInlineStart: 20 }}>
        {result.examples.map(pair => <li key={`${pair.firstFace}-${pair.secondFace}`}>
          <button type="button" aria-pressed={pair === highlight} onClick={() => onInspect(pair)}>
            f{pair.firstFace} × f{pair.secondFace}
          </button>
        </li>)}
      </ul>}
      {result.count > result.examples.length && <div>Showing the first {result.examples.length} {overlaps ? "overlapping" : "crossing"} pairs.</div>}
      {highlight && <button type="button" onClick={onClear}>{overlaps ? "Clear overlap highlight" : "Clear crossing highlight"}</button>}
      {self && !overlaps && <div><button type="button" disabled={controls.selfCrossingsIncluded} onClick={controls.onIncludeSelfCrossings}>
        {controls.selfCrossingsIncluded ? "Included in Mesh report" : "Include in Mesh report"}
      </button></div>}
      <div>{overlaps ? "Counts face pairs with positive-area coplanar overlap. Edge-only and point-only contact are excluded."
        : "Coplanar overlap and touch-only contact are outside this check."}</div>
    </>}
  </section>;
}
