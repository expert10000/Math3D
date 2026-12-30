import { checkSolid, closedMeshVolume, sliceContours, type SolidReport } from "@math3d/core";
import { joinCoincidentGeometryMeshVertices, vertexUVs } from "../geometry/meshPositionIdentity";
import { computeMeshCurvatureWithAreas, estimateMeshFaceCurvature, MESH_FACE_CURVATURE_MASK, MESH_FACE_CURVATURE_QUALIFICATION } from "../mesh/meshDifferentialGeometry";
import { computeMeshFaceComponents, removeMeshFaceComponent } from "../mesh/meshFaceComponents";
import { checkMeshCapIntersections } from "../mesh/meshComponentCrossings";
import { computeMeshQualityReport } from "../mesh/meshQualityReport";
import { measureMeshShellVolumes } from "../mesh/meshShellVolumes";
import { canRepairMeshShellWinding, prepareMeshShellWindingRepair, repairMeshShellWinding } from "../mesh/meshShellWinding";
import { computeVertexNormals } from "../mesh/meshOps";
import { removeNonManifoldIncidentFace } from "../mesh/nonManifoldFaceRepair";
import {
  appendPlanarBoundaryCap, capCrossingsAllowApply, MAX_BOUNDARY_CAP_EDGES,
  planarCapCrossingRequest, preparePlanarBoundaryCap, prepareShallowBoundaryCap,
} from "../mesh/planarBoundaryCap";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { computeMeshTopologyInspector } from "../mesh/topologyInspector";
import { simplifyPlanarVertex } from "../mesh/planarVertexSimplification";
import { prepareMeshVertexSplit, splitMeshVertexFans } from "../mesh/meshVertexSplit";
import { meshFingerprint } from "./meshHandoff";
import { inspectPatch, refine, sampleRefinementDrift } from "./meshRefinement";
import type { StudyProfile } from "./studyProfile";
import { studyMeshPath, type RouteSettings } from "./meshPathStudy";

type Source = Pick<SurfaceMeshData, "label" | "positions" | "indices" | "uvs" | "normals">;
export type MeshStudyRequest = { source: Source } & (
  | { stage: "quality" }
  | { stage: "issues" }
  | { stage: "edit"; operation: "refine" | "adaptive-refine" | "seams" | "winding" | "cap" | "degenerate" | "duplicate" | "nonmanifold" | "split-vertex" | "planar-simplify" | "crease-simplify" | "remove-crossing-shell";
      face: number; ring: boolean; splitAbove?: number; capBudget?: number; allowShallowCap?: boolean; retainCrossingSelection?: boolean; vertex?: number; issueEdge?: string }
  | { stage: "slice"; axis: "z" | "y"; fraction: number }
  | { stage: "solid"; budget: number }
  | ({ stage: "path" } & RouteSettings)
  | { stage: "volume"; axis: "z" | "y"; slabs: number }
);
type Indexed = SurfaceMeshData & { indices: Uint32Array };
type EditOperation = Extract<MeshStudyRequest, { stage: "edit" }>["operation"];
type MeshStudyIssue = {
  label: string;
  faces: readonly number[];
  incidentCount?: number;
  vertices?: readonly number[];
  edge?: string;
  repair?: EditOperation;
};

const issueLimit = 32;

