import { isDocumentIdentity, type DocumentIdentity } from "./documentIdentity";

type Triplet = readonly [number, number, number];
export type FieldClipPlane = Readonly<{ origin: Triplet; normal: Triplet }>;
export type FieldVolumeStop = Readonly<{ position: number; color: string; opacity: number }>;
export type FieldAdvancedDisplay = Readonly<{
  levels: readonly number[];
  planes: readonly FieldClipPlane[];
  trace: "lines" | "tubes" | "ribbons";
  radius: number;
  volumeStops: readonly FieldVolumeStop[];
  volumeSteps: number;
  volumeMode: "ray" | "points";
  ensemble: readonly DocumentIdentity[];
  measurementPoints: readonly Triplet[];
}>;

export const defaultFieldAdvancedDisplay: FieldAdvancedDisplay = {
  levels: [], planes: [], trace: "lines", radius: .018, volumeSteps: 96, volumeMode: "ray",
  ensemble: [], measurementPoints: [],
  volumeStops: [{ position: 0, color: "#15254c", opacity: 0 },
    { position: .5, color: "#22abc7", opacity: .14 }, { position: 1, color: "#ffe38a", opacity: .75 }],
};

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const within = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
const point = (v: unknown): v is Triplet =>
  Array.isArray(v) && v.length === 3 && v.every(n => within(n, -1e12, 1e12));

export function isFieldAdvancedDisplay(v: unknown): v is FieldAdvancedDisplay {
  const levels = record(v) ? v.levels : null;
  if (!record(v) || Object.keys(v).length !== 9 ||
      !Array.isArray(levels) || levels.length > 4 ||
      levels.some((n, i) => !within(n, 0, 1e9) || i > 0 && n <= levels[i - 1]) ||
      !Array.isArray(v.planes) || v.planes.length > 3 || v.planes.some(p =>
        !record(p) || Object.keys(p).length !== 2 || !point(p.origin) || !point(p.normal) || !Math.hypot(...p.normal)) ||
      !within(v.radius, .001, .1) || !["lines", "tubes", "ribbons"].includes(String(v.trace)) ||
      !within(v.volumeSteps, 32, 160) || v.volumeSteps % 16 !== 0 ||
      (v.volumeMode !== "ray" && v.volumeMode !== "points") ||
      !Array.isArray(v.ensemble) || v.ensemble.length > 7 || !v.ensemble.every(isDocumentIdentity) ||
      new Set(v.ensemble.map(pin => pin.id)).size !== v.ensemble.length ||
      !Array.isArray(v.measurementPoints) || v.measurementPoints.length > 3 || v.measurementPoints.some(p => !point(p))) return false;
  const stops = v.volumeStops;
  return Array.isArray(stops) && stops.length >= 2 && stops.length <= 8 && stops.every((s, i) =>
    record(s) && Object.keys(s).length === 3 && within(s.position, 0, 1) &&
    (i === 0 ? s.position === 0 : s.position > stops[i - 1].position) &&
    (i !== stops.length - 1 || s.position === 1) &&
    typeof s.color === "string" && /^#[a-f0-9]{6}$/i.test(s.color) && within(s.opacity, 0, 1));
}
