import { lazy, Suspense } from "react";
import { createPortal } from "react-dom";
import { inspectProjectStudyMembers, type Math3DProject } from "@math3d/core";
import definitionJson from "../journeys/definitions/surface-mesh-review.v1.json";
import { loadJourneyDefinition } from "../journeys/journeyDefinition";
import { projectResourceInventory, type VerifiedProjectResources } from "../projects/projectResources";
import { CatenoidJourneySubflowTabs, CatenoidJourneyWorkflow } from "./CatenoidJourneyWorkflow";

export type SurfaceMeshReviewStep = "surface" | "mesh" | "geometry";
export const SURFACE_MESH_REVIEW_DEFINITION = loadJourneyDefinition(definitionJson);
const definition = SURFACE_MESH_REVIEW_DEFINITION;
const SurfaceMeshReviewSourcePreview = lazy(() => import("./SurfaceMeshReviewSourcePreview")
  .then(module => ({ default: module.SurfaceMeshReviewSourcePreview })));

export function surfaceMeshReviewSources(project: Math3DProject, resources: VerifiedProjectResources | undefined,
  canOpen: (id: string, module: SurfaceMeshReviewStep) => boolean) {
  const study = project.workspace.studies?.[0];
  const members = study ? inspectProjectStudyMembers(project, study) : [];
  return Object.fromEntries((["surface", "mesh", "geometry"] as const).map(module => {
    const entry = project.workspace.entries.find(item => item.module === module &&
      study?.members.some(member => member.documentId === item.expected.id));
    const status = entry && members.find(member => member.documentId === entry.expected.id)?.status;
    const missingResource = module === "mesh" && !!entry && projectResourceInventory(project)
      .filter(item => item.kind === "mesh-buffers" && item.owners.includes(entry.expected.id))
      .some(item => !resources?.bytes(item));
    const sourceReason = !entry && module === "geometry" ?
      "This saved copy predates the Geometry step. In Journeys, choose New copy to review all three sources." :
      !entry || status === "missing-document" ? "Saved source document is missing." :
      status === "changed" ? "Saved source revision changed; this review cannot validate it." :
      status !== "current-reference" ? "Saved Study reference is unavailable." :
      missingResource ? "Retained Mesh source bytes are missing or unverified." : null;
    const reason = sourceReason ?? (entry && !canOpen(entry.expected.id, module) ?
      "Source is unavailable in the active workspace. Reopen the saved Project to resume." : null);
    return [module, { entry, reason, sourceReason }] as const;
  })) as Record<SurfaceMeshReviewStep, { entry: Math3DProject["workspace"]["entries"][number] | undefined;
    reason: string | null; sourceReason: string | null }>;
}

export function SurfaceMeshReviewJourney({ project, resources, activeStep, onStepChange, canOpen, onOpen,
  headerHost, navigateOnSelect = false, compact = false }: {
  project: Math3DProject; resources?: VerifiedProjectResources;
  activeStep: SurfaceMeshReviewStep; onStepChange: (step: SurfaceMeshReviewStep) => void;
  canOpen: (id: string, module: SurfaceMeshReviewStep) => boolean;
  onOpen: (id: string, module: SurfaceMeshReviewStep) => void;
  headerHost?: HTMLElement | null;
  navigateOnSelect?: boolean; compact?: boolean;
}) {
  const study = project.workspace.studies?.[0];
  const sources = surfaceMeshReviewSources(project, resources, canOpen);
  const selected = sources[activeStep];
  const substep = activeStep === "mesh" ? "validate" : "inspect";
  const selectStep = (step: SurfaceMeshReviewStep) => {
    onStepChange(step);
    const source = sources[step];
    if (navigateOnSelect && source.entry && !source.reason) onOpen(source.entry.expected.id, step);
  };
  const navigation = <>
    <CatenoidJourneyWorkflow activeStep={activeStep} onSelect={selectStep} definition={definition} />
    <CatenoidJourneySubflowTabs mainStep={activeStep} activeSubstep={substep}
      onSelect={() => { if (selected.entry && !selected.reason) onOpen(selected.entry.expected.id, activeStep); }}
      definition={definition} />
  </>;
  return <section className="catenoid-journey-flow" data-testid="surface-mesh-review-journey"
    aria-label={definition.ariaLabel}>
    {headerHost && createPortal(<div className="catenoid-project-header-workflow"
      data-testid="surface-mesh-review-header-workflow">{navigation}</div>, headerHost)}
    <div className="catenoid-journey-heading"><strong>{compact ? "Journey" : definition.title}</strong>
      <span>Saved in Project: {project.metadata.title}</span></div>
    {!headerHost && navigation}
    <div role="tabpanel" id="surface-mesh-review-flow-panel"
      aria-labelledby={`surface-mesh-review-flow-tab-${activeStep}`}
      data-testid={`surface-mesh-review-panel-${activeStep}`}>
      <h5>{activeStep === "mesh" ? "Validate Mesh" : `Inspect ${activeStep === "surface" ? "Surface" : "Geometry"}`}</h5>
      <p>{activeStep === "surface" ? "Inspect the saved Surface in its analysis view." :
        activeStep === "mesh" ? "Validate the retained Mesh in its review view." :
        "Inspect the saved Geometry in its workspace view."}</p>
      {selected.entry && <p>Saved {activeStep} source: {project.metadata.documents?.[selected.entry.expected.id]?.title ??
        selected.entry.module} · revision {selected.entry.expected.revision}</p>}
      {selected.reason && <p role="status" data-testid={`surface-mesh-review-${activeStep}-status`}>{selected.reason}</p>}
      {study && selected.entry && !selected.sourceReason && <Suspense fallback={<p role="status">Loading saved source preview…</p>}>
        <SurfaceMeshReviewSourcePreview project={project} entry={selected.entry} resources={resources}
          module={activeStep} compact={compact} />
      </Suspense>}
      <div className="catenoid-journey-actions">
        <button type="button" data-testid={`surface-mesh-review-open-${activeStep}`}
          disabled={!!selected.reason} onClick={() => {
            if (selected.entry && !selected.reason) onOpen(selected.entry.expected.id, activeStep);
          }}>Open {activeStep === "surface" ? "Surface analysis" : activeStep === "mesh" ? "Mesh review" : "Geometry view"} in main viewer</button>
        {activeStep === "surface" && <button type="button" onClick={() => selectStep("mesh")}>Next: Mesh</button>}
        {activeStep === "mesh" && <><button type="button" onClick={() => selectStep("surface")}>Back to Surface</button>
          <button type="button" onClick={() => selectStep("geometry")}>Next: Geometry</button></>}
        {activeStep === "geometry" && <button type="button" onClick={() => selectStep("mesh")}>Back to Mesh</button>}
      </div>
    </div>
  </section>;
}
