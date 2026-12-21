import { prepareSurfaceDocumentDifferential } from "./mathematicalParametricDocuments";
import {
  prepareNativeSurface,
  type SurfaceCommandPoint,
} from "./nativeSurfaceCommands";
import type { SurfaceDocument } from "./surfaceDocument";
import { meshSection } from "./meshSection";
import { solveMathematicalSurfaceGeodesic } from "./mathematicalSurfaceGeodesic";
export type PathRequest = {
  point: SurfaceCommandPoint;
  angle: number;
  length: number;
  steps: 8 | 16 | 32 | 64;
};
export function surfacePathStudy(
  document: SurfaceDocument,
  request: PathRequest,
  signal?: AbortSignal,
) {
  const { point, angle, length, steps } = request;
  if (
    ![8, 16, 32, 64].includes(steps) ||
    !Number.isFinite(angle) ||
    !(length > 0 && length <= 50) ||
    point.length !== 2 ||
    !point.every(Number.isFinite)
  )
    throw Error("Invalid geodesic settings");
  const prepared = prepareSurfaceDocumentDifferential(document);
  if (prepared.status !== "ready") throw Error(prepared.reason);
  const jet = prepareNativeSurface(document).differential(point);
  const seed = meshSection(jet, angle);
  const normal = meshSection(jet, angle + Math.PI / 2);
  if (!seed || !normal) throw Error("A regular tangent frame is required");
  const solve = (n: number) =>
    solveMathematicalSurfaceGeodesic(
      prepared.plan,
      point,
      seed.velocity,
      0,
      length,
      {
        method: "rk4",
        transport: [normal.velocity[0], normal.velocity[1]],
        stepSize: length / n,
        continuePeriodic: true,
        stabilityCheck: false,
        maxSteps: n + 2,
      },
      { signal },
    );
  const fine = solve(steps);
  const coarse = fine.status === "completed" ? solve(steps / 2) : null;
  const a = fine.trajectory.at(-1),
    b = coarse?.trajectory.at(-1);
  const gap =
    coarse?.status === "completed" && a && b
      ? Math.hypot(...a.position.map((x, i) => x - b.position[i]))
      : null;
  const drift = fine.trajectory.length
    ? Math.max(
        ...fine.trajectory.map((p) =>
          Math.max(
            Math.abs(p.speed - 1),
            Math.abs(p.transport!.norm - 1),
            Math.abs(p.transport!.dotVelocity),
          ),
        ),
      )
    : null;
  return { request, fine, gap, drift, coarseStatus: coarse?.status ?? null };
}

// Store the initial value problem, never a previously sampled path.
export function pathRecipe(document: SurfaceDocument, request: PathRequest) {
  return JSON.stringify({
    version: 1,
    source: document.identity.structuralHash,
    request,
  });
}
export function replayPath(
  document: SurfaceDocument,
  raw: string,
  signal?: AbortSignal,
) {
  if (raw.length > 2048) throw Error("Path recipe too large");
  const data = JSON.parse(raw);
  if (
    data?.version !== 1 ||
    data.source !== document.identity.structuralHash ||
    !Array.isArray(data.request?.point) ||
    typeof data.request?.length !== "number"
  )
    throw Error("Invalid or stale path recipe");
  const { angle, point, length, steps } = data.request;
  return surfacePathStudy(document, { angle, point, length, steps }, signal);
}
