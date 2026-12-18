import { describe, expect, it } from "vitest";
import { bindScientificOperation, createScientificCapabilityRegistry,
  getNativeMathematicalOperation, MATH3D_WORKER_OPERATION_REGISTRY, SCIENTIFIC_CAPABILITY_REGISTRY, SCIENTIFIC_MODULES } from "@math3d/core";

describe("scientific capability registry", () => {
  it("catalogues every scientific module without advertising roadmap entries as executable", () => {
    for (const module of SCIENTIFIC_MODULES)
      expect(SCIENTIFIC_CAPABILITY_REGISTRY.forModule(module).length).toBeGreaterThan(0);
    // Current catalogue has an explicitly limited graph-H0 implementation.
    // Test the catalogued-only invariant independently rather than treating an
    // existing qualified registration as a roadmap placeholder.
    const topology = SCIENTIFIC_CAPABILITY_REGISTRY.getCapability("topology.persistent-homology")!;
    expect(topology).toMatchObject({ status: "operation-registered", methods: ["algorithmic"] });
    expect(SCIENTIFIC_CAPABILITY_REGISTRY.getOperation("topology.persistence.graph-h0"))
      .toMatchObject({ capabilityIds: [topology.id], implementationId: "math3d.topology.persistence.graph-h0" });
    const planned = { ...topology, id: "fixture.catalogued-only", status: "catalogued" as const,
      execution: null, methods: [] };
    const cataloguedOnly = createScientificCapabilityRegistry([planned], []);
    expect(cataloguedOnly.getCapability(planned.id))
      .toMatchObject({ status: "catalogued", execution: null, methods: [] });
    expect(cataloguedOnly.runnableFor("topology", "desktop", () => true)).toEqual([]);
    expect(() => createScientificCapabilityRegistry([planned], [{
      ...SCIENTIFIC_CAPABILITY_REGISTRY.getOperation("topology.persistence.graph-h0")!, capabilityIds: [planned.id],
    }])).toThrow(/Invalid/);
    expect(SCIENTIFIC_CAPABILITY_REGISTRY.runnableFor("topology", "desktop", () => false)).toEqual([]);
    expect(SCIENTIFIC_CAPABILITY_REGISTRY.runnableFor("surface", "desktop", () => false)).toEqual([]);
  });

  it("describes the registered Gaussian curvature operation and checks host availability", () => {
    const capability = SCIENTIFIC_CAPABILITY_REGISTRY.getCapability("surface.curvature.gaussian");
    expect(capability).toMatchObject({ version: "1.0.0", module: "surface",
      status: "operation-registered", inputs: [{ name: "surfaceSamples", type: "SurfaceCurvatureSamples" },
        { name: "surface", type: "ParametricSurface" }],
      outputs: [{ name: "gaussianCurvature", type: "ScalarField", units: "length^-2" },
        { name: "statistics", type: "StatisticalSummary" }],
      methods: ["numerical", "analytic"], execution: { deterministic: true, cancellable: true, supportsProgress: true } });
    expect(SCIENTIFIC_CAPABILITY_REGISTRY.runnableFor("surface", "desktop",
      id => id === "math3d.surface.curvature-field").map(item => item.id))
      .toEqual(["surface.curvature.gaussian", "surface.curvature.mean", "surface.curvature.principal"]);
    expect(SCIENTIFIC_CAPABILITY_REGISTRY.runnableFor("surface", "mobile",
      id => id === "math3d.surface.curvature-field")).toEqual([]);
    expect(bindScientificOperation(SCIENTIFIC_CAPABILITY_REGISTRY, "surface.curvature.compute",
      "math3d.surface.curvature-field", (value: number) => value + 1).execute(2)).toBe(3);
    expect(() => bindScientificOperation(SCIENTIFIC_CAPABILITY_REGISTRY, "surface.curvature.compute",
      "unrelated.implementation", (value: number) => value)).toThrow();
  });

  it("imports every canonical worker operation without inventing a complete scientific schema", () => {
    for (const worker of MATH3D_WORKER_OPERATION_REGISTRY) {
      if (getNativeMathematicalOperation(worker.id)) {
        expect(SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(worker.id)).toMatchObject({
          id: worker.id, method: worker.method, environments: worker.environments,
          implementationId: `math3d.${worker.id}`,
        });
        expect(SCIENTIFIC_CAPABILITY_REGISTRY.getCapability(`implementation.${worker.id}`))
          .toMatchObject({ status: "operation-registered", category: "native-mathematical-operation",
            inputs: [{ name: "request", type: "MathematicalOperation" }],
            outputs: [{ name: "response", type: "NativeMathematicalResult" }],
            execution: { deterministic: true, cancellable: false, supportsProgress: false } });
        continue;
      }
      expect(SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(worker.id)).toMatchObject({
        id: worker.id, method: worker.method, environments: worker.environments,
        implementationId: `worker:${worker.id}`,
      });
      if (worker.id === "mesh.normals.compute") {
        // This pre-existing operation points at the canonical mesh capability,
        // not an additional synthetic implementation.* capability.
        expect(SCIENTIFIC_CAPABILITY_REGISTRY.getOperation(worker.id)?.capabilityIds).toEqual(["mesh.normals"]);
        expect(SCIENTIFIC_CAPABILITY_REGISTRY.getCapability("mesh.normals"))
          .toMatchObject({ status: "operation-registered", category: "mesh-analysis" });
        expect(SCIENTIFIC_CAPABILITY_REGISTRY.getCapability(`implementation.${worker.id}`)).toBeNull();
      } else {
        expect(SCIENTIFIC_CAPABILITY_REGISTRY.getCapability(`implementation.${worker.id}`))
          .toMatchObject({ status: "operation-registered", category: "canonical-worker-operation" });
      }
    }
  });

  it("rejects duplicate capability IDs and operations without a declared capability", () => {
    const capability = SCIENTIFIC_CAPABILITY_REGISTRY.getCapability("surface.curvature.gaussian")!;
    const operation = SCIENTIFIC_CAPABILITY_REGISTRY.getOperation("surface.curvature.compute")!;
    expect(() => createScientificCapabilityRegistry([capability, capability], [operation])).toThrow(/duplicate/);
    expect(() => createScientificCapabilityRegistry([capability], [{ ...operation, capabilityIds: ["missing"] }]))
      .toThrow(/Invalid/);
    expect(() => createScientificCapabilityRegistry([capability], [])).toThrow(/no operation/);
  });
});
