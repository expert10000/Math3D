import { describe, expect, it } from "vitest";
import { buildFiniteSourceDiagram, type FiniteSourceDraft } from "./finiteSourceAuthoring";
import { analyzeCanonicalTopologyObject, createTopologyObjectFromCWComplex } from "./core";
import { buildQuotientPipeline } from "./quotientBuilder";
import { TopologyDiagramCommandAdapter } from "./topologyCommandAdapter";

const cw = (patch: Partial<FiniteSourceDraft> = {}): FiniteSourceDraft => ({ kind: "cw", name: "Torus", vertices: "v", edges: "a v v\nb v v", faces: "f: a b a^-1 b^-1", ...patch });
const groups = (diagram: ReturnType<typeof buildFiniteSourceDiagram>) => buildQuotientPipeline(diagram).homology.value?.integer.groups.map((group) => group.notation);

describe("finite incidence authoring", () => {
  it("preserves signed CW attachments and agrees with direct CW algebra", () => {
    for (const word of ["a b a^-1 b^-1", "a a a", "a a^-1 a"]) {
      const diagram = buildFiniteSourceDiagram(cw({ faces: `f: ${word}` }));
      const direct = analyzeCanonicalTopologyObject(createTopologyObjectFromCWComplex({ id: "direct", name: "direct", vertices: [{ id: "v" }],
        edges: [{ id: "a", endpoints: ["v", "v"] }, { id: "b", endpoints: ["v", "v"] }],
        faces: [{ id: "f", attachment: word.split(" ").map((token) => ({ edgeId: token[0]!, direction: token.endsWith("^-1") ? -1 : 1 })) }] }));
      const built = buildQuotientPipeline(diagram);
      const basis = [built.topologyObject.canonical.vertices, built.topologyObject.canonical.edges, built.topologyObject.canonical.faces];
      const mapped = built.homology.value?.integer.groups.map((group) => ({ ...group, generators: group.generators.map((generator) => ({
        ...generator, representative: { ...generator.representative, coefficients: generator.representative.coefficients.map((entry) => ({
          ...entry, cellId: basis[group.degree]!.find((cell) => cell.id === entry.cellId)!.sourceRefs.find((reference) => reference.stage === "source")!.cellId,
        })) },
      })) }));
      expect(mapped).toEqual(direct.homology.value?.integer.groups);
      expect(diagram.edgePairings).toEqual({});
    }
    expect(groups(buildFiniteSourceDiagram(cw()))).toEqual(["Z", "Z^2", "Z"]);
  });
  it("keeps parallel edges and isolated vertices distinct", () => {
    const diagram = buildFiniteSourceDiagram(cw({ vertices: "p q isolated", edges: "a p q\nb p q", faces: "" }));
    expect(groups(diagram)).toEqual(["Z^2", "Z", "0"]);
    expect(buildQuotientPipeline(diagram).topologyObject.canonical.edges).toHaveLength(2);
  });
  it("creates oriented simplicial closure without duplicating shared edges", () => {
    const draft: FiniteSourceDraft = { kind: "simplicial", name: "Disk", vertices: "a b c d", edges: "", faces: "a b c\na c d" };
    const diagram = buildFiniteSourceDiagram(draft);
    expect(diagram.edges).toHaveLength(5);
    expect(groups(diagram)).toEqual(["Z", "0", "0"]);
    expect(groups(buildFiniteSourceDiagram({ ...draft, faces: "a c b\na d c" }))).toEqual(["Z", "0", "0"]);
    const sphere = buildFiniteSourceDiagram({ ...draft, faces: "a c b\na b d\na d c\nb c d" });
    expect(groups(sphere)).toEqual(["Z", "0", "Z"]);
    const graph = buildFiniteSourceDiagram({ ...draft, vertices: "a b c", edges: "a b\nb c\nc a", faces: "" });
    expect(groups(graph)).toEqual(["Z", "Z", "0"]);
  });
  it.each([
    { vertices: "v v" }, { edges: "a v missing" }, { edges: "a v v\na v v" },
    { faces: "f: missing" }, { faces: "f:" }, { faces: "f: a^2" }, { faces: "f: a\nf: b" },
    { vertices: "p q", edges: "a p q", faces: "f: a" },
    { kind: "simplicial" as const, vertices: "a b c", edges: "a b\nb a", faces: "" },
    { kind: "simplicial" as const, vertices: "a b c", edges: "a a", faces: "" },
    { kind: "simplicial" as const, vertices: "a b c", edges: "", faces: "a a b" },
    { kind: "simplicial" as const, vertices: "a b c", edges: "", faces: "a b c\nc b a" },
  ])("rejects malformed or ambiguous incidence before source application: %j", (patch) => {
    expect(() => buildFiniteSourceDiagram(cw(patch))).toThrow();
  });
  it("retains the exact 256-cell and 4096-occurrence limits", () => {
    expect(() => buildFiniteSourceDiagram(cw({ vertices: Array.from({ length: 257 }, (_, i) => `v${i}`).join(" ") }))).toThrow("256");
    expect(() => buildFiniteSourceDiagram(cw({ faces: `f: ${Array(4097).fill("a").join(" ")}` }))).toThrow("4096");
  });
  it("is a single undoable replayable edit", () => {
    const before = buildFiniteSourceDiagram(cw());
    const adapter = new TopologyDiagramCommandAdapter(before);
    const next = buildFiniteSourceDiagram(cw({ faces: "f: a a" }));
    adapter.commit(next);
    expect(adapter.historyState().undoCount).toBe(1);
    expect(adapter.undo()).toEqual(before);
    expect(adapter.redo()).toEqual(next);
    expect(TopologyDiagramCommandAdapter.restore(adapter.exportReplay()).current()).toEqual(next);
  });
});
