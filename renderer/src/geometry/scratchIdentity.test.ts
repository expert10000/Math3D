import { expect, it } from "vitest";
import { inspectScratch } from "./scratchIdentity";
import {
  sceneScriptToScratchGraph,
  scratchGraphToSceneScript,
  type ScratchConstructionGraph,
} from "./geometryCommandBridge";
const graph = (): ScratchConstructionGraph => ({
  nodes: [
    { type: "freePoint", id: "A", label: "Left", point: { x: 1, y: 0, z: 0 } },
    { type: "freePoint", id: "B", label: "Right", point: { x: 3, y: 0, z: 0 } },
    { type: "midpoint", id: "M", a: "A", b: "B" },
  ],
  constraints: [],
  checkDefs: [],
  selectedNodeId: "M",
  scriptText: "unsaved draft",
});
it("keeps the node's ID, incident edges and unrelated hashes across label changes and reimport", () => {
  const g = graph(),
    before = inspectScratch(g);
  const changed = { ...g, nodes: [{ ...(g.nodes[0] as object), label: "Renamed" }, ...g.nodes.slice(1)] };
  const mapping = inspectScratch(changed);
  expect(mapping.edges).toEqual(before.edges);
  expect(mapping.rows[0].sceneId).toBe("scratch_scene/A");
  expect(mapping.rows.slice(1)).toEqual(before.rows.slice(1));
  const exported = scratchGraphToSceneScript(changed);
  expect(exported.diagnostics).toEqual([]);
  const r = sceneScriptToScratchGraph(exported.script);
  expect(r).toMatchObject({ ok: true, graph: changed });
  if (r.ok) expect(inspectScratch(r.graph)).toEqual(mapping);
  expect(
    sceneScriptToScratchGraph(exported.script.replace("sourceEntityIds=A,B,M", "sourceEntityIds=A,B,X")).ok,
  ).toBe(false);
});
it("blocks partial exports on missing edges, aliases, invalid recipes and cycles", () => {
  const g = graph();
  for (const [patch, code] of [
    [{ label: "Right" }, "duplicate-alias"],
    [{ a: "absent" }, "missing-reference"],
    [{ a: "M" }, "cycle"],
    [{ type: "unknown" }, "unsupported-node"],
    [{ id: "A" }, "invalid-id"],
  ] as const) {
    const result = scratchGraphToSceneScript({
      ...g,
      nodes: [...g.nodes.slice(0, 2), { ...(g.nodes[2] as object), ...patch }],
    });
    expect(result.script).toBe("");
    expect(result.diagnostics.map((d) => d.code)).toContain(code);
  }
  expect(
    inspectScratch({ ...g, constraints: [{ type: "parallel", id: "c", sourceId: "lost", targetId: "B" }] })
      .diagnostics,
  ).not.toEqual([]);
  expect(g).toEqual(graph());
});
