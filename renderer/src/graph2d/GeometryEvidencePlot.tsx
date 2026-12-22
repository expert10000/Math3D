import { useState } from "react";
import { graph2DPointDomain, type Graph2DAuthoringAction, type AdvancedGeometryReport } from "@math3d/core";
import {
  candidateDistribution,
  diagnosticCsv,
  insideSnapshot,
  predicateStatus,
  retainedPairs,
  supportsRelationSnapshot,
} from "./geometryEvidence";
import { pointTableStore } from "./pointTableStore";
import { planeDownload } from "./PlaneActions";

type Props = {
  report: AdvancedGeometryReport;
  pair: string;
  relation: string;
  selectPair: (id: string) => void;
  selectRelation: (id: string) => void;
  commit?: (action: Graph2DAuthoringAction) => void;
};

const colors = { inside: "#0d9488", outside: "#64748b", ambiguous: "#c2410c" };
const levels = { agrees: 64, unresolved: 40, disagrees: 16 };

export function GeometryEvidencePlot({
  report: r,
  pair,
  selectPair,
  relation,
  selectRelation,
  commit,
}: Props) {
  const [message, tell] = useState("");
  const counts = candidateDistribution(r);
  const pairs = retainedPairs(r);
  const p = pairs.get(pair);
  const probe = r.relations.find((q) => q.id === relation);
  const audited = r.predicates.filter((x) => x.pairId === pair);
  const publish = () => {
    try {
      const rows = insideSnapshot(r);
      commit?.({
        type: "create-point-series",
        draft: {
          label:
            "Candidate containment · source vs target · " + r.strategy + " · " + r.meshChecksum.slice(-8),
          table: pointTableStore.publish(rows),
          mode: "points",
          domain: graph2DPointDomain(rows),
          style: { visible: true, color: colors.inside, lineWidth: 2, lineStyle: "solid" },
        },
      });
      tell("Inside relations added to Graph");
    } catch (e) {
      tell((e as Error).message);
    }
  };
  const n = Math.min(20, r.components.length),
    unit = 240 / Math.max(1, n);
  return (
    <section aria-label="Strategy and component evidence">
      <h4>
        {r.strategy.toUpperCase()} · {r.candidatePairs} candidate pairs
      </h4>
      <p>
        {r.visitedNodes} BVH node pairs visited · {r.expectedAdjacency} expected shared boundaries ·{" "}
        {r.separated} separated pairs
      </p>
      <details>
        <summary>Candidate distribution by component</summary>
        <p>
          Each component counts its own participation.{" "}
          {r.pairsTruncated && "Candidate bars show retained pairs only. "}Unresolved counts cover all visited
          pairs.
        </p>
        {counts.slice(0, 100).map((c) => (
          <div key={c.id}>
            C{c.id} <meter min={0} max={Math.max(1, r.pairs.length)} value={c.observed} /> {c.observed}{" "}
            retained · {c.unresolved} unresolved
          </div>
        ))}
        {counts.length > 100 && <p>Showing the first 100 components.</p>}
      </details>
      {pairs.size > 0 && (
        <label>
          Candidate pair
          <select
            aria-label="Diagnostic candidate pair"
            value={pair}
            onChange={(e) => selectPair(e.target.value)}
          >
            {[...pairs.values()].map((q) => (
              <option key={q.id} value={q.id}>
                {q.id} · {q.adjacency} · {q.classification}
              </option>
            ))}
          </select>
        </label>
      )}
      {p && (
        <p data-testid="adjacency-evidence">
          Shared topology · {p.adjacency} {p.sharedVertices.join(", ")}
          <br />
          Intersection test · {p.classification}
        </p>
      )}
      <details>
        <summary>
          Filtered and exact signs · {r.predicates.length} recorded{r.predicatesTruncated ? " (capped)" : ""}
        </summary>
        <p>
          {r.predicateMethod} · exact signs refer to the supplied binary64 coordinates. Select a mark to
          inspect its face pair.
        </p>
        <svg
          viewBox="0 0 310 87"
          role="img"
          aria-label="Predicate comparison by audit index"
          style={{ width: "100%" }}
        >
          {Object.entries(levels).map(([name, y]) => (
            <g key={name}>
              <text x="0" y={y + 3} fontSize="10" fill="currentColor">
                {name}
              </text>
              <path d={"M65 " + y + " h240"} stroke="currentColor" opacity=".22" />
            </g>
          ))}
          {r.predicates.map((x, i) => (
            <circle
              key={x.id}
              cx={68 + (232 * i) / Math.max(1, r.predicates.length - 1)}
              cy={levels[predicateStatus(x)]}
              r={pair === x.pairId ? 3.5 : 2}
              fill={pair === x.pairId ? "#d97706" : "currentColor"}
              onClick={() => selectPair(x.pairId)}
            >
              <title>
                {x.id} · {x.kind} · {predicateStatus(x)}
              </title>
            </circle>
          ))}
          <text x="185" y="84" fontSize="10" textAnchor="middle" fill="currentColor">
            Audit index
          </text>
        </svg>
        {audited.length ? (
          <table aria-label="Selected predicate evidence">
            <thead>
              <tr>
                <th>Probe</th>
                <th>Filtered</th>
                <th>Exact</th>
              </tr>
            </thead>
            <tbody>
              {audited.map((x) => (
                <tr key={x.id}>
                  <td>
                    {x.id} {x.kind}
                  </td>
                  <td>{x.filtered ?? "unresolved"}</td>
                  <td>{x.exact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>No predicate audit retained for this pair.</p>
        )}
      </details>
      <h4>Component containment</h4>
      {!r.containment ? (
        <p>Probes disabled.</p>
      ) : !r.relations.length ? (
        <p>At least two shell components are needed.</p>
      ) : (
        <>
          <p>
            Rows are source components, columns are targets. Teal indicates candidate inside, gray outside and
            orange ambiguous. Blank cells have no probe.
          </p>
          <svg
            viewBox="0 0 280 280"
            role="img"
            aria-label="Directed component relation matrix"
            style={{ width: "100%", maxHeight: 255 }}
          >
            {r.components.slice(0, n).map(({ id }) => (
              <g key={id} fill="currentColor" fontSize="10" textAnchor="middle">
                <text x={30 + unit * (id + 0.5)} y={19}>
                  {id}
                </text>
                <text x={15} y={33 + unit * (id + 0.5)}>
                  {id}
                </text>
              </g>
            ))}
            {r.relations
              .filter((q) => q.source < n && q.target < n)
              .map((q) => (
                <rect
                  key={q.id}
                  x={31 + q.target * unit}
                  y={31 + q.source * unit}
                  width={unit - 2}
                  height={unit - 2}
                  rx="2"
                  fill={colors[q.status]}
                  stroke={relation === q.id ? "currentColor" : "none"}
                  strokeWidth="2"
                  onClick={() => selectRelation(q.id)}
                >
                  <title>
                    {q.source} → {q.target} · {q.status}
                  </title>
                </rect>
              ))}
          </svg>
          {r.components.length > n && <p>Matrix limited to the first {n} components.</p>}
          {r.relationsTruncated && <p>Relation list capped. Unlisted pairs are unknown.</p>}
          <label>
            Directed probe{" "}
            <select
              aria-label="Component relation"
              value={relation}
              onChange={(e) => selectRelation(e.target.value)}
            >
              {r.relations.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.source} → {q.target} · {q.status}
                </option>
              ))}
            </select>
          </label>
          {probe && (
            <p data-testid="containment-evidence">
              {probe.source} → {probe.target} · {probe.status} · {probe.reason}
              <br />
              Probe {probe.probe?.join(", ") ?? "withheld"} · hits {probe.intersections ?? "unknown"} ·{" "}
              {r.probeMethod}
            </p>
          )}
          {commit && (
            <button
              type="button"
              disabled={!supportsRelationSnapshot(r) || !r.relations.some((q) => q.status === "inside")}
              onClick={publish}
            >
              Plot inside relations in Graph
            </button>
          )}
          {message && <p role="status">{message}</p>}
        </>
      )}
      <button
        type="button"
        onClick={() => planeDownload("mesh-strategy-relations.csv", diagnosticCsv(r), "text/csv")}
      >
        Download strategy and relation CSV
      </button>
    </section>
  );
}
