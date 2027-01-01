import {prepareProjectWorkbook,readProjectWorkbook} from "../../renderer/src/projects/projectWorkbookBinding";
import {returnToRegion,brushLine} from "../../renderer/src/vectorfield3d/FieldTransect";
import {vectorField3DExpression,reviseVectorField3DDocument,upsertMath3DProjectWorkbook} from "@math3d/core";
import { createFieldRegionWorkbook,replayFieldRegion } from "../../renderer/src/projects/fieldRegionWorkbook";
import { createNotebookReference, WORKBOOK_STAGE_ORDER } from "@math3d/workbook";
import { exportFieldRegionReproduction } from "../../renderer/src/projects/fieldRegionReproduction";
import { importMobileProjectPreview, readMobilePreviewProject } from "../../apps/mobile/src/models/mobileProjectPreview";
import { serializeMobileProjectHandoff } from "../../apps/mobile/src/models/mobileProjectTransfer";
import { buildMobileProjectExplorer } from "../../apps/mobile/src/models/mobileProjectExplorer";
import { captureScientificFieldBytes, parseProjectPackage } from "@math3d/core";
import { expect, it } from "vitest";
import { createFieldRegionStudy, compareFieldRegions, areaReport, errorSensitivity, interpolationSpread, overlapSlices,
  createVectorField3DDocument, createMixedWorkspaceDocument, replaceMath3DProjectWorkspace,
  upsertProjectVectorField3DComparison, parseMath3DProject, serializeMath3DProject,
  projectComparisonProfileRows, createProjectComparisonProfileOrigin, projectComparisonProfileGraphStatus,
  vectorField3DComparisonTransferKey, type FieldRegionRecipe } from "@math3d/core";
import { createGf23Project, gf23Transfer } from "../fixtures/graph-field/gf23Bundle";
import { gf34CoarseBundle } from "../fixtures/graph-field/gf34CoarseBundle";

export function studyFixture() {
  const base = createGf23Project(), first = base.workspace.entries[0]!.checkpoint;
  if (first.format !== "math3d.vector-field3d-document" || first.source.field.kind !== "scientific-bundle")
    throw new TypeError("Invalid fixture");
  const coarse = gf34CoarseBundle();
  const second = createVectorField3DDocument({ ...first.source,
    field:{...first.source.field,references:coarse.references} }, {stableKey:"fex-coarse"});
  const project = replaceMath3DProjectWorkspace(base,createMixedWorkspaceDocument({...base.workspace,
    entries:[...base.workspace.entries,{module:"vector3d",checkpoint:second,expected:second.identity,replay:null}]}));
  const transfers = {a:gf23Transfer(),b:coarse.transfer};
  const recipe:FieldRegionRecipe = {channel:"p",alignment:"overlap",policy:{metric:"vector",threshold:.01},
    region:{normalAxis:2,fixedCoordinate:0,bounds:[[-2,2],[-2,2]],visible:true,vectorChannel:"speed"},
    line:[[-2,-1],[1,2]],clip:[[-4,4],[-4,4],[-2,2]]};
  return {first,second,project,transfers,recipe};
}

