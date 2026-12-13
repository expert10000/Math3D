import { describe, expect, it } from "vitest";
import { cupProductTorus, cupProductWedge } from "../../../../tests/fixtures/topology-v1/simplicialCupProductFixtures";
import { buildFiniteSourceDiagram } from "../finiteSourceAuthoring";
import { TOPOLOGY_PRESET_BY_ID } from "../presets";
import { buildQuotientPipeline } from "../quotientBuilder";
import type { QuotientBuildResult } from "../types";
import { computeSimplicialCupProducts } from "./simplicialCupProducts";

const analyze = (fixture: Parameters<typeof buildFiniteSourceDiagram>[0]) => buildQuotientPipeline(buildFiniteSourceDiagram(fixture));
const cupInput = (build: QuotientBuildResult) => {
  expect(build.homology.status).toBe("exact");
  const [, h1, h2] = build.homology.value!.mod2.groups;
  return { complex: build.topologyObject.canonical, h1, h2 };
};

describe("simplicial cup products over F2", () => {
  it("distinguishes the triangulated torus from a sphere with two circles and the same homology", () => {
    const torus = analyze(cupProductTorus);
    const wedge = analyze(cupProductWedge);
    for (const build of [torus, wedge]) {
      expect(build.homology.value!.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "Z^2", "Z"]);
      expect(build.homology.value!.mod2.groups.map(({ dimension }) => dimension)).toEqual([1, 2, 1]);
    }
    const torusResult = computeSimplicialCupProducts(cupInput(torus));
    expect(torusResult).toMatchObject({
      kind: "exact",
      table: {
        degreeOne: [{ cycleId: "H1-mod2-1" }, { cycleId: "H1-mod2-2" }],
        degreeTwo: [{ cycleId: "H2-mod2-1" }],
        coordinates: [[[0], [1]], [[1], [0]]],
      },
    });
    expect(computeSimplicialCupProducts(cupInput(wedge))).toMatchObject({
      kind: "exact", table: { coordinates: [[[0], [0]], [[0], [0]]] },
    });
  });

  it("uses the ordered simplices, so reversing the authored faces leaves the torus pairing intact", () => {
    const reversed = { ...cupProductTorus, faces: cupProductTorus.faces.split("\n").map((face) => face.split(" ").reverse().join(" ")).join("\n") };
    expect(computeSimplicialCupProducts(cupInput(analyze(reversed)))).toMatchObject({
      kind: "exact", table: { coordinates: [[[0], [1]], [[1], [0]]] },
    });
  });

  it("computes a nonzero square on a triangulated projective plane", () => {
    const projectivePlane = analyze({
      kind: "simplicial", name: "Six-vertex projective plane", vertices: "v1 v2 v3 v4 v5 v6", edges: "",
      faces: ["123", "124", "135", "146", "156", "236", "245", "256", "345", "346"]
        .map((face) => [...face].map((vertex) => "v" + vertex).join(" ")).join("\n"),
    });
    expect(projectivePlane.homology.value!.integer.groups[1].notation).toBe("Z/2Z");
    expect(computeSimplicialCupProducts(cupInput(projectivePlane))).toMatchObject({
      kind: "exact", table: { coordinates: [[[1]]] },
    });
  });

  it("withholds the computation for quotient loops and repeated triangles, and rejects an invalid supplied cycle", () => {
    const cwTorus = buildQuotientPipeline(TOPOLOGY_PRESET_BY_ID.get("torus_square")!.buildDiagram());
    expect(computeSimplicialCupProducts(cupInput(cwTorus))).toMatchObject({ kind: "unsupported", reason: expect.stringContaining("loop edge") });
    const repeated = analyze({ kind: "cw", name: "Repeated triangle", vertices: "a b c", edges: "x a b\ny b c\nz c a", faces: "f: x y z\ng: z^-1 y^-1 x^-1" });
    expect(computeSimplicialCupProducts(cupInput(repeated))).toMatchObject({ kind: "unsupported", reason: expect.stringContaining("same three vertices") });

    const request = cupInput(analyze(cupProductTorus));
    const cycle = request.h2.generators[0]!;
    const damaged = { ...cycle, representative: { ...cycle.representative, coefficients: cycle.representative.coefficients.slice(1) } };
    expect(() => computeSimplicialCupProducts({ ...request, h2: { ...request.h2, generators: [damaged] } })).toThrow("not a nonempty cycle");
  });
});
