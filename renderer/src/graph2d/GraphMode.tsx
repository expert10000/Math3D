import { useEffect, useRef, useState } from "react";
export const modes = [
  "2D Graph",
  "3D Graph",
  "Fields",
  "Explorer",
  "Dynamics",
  "Data",
  "Complex",
] as const;
export type Mode = (typeof modes)[number];
export function graphMode(search: string): Mode {
  const target = new URLSearchParams(search).get("graphMode");
  return modes.find((m) => m === target) ?? "2D Graph";
}
export function GraphMode({
  route,
  active,
}: {
  route: (m: Mode) => string;
  active: Mode;
}) {
  const lastUrlMode = useRef<Mode>("2D Graph");
  const latest = useRef(route);
  latest.current = route;
  const [message, tell] = useState("");
  useEffect(() => {
    lastUrlMode.current = graphMode(location.search);
    if (new URLSearchParams(location.search).has("graphMode"))
      tell(latest.current(lastUrlMode.current));
    const restore = () => {
      // Explorer anchors also fire popstate. Only a mode transition should
      // replace a panel opened directly via the toolbar.
      const next = graphMode(location.search);
      if (next === lastUrlMode.current) return;
      lastUrlMode.current = next;
      tell(latest.current(next));
    };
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
    lastUrlMode.current = m;
  }
  return (
    <div className="gux-mode">
      <select
        aria-label="Graph mode"
        value={active}
        onChange={(e) => change(e.target.value as Mode)}
      >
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
  labMode?: "Fields" | "3D Graph" | null;
  openLab?: (m: "Fields" | "3D Graph") => void;
  explorerOpen?: boolean;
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
  const activeMode: Mode = host.explorerOpen
    ? "Explorer"
    : host.labMode
      ? host.labMode
      : host.fieldOpen
        ? "Fields"
        : host.scienceLab === "ode"
          ? "Dynamics"
          : host.scienceLab === "complex"
            ? "Complex"
            : host.dataOpen
              ? "Data"
              : "2D Graph";
  function routeMode(mode: Mode) {
    if (
      mode === "Explorer" &&
      (host.twoDimensionalOnly || !host.scientificImportAvailable)
    )
      return "Scientific Field Explorer requires desktop data services and WebGL 2. Use Fields for analytic vectors.";
    if (mode === "3D Graph" && (host.twoDimensionalOnly || !host.openLab))
      return host.twoDimensionalOnly
        ? "WebGL 2 is unavailable. Use 2D Graph."
        : "Dedicated Graph 3D is pending. Use Surfaces for a surface plot.";
    if (
      mode === "Fields" &&
      !host.openLab &&
      !host.hasPlane &&
      (!host.scientificImportAvailable || host.twoDimensionalOnly)
    )
      return "Open a 2D field source first or use the desktop Scientific Field Explorer.";
    if (mode === activeMode) return "";
    host.close();
    if ((mode === "Fields" || mode === "3D Graph") && host.openLab)
      host.openLab(mode);
    else if (mode === "Explorer") host.explorer();
    else if (mode === "Dynamics" || mode === "Complex")
      host.lab(mode === "Dynamics" ? "ode" : "complex");
    else if (mode === "Fields") {
      if (host.hasPlane) host.plane();
      else host.explorer();
    } else if (mode === "Data") host.data();
    return "";
  }
  return { activeMode, routeMode };
}