it("replays exact two-source regions and guarded arbitrary profiles on a portable checkpoint",async ()=>{
  const {first,second,project,transfers,recipe}=studyFixture();
  const make=(r:FieldRegionRecipe)=>createFieldRegionStudy(first,second,r,transfers);
  expect(()=>make({...recipe,alignment:"native"})).toThrow();
  const pair=overlapSlices(first,second,2,0,"p",transfers);
  expect(pair.interpolation.interpolated).toBeGreaterThan(0);
  expect(pair.interpolation.native+pair.interpolation.interpolated).toBe(pair.a.evaluated);
  const study=make(recipe);
  const intervals=study.summary.uncertainty as {rms:number;exceed:number}[];
  expect(intervals[0]!.exceed).toBeLessThanOrEqual(Number(study.summary.exceed));
  expect(intervals[1]!.exceed).toBeGreaterThanOrEqual(Number(study.summary.exceed));
  expect(intervals[0]!.rms).toBeLessThanOrEqual(Number(study.summary.rms));
  expect(intervals[1]!.rms).toBeGreaterThanOrEqual(Number(study.summary.rms));
  expect(()=>compareFieldRegions(study,make({...recipe,region:{...recipe.region,normalAxis:0}}))).toThrow();
  expect(()=>compareFieldRegions(study,{...study,summary:{...study.summary,unit:"other"}})).toThrow();
  const saved=parseMath3DProject(serializeMath3DProject(upsertProjectVectorField3DComparison(project,study,transfers)));
  const verify=(source:typeof first)=>vectorField3DComparisonTransferKey(source.identity.id===first.identity.id?transfers.a:transfers.b);
  const reference=createNotebookReference(saved,"result",study.resultId);
  expect(await replayFieldRegion(saved,reference,transfers)).toEqual(study);
  await expect(replayFieldRegion(saved,reference,{a:transfers.a})).rejects.toThrow();
  await expect(replayFieldRegion(project,reference,transfers)).rejects.toThrow();
  const origin=createProjectComparisonProfileOrigin(saved,study,verify);
  expect(projectComparisonProfileGraphStatus(saved,origin).status).toBe("withheld");
  expect(projectComparisonProfileGraphStatus(saved,origin,verify).status).toBe("current");
  const reverse=make({...recipe,line:[recipe.line[1],recipe.line[0]]});
  const rows=projectComparisonProfileRows(study);
  const reversed=[...projectComparisonProfileRows(reverse)].reverse();
  rows.forEach(({y},i)=>expect(y).toBeCloseTo(reversed[i]!.y!,10));
  expect(compareFieldRegions(study,reverse)).toBe(0);
  expect(projectComparisonProfileRows(make({...recipe,line:[[-10,0],[1,0]]}))[0]!.y).toBeNull();
  expect(()=>upsertProjectVectorField3DComparison(saved,{...study,summary:{...study.summary,rms:99}},transfers)).toThrow();
  const disjoint=make({...recipe,region:{...recipe.region,bounds:[[2.1,3],[0,2]]}});
  expect(()=>compareFieldRegions(study,disjoint)).toThrow(/overlapping regions/);
});

it("recovers a verified Workbook and refuses revised B even with the original result",async()=>{
  const {first,project,recipe}=studyFixture();
  const field=(n:number)=>createVectorField3DDocument({...first.source,field:{kind:"expressions",
    components:[vectorField3DExpression("0","m/s"),vectorField3DExpression(String(n),"m/s"),vectorField3DExpression("0","m/s")]}},{stableKey:"roi-"+n});
  const a=field(3),b=field(1);
  const base=replaceMath3DProjectWorkspace(project,createMixedWorkspaceDocument({...project.workspace,
    activeDocumentIds:[a.identity.id],entries:[...project.workspace.entries,...[a,b].map(checkpoint=>({checkpoint,expected:checkpoint.identity,
      module:"vector3d" as const,replay:null}))]}));
  const r=createFieldRegionStudy(a,b,{...recipe,alignment:"native"});
  expect(r.summary.area).toMatchObject({integral:expect.closeTo(32,11),weightedMean:2});
  const saved=upsertProjectVectorField3DComparison(base,r);
  const workbook=await createFieldRegionWorkbook(saved,r.resultId);
  const prepared=prepareProjectWorkbook(saved,workbook,crypto.randomUUID());
  const restored=parseMath3DProject(serializeMath3DProject(upsertMath3DProjectWorkbook(saved,prepared.reference)));
  const block=readProjectWorkbook(prepared.bytes,prepared.reference).stages.flatMap(s=>s.blocks)[0]!;
  expect(block.scientificRegionReport?.kind).toBe("field-region-report/v1");
  expect(await replayFieldRegion(restored,block.notebookReference!)).toEqual(r);
  expect(returnToRegion(restored,a,r).workspace?.layout).toBe(a.workspace?.layout);
  expect(brushLine(r,{resultId:r.resultId,interval:[0,.5]})).toEqual([[-2,-1],[-.5,.5]]);
  const changed=reviseVectorField3DDocument(b,{...b.source,display:{...b.source.display,magnitudeScale:3}});
  const stale=replaceMath3DProjectWorkspace(restored,createMixedWorkspaceDocument({...restored.workspace,
    entries:restored.workspace.entries.map(e=>e.expected.id===b.identity.id?
      {...e,checkpoint:changed,expected:changed.identity}:e)}));
  await expect(replayFieldRegion(stale,block.notebookReference!)).rejects.toThrow(/source B changed/);
  expect(returnToRegion(stale,a,r)).toBe(a);
});

