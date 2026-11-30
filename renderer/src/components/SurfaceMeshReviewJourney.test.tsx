import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { instantiateNotebookStarter } from "../projects/notebookStarters";
import { prepareCuratedStudyBundle } from "../projects/curatedStudyProject";
import { VerifiedProjectResources } from "../projects/projectResources";
import { SurfaceMeshReviewJourney } from "./SurfaceMeshReviewJourney";

const guided = () => prepareCuratedStudyBundle(
  instantiateNotebookStarter("surface-mesh-probe", "review-route"),
  "surface-mesh-probe", "review-route");

describe("Surface, Mesh and Geometry review journey", () => {
  it("opens a saved three-source Study through the shared Journey navigation", () => {
    expect(instantiateNotebookStarter("surface-mesh-probe", "ordinary-pair").project.workspace.entries
      .map(entry => entry.module)).toEqual(["surface", "mesh"]);
    const { project, resources } = guided();
    expect(project.workspace.entries.map(entry => entry.module)).toEqual(["surface", "mesh", "geometry"]);
    expect(project.workspace.studies?.[0]?.members).toHaveLength(3);
    expect(project.metadata.tags).toContain("curated-study-v1");
    const markup = renderToStaticMarkup(<SurfaceMeshReviewJourney project={project} resources={resources}
      activeStep="surface" onStepChange={() => {}} canOpen={() => true} onOpen={() => {}} />);
    expect(markup).toContain('data-testid="surface-mesh-review-flow-tab-surface"');
    expect(markup).toContain('data-testid="surface-mesh-review-flow-tab-mesh"');
    expect(markup).toContain('data-testid="surface-mesh-review-flow-tab-geometry"');
    expect(markup).toContain('data-testid="surface-mesh-review-open-surface"');
    expect(markup).toContain("Open Surface analysis in main viewer");
    expect(markup).toContain("Declared metre paraboloid");
    expect(markup).not.toContain('data-testid="surface-mesh-review-surface-status"');
  });

  it("makes the exact saved Geometry available in the main viewer", () => {
    const { project, resources } = guided();
    const markup = renderToStaticMarkup(<SurfaceMeshReviewJourney project={project} resources={resources}
      activeStep="geometry" onStepChange={() => {}} canOpen={() => true} onOpen={() => {}} />);
    expect(markup).toContain('data-testid="surface-mesh-review-open-geometry"');
    expect(markup).toContain("Open Geometry view in main viewer");
    expect(markup).toContain("Declared metre sphere");
    expect(markup).not.toContain('data-testid="surface-mesh-review-geometry-status"');
  });

  it("explains how an older two-source copy can gain the Geometry step", () => {
    const { project, resources } = guided();
    const older = { ...project, workspace: { ...project.workspace,
      entries: project.workspace.entries.filter(entry => entry.module !== "geometry") } };
    const markup = renderToStaticMarkup(<SurfaceMeshReviewJourney project={older} resources={resources}
      activeStep="geometry" onStepChange={() => {}} canOpen={() => true} onOpen={() => {}} />);
    expect(markup).toContain("choose New copy to review all three sources");
    expect(markup).toContain('data-testid="surface-mesh-review-open-geometry" disabled=""');
  });

  it("withholds Mesh review when its retained bytes or active route are unavailable", () => {
    const { project, resources } = guided();
    const render = (sourceResources: typeof resources, canOpen: boolean) =>
      renderToStaticMarkup(<SurfaceMeshReviewJourney project={project} resources={sourceResources}
        activeStep="mesh" onStepChange={() => {}} canOpen={() => canOpen} onOpen={() => {}} />);
    expect(render(resources, true)).toContain("Open Mesh review");
    expect(render(resources, true)).not.toContain('data-testid="surface-mesh-review-mesh-status"');
    expect(render(new VerifiedProjectResources(project), true))
      .toContain("Retained Mesh source bytes are missing or unverified.");
    expect(render(resources, false)).toContain("Reopen the saved Project to resume.");
    expect(render(resources, false)).toContain('data-testid="surface-mesh-review-open-mesh" disabled=""');
    expect(render(resources, false)).toContain("Loading saved source preview");
  });

  it("reports a missing saved Surface source without offering a misleading editor action", () => {
    const { project, resources } = guided();
    const surface = project.workspace.entries.find(entry => entry.module === "surface")!;
    const missing = { ...project, workspace: { ...project.workspace,
      entries: project.workspace.entries.filter(entry => entry !== surface) } };
    const markup = renderToStaticMarkup(<SurfaceMeshReviewJourney project={missing} resources={resources}
      activeStep="surface" onStepChange={() => {}} canOpen={() => true} onOpen={() => {}} />);
    expect(markup).toContain("Saved source document is missing.");
    expect(markup).toContain('data-testid="surface-mesh-review-open-surface" disabled=""');
  });
});
