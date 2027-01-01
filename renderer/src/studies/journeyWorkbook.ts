import { normalizeWorkbookDocumentContent, WORKBOOK_STAGE_ORDER, type Workbook, type WorkbookBlock } from "@math3d/workbook";
import { buildWorkbookProjectEnvelope } from "../workbook/projectFormat";
import { readGuidedStudyReport } from "./guidedStudyEvidence";
import { journeyReading } from "./journeyFields";
import { structuralHash } from "@math3d/core";
import { checkSource, readFlow } from "./meshFlowProject";
import { inspectPatch, refine } from "./meshRefinement";
import { analyzePreview } from "./flowAnalysis";
import type { Handoff } from "./meshHandoff";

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
  const file = buildWorkbookProjectEnvelope({ workbooks: [book], activeWorkbookId: id, activeStageId: "visualize" }, "embedded", now);
  const recipe = JSON.parse(JSON.stringify(record)) as typeof record;
  return { ...file, journeyReplay: { version: 1, recipe, checksum: structuralHash([recipe, file.payload]) } };
}

/** Recalculate the exported table on the Project's immutable source before changing any viewer. */
export function replayFaceWorkbook(value: unknown, source: Handoff) {
  const file = value as ReturnType<typeof faceWorkbook> | null;
  const replay = file?.journeyReplay;
  if (!file || file.format !== "math3d-project" || replay?.version !== 1 ||
      replay.checksum !== structuralHash([replay.recipe, file.payload])) throw Error("Workbook replay evidence is missing or changed.");
  const frame = readFlow({meshFlow: replay.recipe});
  if (!frame?.journey || frame.draft || frame.step !== "analysis") throw Error("Expected an analysis checkpoint.");
  checkSource(frame,source);
  const output = refine(inspectPatch(source.mesh),frame.face,frame.ring);
  const rebuilt = faceWorkbook(frame,analyzePreview(source,output),0);
  const table = (f: typeof file) => (f.payload.workbooks[0] as Workbook).stages.find(s=>s.id==="visualize")?.blocks[0]?.documentContent;
  if (structuralHash(table(file)) !== structuralHash(table(rebuilt))) throw Error("Recomputed face measurements differ.");
  return frame;
}

export function replayFaceReport(raw: unknown, frame: Parameters<typeof journeyReading>[0], source: Handoff) {
  const saved = readGuidedStudyReport(raw,null);
  if (!saved || saved.details.stage !== "Journey face analysis" || !frame.analysis || !frame.journey)
    throw Error("Choose a Journey face report and its active analysis.");
  checkSource(frame,source);
  const preview=refine(inspectPatch(source.mesh),frame.face,frame.ring);
  const child=saved.details.face;
  if (typeof child !== "number" || !Number.isSafeInteger(child) || preview.parents[child] === undefined)
    throw Error("Report triangle is unavailable.");
  const parent=preview.parents[child];
  const pick={...frame.analysis,probe:child,parent,station:source.route?.station[parent] ?? null};
  const regenerated=readGuidedStudyReport(JSON.parse(journeyReading({...frame,analysis:pick},analyzePreview(source,preview),0)),null)!;
  const measurements=(details:typeof saved.details)=>[details.refs,details.face,details.sourceFace,details.centroid,details.angle,details.curvature,details.station];
  if (structuralHash(measurements(saved.details))!==structuralHash(measurements(regenerated.details)) ||
      structuralHash(saved.result.provenance.operation)!==structuralHash(regenerated.result.provenance.operation))
    throw Error("Source, branch or measurement differs from this report.");
  return child;
}
