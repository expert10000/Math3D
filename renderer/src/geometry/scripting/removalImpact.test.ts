import { it, expect } from "vitest";
import { sceneDependencies, removalImpact } from "./removalImpact";
it("ignores the live slice of a selected box but guards saved sections and measurements", () => {
  const nodeById = new Map([
    ["object:b", { objectId: "b" }],
    ["edge:b:1", { objectId: "b" }],
  ]);
  const section = { sourceId: "object:b", targetId: "section:live", relation: "section-of" };
  const transient = [section, { ...section, targetId: "comparison:active", relation: "compared-with" }];
  expect(sceneDependencies({ nodeById, edges: transient })).toEqual([]);
  const dependencies = sceneDependencies({
    nodeById,
    edges: [
      ...transient,
      { ...section, targetId: "section:saved" },
      { sourceId: "edge:b:1", targetId: "measurement:length", relation: "measured-from" },
    ],
  });
  const impact = removalImpact(["b"], { locked: new Set(), dependencies });
  expect(impact.blockers).toEqual([
    "b → section:saved (section-of)",
    "b → measurement:length (measured-from)",
  ]);
});
