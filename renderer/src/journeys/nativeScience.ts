import {
  defaultVectorField3DWorkspace, fieldExplorerWorkflow, normalizeComplexAnalysisDocument,
  normalizeVectorField3DDocument, resolveFieldExplorerBaseline, reviseVectorField3DWorkspace,
  readRHManifest, rhStudyRevision, structuralHash, type ComplexAnalysisDocument, type ComplexPoint, type DocumentIdentity,
  type Math3DProject, type VectorField3DDocument, type VectorField3DWorkspace,
} from "@math3d/core";
import type { RHFieldHandoff } from "../studies/RHFieldExplorer";

/** Entry points for prepared documents opened by App's existing viewers. */
export const scienceJourneyHosts = {
  fieldExplorer(document: VectorField3DDocument) {
    const checked = normalizeVectorField3DDocument(document);
    if (!checked.ok) throw Error(checked.errors.join(" "));
    return checked.value;
  },
  rhLaboratory(delivery: RHFieldHandoff) {
    const manifest = readRHManifest(delivery.manifest);
    if (!manifest || manifest.studyRevision !== rhStudyRevision(delivery.state) ||
        manifest.method !== delivery.method || delivery.grid.cells.length !== delivery.state.field.size ** 2)
      throw Error("The sampled field no longer matches the RH study.");
    return delivery;
  },
};

// Adapters stage detached display state. Only the owner may install the plan,
// after checking both the source and any dependencies again at publication.
export interface ScienceAdapter<D, P, V> {
  key(document: D, project?: Math3DProject): string;
  prepare(document: D, pick: P, project?: Math3DProject): V;
}

export function scienceActivation<D, P, V>(adapter: ScienceAdapter<D, P, V>,
  read: () => { document: D; project?: Math3DProject }) {
  let pending: AbortController | undefined;
  const cancel = () => { pending?.abort(); pending = undefined; };
  return {
    cancel,
    async activate(pick: P, ready: (plan: V, signal: AbortSignal) => Promise<void>, publish: (plan: V) => void) {
      cancel();
      const job = pending = new AbortController();
      let abort = () => {};
      try {
        const source = read();
        const key = adapter.key(source.document, source.project);
        const plan = adapter.prepare(source.document, pick, source.project);
        const cancelled = new Promise<void>(resolve => {
          abort = resolve;
          job.signal.addEventListener("abort", abort, { once: true });
        });
        if (job.signal.aborted) return false;
        await Promise.race([ready(plan, job.signal), cancelled]);
        if (job.signal.aborted) return false;
        const live = read();
        if (key !== adapter.key(live.document, live.project)) throw Error("Journey source or view changed.");
        publish(plan);
        return true;
      } catch (error) {
        if (job.signal.aborted) return false;
        throw error;
      } finally {
        job.signal.removeEventListener("abort", abort);
        if (pending === job) pending = undefined;
      }
    },
  };
}

type FieldPick = Pick<VectorField3DWorkspace, "selectedLayer" | "probe">;
export const fieldExplorerAdapter: ScienceAdapter<VectorField3DDocument, FieldPick, VectorField3DDocument> = {
  key(document, project) {
    const checked = normalizeVectorField3DDocument(document);
    if (!checked.ok) throw Error(checked.errors.join(" "));
    const explorer = fieldExplorerWorkflow(checked.value);
    const baseline = resolveFieldExplorerBaseline(project, checked.value);
    if (explorer.comparisonVisible && !baseline) throw Error("Resolve the pinned Field Explorer baseline first.");
    return structuralHash({ project: project?.identity.id ?? null, document: checked.value, baseline: baseline?.identity ?? null });
  },
  prepare(document, pick) {
    const workspace = document.workspace ?? defaultVectorField3DWorkspace(document.source);
    return reviseVectorField3DWorkspace(document, {
      ...workspace, selectedLayer: pick.selectedLayer, probe: pick.probe,
      explorer: { ...fieldExplorerWorkflow(document), inspectorSection: "probe" },
    });
  },
};

type ComplexPick = { point: ComplexPoint; sheet: number; contourId?: string };
type ComplexPlan = ComplexPick & { source: DocumentIdentity; policy: ComplexAnalysisDocument["branchPolicy"] };
export const complexAnalysisAdapter: ScienceAdapter<ComplexAnalysisDocument, ComplexPick, ComplexPlan> = {
  key(document, project) {
    const checked = normalizeComplexAnalysisDocument(document);
    if (!checked.ok) throw Error(checked.errors.join(" "));
    return structuralHash({ project: project?.identity.id ?? null, document: checked.value });
  },
  prepare(document, { point: { re, im }, contourId, sheet }) {
    const { domain, contours, branchPolicy: policy } = document;
    if (!Number.isFinite(re) || !Number.isFinite(im) || re < domain.re.min || re > domain.re.max ||
        im < domain.im.min || im > domain.im.max || domain.exclusions.some(z => z.re === re && z.im === im))
      throw Error("Choose a point in the complex domain outside exclusions.");
    if (sheet !== policy.activeSheet) throw Error("Confirm this sheet in Complex Analysis first.");
    if (contourId !== undefined && !contours.some(c => c.contourId === contourId))
      throw Error("The source contour is unavailable.");
    return { source: document.identity, policy, point: { re, im }, sheet, ...(contourId && { contourId }) };
  },
};
