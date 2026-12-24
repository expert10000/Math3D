import { computeVertexNormals } from "../mesh/meshOps";
import { measureBody, displayValue as fmt } from "./viewerMeasurements";
import { ringPositions, type ViewerPlan } from "./viewerPattern";
export type Sleeve = {
  section: "solid" | "sleeve" | "cup";
  sides: number;
  apothem: number;
  offset: number;
  height: number;
  wall: number;
  count: number;
  radius: number;
};
export const defaultSleeve: Sleeve = {
  section: "sleeve",
  sides: 6,
  apothem: 0.65,
  offset: 0,
  height: 2,
  wall: 0.12,
  count: 6,
  radius: 2,
};
export type SleeveResult =
  | (ViewerPlan & {
      area: number;
      volume: number;
      gap: number | null;
      areaError: number;
      volumeError: number;
    })
  | { error: string };
export function sleevePlan(value: Sleeve, edge: number): SleeveResult {
  try {
    const { sides: n, section, height: h, count, radius, wall, offset, apothem } = value;
    if (
      ![n, h, count, radius, wall, offset, apothem].every(Number.isFinite) ||
      !Number.isInteger(n) ||
      n < 3 ||
      n > 96 ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 24 ||
      !["solid", "sleeve", "cup"].includes(section)
    )
      throw Error("Choose a regular section with 3–96 sides and 1–24 bodies.");
    const a = apothem + offset,
      cup = section === "cup",
      b = section === "solid" ? 0 : a - wall,
      f = cup ? wall : 0,
      angle = Math.PI / n,
      R = a / Math.cos(angle);
    if (
      apothem < 0.05 ||
      apothem > 50 ||
      a < 0.05 ||
      a > 50 ||
      h < 0.05 ||
      h > 100 ||
      radius < 0.05 ||
      radius > 500 ||
      Math.abs(offset) > 50
    )
      throw Error("Check profile size, offset, height and radius.");
    if (section !== "solid" && (wall < 0.01 || b < 0.01 || h - f < 0.01))
      throw Error("Leave at least 0.01 u inside the cavity and above the floor.");
    const gap = count === 1 ? null : 2 * (radius * Math.sin(Math.PI / count) - R);
    if (gap !== null && gap < 0)
      throw Error("Increase the ring radius or reduce the count. The bounding circles overlap.");
    const p: number[] = [],
      tri: number[] = [];
    const loop = (s: number, y: number) => {
      const start = p.length / 3,
        r = s / Math.cos(angle);
      for (let i = 0; i < n; i++) {
        const t = angle * (2 * i + 1);
        p.push(r * Math.cos(t), y - h / 2, -r * Math.sin(t));
      }
      return start;
    };
    const bridge = (u: number, v: number) => {
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        tri.push(u + i, u + j, v + j, u + i, v + j, v + i);
      }
    };
    const cap = (u: number, up: boolean) => {
      for (let i = 1; i < n - 1; i++) tri.push(u, u + i + (up ? 0 : 1), u + i + (up ? 1 : 0));
    };
    const base = loop(a, 0),
      top = loop(a, h);
    bridge(base, top);
    if (b > 0) {
      const floor = loop(b, f),
        lip = loop(b, h);
      bridge(top, lip);
      bridge(lip, floor);
      if (cup) cap(floor, true);
      else bridge(floor, base);
    } else cap(top, true);
    if (cup || !b) cap(base, false);
    const mesh = computeVertexNormals({
      positions: Float32Array.from(p),
      indices: Uint32Array.from(tri),
      label: "Extruded " + section,
      source: { kind: "detachedMesh", fromLabel: "Polygon section" },
    });
    const k = n * Math.tan(angle),
      area = 2 * k * (a * h + b * (h - f) + a * a - (cup ? 0 : b * b)),
      volume = k * (a * a * h - b * b * (h - f));
    const measured = measureBody(mesh);
    if (measured.volume === null) throw Error(measured.volumeReason || "Cannot verify the solid.");
    const areaError = measured.area - area,
      volumeError = measured.volume - volume;
    if (Math.abs(areaError) > area * 1e-5 || Math.abs(volumeError) > volume * 1e-5)
      throw Error("Mesh precision is insufficient for this wall.");
    const x = edge + 1.5 * R;
    const bodies = ringPositions(count, radius, true).map((pt) => ({
      mesh,
      position: { x: x + pt.x, y: 0, z: pt.z },
      rotation: pt.rotation,
    }));
    return {
      area,
      volume,
      areaError,
      volumeError,
      gap,
      bodies,
      center: { x: x + (count > 1 ? radius : 0), y: 0, z: 0 },
      radius: Math.hypot((count > 1 ? radius : 0) + R, h / 2),
      title: n + "-sided " + section,
      description:
        "Outer apothem " +
        fmt(a) +
        " u · height " +
        fmt(h) +
        " u · volume " +
        fmt(volume) +
        " u³ per body · " +
        count +
        " bodies",
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
