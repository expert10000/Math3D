import type { MeshFaceComponent } from "../mesh/meshFaceComponents";
import type { MeshComponentCrossings, MeshCrossingPair } from "../mesh/meshComponentCrossings";

export type MeshComponentCrossingsControls = {
  first?: MeshFaceComponent;
  second?: MeshFaceComponent;
  result: MeshComponentCrossings | null;
  highlight: MeshCrossingPair | null;
  running: boolean;
  error: string | null;
  self: boolean;
  selfCrossingsIncluded: boolean;
  onChoose: (side: "first" | "second", component: MeshFaceComponent) => void;
  onRun: () => void;
  onRunSelf: () => void;
  onIncludeSelfCrossings: () => void;
  onCancel: () => void;
  onInspect: (pair: MeshCrossingPair) => void;
  onClear: () => void;
};

export function MeshComponentCrossingsPanel({ components, selected, controls }: {
  components: readonly MeshFaceComponent[];
  selected?: MeshFaceComponent;
  controls: MeshComponentCrossingsControls;
}) {
  const { first, second, result, highlight, running, error, self, onChoose, onRun, onRunSelf, onCancel, onInspect, onClear } = controls;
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
      <button type="button" disabled={!selected || selected.faceCount < 2 || running} onClick={onRunSelf}>Check self-crossings</button>{" "}
      {running && <button type="button" onClick={onCancel}>Cancel crossing check</button>}
    </div>
    {self && <div>Within {label(selected)}</div>}
    {running && <div role="status">Checking component face pairs…</div>}
    {error && <div role="alert">{error}</div>}
    {result && <>
      <div role="status">
        {result.count.toLocaleString()} proper {result.count === 1 ? "crossing" : "crossings"} ·{" "}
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
      {result.count > result.examples.length && <div>Showing the first {result.examples.length} crossing pairs.</div>}
      {highlight && <button type="button" onClick={onClear}>Clear crossing highlight</button>}
      {self && <div><button type="button" disabled={controls.selfCrossingsIncluded} onClick={controls.onIncludeSelfCrossings}>
        {controls.selfCrossingsIncluded ? "Included in Mesh report" : "Include in Mesh report"}
      </button></div>}
      <div>Coplanar overlap and touch-only contact are outside this check.</div>
    </>}
  </section>;
}
