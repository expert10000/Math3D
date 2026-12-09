import type { FundamentalDiagram, Orientation, Vec3 } from "./types";

type PolygonInput = {
  id: string;
  name: string;
  description: string;
  vertices: Array<{ id: string; x: number; y: number; label?: string }>;
  boundary: Array<{
    edgeId: string;
    from: string;
    to: string;
    label: string;
    orientation: Orientation;
    pairings?: string[];
    direction?: Orientation;
  }>;
  boundaryWord?: string;
};

const makeSingleFaceDiagram = (input: PolygonInput): FundamentalDiagram => {
  const faceId = "f0";
  const edgeOrientations: FundamentalDiagram["edgeOrientations"] = {};
  const edgeLabels: FundamentalDiagram["edgeLabels"] = {};
  const edgePairings: FundamentalDiagram["edgePairings"] = {};
  const vertexLabels: FundamentalDiagram["vertexLabels"] = {};

  for (const vertex of input.vertices) vertexLabels[vertex.id] = vertex.label ?? vertex.id;
  for (const edge of input.boundary) {
    edgeOrientations[edge.edgeId] = edge.orientation;
    edgeLabels[edge.edgeId] = edge.label;
    edgePairings[edge.edgeId] = edge.pairings ? [...edge.pairings] : [];
  }

  return {
    id: input.id,
    name: input.name,
    vertices: input.vertices.map((entry) => ({ id: entry.id, x: entry.x, y: entry.y })),
    edges: input.boundary.map((entry) => ({ id: entry.edgeId, from: entry.from, to: entry.to })),
    faces: [
      {
        id: faceId,
        boundary: input.boundary.map((edge) => ({
          edgeId: edge.edgeId,
          direction: edge.direction ?? 1,
        })),
      },
    ],
    edgeOrientations,
    edgeLabels,
    edgePairings,
    vertexLabels,
    faceBoundaryWords: { [faceId]: input.boundaryWord ?? input.boundary.map((edge) => edge.label).join(" ") },
    metadata: {
      description: input.description,
    },
  };
};

export type TopologyPreset = {
  id: string;
  label: string;
  summary: string;
  buildDiagram: () => FundamentalDiagram;
};

export const TRIANGULATED_TOPOLOGY_PRESETS = {
  cone: {
    sourceId: "preset/cone",
    positions: [[0, 0, 1.3], [1, 0, -0.6], [-0.5, 0.866, -0.6], [-0.5, -0.866, -0.6]] as Vec3[],
    triangles: [[0, 1, 2], [0, 2, 3], [0, 3, 1]],
  },
  suspension: {
    sourceId: "preset/suspension",
    positions: [[0, 0, 1.3], [0, 0, -1.3], [1, 0, 0], [-0.5, 0.866, 0], [-0.5, -0.866, 0]] as Vec3[],
    triangles: [[0, 2, 3], [0, 3, 4], [0, 4, 2], [1, 3, 2], [1, 4, 3], [1, 2, 4]],
  },
  sphere_boundary_contraction: {
    sourceId: "preset/sphere-boundary-contraction",
    positions: [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]] as Vec3[],
    triangles: [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]],
  },
} as const;