function inspectIssues(mesh: Indexed) {
  const topology = computeMeshTopologyInspector(mesh, {
    rowLimit: issueLimit, includeIssueExamples: true, includeNonManifoldEdgeExamples: true,
  })!;
  const examples = topology.issueExamples!;
  const quality = computeMeshQualityReport(mesh, { maxListedDefects: issueLimit });
  const groups: { label: string; total: number; items: MeshStudyIssue[] }[] = [
    { label: "Nonmanifold edges", total: topology.nonManifoldEdgeCount,
      items: topology.nonManifoldEdgeExamples!.map(item => ({
        label: `Edge ${item.a}–${item.b}`, faces: item.incidentFaceOrdinals, incidentCount: item.incidentFaceCount,
        vertices: [item.a, item.b], edge: `${item.a}-${item.b}`,
        repair: item.incidentFaceCount === 3 ? "nonmanifold" : undefined,
      })) },
    { label: "Nonmanifold vertices", total: topology.nonManifoldVertexCount,
      items: examples.nonManifoldVertices.map(item => ({ label: `Vertex ${item.vertex}`, faces: item.faces,
        incidentCount: item.incidentCount, vertices: [item.vertex], repair: "split-vertex" })) },
    { label: "Winding conflicts", total: topology.windingConflictEdgeCount,
      items: examples.windingEdges.map(item => ({ label: `Edge ${item.vertices.join("–")}`, faces: item.faces,
        vertices: item.vertices, repair: topology.orientable === true ? "winding" : undefined })) },
    { label: "Boundary loops and chains", total: topology.boundaryLoops.length,
      items: topology.boundaryLoops.slice(0, issueLimit).map((loop, i) => ({
        label: `${loop.label} (${loop.edgeCount} edges)`, faces: examples.boundaryFaces[i] == null ? [] : [examples.boundaryFaces[i]!],
        vertices: loop.closed && loop.edgeCount <= MAX_BOUNDARY_CAP_EDGES
          ? [...loop.vertices, loop.vertices[0]] : loop.vertices,
        edge: loop.edges[0], repair: loop.closed && loop.edgeCount <= MAX_BOUNDARY_CAP_EDGES ? "cap" : undefined,
      })) },
    { label: "Duplicate faces", total: topology.duplicateFaceCount,
      items: examples.duplicateFaces.map(face => ({ label: `Face ${face}`, faces: [face], repair: "duplicate" })) },
    { label: "Degenerate faces", total: quality.topology.degenerateFaceCount,
      items: quality.defects.degenerateFaces.map(({ faceIndex }) => ({ label: `Face ${faceIndex}`, faces: [faceIndex], repair: "degenerate" })) },
  ];
  return groups;
}

function indexed(source: Source): Indexed {
  const { positions, indices, label } = source;
  const size = indices?.length ?? positions.length / 3;
  if (size > 150000 || positions.length > 450000)
    throw Error("For an interactive study, use at most 50,000 triangles and 150,000 vertices.");
  if (!size || size % 3 || positions.length % 3 || !positions.every(Number.isFinite) ||
      indices?.some(i => i >= positions.length / 3)) throw Error("Select finite triangles with valid vertex indices.");
  return { label, positions, uvs: vertexUVs(source)?.slice() ?? null, normals: source.normals,
    indices: indices ?? Uint32Array.from({ length: size }, (_, i) => i), source: { kind: "csg" } };
}

// Keep the supplied index topology for all measurements, including intentional seams.
function quality(mesh: Indexed, progress?: (message: string) => void) {
  const phases = { faces: "Measuring faces", edges: "Checking indexed edges", finalize: "Summarizing quality" };
  let reported: keyof typeof phases | undefined;
  const q = computeMeshQualityReport(mesh, {
    maxListedDefects: 32,
    onProgress: progress && (({ phase }) => {
      if (phase === reported) return;
      reported = phase;
      progress(phases[phase]);
    }),
  });
  const angles = q.fields.face.minimumAngleDeg;
  const counts = Array<number>(12).fill(0), firstFace = Array<number>(12).fill(-1);
  let worst = -1, area = 0;
  for (let i = 0; i < angles.length; i++) {
    if (!q.fields.faceValidMask[i] || !Number.isFinite(angles[i])) continue;
    area += q.fields.face.triangleArea[i];
    const bin = Math.max(0, Math.min(11, Math.floor(angles[i] / 5)));
    counts[bin]++;
    if (firstFace[bin] < 0) firstFace[bin] = i;
    if (worst < 0 || angles[i] < angles[worst]) worst = i;
  }
  const used = new Set(mesh.indices).size;
  const edges = q.fields.edgeLength.length;
  const summary = {
    vertices: q.vertexCount, faces: q.faceCount, edges, unused: q.vertexCount - used, area,
    euler: q.topology.degenerateFaceCount ? null : used - edges + q.faceCount,
    ...q.topology, metrics: q.metrics, conventions: q.conventions,
  };
  const distribution: StudyProfile = {
    axis: "Minimum angle, 5° bin centers", unit: "faces",
    x: counts.map((_, i) => 5 * i + 2.5), series: [{ label: "Triangle count", color: "#00695f", values: counts, pointsOnly: true }],
  };
  return { summary, angles, worst, distribution, firstFace, counts };
}

