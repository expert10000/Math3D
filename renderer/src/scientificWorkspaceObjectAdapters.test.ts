import { describe, expect, it } from "vitest";
import { adaptSurfaceDefinition } from "./surfaceAnalysis/infrastructure";
import { currentMeshWorkflowObject, currentSurfaceWorkflowObject } from
  "./scientificWorkspaceObjectAdapters";

describe("explicit scientific workspace input adapters", () => {
  it("provides a runnable input for a custom parametric Surface revision", () => {
    const definition = adaptSurfaceDefinition({ id: "plane", revision: 2, label: "Plane",
      representation: "parametric", expressions: { x: "u", y: "v", z: "0" },
      domain: { kind: "parameter", u: { min: 0, max: 1 }, v: { min: 0, max: 1 } },
      units: { length: "m" } });
    const object = currentSurfaceWorkflowObject(definition);
    expect(object.sourceReference).toContain("plane@2");
    expect(object.operationInputs?.["surface.curvature.parametric"]).toMatchObject({
      surface: { expressions: { x: "u", y: "v", z: "0" }, lengthUnit: "m" },
    });
  });

  it("withholds preset placeholders that are not serializable formulas", () => {
    const definition = adaptSurfaceDefinition({ id: "preset", revision: 1, label: "Preset",
      representation: "parametric", expressions: { x: "preset:sphere:x", y: "v", z: "0" },
      domain: { kind: "parameter", u: { min: 0, max: 1 }, v: { min: 0, max: 1 } } });
    expect(currentSurfaceWorkflowObject(definition).operationInputs).toEqual({});
  });

  it("provides Mesh normals input with the exact Mesh identity", () => {
    const mesh = { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] };
    const identity = { meshId: "triangle", revision: "2", key: "triangle@2", label: "Triangle",
      sourceLabel: "Triangle", vertexCount: 3, faceCount: 1 };
    const object = currentMeshWorkflowObject(mesh, identity, "Triangle");
    expect(object?.sourceReference).toBe("mesh:triangle@2");
    expect(object?.operationInputs?.["mesh.normals.compute"]).toEqual({ mesh });
  });
});
