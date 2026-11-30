import { describe, expect, it } from "vitest";
import catenoid from "./definitions/catenoid.v1.json";
import second from "./definitions/surface-mesh-review.v1.json";
import { headlessJourneyDecision, loadJourneyDefinition } from "./journeyDefinition";

const changed = (change: (draft: any) => void) => {
  const draft = structuredClone(catenoid);
  change(draft);
  return draft;
};

describe("versioned Journey definitions", () => {
  it("loads both definition files and preserves ordered Catenoid IDs", () => {
    const first = loadJourneyDefinition(JSON.stringify(catenoid));
    expect(first.steps.map(step => step.id)).toEqual(["study", "curvature", "comparison", "workbook"]);
    expect(first.steps[1]?.subflow?.steps.map(step => step.id))
      .toEqual(["surface", "analysis", "curvature", "compute"]);
    expect(loadJourneyDefinition(second).steps.map(step => step.id)).toEqual(["surface", "mesh", "geometry"]);
  });

  it.each([
    ["schema version", (draft: any) => { draft.schemaVersion = 2; }],
    ["unstable ID", (draft: any) => { draft.steps[0].id = "Study 1"; }],
    ["duplicate step", (draft: any) => { draft.steps[1].id = "study"; }],
    ["duplicate substep", (draft: any) => { draft.steps[0].subflow.steps[1].id = "open"; }],
    ["unknown route", (draft: any) => { draft.steps[0].route = "project.unknown"; }],
    ["unknown capability", (draft: any) => { draft.steps[0].requiredCapabilities = ["unknown"]; }],
    ["missing decision", (draft: any) => { delete draft.steps[0].decision; }],
    ["invalid approval", (draft: any) => { draft.steps[2].decision = { kind: "approval" }; }],
    ["dangling Flow", (draft: any) => { draft.steps[1].flowRef = "missing"; }],
    ["mismatched Flow route", (draft: any) => { draft.steps[0].flowRef = "curvature"; }],
    ["unknown field", (draft: any) => { draft.steps[0].navigationCode = "unsafe"; }],
  ])("rejects %s", (_name, edit) => {
    expect(() => loadJourneyDefinition(changed(edit))).toThrow(TypeError);
  });

  it("makes unsupported headless decisions explicit", () => {
    expect(headlessJourneyDecision({ decision: { kind: "automatic" } })).toBe("continue");
    expect(headlessJourneyDecision({ decision: { kind: "manual", prompt: "Inspect" } })).toBe("pause");
    expect(headlessJourneyDecision({ decision: { kind: "approval", prompt: "Approve" } })).toBe("fail");
  });
});
