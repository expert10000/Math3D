import type { GeometryScene } from "./types";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isPoint = (value: unknown): boolean => isRecord(value) &&
  [value.x, value.y, value.z].every((coordinate) => typeof coordinate === "number" && Number.isFinite(coordinate));

const validateSceneItem = (kind: keyof GeometryScene, value: unknown): boolean => {
  if (!isRecord(value)) return false;
  if (kind === "points") return isPoint(value);
  if (kind === "segments") return isPoint(value.a) && isPoint(value.b);
  if (kind === "lines") return isPoint(value.origin) && isPoint(value.direction);
  if (kind === "planes") return isPoint(value.point) && isPoint(value.normal);
  if (kind === "triangles") return isPoint(value.a) && isPoint(value.b) && isPoint(value.c);
  if (kind === "polygons") return Array.isArray(value.vertices) && value.vertices.length >= 3 && value.vertices.every(isPoint);
  if (kind === "polyhedra") return Array.isArray(value.faces) && value.faces.every((face: unknown) => validateSceneItem("polygons", face));
  return false;
};

export const serializeDemoSceneSource = (scene: GeometryScene): string => JSON.stringify(scene, null, 2);

export const parseDemoSceneSource = (source: string): GeometryScene => {
  const parsed: unknown = JSON.parse(source);
  if (!isRecord(parsed)) throw new Error("Scene source must be a JSON object.");
  const kinds: Array<keyof GeometryScene> = ["points", "segments", "lines", "planes", "triangles", "polygons", "polyhedra"];
  for (const kind of kinds) {
    const items = parsed[kind];
    if (items === undefined) continue;
    if (!Array.isArray(items) || !items.every((item: unknown) => validateSceneItem(kind, item))) {
      throw new Error(`Invalid ${kind} in scene source.`);
    }
  }
  return parsed as GeometryScene;
};