function curvature(mesh: Indexed) {
  const result = computeMeshCurvatureWithAreas(mesh);
  const field = result?.field;
  let peak = -1, count = 0, minK = -1, maxK = -1;
  const H = new Float64Array(mesh.indices.length / 3).fill(NaN);
  const K = new Float64Array(H.length).fill(NaN);
  if (field) for (let i = 0; i < H.length; i++) {
    const tri = mesh.indices.subarray(3 * i, 3 * i + 3);
    const curvature = estimateMeshFaceCurvature(field, tri);
    if (!curvature) continue;
    H[i] = curvature.meanAbsoluteH;
    K[i] = curvature.meanK;
    if (peak < 0 || H[peak] < H[i]) peak = i;
    if (minK < 0 || K[minK] > K[i]) minK = i;
    if (maxK < 0 || K[maxK] < K[i]) maxK = i;
    count++;
  }
  // The angle defect K·A is defined at polyhedral corners even when the
  // smooth principal-curvature identity fails there. Keep face probes masked.
  let integratedK: number | null = null;
  if (field && result && field.K.every((k, v) =>
      Number.isFinite(k) && !(field.warningMask[v] & MESH_FACE_CURVATURE_MASK) && result.dualArea[v] > 0))
    integratedK = field.K.reduce((sum, k, v) => sum + k * result.dualArea[v], 0);
  return { H, K, peak, minK, maxK, count, integratedK, curvatureQualification: MESH_FACE_CURVATURE_QUALIFICATION };
}

function editMetrics(mesh: Indexed) {
  const { summary } = quality(mesh);
  const topology = computeMeshTopologyInspector(mesh)!;
  let orientedVolume: number | null = null;
  if (!summary.boundaryEdgeCount && !summary.nonManifoldEdgeCount && !summary.degenerateFaceCount &&
      !topology.nonManifoldVertexCount && !topology.duplicateFaceCount && !topology.windingConflictEdgeCount) {
    const groups = computeMeshFaceComponents(mesh.indices, mesh.positions.length / 3);
    if (groups.components.length === 1) orientedVolume = measureMeshShellVolumes(mesh.positions, mesh.indices, groups)[0].signedVolume;
  }
  return { ...summary, nonManifoldVertexCount: topology.nonManifoldVertexCount,
    duplicateFaceCount: topology.duplicateFaceCount, windingConflictEdgeCount: topology.windingConflictEdgeCount, orientedVolume };
}

function previewCap(mesh: Indexed, face: number, budget?: number, issueEdge?: string, allowShallowCap?: boolean) {
  const triangle = mesh.indices.subarray(face * 3, face * 3 + 3);
  const edges = Array.from(triangle, (a, i) => {
    const b = triangle[(i + 1) % 3];
    return `${Math.min(a, b)}-${Math.max(a, b)}`;
  });
  const topology = computeMeshTopologyInspector(mesh, { itemLimit: MAX_BOUNDARY_CAP_EDGES })!;
  const loops = topology.boundaryLoops.filter(loop => issueEdge === undefined
    ? loop.edges.some(edge => edges.includes(edge)) : edges.includes(issueEdge) && loop.edges.includes(issueEdge));
  if (loops.length !== 1) throw Error("Pick a source triangle touching exactly one listed boundary loop.");
  const cap = (allowShallowCap ? prepareShallowBoundaryCap : preparePlanarBoundaryCap)(mesh, loops[0]);
  const { positions, indices, first, second } = planarCapCrossingRequest(mesh, cap);
  const coverage = checkMeshCapIntersections(positions, indices, first, second, budget);
  return {
    mesh: computeVertexNormals({ ...appendPlanarBoundaryCap(mesh, cap), label: mesh.label + " · capped" }),
    affected: first.length,
    parents: Array.from({ length: indices.length / 3 }, (_, i) => i < second.length ? i : null),
    cap: { loop: loops[0], coverage, relativeWarp: cap.relativeWarp },
  };
}

function removeDuplicateFaces(mesh: Indexed) {
  const firstWinding = new Map<string, number>();
  const removed: number[] = [], parents: number[] = [];
  for (let offset = 0; offset < mesh.indices.length; offset += 3) {
    const [a, b, c] = mesh.indices.subarray(offset, offset + 3);
    if (a === b || b === c || a === c) {
      parents.push(offset / 3);
      continue;
    }
    const sorted = [a, b, c].sort((x, y) => x - y);
    const key = sorted.join("/");
    const orientation = a === sorted[0] ? b : b === sorted[0] ? c : a;
    const first = firstWinding.get(key);
    if (first === undefined) {
      firstWinding.set(key, orientation);
      parents.push(offset / 3);
    } else {
      if (first !== orientation) throw Error("Coincident faces with opposite winding require an explicit surface choice.");
      removed.push(offset / 3);
    }
  }
  if (!removed.length) throw Error("No duplicate indexed faces share the same winding.");
  const output = removeMeshFaceComponent(mesh, Uint32Array.from(removed));
  return { mesh: { ...output, label: mesh.label + " · duplicate faces removed" }, affected: removed.length, parents };
}

