import { FIELD_REGION, createFieldRegionStudy, structuralHash, type FieldRegionRecipe,
  type Math3DProject, type ScientificProjectResourceReader, type VectorField3DComparisonTransfers } from "@math3d/core";
import { createNotebookReference, inspectNotebookReference, WORKBOOK_STAGE_ORDER,
  type NotebookReference, type Workbook } from "@math3d/workbook";
import { loadVerifiedVectorFieldTransfer } from "../vectorfield3d/loadVerifiedVectorFieldTransfer";

export async function replayFieldRegion(project:Math3DProject, reference:NotebookReference,
  supplied?: VectorField3DComparisonTransfers, resources?: ScientificProjectResourceReader) {
  const inspected = inspectNotebookReference(project,reference), saved = inspected.result;
  if (inspected.status !== "current" || !saved || saved.provenance.operation.type !== FIELD_REGION)
    throw new TypeError("Changed or missing region evidence.");
  const params = saved.provenance.operation.parameters;
  type Pin = { documentId: string; revision: number; structuralHash: string };
  const requireSource = (pin: Pin | undefined, label: "A" | "B") => {
    const source = project.workspace.entries.find(entry => entry.expected.id === pin?.documentId)?.checkpoint;
    if (source?.format !== "math3d.vector-field3d-document" || !pin)
      throw new TypeError(`Region source ${label} is missing${pin ? " (" + pin.documentId + ")" : ""}.`);
    if (source.identity.revision !== pin.revision || source.identity.structuralHash !== pin.structuralHash)
      throw new TypeError(`Region source ${label} changed (${pin.documentId}).`);
    return source;
  };
  const a = requireSource(saved.provenance.source, "A");
  const b = requireSource(params.secondSource as Pin | undefined, "B");
  const transfers = supplied ?? (a.source.field.kind==="expressions" ? {} : {
    a:await loadVerifiedVectorFieldTransfer(a,undefined,{project, resources}),
    b:await loadVerifiedVectorFieldTransfer(b,undefined,{project, resources}) });
  const result = createFieldRegionStudy(a,b,params.recipe as unknown as FieldRegionRecipe,transfers);
  if (structuralHash(result)!==structuralHash(saved)) throw new TypeError("Source pair or region recipe changed.");
  return result;
}

export async function createFieldRegionWorkbook(project:Math3DProject, id:string):Promise<Workbook> {
  const reference = createNotebookReference(project,"result",id);
  await replayFieldRegion(project,reference);
  return {id:crypto.randomUUID(),title:"Field difference · region evidence",updatedAt:Date.now(),
    stages:WORKBOOK_STAGE_ORDER.map(stage=>({...stage,blocks:stage.id==="compute" ? [{
      id:crypto.randomUUID(),type:"reference" as const,title:"Verified region comparison",
      notebookReference:reference,scientificRegionReport:{schemaVersion:1 as const,kind:"field-region-report/v1" as const}
    }]:[]}))};
}
