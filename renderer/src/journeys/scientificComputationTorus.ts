import type { SurfaceMeshData } from "../mesh/surfaceMesh";
import { WOLFRAM_TORUS_INPUT } from "../../../src/shared/wolframTorusContract";

export const TORUS_RADII = { major: WOLFRAM_TORUS_INPUT.major, minor: WOLFRAM_TORUS_INPUT.minor } as const;
export const TORUS_MAJOR_SEGMENTS = 48;
export const TORUS_PARAMETER_DOMAIN = { uMin: 0, uMax: 2 * Math.PI, vMin: 0, vMax: 2 * Math.PI };

const radialExpression = `(${TORUS_RADII.major} + ${TORUS_RADII.minor}*cos(v))`;
export const TORUS_EXPRESSIONS = {
  x: `${radialExpression}*cos(u)`,
  y: `${radialExpression}*sin(u)`,
  z: `${TORUS_RADII.minor}*sin(v)`,
};

export function sampleScientificComputationTorus(): SurfaceMeshData {
  const majorSegments = TORUS_MAJOR_SEGMENTS;
  const minorSegments = WOLFRAM_TORUS_INPUT.sampleCount;
  const positions: number[] = [];
  const indices: number[] = [];
  const vertex = (u: number, v: number) => (v % minorSegments) * majorSegments + (u % majorSegments);

  for (let v = 0; v < minorSegments; v++) {
    const phi = (TORUS_PARAMETER_DOMAIN.vMax * v) / minorSegments;
    const ringRadius = TORUS_RADII.major + TORUS_RADII.minor * Math.cos(phi);
    for (let u = 0; u < majorSegments; u++) {
      const theta = (TORUS_PARAMETER_DOMAIN.uMax * u) / majorSegments;
      positions.push(ringRadius * Math.cos(theta), ringRadius * Math.sin(theta), TORUS_RADII.minor * Math.sin(phi));
      const a = vertex(u, v), b = vertex(u + 1, v);
      const c = vertex(u + 1, v + 1), d = vertex(u, v + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  return {
    label: "Torus curvature example mesh",
    positions: Float32Array.from(positions),
    indices: Uint32Array.from(indices),
    normals: null,
    source: { kind: "bakedFromParam" },
  };
}
