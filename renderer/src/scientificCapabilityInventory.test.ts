import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createScientificCapabilityCoverage, createScientificCapabilityInventory,
  GRAPH2D_PUBLICATION_FORMATS, MATH3D_PLATFORM_DISCOVERY,
  SCIENTIFIC_INVENTORY_EVIDENCE, SCIENTIFIC_MODULES, scientificOperationMaturity,
  scientificWorkflowNode, runScientificWorkflow,
  type ScientificInventoryEvidence, type ScientificOperationDescriptor,
  type ScientificResult } from "@math3d/core";
import { MODULE_WORKSPACE_FEATURES } from "./components/moduleWorkspaceFeatures";
import { SCIENTIFIC_OPERATION_BINDINGS } from "./scientificOperationBindings";

const descriptor = (id: string) => MATH3D_PLATFORM_DISCOVERY.get(
  "scientific-operations", id) as ScientificOperationDescriptor;
const host = { environment: "browser" as const,
  implementations: ["math3d.surface.area.spherical-cap", "math3d.surface.curvature-field"] };

describe("scientific capability inventory", () => {
  it("publishes the shipped Graph authoring, inspection, probe, analysis, and export controls", () => {
    const graph = MODULE_WORKSPACE_FEATURES.graph2d;
    expect(new Set(graph.map(feature => feature.id)).size).toBe(graph.length);
    const roles = (["constructors", "commands", "visualizations", "exporters"] as const)
      .flatMap(kind => MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d", kind));
    expect(roles).toHaveLength(graph.length);
    expect(roles.map(role => role.workspaceFeatureId).sort()).toEqual(graph.map(feature => feature.id).sort());
    expect(roles.find(role => role.workspaceFeatureId === "graph2d.view.parameter-inspection")?.kind)
      .toBe("visualizations");
    expect(roles.find(role => role.workspaceFeatureId === "graph2d.study.probes")?.kind)
      .toBe("commands");
    expect(MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d", "constructors")
      .find(role => role.workspaceFeatureId === "graph2d.create.explicit")?.inputType)
      .toBe("Graph2DFunctionDraft");
    const exporter = MATH3D_PLATFORM_DISCOVERY.registeredFunctions("graph2d", "exporters")
      .find(role => role.id === "graph2d.export");
    // Platform discovery includes the desktop Report's PDF output.
    expect(exporter?.formatIds).toEqual([...GRAPH2D_PUBLICATION_FORMATS, "pdf"]);
    for (const id of ["graph2d.create.explicit", "graph2d.create.parametric", "graph2d.create.polar",
      "graph2d.view.crosshair", "graph2d.view.spatial-inspection", "graph2d.view.parameter-inspection",
      "graph2d.view.branch-inspection", "graph2d.view.accessible-inspection", "graph2d.study.probes",
      "graph2d.study.anchored-probes", "graph2d.tool.roots", "graph2d.tool.tangent",
      "graph2d.area", "graph2d.polar-area", "graph2d.export", "graph2d.export.probes"])
      expect(graph.some(feature => feature.id === id), id).toBe(true);
    expect(graph.find(feature => feature.id === "graph2d.study.probes")?.detail).toContain("source-checked");
  });
  it("derives module coverage and Surface categories without assuming a one-to-one mapping", () => {
    const workspaceFeatures = MODULE_WORKSPACE_FEATURES;
    const rows = createScientificCapabilityCoverage({ workspaceFeatures, host,
      apiBindings: SCIENTIFIC_OPERATION_BINDINGS });
    expect(rows).toHaveLength(SCIENTIFIC_MODULES.length);
    const surface = rows.find(row => row.module === "surface")!;
    expect(surface.workspaceFeatures).toBe(22);
    expect(surface.byCategory).toMatchObject({ Create: 6, Edit: 1, View: 1, Analyze: 13, Export: 1 });
    expect(surface.registeredOperations).toBeGreaterThan(0);
    expect(surface.availableHere).toBe(2);
    expect(surface.workflowReady).toBe(6);
    expect(surface.validated).toBe(6);
    expect(surface.apiReady).toBeGreaterThan(0);
    expect(surface.registeredKinds).toMatchObject({ constructors: 1, commands: 1,
      visualizations: 1, validators: 1, exporters: 1 });
    for (const kind of ["constructors", "commands", "visualizations", "exporters"] as const)
      for (const role of MATH3D_PLATFORM_DISCOVERY.registeredFunctions("surface", kind))
        expect(MODULE_WORKSPACE_FEATURES.surface.some(feature =>
          feature.id === role.workspaceFeatureId)).toBe(true);
    expect(surface.executable).toBeGreaterThanOrEqual(surface.workflowReady);
    expect(rows.find(row => row.module === "graph3d")?.workspaceFeatures).toBe(0);
    const withoutEvidence = createScientificCapabilityCoverage({ workspaceFeatures,
      host: { environment: "browser", implementations: [] }, apiBindings: {}, evidence: [] })
      .find(row => row.module === "surface")!;
    expect(withoutEvidence.workspaceFeatures).toBe(surface.workspaceFeatures);
    expect(withoutEvidence.availableHere).toBe(0);
    expect(withoutEvidence.executable).toBe(0);
    expect(withoutEvidence.apiReady).toBe(0);
  });
  it("covers every module, preserving workspace discoveries as C0", () => {
    for (const module of SCIENTIFIC_MODULES) {
      const view = createScientificCapabilityInventory({ module, host, workspaceFeatures:
        MODULE_WORKSPACE_FEATURES[module].map(feature => ({
          id: feature.id, title: feature.title, description: feature.detail, group: feature.group,
        })) });
      expect(view.capabilities.length).toBeGreaterThan(0);
      expect(view.workspace).toHaveLength(MODULE_WORKSPACE_FEATURES[module].length);
      expect(view.workspace.every(item => item.maturity === "C0")).toBe(true);
      expect(view.currentObject).toBeNull();
      expect(view.contextual.every(item => item.applicability === "no-object")).toBe(true);
    }
  });

  it("derives maturity from real contracts and recorded evidence", () => {
    expect(scientificOperationMaturity(descriptor("surface.forms.sphere"))).toBe("C4");
    expect(scientificOperationMaturity(descriptor("surface.curvature.parametric"))).toBe("C4");
    expect(scientificOperationMaturity(descriptor("surface.curvature.compute"))).toBe("C4");
    expect(scientificOperationMaturity(descriptor("surface.implicit.mesh"))).toBe("C0");
    const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
    expect(SCIENTIFIC_INVENTORY_EVIDENCE.every(record => existsSync(resolve(repoRoot, record.reference)))).toBe(true);
    const surface = descriptor("surface.curvature.compute");
    const base = SCIENTIFIC_INVENTORY_EVIDENCE.filter(record => record.operationId === surface.id &&
      !["reference-test", "tolerance-report", "benchmark-report"].includes(record.kind));
    const evidence = (kind: ScientificInventoryEvidence["kind"]): ScientificInventoryEvidence => ({
      id: `test:${kind}`, operationId: surface.id, kind,
      reference: "renderer/src/scientificCapabilityInventory.test.ts", status: "passed",
    });
    expect(scientificOperationMaturity(surface, [...base, evidence("reference-test"),
      evidence("benchmark-report")])).toBe("C3");
    const validated = [...base, evidence("reference-test"), evidence("tolerance-report"),
      evidence("benchmark-report")];
    expect(scientificOperationMaturity(surface, validated)).toBe("C4");
    expect(scientificOperationMaturity(surface, [...validated, evidence("versioned-execution"),
      evidence("headless-parity"), evidence("portable-evidence")])).toBe("C5");
  });

  it("records bounded C4 evidence for every complete operation and no C5 claim", () => {
    const complete = MATH3D_PLATFORM_DISCOVERY.list("scientific-operations")
      .filter((item): item is ScientificOperationDescriptor => item.kind === "scientific-operations" &&
        item.schemaCompleteness === "complete");
    expect(complete).toHaveLength(77);
    expect(complete.every(item => scientificOperationMaturity(item) === "C4")).toBe(true);
    expect(complete.every(item => scientificOperationMaturity(item) !== "C5")).toBe(true);
  });

  it("executes the retained Surface operation through a typed workflow node", async () => {
    const operation = descriptor("surface.curvature.compute");
    const workflowHost = { environment: "browser" as const,
      implementations: [operation.implementationId] };
    const node = scientificWorkflowNode(operation, workflowHost);
    expect(node).toMatchObject({ operationId: operation.id,
      inputSchema: operation.inputSchema, outputSchema: operation.outputSchema });
    const run = await runScientificWorkflow({ host: workflowHost,
      bindings: SCIENTIFIC_OPERATION_BINDINGS,
      steps: [{ id: "curvature", operationId: operation.id,
        input: { surfaceSamples: { sampleCount: 1, K: [-1], H: [0], k1: [1], k2: [-1] } },
        parameters: { histogramBins: 2 } }] });
    expect((run.steps[0].output as { gaussianCurvature: number[] }).gaussianCurvature).toEqual([-1]);
  });

  it("keeps current-object applicability, host availability and retained results separate", () => {
    const sourceReference = "surface:sphere@1:exact-source";
    const result: ScientificResult = { executionId: "run:1", sourceReference,
      operationId: "surface.curvature.compute",
      capabilityIds: [...descriptor("surface.curvature.compute").capabilityIds],
      metrics: [{ id: "metric.sampleCount", value: 64, units: null }],
      artifacts: [{ id: "artifact.surface.curvature-field", type: "SurfaceCurvatureField",
        reference: "artifact:1", retained: true }],
    };
    const view = createScientificCapabilityInventory({ module: "surface", host,
      workspaceFeatures: [], currentObject: { module: "surface", label: "Sphere",
        sourceReference, operationInputs: {
          "surface.area.spherical-cap": descriptor("surface.area.spherical-cap").inputSchema.example,
          "surface.forms.sphere": {},
        } }, results: [result, { ...result, executionId: "old", sourceReference: "surface:old@0" }] });
    expect(view.contextual.find(item => item.operationId === "surface.area.spherical-cap"))
      .toMatchObject({ applicability: "verified-input", availableHere: true });
    expect(view.contextual.find(item => item.operationId === "surface.forms.sphere"))
      .toMatchObject({ applicability: "incompatible-input", availableHere: false });
    expect(view.contextual.find(item => item.operationId === "surface.geodesic.sphere")?.applicability)
      .toBe("unverified");
    expect(view.results).toEqual([result]);
    expect(view.resultValidation).toEqual([{ executionId: "run:1", contract: "checked",
      scientificReference: "not-recorded" }]);
    expect(view.workflow.map(node => node.operationId)).toContain("surface.area.spherical-cap");
    expect(view.api.map(item => item.id)).toContain("surface.forms.sphere");
  });
});
