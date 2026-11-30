import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import secondJson from "../journeys/definitions/surface-mesh-review.v1.json";
import { loadJourneyDefinition } from "../journeys/journeyDefinition";
import { CATENOID_JOURNEY_DEFINITION, CatenoidJourneySubflowTabs,
  CatenoidJourneyWorkflow, CatenoidSurfaceSubflow } from "./CatenoidJourneyWorkflow";

describe("definition-driven Journey presentation", () => {
  it("keeps the Catenoid tab and substep contracts", () => {
    const tabs = renderToStaticMarkup(<CatenoidJourneyWorkflow activeStep="curvature" onSelect={() => {}} />);
    expect(tabs).toContain('aria-label="Catenoid guided research journey"');
    for (const id of ["study", "curvature", "comparison", "workbook"])
      expect(tabs).toContain(`data-testid="catenoid-flow-tab-${id}"`);
    expect(tabs).toContain('id="catenoid-flow-tab-curvature"');
    const subflow = renderToStaticMarkup(<CatenoidJourneySubflowTabs mainStep="curvature"
      activeSubstep="compute" onSelect={() => {}} />);
    for (const id of ["surface", "analysis", "curvature", "compute"])
      expect(subflow).toContain(`data-testid="catenoid-project-substep-${id}"`);
    expect(subflow).toContain("Calculate and display curvature when Surface samples are ready.");
    const surface = renderToStaticMarkup(<CatenoidSurfaceSubflow activeStep="surface"
      computeState="ready" onSelect={() => {}} />);
    expect(surface).toContain('data-testid="catenoid-surface-step-compute"');
    expect(CATENOID_JOURNEY_DEFINITION.steps[2]?.decision.kind).toBe("manual");
  });

  it("renders a second Journey and its subflow with the same components", () => {
    const definition = loadJourneyDefinition(secondJson);
    const tabs = renderToStaticMarkup(<CatenoidJourneyWorkflow definition={definition}
      activeStep="mesh" onSelect={() => {}} />);
    expect(tabs).toContain('aria-label="Surface, Mesh and Geometry review journey"');
    expect(tabs).toContain('data-testid="surface-mesh-review-flow-tab-surface"');
    expect(tabs).toContain('data-testid="surface-mesh-review-flow-tab-mesh"');
    expect(tabs).toContain('data-testid="surface-mesh-review-flow-tab-geometry"');
    expect(tabs).toContain('aria-selected="true"');
    const subflow = renderToStaticMarkup(<CatenoidJourneySubflowTabs definition={definition}
      mainStep="mesh" activeSubstep="validate" onSelect={() => {}} />);
    expect(subflow).toContain('data-testid="surface-mesh-review-project-substep-validate"');
    expect(subflow).toContain("Review Mesh quality and its retained source.");
  });
});
