import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MeshReportsPanel } from "./MeshReportsPanel";
import { createMeshAnalysisResultStore, upsertMeshAnalysisResult, type MeshAnalysisMeshIdentity,
  type MeshAnalysisResultStore } from "../mesh/analysisResultStore";

const mesh: MeshAnalysisMeshIdentity = { meshId: "test", key: "test@r1", revision: "r1", label: "Test mesh",
  sourceLabel: "test-source", vertexCount: 3, faceCount: 1 };
const store = upsertMeshAnalysisResult(createMeshAnalysisResultStore(), { mesh, kind: "geodesic",
  payload: { length: 1.25 }, backend: "Renderer CPU", now: 100 });
const render = (source = mesh, results: MeshAnalysisResultStore = store, missingArtifact = false) =>
  renderToStaticMarkup(<MeshReportsPanel mesh={source} store={results}
    resolveResult={record => missingArtifact ? null : record} onOpenAnalysis={() => {}} />);

describe("Mesh reports panel", () => {
  it("displays current measurements, source evidence and all export formats", () => {
    const html = render();
    expect(html).toContain('data-evidence-status="current"');
    expect(html).toContain('data-testid="mesh-report-measurements"');
    expect(html).toContain("1.25"); expect(html).toContain("Renderer CPU");
    expect(html).toContain("Export report JSON"); expect(html).toContain("Export report CSV");
    expect(html).toContain("Download printable report HTML");
  });
  it("offers a useful empty state for another mesh", () => {
    const html = render({ ...mesh, meshId: "other", key: "other@r1" });
    expect(html).toContain("No recorded results for this mesh");
    expect(html).not.toContain('data-testid="mesh-report-detail"');
  });
  it("withholds values from an unavailable artifact instead of trusting ready metadata", () => {
    const html = render(mesh, store, true);
    expect(html).toContain('data-evidence-status="unavailable"');
    expect(html).not.toContain('data-testid="mesh-report-measurements"');
    expect(html).toContain('data-publication-status="withheld"');
  });
});
