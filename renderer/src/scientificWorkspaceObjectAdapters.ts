import { MATH3D_PLATFORM_DISCOVERY, validateDiscoveryJsonValue,
  type ScientificInventoryCurrentObject, type ScientificOperationDescriptor } from "@math3d/core";
import type { MeshAnalysisMeshIdentity } from "./mesh/analysisResultStore";
import type { CanonicalSurfaceDefinition } from "./surfaceAnalysis/contracts";

const validInput = (operationId: string, input: unknown): boolean => {
  const descriptor = MATH3D_PLATFORM_DISCOVERY.get("scientific-operations", operationId) as
    ScientificOperationDescriptor | null;
  return descriptor?.kind === "scientific-operations" &&
    validateDiscoveryJsonValue(descriptor.inputSchema, input);
};

export function currentSurfaceWorkflowObject(definition: CanonicalSurfaceDefinition):
    ScientificInventoryCurrentObject {
  const sourceReference = `surface:${definition.identity.surfaceId}@${
    definition.identity.surfaceRevision}:${definition.fingerprint}`;
  const operationInputs: Record<string, unknown> = {};
  const expressions = definition.source.expressions;
  if (definition.representation === "parametric" && definition.domain.kind === "parameter" &&
      expressions?.x && expressions.y && expressions.z &&
      !Object.values(expressions).some(value => value.startsWith("preset:"))) {
    const surface = { kind: "parametric", expressions: {
      x: expressions.x, y: expressions.y, z: expressions.z },
      domain: { u: { min: definition.domain.u.min, max: definition.domain.u.max,
        periodic: Boolean(definition.domain.u.periodic) },
      v: { min: definition.domain.v.min, max: definition.domain.v.max,
        periodic: Boolean(definition.domain.v.periodic) } },
      lengthUnit: definition.units.length, orientationSign: definition.orientation.sign };
    const input = { surface };
    if (validInput("surface.curvature.parametric", input))
      operationInputs["surface.curvature.parametric"] = input;
  }
  return { module: "surface", label: definition.source.familyId,
    sourceReference, operationInputs };
}

/** Bounded copy: avoid duplicating a large workspace mesh merely to open discovery. */
export function currentMeshWorkflowObject(mesh: { positions: ArrayLike<number>;
  indices?: ArrayLike<number> | null }, identity: MeshAnalysisMeshIdentity | null,
  label: string): ScientificInventoryCurrentObject | null {
  if (!identity || !mesh.positions.length) return null;
  const base = { module: "mesh" as const, label, sourceReference: `mesh:${identity.key}` };
  if (mesh.positions.length > 300_000 || (mesh.indices?.length ?? 0) > 600_000)
    return { ...base, operationInputs: {} };
  const input = { mesh: { positions: Array.from(mesh.positions),
    ...(mesh.indices ? { indices: Array.from(mesh.indices) } : {}) } };
  return { ...base,
    operationInputs: validInput("mesh.normals.compute", input)
      ? { "mesh.normals.compute": input } : {} };
}
