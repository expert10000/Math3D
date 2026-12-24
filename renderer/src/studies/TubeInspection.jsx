import { blockers } from "./geometry/tubeClearance.js";
import React from "react";
import { fmt } from "./geometry/studyPlan.js";

export function TubeInspection({ input, report, change, sources }) {
  const { path } = input;
  const patch = (changes) => change({ ...input, path: { ...path, ...changes } });
  const object = path.obstacle;
  const rows = object ? blockers(object) : [];
  const more = sources.filter((o) => !rows.some((r) => r.id === o.id));
  const update = (changes) => patch({ obstacle: { ...object, ...changes } });
  const inspect = (c) =>
    patch({
      obstacle: { ...object, focus: c.id },
      station: c.first === null ? station : c.first / report.length,
    });
  const station = path.station ?? 0.5,
    limit = path.limit ?? 2.6;
  return (
    <section className="tube-editor" aria-label="Section inspector">
      <strong>Section along the path</strong>
      <label>
        Station · {fmt(station * 100)}%
        <input
          type="range"
          min="0"
          max="1"
          step=".001"
          aria-label="Section station"
          value={station}
          onChange={(e) => patch({ station: e.target.valueAsNumber })}
        />
      </label>
      <label>
        Obstacle
        <select
          aria-label="Obstacle"
          disabled={!!path.lock && !!object}
          value={object?.id ?? ""}
          onChange={(e) =>
            patch({
              obstacle: e.target.value
                ? {
                    x: path.lock?.[2] ?? 0,
                    y: 0,
                    z: 0,
                    gap: 0.1,
                    ...object,
                    focus: undefined,
                    id: e.target.value,
                  }
                : undefined,
            })
          }
        >
          <option value="">Local plane</option>
          {object && !sources.some((o) => o.id === object.id) && (
            <option value={object.id}>Unavailable</option>
          )}
          {sources
            .filter((o) => !object?.extra?.some((r) => r.id === o.id))
            .map((o) => (
              <option key={o.id} value={o.id}>
                {o.label} · {o.inside ? "solid box" : "mesh surface"}
              </option>
            ))}
        </select>
      </label>
      {object ? (
        <>
          <div className="tube-fields">
            {["x", "y", "z", "gap"].map((k) => (
              <label key={k}>
                {k === "gap" ? "Required gap" : "Origin " + k.toUpperCase()}
                <input
                  type="number"
                  step=".05"
                  disabled={k !== "gap" && !!path.lock}
                  value={Number.isFinite(object[k]) ? object[k] : ""}
                  onChange={(e) => patch({ obstacle: { ...object, [k]: e.target.valueAsNumber } })}
                />
              </label>
            ))}
          </div>
          <div className="tube-blockers">
            {rows.map((row, i) => {
              const c = report?.checks?.find((c) => c.id === row.id);
              const name = sources.find((o) => o.id === row.id)?.label ?? row.id;
              return (
                <div key={row.id} className="tube-blocker" data-active={report?.highlight === row.id}>
                  <div className="row31">
                    <strong>
                      {i + 1} · {name}
                    </strong>
                    {i > 0 && (
                      <button
                        aria-label={"Remove obstacle " + (i + 1)}
                        onClick={() =>
                          update({ extra: rows.slice(1).filter((o) => o.id !== row.id), focus: undefined })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  {i > 0 && (
                    <label>
                      Required gap {i + 1}
                      <input
                        type="number"
                        min="0"
                        max="50"
                        step=".05"
                        value={Number.isFinite(row.gap) ? row.gap : ""}
                        onChange={(e) =>
                          update({
                            extra: rows
                              .slice(1)
                              .map((o) => (o.id === row.id ? { ...row, gap: e.target.valueAsNumber } : o)),
                          })
                        }
                      />
                    </label>
                  )}
                  {c ? (
                    <button data-testid={"route-obstacle-" + i} onClick={() => inspect(c)}>
                      {c.status === "clear"
                        ? "Clear ≥ " + fmt(c.lower) + " u"
                        : c.status === "unresolved"
                          ? "Unresolved"
                          : "Contact at " + fmt(c.first) + " u"}{" "}
                      · inspect
                    </button>
                  ) : (
                    !sources.some((o) => o.id === row.id) && (
                      <small>Unavailable · show this object or change selection</small>
                    )
                  )}
                </div>
              );
            })}
            {!!more.length && rows.length < 8 && (
              <label>
                Add obstacle
                <select
                  aria-label="Add obstacle"
                  value=""
                  onChange={(e) => {
                    if (e.target.value)
                      update({
                        extra: [...rows.slice(1), { id: e.target.value, gap: 0.1 }],
                        focus: undefined,
                      });
                  }}
                >
                  <option value="">Choose another body…</option>
                  {more.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label} · {o.inside ? "solid box" : "mesh surface"}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <small>
            World coordinates at the first arc. The filled outer profile is checked against each selected
            obstacle. {path.lock && "Unlock the outlet in Path to change placement."}
          </small>
        </>
      ) : (
        <div className="row31">
          <label>
            Stop distance
            <input
              type="number"
              step=".05"
              min="0"
              max="50"
              value={Number.isFinite(limit) ? limit : ""}
              onChange={(e) => patch({ limit: e.target.valueAsNumber })}
            />
          </label>
          <span>
            Local plane
            <br />X = −{Number.isFinite(limit) ? limit : "?"} u
          </span>
        </div>
      )}
      {report && (
        <>
          <output data-testid="section-reading" className="finding31">
            At {fmt(report.distance)} u · section {fmt(report.area)} u² · minimum wall {fmt(report.wall)} u ·
            local clearance {fmt(report.clearance)} u
          </output>
          {object ? (
            <output data-testid="scene-gap">
              {report.status === "clear"
                ? "Verified lower bound " + fmt(report.lower) + " u"
                : report.status === "contact"
                  ? "Gap reached within 0.00001 u"
                  : "Unresolved · subdivision limit"}{" "}
              · sampled minimum {fmt(report.minimum)} u
            </output>
          ) : (
            <span data-testid="section-minimum">
              Minimum clearance {fmt(report.minimum)} u · {path.second ? "path bound" : "outlet bound"}
            </span>
          )}
          {report.first !== null && (
            <button
              className="tube-contact"
              onClick={() =>
                object
                  ? inspect(report.checks.find((c) => c.id === report.ties[0]))
                  : patch({ station: report.first / report.length })
              }
            >
              {report.status === "unresolved"
                ? "Sampled contact"
                : object
                  ? "First gap threshold"
                  : "First contact"}{" "}
              · {fmt(report.first)} u
            </button>
          )}
          {report.ties?.length > 1 && (
            <small>
              Simultaneous within 0.00001 u ·{" "}
              {report.ties.map((id) => report.checks.find((c) => c.id === id).label).join(", ")}
            </small>
          )}
          {!object && (
            <small>
              Gold marks the normal section. Red marks first contact. The bound includes the joins and every
              turning point along X. Negative values mean interference.
            </small>
          )}
        </>
      )}
    </section>
  );
}