const makeTriangulatedPreset = (
  presetId: keyof typeof TRIANGULATED_TOPOLOGY_PRESETS,
  name: string
): FundamentalDiagram => {
  const { sourceId, positions, triangles } = TRIANGULATED_TOPOLOGY_PRESETS[presetId];
  const edges = new Map<string, FundamentalDiagram["edges"][number]>();
  const faces = triangles.map((triangle, index) => ({
    id: `f${index}`,
    boundary: triangle.map((from, side) => {
      const to = triangle[(side + 1) % 3]!;
      const low = Math.min(from, to);
      const high = Math.max(from, to);
      const edgeId = `e${low}-${high}`;
      edges.set(edgeId, { id: edgeId, from: `v${low}`, to: `v${high}` });
      return { edgeId, direction: (from === low ? 1 : -1) as Orientation };
    }),
  }));
  return {
    id: sourceId,
    name,
    vertices: positions.map(([x, y, z], index) => ({ id: `v${index}`, x, y: y + 0.35 * z })),
    edges: [...edges.values()],
    faces,
    edgeOrientations: Object.fromEntries([...edges.keys()].map((id) => [id, 1 as const])),
    edgeLabels: Object.fromEntries([...edges.keys()].map((id) => [id, id])),
    edgePairings: Object.fromEntries([...edges.keys()].map((id) => [id, []])),
    vertexLabels: Object.fromEntries(positions.map((_, index) => [`v${index}`, `v${index}`])),
    faceBoundaryWords: Object.fromEntries(faces.map((face) => [face.id,
      face.boundary.map(({ edgeId, direction }) => `${edgeId}${direction < 0 ? "^-1" : ""}`).join(" "),
    ])),
    metadata: { description: name },
  };
};

