import { describe, expect, it } from "vitest";
import { deriveGeometryInteraction } from "./interactionState";

const idle = {
  placement: null,
  computing: false,
  transform: null,
  editing: false,
  preparing: null,
  completed: false,
  selected: null,
};

describe("Geometry interaction state", () => {
  it("uses the pending object for placement and its preview, ahead of the selection or a result", () => {
    const active = { ...idle, computing: true, completed: true, selected: "Box", preparing: "Cone" };
    expect(deriveGeometryInteraction({ ...active, placement: { name: "Sphere", preview: false } })).toEqual({
      phase: "placing",
      instruction: "Click to place Sphere · Esc to stop",
      placement: { name: "Sphere" },
    });
    expect(deriveGeometryInteraction({ ...active, placement: { name: "Sphere", preview: true } }).phase).toBe("previewing");
    expect(deriveGeometryInteraction({ ...idle, selected: "Sphere" }).instruction).toBe("Sphere selected");
  });

  it("shows one instruction for the active editor, tool, or calculation", () => {
    expect(deriveGeometryInteraction(idle).phase).toBe("idle");
    expect(deriveGeometryInteraction({ ...idle, preparing: "Sphere" }).phase).toBe("preparing");
    expect(deriveGeometryInteraction({ ...idle, selected: "Sphere", editing: true }).phase).toBe("editing");
    expect(deriveGeometryInteraction({ ...idle, selected: "Sphere", transform: "translate" }).instruction).toBe("Drag a handle to move Sphere");
    expect(deriveGeometryInteraction({ ...idle, computing: true, completed: true }).phase).toBe("computing");
    expect(deriveGeometryInteraction({ ...idle, completed: true }).phase).toBe("completed");
  });
});
