import React from "react";
import { tubeBinding, tubePhysicalHash, tubeSourceHash } from "../graph2d/tubeComparison";

// Keep the Graph selection separate from authoring and from geometry undo.
// Only an intentional return to Geometry opens the study preview.
export function TubeGraph({ api, graph, select, open }) {
  const { objectId, probe } = graph.selection;

  const matches = (x) =>
    Object.values(x?.graphs ?? {}).find(
      (link) => link.ids.includes(objectId) && link.documentId === graph.identity.id,
    );
  const output = api.project.outputs.find((o) => matches(o.record.input));
  const active = matches(api.input);
  const input = active
    ? api.input
    : (output?.record.input ?? api.project.bank.find((c) => matches(c.input))?.input);
  const link = matches(input);
  const pair = React.useMemo(() => (link ? api.linkedPair(input) : null), [input, link, api.sources]);
  if (!objectId) return null;
  if (!link) return null;
  const index = link.ids.indexOf(objectId);
  const check = pair ? linkState(graph, link, pair) : "unavailable";
  const station = probe?.objectId === objectId ? probe.x : (input.path.station ?? 0.5);
  const valid = Number.isFinite(station) && station >= 0 && station <= 1;
  return (
    <div className="tube-graph-link" data-testid="tube-graph-link">
      <strong>Bent tube · {index ? "B" : "A"}</strong>
      {check !== "current" ? (
        <span>
          {check === "stale"
            ? "Stale plot · refresh in Geometry"
            : check === "unavailable"
              ? "Tube unavailable · check the source in Geometry"
              : "Series changed · original preserved"}
        </span>
      ) : (
        <>
          <span>
            {link.metric} · {valid ? Number((station * 100).toFixed(2)) + "%" : "outside route"}
          </span>
          <label>
            Station{" "}
            <input
              type="range"
              min="0"
              max="40"
              aria-label="Graph tube station"
              value={Math.round(40 * station)}
              onChange={(e) => select(objectId, e.target.valueAsNumber)}
            />
          </label>
          <button
            disabled={!valid}
            onClick={() => {
              const target = active ? api.editing : output;
              api.showSection(input, station, target);
              open();
            }}
          >
            Show section in Geometry
          </button>
        </>
      )}
    </div>
  );
}
export function linkState(graph, link, pair) {
  if (!link) return "new";
  const state = tubeBinding(graph, link);
  return state === "matched"
    ? tubeSourceHash(pair, link.metric) === link.sourceHash &&
      (link.physicalHash === undefined || link.physicalHash === tubePhysicalHash(pair, link.metric))
      ? "current"
      : "stale"
    : state;
}
