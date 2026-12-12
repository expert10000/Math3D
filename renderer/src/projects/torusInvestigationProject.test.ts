import { parseMath3DProject, serializeMath3DProject } from "@math3d/core";
import {
  TORUS_SAMPLE_COUNT, torusReferenceCurvature, torusReferenceMeasurements, WOLFRAM_TORUS_OPERATION,
  type WolframTorusInput,
} from "@math3d/core/wolframTorusContract";
import { describe, expect, it } from "vitest";
import type { WolframTorusRecord } from "../journeys/runWolframTorus";
import { createTorusSource, torusRingAngle } from "../journeys/scientificComputationTorus";
import { createTorusInvestigationProject, readTorusInvestigationProject } from "./torusInvestigationProject";

const first = createTorusSource({ major: 3, minor: 1, sampleCount: TORUS_SAMPLE_COUNT }, 1);
const second = createTorusSource({ major: 3, minor: 2, sampleCount: TORUS_SAMPLE_COUNT }, 2);

function result(input: WolframTorusInput, revision: number): WolframTorusRecord {
  const numeric = torusReferenceMeasurements(input);
  const formula = { inputForm: "Cos[v]", latex: "cos(v)" };
  const rings = Array.from({ length: input.sampleCount }, (_, index) =>
    torusReferenceCurvature(input, torusRingAngle(input, index)));
  return {
    schemaVersion: 1, runId: `00000000-0000-0000-0000-00000000000${revision}`, completedAt: "2026-01-01T00:00:00Z",
    durationMs: 125, source: createTorusSource(input, revision).identity,
    result: { schemaVersion: 2, operation: WOLFRAM_TORUS_OPERATION, provider: "wolfram", version: "15.0.0", input,
      formulas: { firstForm: formula, secondForm: formula, gaussian: formula, mean: formula, area: formula },
      checks: { outer: formula, inner: formula, total: formula }, measurements: numeric,
      samples: { gaussian: rings.map(ring => ring.gaussian), mean: rings.map(ring => ring.mean) } },
  };
}

describe("Torus investigation Projects", () => {
  it("preserves two source revisions, retaining the current result and its exact original samples", () => {
    const investigation = { source: second, records: [result(second.input, 2), result(first.input, 1)] };
    const saved = createTorusInvestigationProject(investigation, "test-roundtrip");
    const { workspace } = parseMath3DProject(serializeMath3DProject(saved));
    const [active] = workspace.activeDocumentIds;
    expect(workspace.entries).toHaveLength(2);
    expect(workspace.results.map(item => item.provenance.source.revision)).toEqual([2, 1]);
    expect(readTorusInvestigationProject(workspace, active)).toEqual(investigation);
    const historical = workspace.entries.find(entry => entry.expected.revision === 1)!;
    expect(readTorusInvestigationProject(workspace, historical.expected.id)).toEqual({
      source: first, records: [investigation.records[1]],
    });
  });

  it("withholds unverified rings and preserves a source with no run", () => {
    const saved = createTorusInvestigationProject({ source: second, records: [result(second.input, 2)] }, "test-rings");
    const { workspace } = saved;
    const [envelope] = workspace.results;
    const ringValues = Array.from({ length: TORUS_SAMPLE_COUNT }, () => ({ gaussian: 999, mean: 999 }));
    expect(readTorusInvestigationProject({
      ...workspace, results: [{ ...envelope, summary: { ...envelope.summary, ringValues } }],
    }, workspace.activeDocumentIds[0])).toEqual({ source: second, records: [] });
    const withoutResult = createTorusInvestigationProject({ source: first, records: [] }, "test-source-only");
    expect(readTorusInvestigationProject(withoutResult.workspace, withoutResult.workspace.activeDocumentIds[0]))
      .toEqual({ source: first, records: [] });
  });
});
