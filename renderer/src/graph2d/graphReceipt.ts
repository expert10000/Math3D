import { structuralHash, type ScientificSourceGeneration } from "@math3d/core";
import { validRequest } from "@math3d/core/mathExecution";
import {
  type GraphReport,
  type GraphRow,
  isCurrent,
} from "../kernel/graphExecution";
import { graphValue } from "../kernel/graphValue";
import { checkedGraphResult } from "./graphProjection";

function subject(report: GraphReport) {
  const { intent, source } = report;
  return {
    schema: "math3d.graph.exact/1",
    source,
    input: intent.key,
    command: intent.calculation,
    domain: [intent.input.lo, intent.input.hi],
    coordinates: "real-cartesian",
    method: intent.request.method,
  };
}
export function graphReceipt(report: GraphReport, row: GraphRow) {
  checkedGraphResult(report, row, report.source);
  const { provider, version, jobId, elapsedMs, raw } = row;
  return JSON.stringify({
    ...subject(report),
    provider,
    version,
    jobId,
    elapsedMs,
    raw,
  });
}

// An imported receipt asserts its own engine identity. Verify only the math.
// Reconstruct the result and checks from the typed payload, never trust verdicts.
export function importGraphReceipt(
  report: GraphReport,
  text: string,
  current: ScientificSourceGeneration,
): GraphReport {
  if (text.length > 65536 || !isCurrent(report.source, current))
    throw Error("Oversized or stale receipt.");
  const { provider, version, jobId, elapsedMs, raw, ...bound } =
    JSON.parse(text);
  if (structuralHash(bound) !== structuralHash(subject(report)))
    throw Error("Receipt does not match operation, source or domain.");
  if (
    (provider !== "sage" && provider !== "wolfram" && provider !== "native") ||
    !validRequest(provider, report.intent.request) ||
    typeof version !== "string" ||
    !version.trim() ||
    version.length > 80 ||
    typeof jobId !== "string" ||
    !/^job-[a-zA-Z0-9-]{1,100}$/.test(jobId) ||
    !Number.isSafeInteger(elapsedMs) ||
    elapsedMs < 0
  )
    throw Error("Unsupported provider or invalid provenance.");
  const result = graphValue(report.intent, raw);
  const row = {
    provider,
    version,
    jobId,
    elapsedMs,
    raw,
    result,
    check: result.evidence.check,
    imported: true,
  };
  return {
    ...report,
    rows: [
      ...report.rows.filter((r) => !r.imported || r.provider !== provider),
      row,
    ],
  };
}
