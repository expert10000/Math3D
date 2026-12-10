import type { SageRuntimeProbe } from "../../services/sageOperationExecution";

const studyOperations = [
  { type: "number-theory.padic", label: "p-adic studies" },
  { type: "number-field.local-extensions", label: "local extensions" },
] as const;
type StudyRuntimeProbe = {
  health: Pick<SageRuntimeProbe["health"], "available" | "engineVersion" | "status">;
  operations: readonly Pick<SageRuntimeProbe["operations"][number], "operationType">[];
};

export const PRIVATE_NUMBER_THEORY_ROUTE_NOTE =
  "The private gateway supports GCD and modular inverse only. p-adic studies and local extensions require the direct Sage worker.";
export const DIRECT_SAGE_WORKER_RECOVERY =
  "Start a current direct Sage worker at its configured URL, then choose Retry. The default local endpoint is http://127.0.0.1:8767.";

/** An available HTTP endpoint is not sufficient: each study needs its advertised capability. */
export function numberTheoryRuntimeStatus(probe: StudyRuntimeProbe | null,
  error: string | null) {
  const checking = !probe && !error;
  const available = probe?.health.available === true;
  const missing = studyOperations.filter((study) =>
    !probe?.operations.some((operation) => operation.operationType === study.type));
  const worker = `Sage worker${probe?.health.engineVersion ? ` ${probe.health.engineVersion}` : ""}`;
  const recovery = checking ? null : !available ? DIRECT_SAGE_WORKER_RECOVERY : missing.length
    ? `The connected endpoint does not advertise ${missing.map((study) => study.label).join(" or ")}. It may be an older worker or a restricted gateway. Rebuild and restart the direct worker from current source, then choose Retry.`
    : null;
  return {
    checking,
    summary: checking ? "Checking the Sage worker…" : !available ? "Sage worker unavailable"
      : missing.length === studyOperations.length ? `${worker} connected · study operations unavailable`
        : missing.length ? `${worker} ready · ${missing[0].label} unavailable` : `${worker} ready`,
    recovery,
    diagnostic: error ?? (!available ? probe?.health.status ?? null : null),
    blockFor(operationType: string): string | null {
      if (checking) return "Checking the Sage worker…";
      if (!available) return "Connect the direct Sage worker in Runtime setup, then retry.";
      return missing.some((study) => study.type === operationType) ? recovery : null;
    },
  };
}
