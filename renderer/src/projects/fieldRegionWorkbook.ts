import { FIELD_REGION, createFieldRegionStudy, structuralHash, type FieldRegionRecipe,
  type Math3DProject, type VectorField3DComparisonTransfers } from "@math3d/core";
import { createNotebookReference, inspectNotebookReference, WORKBOOK_STAGE_ORDER,
  type NotebookReference, type Workbook } from "@math3d/workbook";
import { loadVerifiedVectorFieldTransfer } from "../vectorfield3d/loadVerifiedVectorFieldTransfer";

export async function replayFieldRegion(project:Math3DProject, reference:NotebookReference,
  supplied?: VectorField3DComparisonTransfers) {
  const inspected = inspectNotebookReference(project,reference), saved = inspected.result;
  if (inspected.status !== "current" || !saved || saved.provenance.operation.type !== FIELD_REGION)
    throw new TypeError("Changed or missing region evidence.");
  const params = saved.provenance.operation.parameters;
  const [a,b] = [saved.provenance.source.documentId,(params.secondSource as {documentId:string}).documentId]
    .map(id => project.workspace.entries.find(e=>e.expected.id===id)?.checkpoint);
  if (a?.format !== "math3d.vector-field3d-document" || b?.format !== "math3d.vector-field3d-document")
    throw new TypeError("Missing region source.");
  const transfers = supplied ?? (a.source.field.kind==="expressions" ? {} : {
    a:await loadVerifiedVectorFieldTransfer(a,undefined,{project}),
    b:await loadVerifiedVectorFieldTransfer(b,undefined,{project}) });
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
