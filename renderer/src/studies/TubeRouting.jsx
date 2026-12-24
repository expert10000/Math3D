import React from "react";
import { routeLimits, searchRoutes } from "./geometry/tubeRouting.js";
import { fmt } from "./geometry/studyPlan.js";

export function TubeRouting({ input, change, api }) {
  const [limits, set] = React.useState(routeLimits);
  const [batch, show] = React.useState(null),
    [message, tell] = React.useState("");
  const running = React.useRef(null),
    [busy, toggle] = React.useState(false);
  const own = React.useRef(input);
  function stop() {
    running.current?.abort();
    running.current = null;
    toggle(false);
    tell("");
    show(null);
  }
  React.useEffect(() => {
    if (own.current !== input) {
      stop();
      own.current = input;
    }
  }, [input]);
  React.useEffect(() => {
    stop();
    return () => running.current?.abort();
  }, [api.sources]);
  async function search() {
    stop();
    const controller = new AbortController();
    running.current = controller;
    toggle(true);
    try {
      const result = await searchRoutes(input, limits, api.checkRoute, {
        signal: controller.signal,
        progress: (i, n) => tell("Checking " + i + " / " + n),
      });
      if (!result || controller.signal.aborted) return;
      show({ ...result, original: input });
      tell(
        result.tested +
          " tested · " +
          result.unresolved +
          " unresolved" +
          (result.exhausted ? " · trial budget reached" : " · grid complete"),
      );
    } catch (error) {
      if (!controller.signal.aborted) tell(error.message);
    } finally {
      if (!controller.signal.aborted) toggle(false);
    }
  }
  function choose(next) {
    if (next !== batch.original) {
      const r = api.checkRoute({ ...next, stage: 4 });
      if (r.inspection?.status !== "clear") {
        stop();
        tell("Scene changed. Search again.");
        return;
      }
    }
    own.current = next;
    change(next);
  }
  return (
    <details className="tube-routing">
      <summary>Find alternate routes</summary>
      <p>
        Keep both ports and their directions fixed. Search up to 36 two-bend routes and check every selected
        obstacle.
      </p>
      <div className="tube-fields">
        {[
          ["min", "Min radius"],
          ["max", "Max radius"],
          ["turn", "Max turn (°)"],
        ].map(([key, title]) => (
          <label key={key}>
            {title}
            <input
              type="number"
              step={key === "turn" ? 1 : 0.05}
              min={key === "turn" ? 1 : 0.05}
              max={key === "turn" ? 180 : 10}
              value={Number.isFinite(limits[key]) ? limits[key] : ""}
              onChange={(e) => {
                stop();
                set({ ...limits, [key]: e.target.valueAsNumber });
              }}
            />
          </label>
        ))}
      </div>
      <button onClick={busy ? stop : search} disabled={!busy && !!api.result.error}>
        {busy ? "Stop search" : "Find two routes"}
      </button>
      <output aria-live="polite">{message}</output>
      {batch && (
        <div data-testid="route-options">
          {!batch.options.length && (
            <p>No verified route in this search. Try wider limits or change the ports.</p>
          )}
          {batch.options.map(({ input: next, length, reserve }, i) => (
            <button key={i} aria-pressed={input === next} onClick={() => choose(next)}>
              {i ? "Most spare clearance among remaining routes" : "Shortest checked route"} · {fmt(length)} u
              <small>
                Spare gap ≥ {fmt(reserve)} u · turns {next.values[3]}° / {fmt(next.path.second.turn)}°
              </small>
            </button>
          ))}
          <button disabled={input === batch.original} onClick={() => choose(batch.original)}>
            Restore original route
          </button>
          <small>Preview only. Continue to Review to apply the selected route.</small>
        </div>
      )}
    </details>
  );
}
