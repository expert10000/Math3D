import { useEffect, useState } from "react";
export const panes = [
  "Surface",
  "Height",
  "Curvature",
  "Table",
  "Derivative",
  "Section",
];
const within = (n: unknown, min: number, max: number) =>
  typeof n === "number" && Number.isFinite(n) && n >= min && n <= max;
const integer = (n: unknown, max: number) =>
  Number.isInteger(n) && within(n, 0, max);
export function readLab(key: string, imported?: string) {
  try {
    const raw = imported ?? localStorage.getItem("math3d.graph-lab.v1." + key);
    if (!raw || raw.length > 8192) return;
    const x = JSON.parse(raw);
    if (x.version !== 1 || x.key !== key || !key.endsWith("." + x.kind)) return;
    if (
      x.kind === "surface" &&
      typeof x.source === "string" &&
      x.source.length <= 1024 &&
      within(x.yaw, -180, 180) &&
      integer(x.index, 440) &&
      [1, 2, 4].includes(x.layout) &&
      Array.isArray(x.views) &&
      x.views.length === 4 &&
      x.views.every(
        (s: unknown) => panes.includes(String(s)) && typeof s === "string",
      ) &&
      within(x.height, -1, 4) &&
      (x.arc === null || integer(x.arc, 95))
    )
      return x;
    if (
      x.kind === "field" &&
      [x.p, x.q].every((s) => typeof s === "string" && s.length <= 128) &&
      Array.isArray(x.seed) &&
      x.seed.length === 2 &&
      x.seed.every((v: unknown) => within(v, -2, 2)) &&
      integer(x.index, 160)
    )
      return x;
  } catch {
    return;
  }
}
export function useLabStorage(key: string, config: object) {
  const [status, set] = useState("");
  const raw = JSON.stringify({ ...config, version: 1, key });
  useEffect(() => {
    try {
      localStorage.setItem("math3d.graph-lab.v1." + key, raw);
      set("View saved in this browser for this Graph.");
    } catch {
      set("Local storage unavailable. This view is temporary.");
    }
  }, [key, raw]);
  return { status, raw };
}
