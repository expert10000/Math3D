import { useEffect, useRef, useState } from "react";
export const modes = ["2D Graph", "3D Graph", "Fields", "Dynamics", "Data", "Complex"] as const;
export type Mode = (typeof modes)[number];
export function graphMode(search: string): Mode {
  const target = new URLSearchParams(search).get("graphMode");
  return modes.find((m) => m === target) ?? "2D Graph";
}
export function GraphMode({ route, active }: { route: (m: Mode) => string; active: Mode }) {
  const latest = useRef(route);
  latest.current = route;
  const [message, tell] = useState("");
  useEffect(() => {
    const restore = () => tell(latest.current(graphMode(location.search)));
    if (new URLSearchParams(location.search).has("graphMode")) restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  function change(m: Mode) {
    const issue = route(m);
    tell(issue);
    if (issue) return;
    const url = new URL(location.href);
    if (m === "2D Graph") url.searchParams.delete("graphMode");
    else url.searchParams.set("graphMode", m);
    if (url.href !== location.href) history.pushState(history.state, "", url);
  }
  return (
    <div className="gux-mode">
      <select aria-label="Graph mode" value={active} onChange={(e) => change(e.target.value as Mode)}>
        {modes.map((m) => (
          <option key={m}>{m}</option>
        ))}
      </select>
      {message && (
        <div role="status">
          {message}{" "}
          <button type="button" onClick={() => tell("")}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