export function isShellCrossingFinding(reason: string) {
  return reason === "crossing" || reason === "coplanar-overlap";
}

function previewCrossingShellRemoval(mesh: Indexed, face: number, budget?: number, retainSelection = false) {
  const { components, faces } = computeMeshFaceComponents(mesh.indices, mesh.positions.length / 3);
  if (components.length < 2) throw Error("Choose a face on a separate intersecting shell.");
  const componentByFace = new Uint32Array(faces.length);
  components.forEach(({ offset, faceCount }, index) => {
    for (let i = offset; i < offset + faceCount; i++) componentByFace[faces[i]] = index;
  });
  const selected = componentByFace[face];
  const source = checkSolid(mesh, budget);
  if (!source.search.complete || source.uncertain || source.findings.length < source.invalid)
    throw Error("The source Solid check is incomplete. Increase the search budget or inspect the unresolved findings.");
  if (!source.findings.length) throw Error("No crossing or overlap was found for the selected shell.");
  const counterparts = new Set<number>();
  for (const { reason, faceA, faceB } of source.findings) {
    const a = componentByFace[faceA], b = faceB === null ? null : componentByFace[faceB];
    if (!isShellCrossingFinding(reason) || b === null || (a === selected) === (b === selected))
      throw Error("Every finding must be a crossing or overlap between the selected shell and a retained shell.");
    counterparts.add(a === selected ? b : a);
  }

  const removing = retainSelection ? counterparts : new Set([selected]);
  const removed = faces.filter(face => removing.has(componentByFace[face])).sort();
  const output = removeMeshFaceComponent(mesh, removed);
  const retained = checkSolid(output, budget);
  if (retained.status !== "valid") throw Error("The retained shells did not pass the complete Solid check.");
  const parents = Array.from({ length: faces.length }, (_, i) => i).filter(i => !removing.has(componentByFace[i]));
  const removedShellFirstFaces = [...removing].map(index => components[index].firstFace).sort((a, b) => a - b);
  const label = mesh.label + (removing.size === 1 ? " · crossing shell removed" : " · crossing shells removed");
  return { mesh: { ...output, label }, affected: removed.length, parents,
    shellRemoval: { firstFace: removedShellFirstFaces[0], removedShellFirstFaces, retainedSelection: retainSelection, sourcePairs: source.findings.length,
      retainedVolume: retained.volume, retainedShells: retained.shells.length, budget: retained.budget } };
}

