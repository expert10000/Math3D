import type { CanonicalCurveDefinition } from "./contracts";
import { CURVE_SCENE_SOURCE_LIMIT, identifySceneDefinition, parseCurveScene, scenePolylinePath, type CurveSceneState } from "./curveScene";
import { adaptCurveDefinition } from "./infrastructure";
import type { MeshSectionResult, SectionPlane, SectionPlanePreset, SectionPolyline } from "../geometry/meshSection";

export const GEOMETRY_SECTION_CURVE_FAMILY = "geometry-section";

type SectionBoundaryRole = "outer" | "hole" | "open" | "unclassified";
const ROLE_LABELS: Record<SectionBoundaryRole, string> = {
  outer: "Outer boundary",
  hole: "Hole boundary",
  open: "Open boundary",
  unclassified: "Closed boundary",
};

export function geometrySectionCurveVertices(definition: CanonicalCurveDefinition) {
  return definition.representation === "polyline" && definition.source.familyId === GEOMETRY_SECTION_CURVE_FAMILY
    ? definition.source.points?.map(([x, y, z]) => ({ x, y, z })) : undefined;
}

export function geometrySectionCurveSummary(definition: CanonicalCurveDefinition) {
  if (definition.representation !== "polyline" || definition.source.familyId !== GEOMETRY_SECTION_CURVE_FAMILY) return null;

  const points = scenePolylinePath(definition);
  let length = 0;
  for (let index = 1; index < points.length; index++) {
    const [x0, y0, z0 = 0] = points[index - 1], [x, y, z = 0] = points[index];
    length += Math.hypot(x - x0, y - y0, z - z0);
  }
  const imported = definition.source.settings;
  const role = imported?.sectionRole;
  const source = definition.dependencies.find(dependency => dependency.module === "geometry" && dependency.relation === "section-boundary");
  return {
    current: { segmentCount: points.length - 1, length: Number.isFinite(length) ? length : null, closed: definition.domain.closed },
    imported: {
      segmentCount: typeof imported?.sectionSegmentCount === "number" && Number.isSafeInteger(imported.sectionSegmentCount)
        && imported.sectionSegmentCount >= 0 ? imported.sectionSegmentCount : null,
      length: typeof imported?.sectionLength === "number" && Number.isFinite(imported.sectionLength) && imported.sectionLength >= 0
        ? imported.sectionLength : null,
      role: typeof role === "string" && Object.hasOwn(ROLE_LABELS, role) ? ROLE_LABELS[role as SectionBoundaryRole] : null,
      geometryRevision: source?.revision ?? null,
    },
  };
}

export function appendSectionToCurveScene(
  scene: CurveSceneState,
  section: MeshSectionResult,
  source: { id: string; name: string; revision: number },
  plane: SectionPlane & { preset: SectionPlanePreset; offset: number },
): CurveSceneState {
  const count = section.polylines.length;
  if (!count) throw new Error("Section has no boundary curves to send.");
  const available = CURVE_SCENE_SOURCE_LIMIT - scene.entries.length;
  if (count > available) {
    throw new Error(`The section needs ${count} ${count === 1 ? "slot" : "slots"}. The Curves scene has ${available} available.`);
  }

  const names = new Set(scene.entries.map(entry => entry.group));
  const groupBase = `${(source.name.trim() || "Geometry").slice(0, 64).trimEnd()} section`;
  let group = groupBase;
  for (let suffix = 2; names.has(group); suffix++) group = `${groupBase} (${suffix})`;

  const roles = new Map<SectionPolyline["points"], SectionBoundaryRole>();
  for (const region of section.regions) {
    roles.set(region.outer.points, "outer");
    for (const hole of region.holes) roles.set(hole.points, "hole");
  }

  const roleCounts: Record<SectionBoundaryRole, number> = { outer: 0, hole: 0, open: 0, unclassified: 0 };
  const sectionTransferId = crypto.randomUUID();
  const entries = section.polylines.map(polyline => {
    const role = roles.get(polyline.points) ?? (polyline.closed ? "unclassified" : "open");
    const id = `curve-${crypto.randomUUID()}`;
    const name = `${group} · ${ROLE_LABELS[role]} ${++roleCounts[role]}`;
    const points = polyline.points.map(({ x, y, z }) => [x, y, z]);
    const definition = adaptCurveDefinition({
      id, revision: 1, label: name, representation: "polyline", dimension: 3, points,
      domain: { parameter: "t", min: 0, max: 1, closed: polyline.closed, periodic: false },
      units: { position: "scene-unit", parameter: "normalized segment index", angle: "rad" },
      sourceModule: "geometry",
      dependencies: [{
        module: "geometry", objectId: source.id, revision: String(source.revision),
        relation: "section-boundary", correspondence: "World-space section vertices in boundary order",
      }],
    });
    definition.source = {
      familyId: GEOMETRY_SECTION_CURVE_FAMILY, points, pointCount: points.length,
      settings: {
        sectionTransferId,
        sectionRole: role, sectionSegmentCount: points.length - (polyline.closed ? 0 : 1),
        sectionLength: polyline.length, sectionPlane: plane.preset, sectionPlaneOffset: plane.offset,
        sectionFaceAligned: section.faceAligned,
        sectionOriginX: plane.origin.x, sectionOriginY: plane.origin.y, sectionOriginZ: plane.origin.z,
        sectionNormalX: plane.normal.x, sectionNormalY: plane.normal.y, sectionNormalZ: plane.normal.z,
      },
    };
    return { id, name, group, visible: true, locked: false, definition: identifySceneDefinition(definition, id, name, 1) };
  });

  // Validate the full transfer before the caller replaces the scene.
  const active = entries.find(entry => entry.definition.source.settings?.sectionRole === "outer") ?? entries[0];
  return parseCurveScene({ ...scene, entries: [...scene.entries, ...entries], activeId: active.id, selectedIds: entries.map(entry => entry.id) });
}
