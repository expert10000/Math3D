import type { KeyboardEvent } from "react";
import catenoidJson from "../journeys/definitions/catenoid.v1.json";
import { loadJourneyDefinition, type JourneyDefinition } from "../journeys/journeyDefinition";

export type CatenoidJourneyStep = "study" | "curvature" | "comparison" | "workbook";

export type CatenoidJourneySubstep = "open" | "sources" | "surface" | "analysis" | "curvature" | "compute" |
  "inspect" | "publish" | "evidence" | "review" | "save";

export const CATENOID_JOURNEY_DEFINITION = loadJourneyDefinition(catenoidJson);
export const CATENOID_JOURNEY_STEPS: readonly (readonly [CatenoidJourneyStep, string])[] =
  CATENOID_JOURNEY_DEFINITION.steps.map(step => [step.id as CatenoidJourneyStep, step.label]);

export function CatenoidJourneySubflowTabs<StepId extends string = CatenoidJourneyStep,
  SubstepId extends string = CatenoidJourneySubstep>({ mainStep, activeSubstep, onSelect,
    definition = CATENOID_JOURNEY_DEFINITION }: {
  mainStep: StepId; activeSubstep: SubstepId;
  onSelect: (substep: SubstepId) => void; definition?: JourneyDefinition;
}) {
  const subflow = definition.steps.find(step => step.id === mainStep)?.subflow;
  if (!subflow) throw new TypeError(`Journey step ${mainStep} has no subflow.`);
  const selected = subflow.steps.find(step => step.id === activeSubstep) ?? subflow.steps[0]!;
  const prefix = definition.id === "catenoid" ? "catenoid" : definition.id;
  return <section className="catenoid-context-subflow" data-testid={`${prefix}-context-subflow`} data-main-step={mainStep}>
    <nav className="catenoid-context-subflow-steps" aria-label={subflow.title}>
      <strong>{subflow.title}</strong>
      {subflow.steps.map((step, index) => <span className="catenoid-journey-step" key={step.id}>
        {index > 0 && <span className="catenoid-journey-arrow" aria-hidden="true">→</span>}
        <button type="button" data-testid={`${prefix}-project-substep-${step.id}`}
          aria-current={selected.id === step.id ? "step" : undefined}
          onClick={() => onSelect(step.id as SubstepId)}>{index + 1} {step.label}</button>
      </span>)}
    </nav>
    <p role="status" title={selected.detail}>{selected.detail}</p>
  </section>;
}

type Props<StepId extends string> = Readonly<{
  activeStep: StepId;
  onSelect: (step: StepId) => void;
  documentView?: boolean;
  onClear?: () => void;
  definition?: JourneyDefinition;
}>;

export function CatenoidJourneyWorkflow<StepId extends string = CatenoidJourneyStep>({ activeStep, onSelect,
  documentView = false, onClear, definition = CATENOID_JOURNEY_DEFINITION }: Props<StepId>) {
  const prefix = definition.id === "catenoid" ? "catenoid" : definition.id;
  const order = definition.steps.map(step => step.id as StepId);
  const onStepKeyDown = (event: KeyboardEvent<HTMLButtonElement>, step: StepId) => {
    if (documentView) return;
    const index = order.indexOf(step);
    const next = event.key === "ArrowRight" ? order[(index + 1) % order.length] :
      event.key === "ArrowLeft" ? order[(index + order.length - 1) % order.length] :
      event.key === "Home" ? order[0] : event.key === "End" ? order[order.length - 1] : null;
    if (next) {
      event.preventDefault();
      onSelect(next);
      const target = window.document.getElementById(`${prefix}-flow-tab-${next}`);
      target?.focus({ preventScroll: true });
      const strip = target?.closest<HTMLElement>(".catenoid-journey-tabs");
      if (target && strip) {
        const buttonBounds = target.getBoundingClientRect();
        const stripBounds = strip.getBoundingClientRect();
        if (buttonBounds.left < stripBounds.left) strip.scrollLeft -= stripBounds.left - buttonBounds.left;
        else if (buttonBounds.right > stripBounds.right)
          strip.scrollLeft += buttonBounds.right - stripBounds.right;
      }
    }
  };
  const Tag = documentView ? "nav" : "div";
  return <Tag className="catenoid-journey-tabs" role={documentView ? undefined : "tablist"}
    aria-label={definition.ariaLabel}
    data-testid={documentView ? `${prefix}-document-workflow` : undefined}>
    <strong className="catenoid-journey-workflow-label" aria-hidden="true">Journey</strong>
    {definition.steps.map(({ id, label }, index) =>
      <span className="catenoid-journey-step" key={id}>
        {index > 0 && <span className="catenoid-journey-arrow" aria-hidden="true">→</span>}
        <button type="button" role={documentView ? undefined : "tab"}
          id={documentView ? undefined : `${prefix}-flow-tab-${id}`}
          data-testid={`${prefix}-${documentView ? "document-step" : "flow-tab"}-${id}`}
          aria-current={documentView && activeStep === id ? "step" : undefined}
          aria-selected={documentView ? undefined : activeStep === id}
          aria-controls={documentView ? undefined : `${prefix}-flow-panel`}
          tabIndex={documentView || activeStep === id ? 0 : -1}
          onClick={() => onSelect(id as StepId)} onKeyDown={event => onStepKeyDown(event, id as StepId)}>
          {index + 1} {label}
        </button>
      </span>)}
    {onClear && <button type="button" className="catenoid-journey-clear" data-testid={`${prefix}-document-clear-journey`}
      title="Close this guide; saved Project evidence is kept." onClick={onClear}>Clear journey</button>}
  </Tag>;
}

