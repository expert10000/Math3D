import { useEffect, useId, useMemo, useState } from "react";
import { FiniteSelfMapPanel } from "./FiniteSelfMapPanel";
import { FiniteTopologyTransfer } from "./FiniteTopologyTransfer";
import { buildFiniteOrderComplexDiagram, previewFiniteOrderComplex } from "./finiteOrderComplex";
import { finiteSubsetCount, finiteSubsetLattice, formatFiniteSubset, generateFiniteTopology, normalizeFiniteFamily, parseFiniteUniverse, validateFiniteTopology, type ClosureWitness } from "./finiteTopology";
import type { FundamentalDiagram } from "./types";

const STORAGE_KEY = "math3d.topology.openSets.v1";
type ExplorerState = { elements: string[]; family: number[] };
type DiagramHighlight = { kind: "counterexample"; witness: ClosureWitness } | { kind: "neighborhood"; mask: number };
const initialState = (): ExplorerState => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved && Array.isArray(saved.elements) && saved.elements.every((label: unknown) => typeof label === "string")) {
      const elements = parseFiniteUniverse(saved.elements.join(","));
      if (elements.length === saved.elements.length) return { elements, family: normalizeFiniteFamily(elements.length, saved.family) };
    }
  } catch { /* An unavailable or invalid workspace preference uses the example. */ }
  return { elements: ["a", "b", "c"], family: Array.from({ length: 8 }, (_, mask) => mask) };
};
const card = { padding: 12, border: "1px solid #cbd5e1", borderRadius: 10, background: "#fff" };

