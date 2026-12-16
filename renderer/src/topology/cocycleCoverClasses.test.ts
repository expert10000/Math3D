import { describe, expect, it } from "vitest";
import { previewCocycleDoubleCover } from "./cocycleDoubleCover";
import { listCocycleCoverClasses } from "./cocycleCoverClasses";
import { buildFiniteSourceDiagram } from "./finiteSourceAuthoring";
import { TOPOLOGY_PRESET_BY_ID } from "./presets";
import { buildQuotientPipeline } from "./quotientBuilder";

const authored = (vertices: string, edges: string, faces = "") =>
  buildQuotientPipeline(buildFiniteSourceDiagram({ kind: "cw", name: "Cover classes", vertices, edges, faces }));

const list = (build: ReturnType<typeof authored>) =>
  listCocycleCoverClasses(build.topologyObject.canonical, build.homology.value!.mod2.groups[1].dimension);

describe("classes of double covers over a connected complex", () => {
  it("lists four torus classes and builds the expected cover for the first loop", () => {
    const source = buildQuotientPipeline(TOPOLOGY_PRESET_BY_ID.get("torus_square")!.buildDiagram());
    const { e0: a, e1: b } = source.edgeClassBySource;
    const result = list(source);
    expect(result).toEqual({ kind: "listed", classes: [
      { edges: [], connected: false }, { edges: [a], connected: true },
      { edges: [b], connected: true }, { edges: [a, b], connected: true },
    ] });
    if (result.kind !== "listed") throw new Error(result.reason);
    const cover = previewCocycleDoubleCover(source.topologyObject.canonical, result.classes[1]!.edges);
    if (cover.kind !== "ready") throw new Error("Missing torus cover.");
    expect([cover.diagram.vertices.length, cover.diagram.edges.length, cover.diagram.faces.length]).toEqual([2, 4, 2]);
    expect(buildQuotientPipeline(cover.diagram).homology.value?.integer.groups.map(({ notation }) => notation)).toEqual(["Z", "Z^2", "Z"]);
  });

  it("uses the signed face relation and removes assignments related by vertex relabeling", () => {
    const source = authored("v w", "a v w\nb v w\nc v w", "f: a b^-1");
    expect(list(source)).toEqual({ kind: "listed", classes: [
      { edges: [], connected: false }, { edges: [source.edgeClassBySource.c], connected: true },
    ] });
  });

  it("supports the zero-rank case and all sixteen distinct rank-four classes", () => {
    expect(list(authored("v", ""))).toEqual({ kind: "listed", classes: [{ edges: [], connected: false }] });
    const result = list(authored("v", "a v v\nb v v\nc v v\nd v v"));
    if (result.kind !== "listed") throw new Error(result.reason);
    expect(new Set(result.classes.map(({ edges }) => edges.join(" "))).size).toBe(16);
    expect(result.classes.filter(({ connected }) => connected)).toHaveLength(15);
  });

  it("withholds disconnected, rank-five, and inconsistent inputs", () => {
    expect(list(authored("v w", ""))).toMatchObject({ kind: "unavailable", reason: expect.stringContaining("connected") });
    expect(list(authored("v", "a v v\nb v v\nc v v\nd v v\ne v v")))
      .toMatchObject({ kind: "unavailable", reason: expect.stringContaining("up to 4") });
    const source = authored("v", "a v v");
    expect(listCocycleCoverClasses(source.topologyObject.canonical, 0))
      .toMatchObject({ kind: "unavailable", reason: expect.stringContaining("could not be verified") });
  });
});
