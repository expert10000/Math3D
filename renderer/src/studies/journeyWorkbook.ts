import { normalizeWorkbookDocumentContent, WORKBOOK_STAGE_ORDER, type Workbook, type WorkbookBlock } from "@math3d/workbook";
import { buildWorkbookProjectEnvelope } from "../workbook/projectFormat";
import { readGuidedStudyReport } from "./guidedStudyEvidence";
import { journeyReading } from "./journeyFields";

/** A readable Workbook snapshot. Only the owning Geometry Project can resume
 * the live branch. The report ID ties this table to the exported JSON. */
export function faceWorkbook(...input: Parameters<typeof journeyReading>) {
  const [record] = input;
  const verified = readGuidedStudyReport(JSON.parse(journeyReading(...input)), null);
  if (!verified) throw Error("The face report could not be verified.");
  const { result, details } = verified;
  const now = Date.now();
  const id = result.resultId;
  const blocks: Record<string, WorkbookBlock[]> = {
    define: [{ id: id + "-source", type: "text", title: "Geometry source",
      text: [record.id + " · r" + record.revision, record.fingerprint,
        "Branch " + record.journey!.id + " · patch " + record.face + (record.ring ? " with neighbors" : ""),
        "Preview " + record.analysis!.previewId].join("\n") }],
    compute: [{ id: id + "-method", type: "text", title: "Numerical method",
      text: [result.provenance.operation.algorithm, ...result.warnings].join("\n") }],
    visualize: [{ id: id + "-table", type: "text", title: "Selected face", text: "World coordinates in u.",
      documentContent: normalizeWorkbookDocumentContent({
        schemaVersion: 1, kind: "table", caption: "Indexed Mesh preview",
        columns: ["Face", "Parent", "Centroid (u)", "Minimum angle (°)", "Surface |H| (u⁻¹)"],
        rows: [[details.face, details.sourceFace, details.centroid, details.angle,
          details.curvature ?? "Withheld"].map(String)],
      }) }],
    explain: [{ id: id + "-receipt", type: "text", title: "Report reference",
      text: "Snapshot only. Resume the original Geometry Project for live inspection.\n" + id }],
  };
  const book: Workbook = { id, title: "Journey · Mesh face " + details.face, updatedAt: now,
    stages: WORKBOOK_STAGE_ORDER.map(stage => ({ ...stage, blocks: blocks[stage.id] })) };
  return buildWorkbookProjectEnvelope({ workbooks: [book], activeWorkbookId: id, activeStageId: "visualize" }, "embedded", now);
}