export const OpenSetsExplorer = ({ onBuildOrderComplex }: { onBuildOrderComplex?: (diagram: FundamentalDiagram) => void }) => {
  const [state, setState] = useState(initialState);
  const { elements, family } = state;
  const [draft, setDraft] = useState(() => elements.join(", "));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<DiagramHighlight | null>(null);
  const [buildError, setBuildError] = useState<{ source: ExplorerState; message: string } | null>(null);
  const witnessHighlight = highlight?.kind === "counterexample" ? highlight.witness : null;
  const neighborhoodHighlight = highlight?.kind === "neighborhood" ? highlight.mask : null;
  const neighborhoodsHeadingId = useId();
  const orderComplexHeadingId = useId();
  const count = finiteSubsetCount(elements.length), full = count - 1;
  const selected = useMemo(() => new Set(family), [family]);
  const validation = useMemo(() => validateFiniteTopology(elements.length, family), [elements.length, family]);
  const orderComplex = useMemo(() => previewFiniteOrderComplex(validation), [validation]);
  const neighborhoods = validation.minimalNeighborhoods;
  const lattice = useMemo(() => finiteSubsetLattice(elements.length), [elements.length]);
  const compact = elements.length > 3 || elements.some((entry) => entry.length > 2);
  const label = (mask: number) => mask === full && mask === 0 ? "∅ = X" : mask === full ? `X = ${formatFiniteSubset(elements, mask)}` : formatFiniteSubset(elements, mask);
  useEffect(() => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* Exploration remains usable without storage. */ } }, [state]);
  const update = (next: number[], message: string | null = null) => { setState({ elements, family: normalizeFiniteFamily(elements.length, next) }); setHighlight(null); setNotice(message); };
  const toggle = (mask: number) => update(selected.has(mask) ? family.filter((entry) => entry !== mask) : [...family, mask]);
  const points = new Map<number, { x: number; y: number }>();
  const width = Math.max(640, ...lattice.levels.map((level) => level.length * 82));
  const height = Math.max(200, elements.length * 82 + 90);
  lattice.levels.forEach((level, rank) => level.forEach((mask, i) => points.set(mask, { x: width * (i + 1) / (level.length + 1), y: height - 45 - rank * 82 })));
  const color = (mask: number) => {
    if (neighborhoodHighlight === mask) return "#6d28d9";
    if (witnessHighlight?.missing === mask) return "#b91c1c";
    if (witnessHighlight?.left === mask) return "#1d4ed8";
    if (witnessHighlight?.right === mask) return "#a16207";
    return selected.has(mask) ? "#0f766e" : "#64748b";
  };
  const closureCard = (name: "union" | "intersection", title: string, operation: string) => {
    const result = validation[name], witness = result.witness;
    const identity = name === "union" ? 0 : full;
    const identityPresent = selected.has(identity);
    const holds = result.holds && identityPresent;
    return <section style={card} data-testid={`topology-open-sets-${name}`}>
      <strong>{holds ? "✓" : "✗"} {title}</strong>
      <div>{result.holds ? "Closed for every pair of selected sets." : `${result.violations} violating unordered pair(s).`}</div>
      {!identityPresent && <div>The empty {name === "union" ? "union" : "intersection"} is {label(identity)}, which is missing from T.</div>}
      {witness && <div style={{ marginTop: 6 }}>
        <div>{label(witness.left)} {operation} {label(witness.right)} = {label(witness.missing)} ∉ T</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
          <button type="button" onClick={() => setHighlight({ kind: "counterexample", witness })}>Show counterexample</button>
          <button type="button" onClick={() => update([...family, witness.missing], "Added the missing set. All axioms were checked again.")}>Add missing set</button>
        </div>
      </div>}
    </section>;
  };
  return <div data-testid="topology-open-sets-explorer" style={{ display: "grid", gap: 12, fontSize: 13, color: "#0f172a" }}>
    <header><h2 style={{ margin: 0 }}>Open Sets &amp; Topologies Explorer</h2><p>Construct a family T ⊆ P(X). Toggle subsets to propose which sets are open, then inspect the three topology axioms.</p></header>
    <section style={card}>
      <form onSubmit={(event) => {
        event.preventDefault();
        try {
          const next = parseFiniteUniverse(draft);
          setState({ elements: next, family: [...new Set([0, finiteSubsetCount(next.length) - 1])] });
          setError(null); setHighlight(null); setNotice("Applied the universe and started its indiscrete topology.");
        } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
      }} style={{ display: "flex", alignItems: "end", gap: 8, flexWrap: "wrap" }}>
        <label style={{ display: "grid", gap: 4 }}>Universe elements (comma-separated, 0–6)
          <input aria-label="Universe elements" value={draft} maxLength={160} onChange={(event) => setDraft(event.target.value)} placeholder="a, b, c" />
        </label>
        <button type="submit">Apply universe</button>
      </form>
      {error && <div role="alert" style={{ color: "#b91c1c" }}>{error} The current universe is unchanged.</div>}
      <p data-testid="topology-open-sets-universe">X = {elements.length ? `{${elements.join(", ")}}` : "∅"} · |P(X)| = {count}</p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button type="button" onClick={() => update([...new Set([0, full])])}>Indiscrete</button>
        <button type="button" onClick={() => update([...new Set([0, ...(elements.length ? [1] : []), ...(elements.length > 1 ? [3] : []), full])])}>Example</button>
        <button type="button" onClick={() => update(Array.from({ length: count }, (_, mask) => mask))}>Discrete</button>
        <button type="button" onClick={() => update([])}>Clear family</button>
        <button type="button" onClick={() => {
          const completed = generateFiniteTopology(elements.length, family);
          update(completed, `Added ${completed.length - family.length} set(s) to form the smallest topology containing the proposed family.`);
        }}>Complete to smallest topology</button>
      </div>
    </section>
    <FiniteTopologyTransfer state={state} onImport={(next) => {
      setState(next); setDraft(next.elements.join(", ")); setError(null); setHighlight(null);
      setNotice("Imported the proposed family; its topology axioms were checked again.");
    }} />
    <section role="status" aria-live="polite" data-testid="topology-open-sets-verdict" style={{ ...card, background: validation.valid ? "#ecfdf5" : "#fff7ed" }}>
      <strong>{validation.valid ? "Valid topology" : "Not a topology"}</strong> · {family.length} of {count} subsets selected.
      <div>{validation.valid ? "All three axioms hold. This finite family defines a topology on X." : "Inspect a failed axiom below for an explicit counterexample."}</div>
      {notice && <div>{notice}</div>}
    </section>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 8 }}>
      <section style={card} data-testid="topology-open-sets-required"><strong>{validation.missingRequired.length ? "✗" : "✓"} Empty set and whole space</strong>
        <div>{validation.missingRequired.length ? `${validation.missingRequired.map(label).join(" and ")} must belong to T.` : "∅ ∈ T and X ∈ T."}</div>
        {validation.missingRequired.map((mask) => <button key={mask} type="button" onClick={() => update([...family, mask])}>Add {label(mask)}</button>)}
      </section>
      {closureCard("union", "Arbitrary unions", "∪")}
      {closureCard("intersection", "Finite intersections", "∩")}
    </div>
    <section style={card}><h3 style={{ marginTop: 0 }}>Choose open subsets</h3>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 6 }}>
        {lattice.levels.flat().map((mask) => <button type="button" key={mask} data-testid={`topology-open-subset-${mask}`} aria-pressed={selected.has(mask)} onClick={() => toggle(mask)}
          style={{ padding: 8, textAlign: "left", border: `2px solid ${color(mask)}`, borderRadius: 8, background: selected.has(mask) ? "#ccfbf1" : "#fff", overflowWrap: "anywhere" }}>
          {selected.has(mask) ? "✓ " : "○ "}{compact ? `S${mask} · ` : ""}{label(mask)}
        </button>)}
      </div>
    </section>
    {neighborhoods && <section style={card} aria-labelledby={neighborhoodsHeadingId}>
      <h3 id={neighborhoodsHeadingId} style={{ marginTop: 0 }}>Minimal open neighborhoods</h3>
      <p><strong>{neighborhoods.isT0 ? "T₀" : "Not T₀"}</strong> · {neighborhoods.isT0
        ? "Every pair of distinct points can be distinguished by an open set."
        : "Points in a shared row belong to exactly the same open sets."}</p>
      {neighborhoods.groups.length ? <>
        <p>Intersect all open sets containing a point to get its smallest open neighborhood. Every open set is a union of these neighborhoods.</p>
        <table style={{ width: "100%", textAlign: "left", overflowWrap: "anywhere" }}>
          <thead><tr><th scope="col">Points</th><th scope="col">Smallest open neighborhood</th></tr></thead>
          <tbody>{neighborhoods.groups.map(({ points, neighborhood }) => (
            <tr key={neighborhood}>
              <th scope="row">{formatFiniteSubset(elements, points)}</th>
              <td><button type="button" aria-pressed={neighborhoodHighlight === neighborhood}
                onClick={() => setHighlight(neighborhoodHighlight === neighborhood ? null : { kind: "neighborhood", mask: neighborhood })}>
                Show neighborhood {label(neighborhood)}
              </button></td>
            </tr>
          ))}</tbody>
        </table>
        <div role="status">{neighborhoodHighlight !== null && <>Highlighted {label(neighborhoodHighlight)} in the subset diagram.</>}</div>
      </> : <p>The universe has no points.</p>}
    </section>}
    <section style={card} aria-labelledby={orderComplexHeadingId}>
      <h3 id={orderComplexHeadingId} style={{ marginTop: 0 }}>Order complex</h3>
      {orderComplex.kind === "invalid" && <p>Complete a valid topology to build its order complex.</p>}
      {orderComplex.kind === "higher-dimensional" && <>
        <p>The longest strict chain requires a {orderComplex.dimension}-simplex. The editable order complex supports dimension at most two.</p>
        <p>{orderComplex.longestChain.map(({ points }) => formatFiniteSubset(elements, points)).join(" < ")}</p>
      </>}
      {orderComplex.kind === "ready" && <>
        <p>Each vertex represents one class of indistinguishable points. Strict chains of classes give the simplices.</p>
        <p data-testid="topology-order-complex-counts">
          {orderComplex.classes.length} {orderComplex.classes.length === 1 ? "vertex" : "vertices"} ·{" "}
          {orderComplex.edges.length} {orderComplex.edges.length === 1 ? "edge" : "edges"} ·{" "}
          {orderComplex.triangles.length} {orderComplex.triangles.length === 1 ? "triangle" : "triangles"}
        </p>
        {orderComplex.classes.length > 0 && <ul aria-label="Order complex vertices" style={{ overflowWrap: "anywhere" }}>
          {orderComplex.classes.map(({ id, points }) => <li key={id}>{id} = {formatFiniteSubset(elements, points)}</li>)}
        </ul>}
        <p>Building replaces the editable source in one undoable edit and opens Algebra View.</p>
        {!onBuildOrderComplex && <p>The editable workspace must finish loading before you can apply this preview.</p>}
      </>}
      <button type="button" disabled={!onBuildOrderComplex || orderComplex.kind !== "ready"} onClick={() => {
        if (!onBuildOrderComplex || orderComplex.kind !== "ready") return;
        try {
          onBuildOrderComplex(buildFiniteOrderComplexDiagram(elements, orderComplex));
        } catch (reason) {
          setBuildError({ source: state, message: reason instanceof Error ? reason.message : String(reason) });
        }
      }}>Build order complex</button>
      {buildError?.source === state && <div role="alert">{buildError.message}</div>}
      {validation.valid && <FiniteSelfMapPanel key={JSON.stringify(elements)} elements={elements} validation={validation} />}
    </section>
    <section style={card}><h3 style={{ marginTop: 0 }}>Subset inclusion diagram</h3>
      <p>Higher sets contain lower sets. Each line adds one element. Filled nodes belong to T; select a node to toggle it.</p>
      {witnessHighlight && <p data-testid="topology-open-sets-focus">Counterexample: blue A = {label(witnessHighlight.left)}, amber B = {label(witnessHighlight.right)}, red missing result = {label(witnessHighlight.missing)}.</p>}
      <div style={{ overflowX: "auto" }}>
        <svg data-testid="topology-open-sets-lattice" role="group" aria-label="Interactive subset inclusion diagram" viewBox={`0 0 ${width} ${height}`} style={{ width: "100%", minWidth: Math.min(width, 720), maxHeight: 640 }}>
          {lattice.edges.map(([a, b]) => <line key={`${a}-${b}`} x1={points.get(a)!.x} y1={points.get(a)!.y} x2={points.get(b)!.x} y2={points.get(b)!.y} stroke="#cbd5e1" strokeWidth={1.5} />)}
          {[...points].map(([mask, point]) => <g key={mask} role="button" tabIndex={0} aria-label={`Toggle ${label(mask)}`} aria-pressed={selected.has(mask)}
            onClick={() => toggle(mask)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(mask); } }} style={{ cursor: "pointer" }}>
            <title>{label(mask)}</title><rect x={point.x - 35} y={point.y - 20} width={70} height={40} rx={12} fill={selected.has(mask) ? "#ccfbf1" : "#fff"}
              stroke={color(mask)} strokeWidth={neighborhoodHighlight === mask || (witnessHighlight && [witnessHighlight.left, witnessHighlight.right, witnessHighlight.missing].includes(mask)) ? 4 : 2}
              strokeDasharray={neighborhoodHighlight === mask ? "5 2" : undefined} />
            <text x={point.x} y={point.y + 4} textAnchor="middle" fontSize={12} fill="#0f172a">{!compact ? mask === full ? "X" : formatFiniteSubset(elements, mask) : mask === 0 ? "∅" : mask === full ? "X" : `S${mask}`}</text>
          </g>)}
        </svg>
      </div>
      {compact ? <p>Compact S labels match the subset buttons above; hover or focus a node for its full set label.</p> : null}
    </section>
    <section style={card}><strong>Why pairwise checks are enough here</strong><p>For finite X, there are only finitely many distinct subsets. Any union of members reduces to a finite union, built from pairwise unions. Pairwise intersections give every nonempty finite intersection. Requiring ∅ handles the empty union; requiring X handles the empty intersection.</p><div>This explorer checks finite topologies directly. It does not infer a topology from the geometric realization of a cell complex.</div></section>
  </div>;
};
