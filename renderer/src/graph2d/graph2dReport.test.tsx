import { expect, it } from "vitest";
import { createEmptyGraph2DDocument, getGraph2DPresetCatalog, instantiateGraph2DPreset,
  graph2DPublicationAnalysisTable, analyzeGraph2DIntegral } from "@math3d/core";
import { renderToStaticMarkup } from "react-dom/server";
import { Graph2DReport, graphReportCurrent } from "./Graph2DReport";

it("reports all sources and withholds stale analysis tables", () => {
  const document = instantiateGraph2DPreset(getGraph2DPresetCatalog().get("parabola-tangent")!, "report").document;
  const result = analyzeGraph2DIntegral({ document, objectId: document.source.objects[0]!.id, interval: { min: -1, max: 1 }, mode: "signed" });
  const table = graph2DPublicationAnalysisTable(result);
  expect(graphReportCurrent(document, table)).toBe(true);
  expect(graphReportCurrent(createEmptyGraph2DDocument("other"), table)).toBe(false);
  const render = (analyses: typeof table[]) => renderToStaticMarkup(<Graph2DReport open={true} document={document}
    analyses={analyses} context={{}} onClose={() => {}} onSelect={() => {}} onAnalyze={() => {}} onExport={() => {}} />);
  expect(render([table])).toContain("Graph Report");
  for (const object of document.source.objects) expect(render([table])).toContain(object.label);
  expect(render([{ ...table, publication: { ...table.publication, provenance: { ...table.publication.provenance,
    source: { ...table.publication.provenance.source, revision: document.identity.revision + 1 } } } }])).toContain("1 stale tables withheld");
});