function preview(mesh: Indexed, settings: MeshStudyRequest & { stage: "edit" }): {
  mesh: SurfaceMeshData; affected: number; parents?: readonly (number | null)[]; cap?: ReturnType<typeof previewCap>["cap"];
  refinementDrift?: ReturnType<typeof sampleRefinementDrift>;
  simplified?: ReturnType<typeof simplifyPlanarVertex>["simplified"];
  vertexSplit?: { vertex: number; duplicate: number; movedFaces: number[]; fanKind: "closed" | "boundary";
    duplicates: { vertex: number; faces: number[] }[] };
  shellRemoval?: ReturnType<typeof previewCrossingShellRemoval>["shellRemoval"];
} {
  const { operation, face, ring } = settings;
  if (operation === "planar-simplify" || operation === "crease-simplify")
    return { ...simplifyPlanarVertex(mesh, settings.vertex ?? -1, operation === "crease-simplify"), affected: 1 };
  if (operation === "split-vertex") {
    const plan = prepareMeshVertexSplit(mesh, settings.vertex ?? -1, true);
    const firstDuplicate = mesh.positions.length / 3;
    const duplicates = plan.fans.slice(1).map((fan, index) => ({ vertex: firstDuplicate + index,
      faces: fan.map(offset => Math.floor(offset / 3)).sort((a, b) => a - b) }));
    const movedFaces = duplicates.flatMap(item => item.faces).sort((a, b) => a - b);
    return { mesh: { ...splitMeshVertexFans(mesh, plan), label: mesh.label + " · vertex split" }, affected: movedFaces.length,
      parents: Array.from({ length: mesh.indices.length / 3 }, (_, i) => i),
      vertexSplit: { vertex: plan.vertex, duplicate: firstDuplicate, movedFaces, fanKind: plan.fanKind, duplicates } };
  }
  if (!Number.isInteger(face) || face < 0 || face >= mesh.indices.length / 3) throw Error("Select a source triangle.");
  if (operation === "remove-crossing-shell") return previewCrossingShellRemoval(mesh, face, settings.capBudget, settings.retainCrossingSelection);
  if (operation === "cap") return previewCap(mesh, face, settings.capBudget, settings.issueEdge, settings.allowShallowCap);
  if (operation === "nonmanifold") {
    const topology = computeMeshTopologyInspector(mesh, { includeNonManifoldEdgeExamples: true });
    const edges = topology?.nonManifoldEdgeExamples?.filter(edge => edge.incidentFaceOrdinals.includes(face) &&
      (settings.issueEdge === undefined || settings.issueEdge === `${edge.a}-${edge.b}`)) ?? [];
    if (edges.length !== 1 || edges[0].incidentFaceCount !== 3)
      throw Error("Pick a triangle on exactly one listed edge shared by three faces.");
    const output = removeNonManifoldIncidentFace(mesh, edges[0], face);
    const parents = Array.from({ length: mesh.indices.length / 3 - 1 }, (_, i) => i < face ? i : i + 1);
    return { mesh: computeVertexNormals({ ...output, label: mesh.label + " · face removed" }), affected: 1, parents };
  }
  if (operation === "duplicate") return removeDuplicateFaces(mesh);
  if (operation === "degenerate") {
    const { faceValidMask } = computeMeshQualityReport(mesh).fields;
    const removed: number[] = [], parents: number[] = [];
    faceValidMask.forEach((valid, ordinal) => (valid ? parents : removed).push(ordinal));
    if (!removed.length) throw Error("No degenerate faces meet the relative area tolerance.");
    if (!parents.length) throw Error("Removing the degenerate faces would leave no surface.");
    const output = removeMeshFaceComponent(mesh, Uint32Array.from(removed));
    return { mesh: computeVertexNormals({ ...output, label: mesh.label + " · degenerates removed" }), affected: removed.length, parents };
  }
  if (operation === "refine" || operation === "adaptive-refine") {
    const adaptive = operation === "adaptive-refine";
    const source = inspectPatch(mesh, !adaptive);
    const output = refine(source, face, ring, adaptive ? settings.splitAbove ?? NaN : undefined);
    return { mesh: output.mesh, affected: output.patch.length, parents: output.parents,
      refinementDrift: sampleRefinementDrift(source, output) };
  }
  if (operation === "seams") {
    const joined = joinCoincidentGeometryMeshVertices(mesh);
    const affected = (mesh.positions.length - joined.positions.length) / 3;
    if (!affected) throw Error("No vertices share exactly equal positions. Nearby gaps are left intact.");
    return { mesh: computeVertexNormals({ ...joined, label: mesh.label + " · joined" }), affected };
  }
  const groups = computeMeshFaceComponents(mesh.indices, mesh.positions.length / 3);
  const ordinal = groups.faces.indexOf(face);
  const i = groups.components.findIndex(c => c.offset <= ordinal && ordinal < c.offset + c.faceCount);
  const { offset, faceCount } = groups.components[i];
  const volume = measureMeshShellVolumes(mesh.positions, mesh.indices, groups)[i];
  if (!canRepairMeshShellWinding(volume)) throw Error("This shell has no repairable winding conflict. Inspect boundaries and nonmanifold edges.");
  const plan = prepareMeshShellWindingRepair(mesh, groups.faces.slice(offset, offset + faceCount), volume);
  return { mesh: { ...repairMeshShellWinding(mesh, plan), label: mesh.label + " · oriented" }, affected: plan.faces.length };
}

