import { expect, it } from "vitest";
import { buildScriptFromState, parseSceneScript } from "../components/ConstructionLabPanel";
import { createOm78Construction, OM78_TASK_ID } from "./om78MidpointTangents";
import { reconcileConstructionScript } from "./reconcileConstructionScript";

it("keeps hidden helpers, custom labels and strict goal tolerances when rerunning a task", () => {
  const original = createOm78Construction();
  const parsed = parseSceneScript(buildScriptFromState(original.nodes, original.checkDefs, [], OM78_TASK_ID));
  const restored = reconcileConstructionScript(parsed.nodes, parsed.checks, original.nodes, original.checkDefs);
  expect(restored.nodes.find(node => node.id === "O")?.hidden).toBe(true);
  expect(restored.nodes.find(node => node.id === "A")?.style).toEqual(original.nodes[0].style);
  expect(restored.checks.find(check => check.id === "om78-goal")).toEqual(original.checkDefs.find(check => check.id === "om78-goal"));
  expect(original.nodes).toEqual(createOm78Construction().nodes);
});
it("does not reuse metadata for a changed check or an object of a different type", () => {
  const parsed = parseSceneScript("point A 0 0 0\npoint B 1 0 0\ncheck equal-distance A B A B");
  const original = createOm78Construction();
  const restored = reconcileConstructionScript(parsed.nodes, parsed.checks, original.nodes, original.checkDefs);
  expect(restored.checks[0].id).not.toBe("om78-goal");
  expect(restored.checks[0]).toEqual(parsed.checks[0]);
});
