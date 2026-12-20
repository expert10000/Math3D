import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MATH3D_PLATFORM_DISCOVERY, SCIENTIFIC_MODULES } from "@math3d/core";
import { ScientificCapabilitiesPanel, scientificCapabilityGroups } from "./ScientificCapabilitiesPanel";
import { MODULE_WORKSPACE_FEATURES, geometryWorkspaceDestinationForFeature } from "./moduleWorkspaceFeatures";
import { GEOMETRY_CONSTRUCT_FAMILIES, GEOMETRY_EXISTING_REFERENCE_TOOL_IDS } from "../geometry/constructCatalog";
import { GEOMETRY_DERIVED_PRODUCT_SPECS } from "../geometry/GeometryDerivedProductsPanel";
import { GEOMETRY_MODIFY_COMMAND_IDS } from "../geometry/modifyOperations";
import { DEFAULT_CURVE_ANALYSIS_DEFINITIONS } from "../curveAnalysis/infrastructure";
import { DEFAULT_GEOMETRY_ANALYSIS_DEFINITIONS } from "../geometry/analysisInfrastructure";
import { DEFAULT_MESH_ANALYSIS_DEFINITIONS } from "../mesh/analysisRegistry";
import { DEFAULT_SURFACE_ANALYSIS_DEFINITIONS } from "../surfaceAnalysis/infrastructure";

