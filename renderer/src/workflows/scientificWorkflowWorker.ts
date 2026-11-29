import { preflightScientificWorkflow, runScientificWorkflow,
  type ScientificWorkflowExecutionOptions, type ScientificWorkflowStep } from "@math3d/core";
import { SCIENTIFIC_OPERATION_BINDINGS } from "../scientificOperationBindings";

self.onmessage = async (event: MessageEvent<{ steps: ScientificWorkflowStep[];
  options?: Omit<ScientificWorkflowExecutionOptions, "onStep">; dryRun?: boolean }>) => {
  try {
    const host = { environment: "browser" as const,
      implementations: Object.values(SCIENTIFIC_OPERATION_BINDINGS)
        .map(binding => binding.implementationId) };
    if (event.data.dryRun) {
      const report = preflightScientificWorkflow({ steps: event.data.steps, host,
        bindings: SCIENTIFIC_OPERATION_BINDINGS,
        mode: event.data.options?.mode, selectedId: event.data.options?.selectedId });
      self.postMessage({ ok: true, report });
      return;
    }
    const result = await runScientificWorkflow({ steps: event.data.steps, host,
      bindings: SCIENTIFIC_OPERATION_BINDINGS,
      options: { ...event.data.options,
        onStep: progress => self.postMessage({ ok: true, progress }) } });
    self.postMessage({ ok: true, result });
  } catch (error) {
    self.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};
