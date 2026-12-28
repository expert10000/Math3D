import { meshDistance, meshPath, pathMethod } from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { inspectPatch, refine } from "./meshRefinement";
import type { StudyProfile } from "./studyProfile";

export type RouteSettings = { start: number; end: number; factor: number; levels: number };
type IndexedMesh = SurfaceMeshData & { indices: Uint32Array };
export const routeLimit = 10000;

/** The heat estimate is a scalar field. Only the Dijkstra path supplies connected vertices. */
function solve(mesh: IndexedMesh, settings: RouteSettings) {
  const { start, end, factor } = settings;
  try {
    const heat = meshDistance(mesh, [start, end, factor]);
    return { ...heat, reason: null };
  } catch (error) {
    const edge = meshPath(mesh, [start, end]);
    return {
      ...edge, edge: edge.distance, targetEdge: edge.length, targetEstimate: null,
      estimate: edge.ids.map(() => null), reason: (error as Error).message,
      heatResidual: null, poissonResidual: null, outside: null, time: null,
      qualification: null, heatIterations: null, poissonIterations: null, flatFaces: null, usedFaces: null, total: null,
    };
  }
}

export function studyMeshPath(input: IndexedMesh, settings: RouteSettings) {
  if (!(settings.factor > 0 && Number.isFinite(settings.factor)) ||
      !Number.isInteger(settings.levels) || settings.levels < 0 || settings.levels > 3)
    throw Error("Choose a positive heat time factor and zero to three subdivisions.");
  if (settings.start === settings.end) throw Error("Choose two different vertices.");
  let mesh = input, reason: string | null = null;
  const rows = [];
  for (let level = 0; level <= settings.levels; level++) {
    try {
      if (level > 0) {
        if (mesh.indices.length / 3 * 4 > routeLimit) throw Error("The next subdivision exceeds 10,000 triangles.");
        // Preserve original IDs and distinct seams, including coincident disconnected components.
        const next = refine(inspectPatch(mesh, false), "all", false).mesh;
        if (!next.indices || next.positions.length / 3 > routeLimit) throw Error("The next subdivision exceeds 10,000 vertices.");
        mesh = { ...next, indices: next.indices };
      }
      const d = solve(mesh, settings);
      rows.push({ level, vertices: mesh.positions.length / 3, faces: mesh.indices.length / 3,
        method: d.method, checksum: d.meshChecksum, chord: d.targetChord, edge: d.targetEdge, heat: d.targetEstimate,
        heatResidual: d.heatResidual, poissonResidual: d.poissonResidual, time: d.time, outside: d.outside, warning: d.reason,
        qualification: d.qualification, heatIterations: d.heatIterations, poissonIterations: d.poissonIterations,
        flatFaces: d.flatFaces, usedFaces: d.usedFaces, heatMass: d.total });
      if (!d.path.length) { reason = "The selected vertices are on disconnected components."; break; }
      if (settings.levels) continue;
      const byId = new Map(d.ids.map((id, i) => [id, i]));
      const at = d.path.map(id => byId.get(id)!);
      const profile: StudyProfile = {
        axis: "Edge distance (u)", unit: "u", x: at.map(i => d.edge[i]!),
        series: [
          { label: "Chord distance", color: "#075baf", values: at.map(i => d.chord[i]) },
          { label: "Heat distance", color: "#ad501b", values: at.map(i => d.estimate[i]) },
        ],
      };
      const points = d.path.map(id => {
        const k = 3 * id, p = mesh.positions;
        return { x: p[k], y: p[k + 1], z: p[k + 2] };
      });
      return { rows, profile, reason, route: { points, ids: d.path, length: d.targetEdge!, method: pathMethod } };
    } catch (error) {
      if (!rows.length) throw error;
      reason = (error as Error).message;
      break;
    }
  }
  const profile: StudyProfile = {
    axis: "Subdivision level", unit: "u", x: rows.map(r => r.level),
    series: [
      { label: "Shortest edge path", color: "#075baf", values: rows.map(r => r.edge) },
      { label: "Heat distance", color: "#ad501b", values: rows.map(r => r.heat) },
    ],
  };
  return { rows, profile, reason, route: null };
}

export type EdgePathTransfer = {
  start: number; end: number; fingerprint: string; length: number; fraction: number;
  points: { x: number; y: number; z: number }[];
};