const PRESETS: TopologyPreset[] = [
  {
    id: "dunce_cap",
    label: "Moore space M(Z/3, 1)",
    summary: "Degree-three attachment a a a, with H1 = Z/3Z; distinct from the contractible dunce cap.",
    buildDiagram: () =>
      makeSingleFaceDiagram({
        id: "preset/dunce-cap",
        name: "Moore space M(Z/3, 1)",
        description: "Degree-three Moore space. The historical preset ID is retained for compatibility.",
        vertices: [
          { id: "v0", x: -1.1, y: 0.86, label: "A" },
          { id: "v1", x: 1.1, y: 0.86, label: "B" },
          { id: "v2", x: 0, y: -1.05, label: "C" },
        ],
        boundary: [
          { edgeId: "e0", from: "v0", to: "v1", label: "a", orientation: 1, pairings: ["e1", "e2"] },
          { edgeId: "e1", from: "v1", to: "v2", label: "a", orientation: 1, pairings: ["e0", "e2"] },
          { edgeId: "e2", from: "v2", to: "v0", label: "a", orientation: 1, pairings: ["e0", "e1"] },
        ],
        boundaryWord: "a a a",
      }),
  },
  {
    id: "dunce_map",
    label: "Dunce cap (a a^-1 a)",
    summary: "Triangle model with boundary word a a^-1 a (two matched, one reversed).",
    buildDiagram: () =>
      makeSingleFaceDiagram({
        id: "preset/dunce-map",
        name: "Dunce cap (a a^-1 a)",
        description: "Contractible, non-collapsible dunce cap with attachment a a^-1 a.",
        vertices: [
          { id: "v0", x: -1.1, y: 0.86, label: "A" },
          { id: "v1", x: 1.1, y: 0.86, label: "B" },
          { id: "v2", x: 0, y: -1.05, label: "C" },
        ],
        boundary: [
          { edgeId: "e0", from: "v0", to: "v1", label: "a", orientation: 1, pairings: ["e1", "e2"] },
          { edgeId: "e1", from: "v1", to: "v2", label: "a", orientation: -1, pairings: ["e0", "e2"] },
          { edgeId: "e2", from: "v2", to: "v0", label: "a", orientation: 1, pairings: ["e0", "e1"] },
        ],
        boundaryWord: "a a^-1 a",
      }),
  },
  {
    id: "mobius_from_rectangle",
    label: "Möbius band from rectangle",
    summary: "Rectangle with one opposite edge pair identified in the same boundary direction.",
    buildDiagram: () =>
      makeSingleFaceDiagram({
        id: "preset/mobius-rectangle",
        name: "Möbius band from rectangle",
        description: "One pair identified in the same boundary direction, producing one open boundary component.",
        vertices: [
          { id: "v0", x: -1.2, y: 0.75 },
          { id: "v1", x: 1.2, y: 0.75 },
          { id: "v2", x: 1.2, y: -0.75 },
          { id: "v3", x: -1.2, y: -0.75 },
        ],
        boundary: [
          { edgeId: "e0", from: "v0", to: "v1", label: "b", orientation: 1 },
          { edgeId: "e1", from: "v1", to: "v2", label: "a", orientation: 1, pairings: ["e3"] },
          { edgeId: "e2", from: "v2", to: "v3", label: "c", orientation: 1 },
          { edgeId: "e3", from: "v3", to: "v0", label: "a", orientation: 1, pairings: ["e1"] },
        ],
        boundaryWord: "b a c a",
      }),
  },
  {
    id: "projective_plane",
    label: "Projective plane model",
    summary: "Square model where opposite edges are identified in matching orientation.",
    buildDiagram: () =>
      makeSingleFaceDiagram({
        id: "preset/projective-plane",
        name: "Projective plane model",
        description: "Classical square model with matching-orientation opposite edge identification.",
        vertices: [
          { id: "v0", x: -1.15, y: 0.9 },
          { id: "v1", x: 1.15, y: 0.9 },
          { id: "v2", x: 1.15, y: -0.9 },
          { id: "v3", x: -1.15, y: -0.9 },
        ],
        boundary: [
          { edgeId: "e0", from: "v0", to: "v1", label: "a", orientation: 1, pairings: ["e2"] },
          { edgeId: "e1", from: "v1", to: "v2", label: "b", orientation: 1, pairings: ["e3"] },
          { edgeId: "e2", from: "v2", to: "v3", label: "a", orientation: 1, pairings: ["e0"] },
          { edgeId: "e3", from: "v3", to: "v0", label: "b", orientation: 1, pairings: ["e1"] },
        ],
        boundaryWord: "a b a b",
      }),
  },
  {
    id: "torus_square",
    label: "Torus square",
    summary: "Square with opposite edges paired in reversed boundary direction.",
    buildDiagram: () =>
      makeSingleFaceDiagram({
        id: "preset/torus-square",
        name: "Torus square",
        description: "Square quotient model for the torus.",
        vertices: [
          { id: "v0", x: -1.1, y: 0.85 },
          { id: "v1", x: 1.1, y: 0.85 },
          { id: "v2", x: 1.1, y: -0.85 },
          { id: "v3", x: -1.1, y: -0.85 },
        ],
        boundary: [
          { edgeId: "e0", from: "v0", to: "v1", label: "a", orientation: 1, pairings: ["e2"] },
          { edgeId: "e1", from: "v1", to: "v2", label: "b", orientation: 1, pairings: ["e3"] },
          { edgeId: "e2", from: "v2", to: "v3", label: "a", orientation: -1, pairings: ["e0"] },
          { edgeId: "e3", from: "v3", to: "v0", label: "b", orientation: -1, pairings: ["e1"] },
        ],
        boundaryWord: "a b a^-1 b^-1",
      }),
  },
  {
    id: "klein_bottle_square",
    label: "Klein bottle square",
    summary: "Square model with one opposite pair reversed and the other matched.",
    buildDiagram: () =>
      makeSingleFaceDiagram({
        id: "preset/klein-bottle-square",
        name: "Klein bottle square",
        description: "Classical square model for the Klein bottle quotient.",
        vertices: [
          { id: "v0", x: -1.1, y: 0.85 },
          { id: "v1", x: 1.1, y: 0.85 },
          { id: "v2", x: 1.1, y: -0.85 },
          { id: "v3", x: -1.1, y: -0.85 },
        ],
        boundary: [
          { edgeId: "e0", from: "v0", to: "v1", label: "a", orientation: 1, pairings: ["e2"] },
          { edgeId: "e1", from: "v1", to: "v2", label: "b", orientation: 1, pairings: ["e3"] },
          { edgeId: "e2", from: "v2", to: "v3", label: "a", orientation: -1, pairings: ["e0"] },
          { edgeId: "e3", from: "v3", to: "v0", label: "b", orientation: 1, pairings: ["e1"] },
        ],
        boundaryWord: "a b a^-1 b",
      }),
  },
  {
    id: "cone",
    label: "Cone on a circle",
    summary: "Three triangles join a boundary circle to one apex; a contractible disk.",
    buildDiagram: () => makeTriangulatedPreset("cone", "Cone on a circle"),
  },
  {
    id: "suspension",
    label: "Suspension of a circle",
    summary: "Two cones on a triangle cycle form a sphere with H2 = Z.",
    buildDiagram: () => makeTriangulatedPreset("suspension", "Suspension of a circle"),
  },
  {
    id: "cylinder",
    label: "Cylinder",
    summary: "Rectangle with one opposite side pair identified.",
    buildDiagram: () =>
      makeSingleFaceDiagram({
        id: "preset/cylinder",
        name: "Cylinder from rectangle",
        description: "One pair of opposite edges identified; remaining edges become boundary circles.",
        vertices: [
          { id: "v0", x: -1.2, y: 0.75 },
          { id: "v1", x: 1.2, y: 0.75 },
          { id: "v2", x: 1.2, y: -0.75 },
          { id: "v3", x: -1.2, y: -0.75 },
        ],
        boundary: [
          { edgeId: "e0", from: "v0", to: "v1", label: "u", orientation: 1 },
          { edgeId: "e1", from: "v1", to: "v2", label: "a", orientation: 1, pairings: ["e3"] },
          { edgeId: "e2", from: "v2", to: "v3", label: "v", orientation: 1 },
          { edgeId: "e3", from: "v3", to: "v0", label: "a", orientation: -1, pairings: ["e1"] },
        ],
        boundaryWord: "u a v a^-1",
      }),
  },
  {
    // Keep the released selector ID; saved diagrams retain their original source.
    id: "sphere_boundary_contraction",
    label: "Sphere from tetrahedral boundary",
    summary: "Four triangular faces give a sphere; no edge identification is treated as a contraction.",
    buildDiagram: () => makeTriangulatedPreset("sphere_boundary_contraction", "Sphere from tetrahedral boundary"),
  },
];

