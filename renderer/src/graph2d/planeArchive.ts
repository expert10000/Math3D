import {
  createProjectNote,
  upsertMath3DProjectNote,
  parseMath3DProject,
  structuralHash,
  sectionSurface,
  measurePlane,
} from "@math3d/core";
import type { PlaneVisit } from "../components/PlaneHistory";
import { planeProject } from "./planeProject";
const title = "Plane history v1";
export function archivePlanes(
  current: PlaneVisit,
  visits: PlaneVisit[],
  key: string,
) {
  if (visits.length > 8) throw Error("Too many pinned planes");
  const project = planeProject(current.recipe, current.active, key);
  return upsertMath3DProjectNote(
    project,
    createProjectNote({
      kind: "text",
      title,
      projectId: project.identity.id,
      body: JSON.stringify({ current, visits }),
      createdAt: Date.now(),
      stableKey: ["plane-history", key],
    }),
  );
}
export function restorePlanes(raw: string) {
  if (raw.length > 2000000) throw Error("Oversized plane study");
  const project = parseMath3DProject(raw),
    notes = project.notes?.filter((n) => n.title === title);
  if (notes?.length !== 1) throw Error("Missing plane history");
  const data = JSON.parse(notes[0].body) as {
    current: PlaneVisit;
    visits: PlaneVisit[];
  };
  if (!Array.isArray(data?.visits) || data.visits.length > 8)
    throw Error("Invalid plane history");
  const source = data.current?.recipe?.source;
  if (typeof source !== "string" || source.length > 512)
    throw Error("Invalid source");
  const models = new Map<number, ReturnType<typeof sectionSurface>>();
  for (const v of [data.current, ...data.visits]) {
    const r = v?.recipe;
    if (
      !r ||
      r.source !== source ||
      !Array.isArray(r.normal) ||
      r.normal.length !== 3 ||
      !r.normal.every((x) => Number.isFinite(x) && Math.abs(x) <= 1) ||
      !Number.isSafeInteger(v.active) ||
      !Number.isFinite(r.distance)
    )
      throw Error("Invalid plane recipe");
    const mesh = models.get(r.side) ?? sectionSurface(source, r.side);
    models.set(r.side, mesh);
    const c = measurePlane(mesh, r.normal, r.distance);
    if (c.status === "ambiguous" || !c.contours[v.active])
      throw Error("Plane selection no longer resolves");
  }
  const expected = planeProject(
    data.current.recipe,
    data.current.active,
    "replay",
  );
  if (structuralHash(project.workspace) !== structuralHash(expected.workspace))
    throw Error("Stored Surface or Curves differ from replay");
  return data;
}
