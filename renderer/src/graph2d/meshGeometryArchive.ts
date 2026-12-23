import {
  diagnoseMeshGeometry,
  geometryClasses,
  geometryMethod,
  advancedGeometryMethod,
  diagnoseMeshGeometryAdvanced,
} from "../../../packages/core/src/meshGeometry";
import { closedMeshBytes } from "../../../packages/core/src/closedMeshReference";
import { sha256Checksum } from "../../../packages/core/src/documentIdentity";
import type { SliceMesh } from "../../../packages/core/src/planeSlice";
import {
  saveClosedMesh,
  replayClosedMesh,
  maxClosedArchiveBytes,
  type ClosedMeshView,
} from "./closedMeshArchive";
import type { GeometryFilter } from "./meshGeometrySeries";
import type { GeometryPlane } from "../components/GeometryPairPreview";
import { retainedPairs, type DiagnosticReport } from "./geometryEvidence";
export type GeometryState = {
  report: DiagnosticReport;
  pair?: string;
  relation?: string;
  selected: string;
  plane: GeometryPlane;
  filter: GeometryFilter;
  component: number | null;
};
const method = "math3d.mesh-geometric-diagnostics/1";
const advanced = "math3d.mesh-geometric-diagnostics/2";
const evidence = {
  scope: "bounded nonadjacent binary64 diagnostic",
  windowsInstalled: "unverified",
  androidInstalled: "unverified",
  externalEngineExecution: "unverified",
};
const advancedEvidence = {
  ...evidence,
  scope: "bounded adjacency and component probes",
  independentReproduction: "unverified",
};
const checksum = (raw: string) => sha256Checksum(new TextEncoder().encode(raw));
function checked(view: ClosedMeshView, state: GeometryState, report = state?.report): GeometryState {
  if (
    !state ||
    !report ||
    (report.method !== geometryMethod && report.method !== advancedGeometryMethod) ||
    report.meshChecksum !== sha256Checksum(closedMeshBytes(view.mesh))
  )
    throw Error("Geometry report does not describe the exact mesh");
  if (
    !["xy", "xz", "yz"].includes(state.plane) ||
    !(state.filter === "all" || geometryClasses.includes(state.filter)) ||
    !(
      state.component === null ||
      (Number.isSafeInteger(state.component) &&
        state.component >= 0 &&
        state.component < report.components.length)
    ) ||
    typeof state.selected !== "string" ||
    (report.issues.length ? !report.issues.some((i) => i.id === state.selected) : state.selected !== "")
  )
    throw Error("Invalid geometric diagnostic selection");
  const common = {
    report,
    selected: state.selected,
    plane: state.plane,
    filter: state.filter,
    component: state.component,
  };
  if (report.method === geometryMethod) {
    if (state.pair !== undefined || state.relation !== undefined) throw Error("Unexpected v1 selection");
    return common;
  }
  const pairs = retainedPairs(report);
  const pair = state.pair ?? (state.selected || report.pairs[0]?.id || "");
  const relation = state.relation ?? report.relations[0]?.id ?? "";
  if (
    (pairs.size ? !pairs.has(pair) : pair !== "") ||
    (report.relations.length ? !report.relations.some((r) => r.id === relation) : relation !== "")
  )
    throw Error("Invalid pair or relation selection");
  return { ...common, pair, relation };
}
export function saveMeshGeometryArchive(view: ClosedMeshView, state: GeometryState) {
  const v2 = state.report.method === advancedGeometryMethod;
  const payload = {
    method: v2 ? advanced : method,
    closedMesh: saveClosedMesh(view),
    geometry: checked(view, state),
    evidence: v2 ? advancedEvidence : evidence,
  };
  const archive = JSON.stringify({ payload, checksum: checksum(JSON.stringify(payload)) });
  if (new TextEncoder().encode(archive).length > maxClosedArchiveBytes)
    throw Error("Oversized geometric diagnostic archive");
  return archive;
}
export function replayMeshGeometryArchive(raw: string, locked?: SliceMesh) {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).length > maxClosedArchiveBytes)
    throw Error("Oversized geometric diagnostic archive");
  const a = JSON.parse(raw);
  const v2 = a?.payload?.method === advanced;
  if ((!v2 && a?.payload?.method !== method) || a.checksum !== checksum(JSON.stringify(a.payload)))
    throw Error("Geometric archive identity or checksum failed");
  const p = a.payload;
  if (JSON.stringify(p.evidence) !== JSON.stringify(v2 ? advancedEvidence : evidence))
    throw Error("Unverified platform provenance must be retained");
  const view = replayClosedMesh(p.closedMesh, locked);
  const recipe = p.geometry?.report;
  const report = v2
    ? diagnoseMeshGeometryAdvanced(view.mesh, {
        budget: recipe?.budget,
        strategy: recipe?.strategy,
        containment: recipe?.containment,
      })
    : diagnoseMeshGeometry(view.mesh, recipe?.budget);
  if (JSON.stringify(report) !== JSON.stringify(p.geometry?.report))
    throw Error("Geometric findings differ from recomputed results");
  const geometry = checked(view, p.geometry, report);
  if (v2 && JSON.stringify(geometry) !== JSON.stringify(p.geometry))
    throw Error("Invalid diagnostic selection or version");
  return { ...view, geometry };
}
