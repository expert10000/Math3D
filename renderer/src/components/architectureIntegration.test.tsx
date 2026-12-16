import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {describe,it,expect,vi} from "vitest";
import {ARCHITECTURE_PROJECTION, atlasSurfaceReferenceFromSearch, createAtlasReference, createAtlasSurfaceDocument,
  sampleMathematicalSurfaceAtlas, runScientificWorkflow, createMath3DProject, createMixedWorkspaceDocument,
  upsertMath3DProjectWorkbook, captureProjectResources, exportProjectPackage, parseProjectPackage, projectResourceInventory} from "@math3d/core";
import {architectureAtlasCapabilityLink, architectureAtlasLaunchLink, architectureTheoryTopics, atlasArchitectureSelection, parseArchitectureAtlasRequest} from "./architectureTheory";
import {readArchitectureLink} from "./architectureNavigation";
import {ArchitectureTheoryExplorer} from "./ArchitectureTheoryExplorer";
import {workbookFromAtlasGrid, workbookFromArchitectureExample, workbookFromIntrinsicSphere, readArchitectureWorkbookReceipt} from "./architectureWorkbook";
import {runArchitectureIntrinsicSphere} from "./architectureIntrinsicExample";
import {ARCHITECTURE_EXAMPLES,prepareArchitectureExample,retainArchitectureExample} from "./architectureExamples";
import {SCIENTIFIC_OPERATION_BINDINGS} from "../scientificOperationBindings";
import {prepareProjectWorkbook,readProjectWorkbook} from "../projects/projectWorkbookBinding";
import type {Workbook} from "@math3d/workbook";
const revision="a".repeat(40);
const capability=ARCHITECTURE_PROJECTION.entries.find(e=>e.id==="surface.curvature.gaussian")!;
const seq=()=>{let index=0;return ()=>"evidence-"+(++index);};
function reopen(workbook:Workbook) {
  const project=createMath3DProject(createMixedWorkspaceDocument({entries:[],activeDocumentIds:[],results:[],artifacts:[],relations:[],committedSelection:null,constructions:[]}),{stableKey:"mk-arch-11",title:"Architecture evidence"});
  const prepared=prepareProjectWorkbook(project,workbook,"adoption");
  const bound=upsertMath3DProjectWorkbook(project,prepared.reference);
  const resources=captureProjectResources(bound,item=>item.kind==="workbook-payload"?prepared.bytes:null,true);
  const imported=parseProjectPackage(exportProjectPackage(bound,resources));
  const item=projectResourceInventory(imported.project).find(e=>e.kind==="workbook-payload")!;
  return readProjectWorkbook(imported.resources.bytes(item)!,imported.project.workbooks![0]);
}
describe("MK-ARCH-11 Theory, Atlas and portable Workbook evidence",()=>{
  it("uses reviewed handbook paths and validates parameterized bidirectional links",()=>{
    const r=createAtlasReference("torus",{R:2.4,r:.6},[1,2],"H");
    expect(readArchitectureLink(architectureAtlasCapabilityLink(r)).selection).toEqual(atlasArchitectureSelection());
    expect(atlasSurfaceReferenceFromSearch(new URL(architectureAtlasLaunchLink(r)).search)).toEqual(r);
    expect(parseArchitectureAtlasRequest(r)).toEqual(r);
    expect(parseArchitectureAtlasRequest({...r,version:2})).toBeNull();
    expect(parseArchitectureAtlasRequest({...r,parameters:{R:1,r:2}})).toBeNull();
    expect(architectureTheoryTopics(capability).map(t=>t.href)).toContain("https://expert10000.github.io/Math3D/surface-handbook/surfaces/curvature/gaussian/");
    const html=renderToStaticMarkup(<ArchitectureTheoryExplorer capability={capability} initialAtlas={r}/>);
    expect(html).toContain("Theory and native Atlas");
    expect(html).toContain("Local summary works offline");
    expect(html).toContain('value="2.4"');
    expect(html).not.toContain('data-testid="native-surface-atlas-result"');
  });
  for (const reference of [createAtlasReference("torus",{R:2.4,r:.6},[1,2],"K"),createAtlasReference("sphere",{R:2},[0,0],"K")]) {
    it("round-trips actual native "+reference.surfaceId+" samples, source, masks and analytical comparison through Project-package bytes",()=>{
      const doc=createAtlasSurfaceDocument(reference,"round-trip");
      const grid=sampleMathematicalSurfaceAtlas(doc,9,{maxWork:1000000,maxEvaluations:1024});
      expect(grid.analytical.consistent).toBe(true);
      expect(grid.analytical.compared).toBeGreaterThan(0);
      const book=workbookFromAtlasGrid(reference,doc,grid,seq(),revision);
      const original=readArchitectureWorkbookReceipt(book,revision);
      const restored=reopen(book);
      expect(readArchitectureWorkbookReceipt(restored,revision)).toEqual(original);
      expect(readArchitectureWorkbookReceipt(restored,"b".repeat(40)).revisionStatus).toBe("stale");
      expect(restored.stages[1].blocks.some(b=>b.documentContent?.kind==="table")).toBe(true);
      expect(original.receipt.payload).toMatchObject({reference,source:{identity:doc.identity},
        grid:{analytical:grid.analytical,samples:grid.samples.map(s=>({point:s.point,mask:s.mask,values:s.values,expected:s.expected,errors:s.errors}))}});
      if(reference.surfaceId==="sphere")expect(original.receipt.payload).toMatchObject({outcome:"inconclusive"});
      else expect(original.receipt.payload).toMatchObject({outcome:"pass"});
      expect(()=>workbookFromAtlasGrid(reference,doc,{...grid,source:{...grid.source,revision:grid.source.revision+1}},seq(),revision)).toThrow(/different source/);
      const receiptBlock=restored.stages[1].blocks.find(b=>b.title==="Math3D architecture evidence v1")!;
      const forged=JSON.parse(receiptBlock.text!);forged.receipt.payload.outcome="tampered";receiptBlock.text=JSON.stringify(forged);
      expect(()=>readArchitectureWorkbookReceipt(restored,revision)).toThrow(/integrity/);
    });
  }
  it("checks a parameterized sphere intrinsic Laplace–Beltrami reference and retains typed output",()=>{
    const receipt=runArchitectureIntrinsicSphere(createAtlasReference("sphere",{R:3}),revision);
    expect(receipt.payload).toMatchObject({outcome:"pass",operator:"native.surface.laplace-beltrami"});
    expect(readArchitectureWorkbookReceipt(reopen(workbookFromIntrinsicSphere(receipt,seq())),revision).receipt).toEqual(receipt);
  });
  it("preserves complete typed workflow output and evidence even without local workflow storage",async()=>{
    const entries=new Map<string,string>();
    vi.stubGlobal("localStorage",{getItem:(key:string)=>entries.get(key)??null,setItem:(key:string,value:string)=>entries.set(key,value)});
    try{
      const example=ARCHITECTURE_EXAMPLES.find(e=>e.id==="torus-gaussian")!;
      const prepared=prepareArchitectureExample(example,revision);
      const run=await runScientificWorkflow({...prepared,bindings:SCIENTIFIC_OPERATION_BINDINGS});
      const saved=retainArchitectureExample(example,prepared.steps,run,revision);
      const book=workbookFromArchitectureExample(example,saved,seq());
      entries.clear();
      const receipt=readArchitectureWorkbookReceipt(reopen(book),revision);
      expect(receipt.receipt.payload).toMatchObject({run:saved.stored,evidence:saved.evidence,comparison:{outcome:"pass"}});
      expect(receipt.revisionStatus).toBe("matching");
      expect(()=>workbookFromArchitectureExample({...example,input:{presetId:"plane"}},saved,seq())).toThrow();
    }finally{vi.unstubAllGlobals();}
  });
});
