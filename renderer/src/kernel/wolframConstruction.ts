import { createLanguageSession } from "@math3d/core";
import { scratchGraphToSceneScript, sceneScriptToScratchGraph } from "../geometry/geometryCommandBridge";
import { evaluateConstructionGraph, type ConstructionNode } from "../geometry/problemGraph";
import { exportHistory } from "../geometry/scripting/constructionReplay";
import { executeSceneScript } from "../geometry/scripting/sceneScriptExecutor";
import type { SceneOwner } from "../geometry/scripting/languageScene";
import {
  restoreTransaction,
  transaction,
  type CommandTransaction,
} from "../geometry/scripting/languageTransaction";
import { stageProgram } from "./commandProgram";

function midpoint(x: number) {
  const input = scratchGraphToSceneScript({
    nodes: [
      { type: "freePoint", id: "A", label: "Renamed", point: { x, y: 1, z: 0 } },
      { type: "freePoint", id: "B", point: { x: 2, y: x * x, z: 4 } },
      { type: "midpoint", id: "M", a: "A", b: "B" },
    ],
    checkDefs: [],
    constraints: [],
    selectedNodeId: "M",
    scriptText: "",
  });
  const restored = sceneScriptToScratchGraph(input.script);
  if (!restored.ok || restored.graph.selectedNodeId !== "M") throw Error("Lost midpoint reference");
  const { A, M } = evaluateConstructionGraph(restored.graph.nodes as unknown as ConstructionNode[]).points;
  return { coordinates: [M.x, M.y, M.z], distance: Math.hypot(M.x - A.x, M.y - A.y, M.z - A.z) };
}

function replay(x: number) {
  const steps: CommandTransaction[] = [];
  const owner: SceneOwner = {
    objects: [],
    datasets: [],
    selectedObjectId: null,
    locked: new Set(),
    apply: (r) => {
      steps.push(r.transaction);
      owner.objects = r.objects;
      owner.selectedObjectId = r.selectedObjectId;
    },
  };
  const widths: number[] = [],
    volumes: number[] = [];
  function capture() {
    const { state } = exportHistory(owner, steps);
    const [box] = state.objects;
    if (state.objects.length !== 1 || state.selectedObjectId !== "a" || box.id !== "a" || !box.visible)
      throw Error("Lost box");
    const { width, height, depth } = box.params;
    widths.push(Number(width));
    volumes.push(Number(width) * Number(height) * Number(depth));
  }
  function script(source: string) {
    const r = executeSceneScript({ ...owner, script: source });
    if (!r.ok) throw Error(r.error.message);
    owner.apply({
      ...r,
      transaction: transaction(owner, r, [], "scene-script", { source, commands: r.commands }),
    });
  }
  script("add box as a width=4 height=2 depth=3");
  capture();
  const session = createLanguageSession();
  stageProgram(session, "w=5+(" + 2*x + '/2)^2;M3DSceneSet["a","Width"->w]', owner).commit(session, owner);
  capture();
  script("set a width=6\nhide a\nshow a");
  capture();
  for (let i = 0; i < 2; i++) {
    Object.assign(owner, restoreTransaction(owner, steps.pop()!, "before"));
    capture();
  }
  return { widths, volumes };
}
export function constructionFixture(kind: "graphidentity" | "editreplay") {
  const grid = Array.from({ length: 9 }, (_, i) => (i - 4) / 2);
  const series: Record<string, number[]> = {};
  if (kind === "graphidentity") {
    const samples = grid.map(midpoint);
    series.midpoints = samples.flatMap((s) => s.coordinates);
    series.distances = samples.map((s) => s.distance);
  } else {
    const samples = grid.map(replay);
    series.widths = samples.flatMap((s) => s.widths);
    series.volumes = samples.flatMap((s) => s.volumes);
  }
  return { version: 1, fixture: "construction/" + kind, basis: ["x"], digits: 15, grid, series };
}