describe("module scientific capabilities", () => {
  it("offers discovery for every scientific module while requiring a host binding to run", () => {
    for (const module of SCIENTIFIC_MODULES) {
      const groups = scientificCapabilityGroups(module, "browser", []);
      expect(groups.available).toHaveLength(0);
      expect(groups.registered.length + groups.planned.length).toBeGreaterThan(0);
    }
    const surfaces = scientificCapabilityGroups("surface", "browser", ["math3d.surface.curvature-field"]);
    expect(surfaces.available.map(operation => operation.id)).toContain("surface.curvature.compute");
    expect(surfaces.registered.some(capability => capability.id === "surface.curvature.gaussian")).toBe(false);
    expect(scientificCapabilityGroups("surface", "mobile", ["math3d.surface.curvature-field"]).available)
      .toHaveLength(0);
    expect(scientificCapabilityGroups("mesh", "browser", ["worker:mesh.normals.compute"]).available
      .map(operation => operation.id)).toContain("mesh.normals.compute");
    expect(scientificCapabilityGroups("surface", "browser", ["math3d.surface.curvature-field"])
      .unavailableOperations.map(operation => operation.id))
      .toContain("surface.curvature.analytic-reference");
    for (const [module, definitions] of [
      ["curve", DEFAULT_CURVE_ANALYSIS_DEFINITIONS],
      ["surface", DEFAULT_SURFACE_ANALYSIS_DEFINITIONS],
      ["mesh", DEFAULT_MESH_ANALYSIS_DEFINITIONS],
      ["geometry", DEFAULT_GEOMETRY_ANALYSIS_DEFINITIONS],
    ] as const) {
      expect(scientificCapabilityGroups(module, "browser", []).workspaceFeatures.map(item => item.title))
        .toEqual(expect.arrayContaining(definitions.map(item => item.label)));
    }
    for (const module of SCIENTIFIC_MODULES.filter(id => id !== "graph3d")) {
      const features = scientificCapabilityGroups(module, "browser", []).workspaceFeatures;
      expect(features.some(item => item.group === "Create")).toBe(true);
      expect(features.some(item => item.group === "View")).toBe(true);
    }
    expect(scientificCapabilityGroups("graph2d", "browser", []).workspaceFeatures)
      .toEqual(expect.arrayContaining([expect.objectContaining({ title: "Roots" }),
        expect.objectContaining({ id: "graph2d.report.parametric-area", title: "Report parametric signed loop area" }),
        expect.objectContaining({ id: "graph2d.report.parametric-singularities", title: "Report parametric singularities" })]));
    expect(scientificCapabilityGroups("graph2d", "browser", []).registeredFunctions)
      .toEqual(expect.arrayContaining([expect.objectContaining({ id: "graph2d.visualization.view.parameter-inspection" }),
        expect.objectContaining({ id: "graph2d.command.study.probes" }),
        expect.objectContaining({ id: "graph2d.command.report.parametric-area" })]));
    expect(scientificCapabilityGroups("number-theory", "browser", []).workspaceFeatures.length)
      .toBeGreaterThan(5);
  });

  it("shows the selected module, all module choices, and a working operation route", () => {
    const html = renderToStaticMarkup(<ScientificCapabilitiesPanel initialModule="surface"
      environment="browser" implementations={["math3d.surface.curvature-field"]}
      onOpenOperation={() => {}} onOpenWorkspace={() => {}} onClose={() => {}} />);
    expect(html).toContain("scientific-capabilities-panel");
    expect(html).toContain('data-testid="open-journey-designer"');
    expect(html).toContain("Compute Surface curvature field");
    expect(html).toContain("Open computation");
    expect(html).toContain("scientific-capabilities-browser");
    expect(html).toContain("scientific-capabilities-inspector");
    expect(html).toContain("In Math3D");
    expect(html).toContain("Capabilities");
    expect(html).toContain("Coverage");
    expect(html).toContain("List");
    expect(html).toContain("Cards");
    expect(html).toContain("Reference");
    expect(html).toContain("Overview");
    expect(html).toContain("Current object");
    expect(html).toContain("Results");
    expect(html).toContain("C4 · Numerical method");
    for (const tab of ["Inputs", "Outputs", "Methods", "Theory", "API", "Workflow", "Tests", "History"])
      expect(html).toContain(`>${tab}</button>`);
    expect((html.match(/<option/g) ?? []).length).toBeGreaterThanOrEqual(SCIENTIFIC_MODULES.length);
    expect(html).toContain("Graph 3D");
    expect(html).toContain("Quantum");
  });

  it("selects the parametric operation for a verified host binding", () => {
    const html = renderToStaticMarkup(<ScientificCapabilitiesPanel initialModule="surface"
      environment="browser" implementations={["math3d.surface.curvature-parametric"]}
      onOpenOperation={() => {}} onOpenWorkspace={() => {}} onClose={() => {}} />);
    expect(html).toContain("Available here · surface.curvature.parametric");
    expect(html).toContain("Compute parametric Surface curvature");
    expect(html).toContain("Operation details");
  });

  it("discovers every Geometry construction, modify, derived product and analysis registry entry", () => {
    const features = MODULE_WORKSPACE_FEATURES.geometry;
    const ids = features.map(feature => feature.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const tool of GEOMETRY_CONSTRUCT_FAMILIES.flatMap(family => family.tools))
      expect(ids).toContain(`geometry.construct.${tool.id}`);
    for (const referenceId of Object.values(GEOMETRY_EXISTING_REFERENCE_TOOL_IDS).flat())
      expect(ids).toContain(`geometry.reference.${referenceId}`);
    for (const id of GEOMETRY_MODIFY_COMMAND_IDS) expect(ids).toContain(`geometry.modify.${id}`);
    for (const product of GEOMETRY_DERIVED_PRODUCT_SPECS)
      expect(ids).toContain(`geometry.derived.${product.operation}`);
    for (const result of DEFAULT_GEOMETRY_ANALYSIS_DEFINITIONS)
      expect(ids).toContain(`geometry.${result.kind}`);
    for (const id of ["geometry.lineage-atlas", "geometry.impact-triage", "geometry.mesh-handoff",
      "geometry.scene-script", "geometry.scratch", "geometry.workbook", "geometry.semantic-navigation"])
      expect(ids).toContain(id);
    expect(features.find(feature => feature.id === "geometry.modify.surface-trim")?.availability)
      .toBe("registered-only");
    expect(geometryWorkspaceDestinationForFeature("geometry.construct.curve-bezier"))
      .toMatchObject({ panel: "construct", constructToolId: "curve-bezier" });
    expect(geometryWorkspaceDestinationForFeature("geometry.reference.face-centroid"))
      .toMatchObject({ panel: "construct", referenceTarget: "points" });
    expect(geometryWorkspaceDestinationForFeature("geometry.impact-triage"))
      .toMatchObject({ panel: "scene", atlasView: "triage" });
    const roles = (["constructors", "commands", "visualizations", "exporters"] as const)
      .flatMap(kind => MATH3D_PLATFORM_DISCOVERY.registeredFunctions("geometry", kind));
    for (const role of roles) expect(ids).toContain(role.workspaceFeatureId);
    const roleIds = new Set(roles.map(role => role.workspaceFeatureId));
    for (const feature of features.filter(item => item.family === "Workspaces" ||
      item.family === "Inspect and navigate" || item.family === "Lineage and results" ||
      item.family === "Output")) expect(roleIds).toContain(feature.id);
  });

  it("shows registered Graph workspace functions separately from executable operations", () => {
    const html = renderToStaticMarkup(<ScientificCapabilitiesPanel initialModule="graph2d"
      environment="browser" implementations={[]}
      onOpenOperation={() => {}} onOpenWorkspace={() => {}} onClose={() => {}} />);
    expect(html).toContain("Registered workspace functions");
    expect(html).toContain('data-testid="registered-function-graph2d.visualization.view.parameter-inspection"');
    expect(html).toContain('data-testid="registered-function-graph2d.command.study.probes"');
    expect(html).toContain("No verified operation in this app for Graph 2D");
  });
});
