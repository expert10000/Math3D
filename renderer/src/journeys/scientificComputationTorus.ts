import { createStableDocumentId, structuralHash, type ScientificSourceGeneration } from "@math3d/core";
import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { WOLFRAM_TORUS_INPUT, type WolframTorusInput } from "@math3d/core/wolframTorusContract";

// All local revisions belong to the same investigation, including the original fixed example.
const documentId = createStableDocumentId("surface", { example: "scientific-computation-torus", input: WOLFRAM_TORUS_INPUT });

export type TorusSource = Readonly<{ input: WolframTorusInput; identity: ScientificSourceGeneration }>;

export function createTorusSource(input: WolframTorusInput, revision: number): TorusSource {
  return {
    input,
    identity: { documentId, revision, generation: revision,
      structuralHash: structuralHash({ input, orientation: "outward", convention: "convex-positive" }) },
  };
}

export const torusRingAngle = (input: WolframTorusInput, ring: number) => 2 * Math.PI * ring / input.sampleCount;
export const TORUS_MAJOR_SEGMENTS = 48;
export const TORUS_PARAMETER_DOMAIN = { uMin: 0, uMax: 2 * Math.PI, vMin: 0, vMax: 2 * Math.PI };

export function torusExpressions({ major, minor }: WolframTorusInput) {
  const radialExpression = `(${major} + ${minor}*cos(v))`;
  return { x: `${radialExpression}*cos(u)`, y: `${radialExpression}*sin(u)`, z: `${minor}*sin(v)` };
}

export function sampleScientificComputationTorus({ major, minor, sampleCount }: WolframTorusInput): SurfaceMeshData {
  const majorSegments = TORUS_MAJOR_SEGMENTS;
  const minorSegments = sampleCount;
  const positions: number[] = [];
  const indices: number[] = [];
  const vertex = (u: number, v: number) => (v % minorSegments) * majorSegments + (u % majorSegments);

  for (let v = 0; v < minorSegments; v++) {
    const phi = (TORUS_PARAMETER_DOMAIN.vMax * v) / minorSegments;
    const ringRadius = major + minor * Math.cos(phi);
    for (let u = 0; u < majorSegments; u++) {
      const theta = (TORUS_PARAMETER_DOMAIN.uMax * u) / majorSegments;
      positions.push(ringRadius * Math.cos(theta), ringRadius * Math.sin(theta), minor * Math.sin(phi));
      const a = vertex(u, v), b = vertex(u + 1, v);
      const c = vertex(u + 1, v + 1), d = vertex(u, v + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  return {
    label: `Torus curvature mesh (R = ${major}, r = ${minor})`,
    positions: Float32Array.from(positions),
    indices: Uint32Array.from(indices),
    normals: null,
    source: { kind: "bakedFromParam" },
  };
}
