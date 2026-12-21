import {
  createVectorField3DDocument,
  vectorField3DExpression,
  defaultVectorField3DWorkspace,
  planVectorField3DIsosurface,
  extractVectorField3DSpeedIsosurface,
  createMixedWorkspaceDocument,
  type VectorField3DSource,
} from "@math3d/core";
import { promoteScientificIsosurfaceMesh } from "../projects/scientificIsosurfaceMesh";

// A separate scalar example. The rotation field's speed levels are cylinders.
export function radialIsosurface(signal?: AbortSignal) {
  signal?.throwIfAborted();
  const axis = (role: "x" | "y" | "z") => ({
    role,
    label: role,
    unit: "m",
    min: -2,
    max: 2,
  });
  const axes: VectorField3DSource["axes"] = [axis("x"), axis("y"), axis("z")];
  const field = createVectorField3DDocument(
    {
      axes,
      timeUnit: "s",
      field: {
        kind: "expressions",
        components: [
          vectorField3DExpression("x", "m/s"),
          vectorField3DExpression("y", "m/s"),
          vectorField3DExpression("z", "m/s"),
        ],
      },
      seeds: [],
      display: {
        density: [5, 5, 5],
        maxGlyphs: 512,
        magnitudeScale: 1,
        colorBy: "speed",
      },
      solver: {
        absoluteTolerance: 1e-7,
        relativeTolerance: 1e-7,
        maxSteps: 1000,
        maxTime: 2,
      },
    },
    { stableKey: "graph-radial-speed-v1" },
  );
  const plan = planVectorField3DIsosurface(
    field,
    defaultVectorField3DWorkspace(field.source).clipBounds,
  );
  const [xs, ys, zs] = plan.coordinates;
  const speeds = Float64Array.from(
    xs.flatMap((x) => ys.flatMap((y) => zs.map((z) => Math.hypot(x, y, z)))),
  );
  signal?.throwIfAborted();
  const surface = extractVectorField3DSpeedIsosurface(field, plan, speeds, 1);
  if (
    !surface.complete ||
    surface.clipped ||
    !surface.topology.watertight ||
    surface.topology.connectedComponents !== 1
  )
    throw Error("Incomplete radial isosurface.");
  const workspace = createMixedWorkspaceDocument({
    entries: [],
    activeDocumentIds: [],
    relations: [],
    results: [],
    artifacts: [],
    constructions: [],
    committedSelection: null,
  });
  return promoteScientificIsosurfaceMesh(workspace, field, surface);
}
