import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { instantiateNotebookStarter } from "../projects/notebookStarters";
import { prepareCuratedStudyBundle } from "../projects/curatedStudyProject";
import { VerifiedProjectResources } from "../projects/projectResources";
import { SurfaceMeshReviewJourney } from "./SurfaceMeshReviewJourney";

const guided = () => prepareCuratedStudyBundle(
  instantiateNotebookStarter("surface-mesh-probe", "review-route"),
  "surface-mesh-probe", "review-route");

describe("Surface and Mesh review journey", () => {
  it("opens a saved two-source Study through the shared Journey navigation", () => {
    const { project, resources } = guided();
    expect(project.workspace.studies?.[0]?.members).toHaveLength(2);
    expect(project.metadata.tags).toContain("curated-study-v1");
    const markup = renderToStaticMarkup(<SurfaceMeshReviewJourney project={project} resources={resources}
      activeStep="surface" onStepChange={() => {}} canOpen={() => true} onOpen={() => {}} />);
    expect(markup).toContain('data-testid="surface-mesh-review-flow-tab-surface"');
    expect(markup).toContain('data-testid="surface-mesh-review-flow-tab-mesh"');
    expect(markup).toContain('data-testid="surface-mesh-review-open-surface"');
    expect(markup).toContain("Open Surface analysis");
    expect(markup).toContain("Declared metre paraboloid");
    expect(markup).not.toContain('data-testid="surface-mesh-review-surface-status"');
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
