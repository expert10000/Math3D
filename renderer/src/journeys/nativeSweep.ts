import { structuralHash } from "@math3d/core";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import { checkedCurveMeshStations } from "../curveAnalysis/curveMeshStationBinding";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { meshFingerprint } from "../studies/meshHandoff";
import type { MeshStudyRequest, MeshStudyResult } from "../studies/meshStudyModel";
import { registerJourney } from "./nativeRegistry";

export const sweepJourney = registerJourney("sweep-analysis", 1, [
  { id: "spine", label: "Curve", task: "curve.source", inputs: {} },
  { id: "shell", label: "Swept surface", task: "surface.sweep", inputs: { spine: "spine.spine" } },
  { id: "samples", label: "Mesh quality", task: "mesh.analyze", inputs: { mesh: "shell.shell" } },
], ["curve.source", "surface.sweep", "mesh.analyze"]);

// Bind an actual guided sweep or its reopened native Mesh snapshot. Keep the
// immutable source key and run ordering alongside the worker's buffer identity.
function binding(mesh: SurfaceMeshData, curve: CanonicalCurveDefinition) {
  const s = mesh.source;
  if (s.kind !== "derivedCurve" || s.role === "detached" || s.state === "stale" || s.state === "detached" ||
      s.sourceCurveId !== curve.identity.curveId || s.sourceCurveRevision !== curve.identity.curveRevision ||
      s.stationBinding?.curveKey !== structuralHash(curve.fingerprint))
    throw Error("The original Curve revision or its sweep binding is unavailable.");
  return structuralHash({ id: s.meshId, revision: s.meshRevision, curve: curve.identity.curveId,
    generation: curve.identity.curveRevision, domain: curve.domain, units: curve.units, stations: s.stationBinding });
}

export function prepareSweepJourney(mesh: SurfaceMeshData, curve: CanonicalCurveDefinition) {
  const key = binding(mesh, curve);
  const stations = checkedCurveMeshStations(mesh, curve.domain);
  if (!stations) throw Error("Reopen the verified indexed sweep.");
  const fingerprint = meshFingerprint(mesh);
  const request: MeshStudyRequest = { stage: "quality", source: mesh };
  return {
    request,
    revision: structuralHash([key, fingerprint]),
    fingerprint,
    profileStations(report: MeshStudyResult) {
      if (report.stage !== "quality" || report.fingerprint !== fingerprint) throw Error("Sweep revision changed.");
      const byParameter = new Map<number, number>();
      report.angles.forEach((angle, face) => {
        if (Number.isFinite(angle)) for (const candidate of stations(face)) {
          if (!byParameter.has(candidate.parameter)) byParameter.set(candidate.parameter, face);
        }
      });
      return [...byParameter].sort(([a],[b]) => a-b).map(([parameter,face]) => ({ parameter, face, angle:report.angles[face] }));
    },
    choices(report: MeshStudyResult, face: number) {
      if (report.stage !== "quality" || report.fingerprint !== fingerprint ||
          !Number.isInteger(face) || !Number.isFinite(report.angles[face]))
        throw Error("Choose a measured triangle on this sweep.");
      const candidates = stations(face);
      if (!candidates.length) throw Error("No source station for this face.");
      return candidates;
    },
    // A pick must identify an actual indexed corner. A mean or a nearest
    // sample would jump to the wrong side of a periodic seam.
    returnToSource(current: SurfaceMeshData, definition: CanonicalCurveDefinition, face: number, t: number) {
      if (key !== binding(current, definition) || (current !== mesh && meshFingerprint(current) !== fingerprint))
        throw Error("The sweep correspondence changed.");
      const lookup = checkedCurveMeshStations(current, definition.domain);
      const selected = lookup?.(face).find(row => row.parameter === t);
      if (!selected) throw Error("Choose an exact source station on the verified face.");
      return { curve: definition.identity, face, ...selected };
    },
  };
}
