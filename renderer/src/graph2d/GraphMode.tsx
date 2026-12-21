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
  const lastModeParam = useRef<string | null>(null);
  useEffect(() => {
    const restore = () => {
      // In-page links such as Field Explorer's source controls also fire popstate.
      // An imported field can be active without a graphMode in the URL.
      const param = new URLSearchParams(location.search).get("graphMode");
      if (param === lastModeParam.current) return;
      lastModeParam.current = param;
      tell(latest.current(graphMode(location.search)));
    };
    restore();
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
    lastModeParam.current = url.searchParams.get("graphMode");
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

type Hosts = {
  twoDimensionalOnly: boolean;
  scientificImportAvailable: boolean;
  fieldOpen: boolean;
  hasPlane: boolean;
  scienceLab: "ode" | "complex" | null;
  dataOpen: boolean;
  close: () => void;
  lab: (id: "ode" | "complex") => void;
  plane: () => void;
  explorer: () => void;
  data: () => void;
};
export function graphRoutes(host: Hosts) {
  const activeMode: Mode = host.fieldOpen
    ? "Fields"
    : host.scienceLab === "ode"
      ? "Dynamics"
      : host.scienceLab === "complex"
        ? "Complex"
        : host.dataOpen
          ? "Data"
          : "2D Graph";
  function routeMode(mode: Mode) {
    if (mode === "3D Graph")
      return host.twoDimensionalOnly
        ? "WebGL 2 is unavailable. Use 2D Graph."
        : "Dedicated Graph 3D is pending. Use Surfaces for a surface plot.";
    if (mode === "Fields" && !host.hasPlane && (!host.scientificImportAvailable || host.twoDimensionalOnly))
      return "Open a 2D field source first or use the desktop Scientific Field Explorer.";
    if (mode === activeMode) return "";
    host.close();
    if (mode === "Dynamics" || mode === "Complex") host.lab(mode === "Dynamics" ? "ode" : "complex");
    else if (mode === "Fields") {
      if (host.hasPlane) host.plane();
      else host.explorer();
    } else if (mode === "Data") host.data();
    return "";
  }
  return { activeMode, routeMode };
}