it("round-trips an offline reproduction package and keeps diverged mobile imports side by side", async () => {
  const {first, second, project, transfers, recipe} = studyFixture();
  const result = createFieldRegionStudy(first, second, recipe, transfers);
  const initial = upsertProjectVectorField3DComparison(project, result, transfers);
  const reference = createNotebookReference(initial, "result", result.resultId);
  const prepared = prepareProjectWorkbook(initial, { id: crypto.randomUUID(), title: "Region replay",
    updatedAt: 1, stages: WORKBOOK_STAGE_ORDER.map(stage => ({ ...stage, blocks: stage.id === "compute"
      ? [{ id: crypto.randomUUID(), type: "reference", title: "Saved region", notebookReference: reference,
          scientificRegionReport: { schemaVersion: 1, kind: "field-region-report/v1" } }] : [] })) }, crypto.randomUUID());
  const saved = upsertMath3DProjectWorkbook(initial, prepared.reference);
  const resources = [{ kind: "workbook-payload", id: prepared.reference.id, bytes: prepared.bytes },
    ...captureScientificFieldBytes(first, transfers.a),
    ...captureScientificFieldBytes(second, transfers.b)];
  const read = ({ kind, id }: {kind: string; id: string}) =>
    resources.find(resource => resource.kind === kind && resource.id === id)?.bytes ?? null;
  const raw = await exportFieldRegionReproduction(saved, result.resultId, read);
  const mobile = importMobileProjectPreview(raw, [], "region.project-package.json");
  const imported = parseProjectPackage(serializeMobileProjectHandoff(mobile));
  expect(await replayFieldRegion(imported.project, createNotebookReference(imported.project, "result", result.resultId),
    undefined, item => imported.resources.bytes(item))).toEqual(result);
  expect(imported.resources.bytes({kind:"workbook-payload", id:prepared.reference.id})).toEqual(prepared.bytes);
  expect(buildMobileProjectExplorer(mobile.serializedProject, mobile.projectResources)
    .scientificContracts.find(item => item.id === result.resultId)?.status).toBe("recipe retained");
  const revised = createFieldRegionStudy(first, second, {...recipe, policy:{...recipe.policy, threshold:.2}}, transfers);
  const desktopEdit = upsertProjectVectorField3DComparison(saved, revised, transfers);
  const updated = await exportFieldRegionReproduction(desktopEdit, revised.resultId, read);
  const copy = importMobileProjectPreview(updated, [mobile], "changed.project-package.json");
  expect(copy.id).not.toBe(mobile.id);
  expect(readMobilePreviewProject(copy)).toEqual(desktopEdit);
  expect(readMobilePreviewProject(mobile)).toEqual(saved);
  expect(parseProjectPackage(serializeMobileProjectHandoff(copy)).project).toEqual(desktopEdit);
  expect(() => importMobileProjectPreview(updated, [mobile, copy], "repeated.project-package.json")).toThrow(/already exists/);
  if (second.source.field.kind !== "scientific-bundle") throw new Error("Missing test bundle");
  const missingId = second.source.field.references[0].resourceSha256;
  const sliced = JSON.parse(updated);
  sliced.resources = sliced.resources.filter((r: { kind: string; id: string }) =>
    r.kind !== "scientific-component" || r.id !== missingId);
  expect(() => parseProjectPackage(JSON.stringify(sliced))).toThrow(/missing/i);
});

it("integrates constant errors over clipped nonuniform control volumes and separates uncertainty",()=>{
  const report=areaReport([[0,1,3],[0,1,2]],[[.25,2.25],[0,2]],Array(9).fill({error:3}),2);
  expect(report).toEqual({requested:4,area:4,aboveArea:4,integral:12,weightedMean:3});
  expect(interpolationSpread([0,1,2],.5,x=>[x,2*x,3*x])).toBe(0);
  expect(interpolationSpread([0,1,2],.5,x=>[x*x,0,0])).toBeCloseTo(.75);
  expect(errorSensitivity("vector",3,[3,1,0],[0,1,0],.75)).toEqual([2.25,3.75]);
  expect(errorSensitivity("angular",0,[1,0,0],[1,0,0],1)).toBeNull();
  expect(errorSensitivity("relative",1,[2,0,0],[1,0,0],.5)).toEqual([1/3,3]);
  expect(interpolationSpread([0,1],.5,x=>[x,0,0])).toBeNull();
});
