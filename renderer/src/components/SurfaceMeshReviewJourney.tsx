import { createPortal } from "react-dom";
import { inspectProjectStudyMembers, type Math3DProject } from "@math3d/core";
import definitionJson from "../journeys/definitions/surface-mesh-review.v1.json";
import { loadJourneyDefinition } from "../journeys/journeyDefinition";
import { projectResourceInventory, type VerifiedProjectResources } from "../projects/projectResources";
import { CatenoidJourneySubflowTabs, CatenoidJourneyWorkflow } from "./CatenoidJourneyWorkflow";

export type SurfaceMeshReviewStep = "surface" | "mesh";
const definition = loadJourneyDefinition(definitionJson);

export function SurfaceMeshReviewJourney({ project, resources, activeStep, onStepChange, canOpen, onOpen,
  headerHost }: {
  project: Math3DProject; resources?: VerifiedProjectResources;
  activeStep: SurfaceMeshReviewStep; onStepChange: (step: SurfaceMeshReviewStep) => void;
  canOpen: (id: string, module: SurfaceMeshReviewStep) => boolean;
  onOpen: (id: string, module: SurfaceMeshReviewStep) => void;
  headerHost?: HTMLElement | null;
}) {
  const study = project.workspace.studies?.[0];
  const members = study ? inspectProjectStudyMembers(project, study) : [];
  const sources = Object.fromEntries((["surface", "mesh"] as const).map(module => {
    const entry = project.workspace.entries.find(item => item.module === module &&
      study?.members.some(member => member.documentId === item.expected.id));
    const status = entry && members.find(member => member.documentId === entry.expected.id)?.status;
    const missingResource = module === "mesh" && !!entry && projectResourceInventory(project)
      .filter(item => item.kind === "mesh-buffers" && item.owners.includes(entry.expected.id))
      .some(item => !resources?.bytes(item));
    const reason = !entry || status === "missing-document" ? "Saved source document is missing." :
      status === "changed" ? "Saved source revision changed; this review cannot validate it." :
      status !== "current-reference" ? "Saved Study reference is unavailable." :
      missingResource ? "Retained Mesh source bytes are missing or unverified." :
      !canOpen(entry.expected.id, module) ? "Source is unavailable in the active workspace. Reopen the saved Project to resume." : null;
    return [module, { entry, reason }] as const;
  })) as Record<SurfaceMeshReviewStep, { entry: Math3DProject["workspace"]["entries"][number] | undefined; reason: string | null }>;
  const selected = sources[activeStep];
  const substep = activeStep === "surface" ? "inspect" : "validate";
  const navigation = <>
    <CatenoidJourneyWorkflow activeStep={activeStep} onSelect={onStepChange} definition={definition} />
    <CatenoidJourneySubflowTabs mainStep={activeStep} activeSubstep={substep}
      onSelect={() => { if (selected.entry && !selected.reason) onOpen(selected.entry.expected.id, activeStep); }}
      definition={definition} />
  </>;
  return <section className="catenoid-journey-flow" data-testid="surface-mesh-review-journey"
    aria-label={definition.ariaLabel}>
    {headerHost && createPortal(<div className="catenoid-project-header-workflow"
      data-testid="surface-mesh-review-header-workflow">{navigation}</div>, headerHost)}
    <div className="catenoid-journey-heading"><strong>{definition.title}</strong>
      <span>Saved in Project: {project.metadata.title}</span></div>
    {!headerHost && navigation}
    <div role="tabpanel" id="surface-mesh-review-flow-panel"
      aria-labelledby={`surface-mesh-review-flow-tab-${activeStep}`}
      data-testid={`surface-mesh-review-panel-${activeStep}`}>
      <h5>{activeStep === "surface" ? "Inspect Surface" : "Validate Mesh"}</h5>
      <p>{activeStep === "surface" ? "Open the saved Surface in its analysis view and inspect its source." :
        "Open the retained Mesh in its review view and validate its saved source."}</p>
      {selected.entry && <p>Saved {activeStep} source: {project.metadata.documents?.[selected.entry.expected.id]?.title ??
        selected.entry.module} · revision {selected.entry.expected.revision}</p>}
      {selected.reason && <p role="status" data-testid={`surface-mesh-review-${activeStep}-status`}>{selected.reason}</p>}
      <div className="catenoid-journey-actions">
        <button type="button" data-testid={`surface-mesh-review-open-${activeStep}`}
          disabled={!!selected.reason} onClick={() => {
            if (selected.entry && !selected.reason) onOpen(selected.entry.expected.id, activeStep);
          }}>Open {activeStep === "surface" ? "Surface analysis" : "Mesh review"}</button>
        {activeStep === "surface" && <button type="button" onClick={() => onStepChange("mesh")}>Next: Mesh</button>}
        {activeStep === "mesh" && <button type="button" onClick={() => onStepChange("surface")}>Back to Surface</button>}
      </div>
    </div>
  </section>;
}