export type CatenoidSurfaceStep = "surface" | "analysis" | "curvature" | "compute";
export type CatenoidMeshReviewStep = "inspect" | "validate";

export function CatenoidMeshReviewFlow({ activeStep, returnLabel, onSelect, onReturn, onCompare }: {
  activeStep: CatenoidMeshReviewStep;
  returnLabel: string;
  onSelect: (step: CatenoidMeshReviewStep) => void;
  onReturn: () => void;
  onCompare: () => void;
}) {
  return <section className="catenoid-context-subflow" data-testid="catenoid-mesh-review-flow">
    <nav className="catenoid-context-subflow-steps" aria-label="Retained Mesh review">
      <strong>Retained Mesh</strong>
      <button type="button" data-testid="catenoid-mesh-step-inspect"
        aria-current={activeStep === "inspect" ? "step" : undefined}
        onClick={() => onSelect("inspect")}>1 Inspect Mesh</button>
      <span className="catenoid-journey-arrow" aria-hidden="true">→</span>
      <button type="button" data-testid="catenoid-mesh-step-validate"
        aria-current={activeStep === "validate" ? "step" : undefined}
        onClick={() => onSelect("validate")}>2 Validate source</button>
      <span className="catenoid-journey-arrow" aria-hidden="true">→</span>
      <button type="button" data-testid="catenoid-mesh-step-compare" onClick={onCompare}>
        3 Compare with Surface</button>
    </nav>
    <p role="status">{activeStep === "inspect" ?
      "Inspect the retained Mesh and its exact Surface source. This view does not change either document." :
      "Review boundary, manifold and quality checks in the Mesh Inspector before comparison."}</p>
    <div className="catenoid-mesh-return"><button type="button" data-testid="catenoid-mesh-return-surface"
      onClick={onReturn}>Return to {returnLabel}</button></div>
  </section>;
}

type SurfaceSubflowProps = Readonly<{
  activeStep: CatenoidSurfaceStep;
  computeState: "preparing" | "unavailable" | "ready" | "running" | "computed" | "failed";
  onSelect: (step: CatenoidSurfaceStep) => void;
  onRetrySamples?: () => void;
  savedMesh?: Readonly<{ title: string; count: number; onOpen: () => void }>;
}>;

const SURFACE_STEPS: ReadonlyArray<readonly [CatenoidSurfaceStep, string]> =
  CATENOID_JOURNEY_DEFINITION.steps.find(step => step.id === "curvature")!.subflow!.steps
    .map(step => [step.id as CatenoidSurfaceStep, step.label]);

export function CatenoidSurfaceSubflow({ activeStep, computeState, onSelect, onRetrySamples, savedMesh }: SurfaceSubflowProps) {
  const computeLabel = computeState === "running" ? "Computing…" :
    computeState === "preparing" ? "Preparing…" :
    computeState === "computed" ? "Recompute" :
    computeState === "failed" ? "Retry Compute" : "Compute";
  const computeStatus = computeState === "computed" ? "Curvature result ready. Continue with 3 Comparison." :
    computeState === "running" ? "Curvature computation in progress." :
    computeState === "preparing" ? "Sampling the saved Surface for curvature. The 3D Surface remains available; retry samples if this does not finish." :
    computeState === "unavailable" ? "This Surface source is unavailable for curvature computation." :
    computeState === "failed" ? "Curvature computation failed. Review the Surface result and retry." :
    "Compute curvature, then continue with 3 Comparison.";
  const status = activeStep === "surface" ? "Saved catenoid source open in the left panel; the 3D Surface is in the viewer. Choose Analysis next." :
    activeStep === "analysis" ? "Differential geometry tools open in the left panel. Choose Curvature field next." :
    activeStep === "curvature" && computeState === "ready" ? "Curvature field open in the left panel. Choose Compute to calculate and display K." :
    computeStatus;
  return <div className="catenoid-surface-subflow" data-testid="catenoid-surface-subflow">
    <nav className="catenoid-surface-steps" aria-label="Surface curvature subflow">
      <strong className="catenoid-surface-label" aria-hidden="true">Surface flow</strong>
      {SURFACE_STEPS.map(([id, label], index) =>
        <span className="catenoid-journey-step" key={id}>
          {index > 0 && <span className="catenoid-journey-arrow" aria-hidden="true">→</span>}
          <button type="button" data-testid={`catenoid-surface-step-${id}`}
            aria-current={activeStep === id ? "step" : undefined}
            onClick={() => onSelect(id)}>
            {index + 1} {id === "compute" ? computeLabel : label}
          </button>
        </span>)}
    </nav>
    <div className="catenoid-surface-footer">
      <p className="catenoid-surface-status" role="status">{status}</p>
      {(computeState === "preparing" || computeState === "unavailable") && onRetrySamples &&
        <button type="button" data-testid="catenoid-surface-retry-samples" onClick={onRetrySamples}>Retry Surface samples</button>}
      {savedMesh && <button type="button" data-testid="catenoid-surface-open-mesh"
        title={savedMesh.title} onClick={savedMesh.onOpen}>Open saved Mesh{savedMesh.count > 1 ? ` (${savedMesh.count})` : ""}</button>}
    </div>
  </div>;
}