export const TOPOLOGY_PRESETS = PRESETS;
export const TOPOLOGY_PRESET_BY_ID = new Map(TOPOLOGY_PRESETS.map((preset) => [preset.id, preset]));
export const DEFAULT_TOPOLOGY_PRESET_ID = "dunce_map";

/** Exact source-incidence match. Layout and display names do not change a construction. */
export const matchesTopologyPresetDiagram = (diagram: FundamentalDiagram, presetId: string): boolean => {
  const preset = TOPOLOGY_PRESET_BY_ID.get(presetId);
  if (!preset) return false;
  const signature = (source: FundamentalDiagram): string => JSON.stringify({
    vertices: source.vertices.map(({ id }) => id).sort(),
    edges: source.edges.map(({ id, from, to }) => ({
      id, from, to,
      label: source.edgeLabels[id] ?? "",
      orientation: source.edgeOrientations[id] ?? 1,
      pairings: [...new Set(source.edgePairings[id] ?? [])].sort(),
    })).sort((a, b) => a.id.localeCompare(b.id)),
    faces: source.faces.map(({ id, boundary }) => ({
      id, boundary: boundary.map(({ edgeId, direction }) => ({ edgeId, direction })),
      word: (source.faceBoundaryWords[id] ?? boundary.map((entry) => {
        const direction = entry.direction * (source.edgeOrientations[entry.edgeId] ?? 1);
        return `${source.edgeLabels[entry.edgeId] || entry.edgeId}${direction < 0 ? "^-1" : ""}`;
      }).join(" ")).trim().replace(/\s+/g, " "),
    })).sort((a, b) => a.id.localeCompare(b.id)),
  });
  return signature(diagram) === signature(preset.buildDiagram());
};
