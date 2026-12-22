import { GeometryEvidencePlot } from "../graph2d/GeometryEvidencePlot";
import { retainedPairs, type DiagnosticReport, type SearchStrategy } from "../graph2d/geometryEvidence";
import { GeometrySpatialPair } from "./GeometrySpatialPair";
import { useEffect, useRef, useState } from "react";
import {
  geometryClasses,
  maxGeometryPairs,
  advancedGeometryMethod,
  type SliceMesh,
  type MeshInput,
  type Graph2DAuthoringAction,
} from "@math3d/core";
import GeometryWorker from "../workers/meshGeometryWorker.ts?worker&inline";
import { GeometryPairPreview, type GeometryPlane } from "./GeometryPairPreview";
import { GeometryIssuePlot } from "../graph2d/GeometryIssuePlot";
import type { GeometryFilter } from "../graph2d/meshGeometrySeries";
import { saveMeshGeometryArchive, type GeometryState } from "../graph2d/meshGeometryArchive";
import type { ClosedMeshView } from "../graph2d/closedMeshArchive";
import { planeDownload } from "../graph2d/PlaneActions";
import { meshNumber } from "./ClosedMeshDiagnostics";
type Props = {
  live?: SliceMesh;
  mesh: MeshInput;
  view: ClosedMeshView;
  restored?: GeometryState;
  commit?: (a: Graph2DAuthoringAction) => void;
};
export function MeshGeometryPanel({ live, mesh, commit, view, restored }: Props) {
  const [budget, setBudget] = useState(restored?.report.budget ?? 100000),
    [report, setReport] = useState<DiagnosticReport | undefined>(restored?.report),
    [selected, setSelected] = useState(restored?.selected ?? ""),
    [plane, setPlane] = useState<GeometryPlane>(restored?.plane ?? "xy");
  const [filter, setFilter] = useState<GeometryFilter>(restored?.filter ?? "all"),
    [component, setComponent] = useState<number | null>(restored?.component ?? null);
  const previous = restored?.report.method === advancedGeometryMethod ? restored.report : undefined;
  const [strategy, setStrategy] = useState<SearchStrategy>(
    previous?.strategy ?? (restored ? "legacy" : "bvh"),
  );
  const [containment, setContainment] = useState(previous?.containment ?? true);
  const [pair, setPair] = useState(restored?.pair ?? "");
  const [relation, setRelation] = useState(restored?.relation ?? "");
  const [comparison, compare] = useState<
    Partial<
      Record<
        "sweep" | "bvh",
        { work: number; pruned: number; candidates: number; unresolved: number; complete: boolean }
      >
    >
  >({});
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const worker = useRef<Worker | null>(null);
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  const stop = () => {
    worker.current?.terminate();
    worker.current = null;
    setBusy(false);
  };
  function invalidate() {
    stop();
    setError("");
    setReport(undefined);
    setSelected("");
    setFilter("all");
    setComponent(null);
    setPair("");
    setRelation("");
  }
  function run() {
    invalidate();
    try {
      const w = new GeometryWorker();
      worker.current = w;
      setBusy(true);
      w.onmessage = ({ data }) => {
        if (worker.current !== w) return;
        stop();
        if (data.error) {
          setError(data.error);
          return;
        }
        const r = data.report as DiagnosticReport;
        setReport(r);
        const first = r.issues[0]?.id ?? "";
        setSelected(first);
        if (r.method === advancedGeometryMethod) {
          setPair(first || r.pairs[0]?.id || "");
          setRelation(r.relations[0]?.id ?? "");
          compare((old) => ({
            ...old,
            [r.strategy]: {
              work: r.examined,
              pruned: r.pruned,
              candidates: r.candidatePairs,
              unresolved: r.counts.unresolved,
              complete: r.complete,
            },
          }));
        }
      };
      w.onerror = () => {
        if (worker.current === w) {
          stop();
          setError("Geometric diagnostic worker failed");
        }
      };
      w.postMessage({ mesh, budget, strategy, containment });
    } catch (e) {
      stop();
      setError((e as Error).message);
    }
  }
  const advanced = report?.method === advancedGeometryMethod ? report : undefined;
  const issue = advanced ? retainedPairs(advanced).get(pair) : report?.issues.find((i) => i.id === selected);
  function selectIssue(id: string) {
    setSelected(id);
    setPair(id);
  }
  return (
    <details open={restored ? true : undefined}>
      <summary>Geometric mesh diagnostics</summary>
      <section aria-label="Geometric mesh diagnostics">
        <p>
          Check triangle intersections independently of the volume study. A bounded search cannot certify a
          solid.
        </p>
        <label>
          Search strategy{" "}
          <select
            aria-label="Geometry strategy"
            disabled={busy}
            value={strategy}
            onChange={(e) => {
              invalidate();
              setStrategy(e.target.value as SearchStrategy);
            }}
          >
            <option value="bvh">BVH · hierarchical</option>
            <option value="sweep">Sweep · by X</option>
            <option value="legacy">Legacy · nonadjacent only</option>
          </select>
        </label>
        {strategy !== "legacy" && (
          <label>
            <input
              type="checkbox"
              checked={containment}
              disabled={busy}
              onChange={(e) => {
                invalidate();
                compare({});
                setContainment(e.target.checked);
              }}
            />
            Probe component containment
          </label>
        )}
        {strategy !== "legacy" && Object.keys(comparison).length > 0 && (
          <table aria-label="Strategy comparison">
            <caption>Same mesh and budget · sweep checks face boxes, BVH visits node pairs</caption>
            <thead>
              <tr>
                <th>Method</th>
                <th>Work</th>
                <th>Pruned</th>
                <th>Candidates</th>
                <th>Unresolved</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(comparison).map(([name, v]) => (
                <tr key={name}>
                  <td>
                    {name}
                    {!v.complete ? " (partial)" : ""}
                  </td>
                  <td>{v.work}</td>
                  <td>{v.pruned}</td>
                  <td>{v.candidates}</td>
                  <td>{v.unresolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <label>
          Pair search budget{" "}
          <select
            aria-label="Geometric pair budget"
            value={budget}
            disabled={busy}
            onChange={(e) => {
              invalidate();
              compare({});
              setBudget(+e.target.value);
            }}
          >
            <option value="1">1 (partial-search demonstration)</option>
            <option value="10000">10,000</option>
            <option value="100000">100,000</option>
            <option value={maxGeometryPairs}>500,000</option>
          </select>
        </label>
        <button type="button" disabled={busy} onClick={run}>
          Run geometric diagnostics
        </button>{" "}
        {busy && (
          <button
            type="button"
            onClick={() => {
              stop();
              setError("Search cancelled; no completed report");
            }}
          >
            Cancel geometric diagnostic
          </button>
        )}
        {busy && <p role="status">Examining bounded triangle pairs…</p>}
        {error && <p role="alert">{error}</p>}
        {report && (
          <>
            <p data-testid="geometry-search-state">
              {report.complete
                ? "Search completed within scope"
                : "Search incomplete · pair budget exhausted"}{" "}
              · {report.issueCount} reported pair issues{report.truncated ? " · issue list capped" : ""}
            </p>
            <dl>
              <dt>Pair checks</dt>
              <dd>
                {report.examined}/{report.budget}
              </dd>
              <dt>Broad-phase pruned</dt>
              <dd>{report.pruned}</dd>
              <dt>Shared-vertex excluded</dt>
              <dd>{report.excludedAdjacency}</dd>
              <dt>Unvisited pairs</dt>
              <dd>{report.unvisitedPairs}</dd>
              <dt>Degenerate faces</dt>
              <dd>{report.degenerateFaces.length}</dd>
              {geometryClasses.map((c) => (
                <div key={c}>
                  <dt>{c}</dt>
                  <dd data-testid={"geometry-count-" + c}>{report.counts[c]}</dd>
                </div>
              ))}
            </dl>
            <p>
              {report.issueCount === 0 && report.complete && !report.degenerateFaces.length
                ? advanced
                  ? "No pair issues detected in this numerical search."
                  : "No nonadjacent pair issues detected in this numerical search."
                : "Inspect findings and unresolved evidence."}{" "}
              Not a proof of geometric validity or a volume certificate.
            </p>
            <div style={{ overflowX: "auto" }}>
              <table aria-label="Geometric components">
                <thead>
                  <tr>
                    <th>Component</th>
                    <th>Faces</th>
                    <th>Boundary / nonmanifold / winding edges</th>
                    <th>Signed volume (u³)</th>
                    <th>Orientation</th>
                    <th>Crossing / overlap / contact / unresolved</th>
                  </tr>
                </thead>
                <tbody>
                  {report.components.slice(0, 100).map((c) => (
                    <tr key={c.id}>
                      <td>{c.id}</td>
                      <td>{c.faceCount}</td>
                      <td>
                        {c.boundaryEdges} / {c.nonManifoldEdges} / {c.windingEdges}
                      </td>
                      <td>{meshNumber(c.signedVolume)}</td>
                      <td>{c.orientation}</td>
                      <td>{geometryClasses.map((k) => c.counts[k]).join(" / ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {report.components.length > 100 && (
              <p>First 100 of {report.components.length} components displayed.</p>
            )}
            <GeometryIssuePlot
              key={report.meshChecksum + ":" + report.budget}
              report={report}
              selected={selected}
              select={selectIssue}
              commit={commit}
              filter={filter}
              setFilter={setFilter}
              component={component}
              setComponent={setComponent}
            />
            {report.issues.length > 0 && (
              <label>
                Face pair{" "}
                <select
                  aria-label="Geometric face pair"
                  value={selected}
                  onChange={(e) => selectIssue(e.target.value)}
                >
                  {report.issues.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.faceA} / {i.faceB} · {i.classification}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {advanced && (
              <GeometryEvidencePlot
                report={advanced}
                pair={pair}
                relation={relation}
                selectRelation={setRelation}
                commit={commit}
                selectPair={(id) => {
                  setPair(id);
                  if (advanced.issues.some((i) => i.id === id)) setSelected(id);
                }}
              />
            )}
            {issue && advanced && (
              <GeometrySpatialPair
                report={advanced}
                mesh={mesh}
                live={live}
                faces={[issue.faceA, issue.faceB]}
              />
            )}
            {issue && <GeometryPairPreview mesh={mesh} issue={issue} plane={plane} setPlane={setPlane} />}
            <p>Installed Windows / Android and external engine qualification: unverified.</p>
            <button
              type="button"
              onClick={() => {
                try {
                  planeDownload(
                    "mesh-geometric-diagnostics.json",
                    saveMeshGeometryArchive(view, {
                      report,
                      selected,
                      plane,
                      filter,
                      component,
                      ...(advanced ? { pair, relation } : {}),
                    }),
                  );
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Save geometric diagnostic archive
            </button>
          </>
        )}
      </section>
    </details>
  );
}