export function runMeshStudy(settings: MeshStudyRequest, progress?: (message: string) => void) {
  progress?.("Preparing source mesh");
  const mesh = indexed(settings.source);
  const fingerprint = meshFingerprint({ ...settings.source, source: mesh.source });
  switch (settings.stage) {
    case "path":
      progress?.("Solving surface paths");
      return { stage: settings.stage, fingerprint, ...studyMeshPath(mesh, settings) };
    case "volume": {
      const { axis, slabs } = settings;
      progress?.(`Integrating ${slabs} sections`);
      const volume = closedMeshVolume(mesh, axis === "y" ? [0,1,0] : [0,0,1], slabs);
      const origin = volume.origin[axis === "y" ? 1 : 2];
      const profile: StudyProfile = {
        axis: axis + " (u)", unit: "u²", x: volume.rows.map(row => origin + row.distance),
        series: [{ label: "Net cross-section area", color: "#00695f", values: volume.rows.map(row => row.area) }],
      };
      return { stage: settings.stage, fingerprint, volume, profile };
    }
    case "quality": {
      const metrics = quality(mesh, progress);
      progress?.("Estimating curvature");
      return { stage: settings.stage, fingerprint, ...metrics, ...curvature(mesh) };
    }
    case "issues": {
      progress?.("Finding indexed topology issues");
      return { stage: settings.stage, fingerprint, groups: inspectIssues(mesh) };
    }
    case "edit": {
      progress?.("Preparing edit preview");
      if ((settings.operation === "planar-simplify" || settings.operation === "crease-simplify") && settings.source.uvs && !mesh.uvs)
        throw Error("A simplification requires a finite UV pair for each textured vertex.");
      if (settings.operation === "split-vertex" && settings.source.uvs && !mesh.uvs)
        throw Error("A split requires a finite UV pair for each textured vertex.");
      if (settings.operation === "remove-crossing-shell" && settings.source.uvs && !mesh.uvs)
        throw Error("Shell removal requires a finite UV pair for each textured vertex.");
      if (settings.operation === "adaptive-refine" && settings.source.uvs && !mesh.uvs)
        throw Error("An adaptive split requires a finite UV pair for each textured vertex.");
      const { mesh: output, affected, parents, cap, refinementDrift, simplified, vertexSplit, shellRemoval } = preview(mesh, settings);
      progress?.("Comparing source and preview topology");
      const before = editMetrics(mesh), after = editMetrics(indexed(output));
      const topologyRisk = !!(after.degenerateFaceCount || after.nonManifoldEdgeCount ||
        after.nonManifoldVertexCount || after.duplicateFaceCount);
      const windingRisk = after.windingConflictEdgeCount > before.windingConflictEdgeCount;
      const risky = topologyRisk || windingRisk || !!refinementDrift?.nonAlignedChildren || (cap != null && !capCrossingsAllowApply(cap.coverage));
      const uvStatus = !settings.source.uvs ? "absent" : !mesh.uvs ? "invalid" :
        !output.uvs ? "seam conflict" : settings.operation === "refine" || settings.operation === "adaptive-refine" ? "interpolated" : "preserved";
      return { stage: settings.stage, fingerprint, before, after, output, affected, parents, risky, topologyRisk, windingRisk, cap,
        uvStatus, refinementDrift, simplified, vertexSplit, shellRemoval };
    }
    case "solid": {
      let report: SolidReport | undefined, reason: string | undefined;
      progress?.("Checking solid validity");
      try { report = checkSolid(mesh, settings.budget); }
      catch (e) { reason = (e as Error).message; }
      return { stage: settings.stage, fingerprint, report, reason };
    }
    case "slice": {
      const { axis, fraction } = settings;
      progress?.("Intersecting triangles with the section plane");
      if (!(fraction >= 0 && fraction <= 1)) throw Error("Choose a section inside the bounds.");
      let min = Infinity, max = -Infinity;
      const d = axis === "y" ? 1 : 2;
      for (const i of mesh.indices) {
        const v = mesh.positions[i * 3 + d];
        min = Math.min(v, min);
        max = Math.max(v, max);
      }
      const h = min + fraction * (max - min);
      const slice = sliceContours(mesh, h, axis);
      slice.paths.sort((a, b) => b.length - a.length);
      return { stage: settings.stage, fingerprint, axis, h, ...slice };
    }
  }
}
export type MeshStudyResult = ReturnType<typeof runMeshStudy>;
type Section = MeshStudyResult & { stage: "slice" };

export function sectionPath(slice: Section, index: number) {
  const path = slice.paths[index];
  if (!path) return null;
  const { axis, h, fingerprint } = slice;
  const points = path.vertices.map(([x, v]) => axis === "y" ? { x, y: h, z: -v } : { x, y: v, z: h });
  if (path.closed) points.push({ ...points[0] });
  return { points, closed: path.closed, length: path.length, area: path.area, axis, h, index, fingerprint };
}
export type MeshStudyPath = NonNullable<ReturnType<typeof sectionPath>>;
