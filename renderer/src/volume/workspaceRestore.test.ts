import { describe, expect, it } from "vitest";
import { buildVolumeGridFromPreset } from "../scene/volume/volumePresets";
import { adaptCustomFieldVolume, adaptDenseGridVolume, hydrateVolumeRevisionTracker, type VolumeRevisionTracker } from "./infrastructure";
import { createVolumeWorkspaceDocument, parseVolumeWorkspace, VolumeWorkspaceHistory, type VolumeWorkspaceViewState } from "./persistence";
import { exportScientificVolume, importScientificVolume, scientificVolumeDataset, selectScientificVolumeComponent, type ScientificVolumeMetadata } from "./scientificIO";
import { volumeDocumentFromLegacyObject } from "./volumeDocumentAdapter";
import { getVolumeTransferPreset } from "./transferFunction";
import { prepareVolumeWorkspaceSource, VolumeWorkspaceSourceCache } from "./workspaceRestore";
const view: VolumeWorkspaceViewState = {layout:"quad",viewMode:"slices",paneIndices:{x:0,y:0,z:0},crosshair:null,
  orientation:"scientific",linkedNavigation:true,voxelSnap:true,renderMode:"slice",renderQuality:"balanced",textureSampling:"linear",
  transferFunction:getVolumeTransferPreset("grayscale"),renderWindow:[0,1],isoValue:0,crop:null,camera:null};
const fixture = (centering: "point" | "cell", dense = false, tracker: VolumeRevisionTracker = new Map()) => {
  const grid = buildVolumeGridFromPreset("custom", {dims:[5,5,5],centering,
    bounds:{min:[2,4,6],max:[6,8,10]},customFn:(x,y,z) => x+2*y+3*z});
  const dataset = {kind:"volume" as const,grid};
  const common = {id:"restore",label:"Restore",dataset,grid,tracker};
  const volume = dense ? adaptDenseGridVolume({...common,sourceLabel:"test"}) :
    adaptCustomFieldVolume({...common,expression:"x+2*y+3*z",parameters:{}});
  return {dataset,volume,document:createVolumeWorkspaceDocument({volume,view})};
};
describe("atomic Volume source restoration", () => {
  it.each(["point","cell"] as const)("retains exact %s sampling and values", centering => {
    const {dataset,document} = fixture(centering);
    const restored = prepareVolumeWorkspaceSource(document,new VolumeWorkspaceSourceCache());
    expect(restored.dataset!.grid.origin).toEqual(dataset.grid.origin);
    expect(restored.dataset!.grid.spacing).toEqual(dataset.grid.spacing);
    expect(restored.dataset!.grid.scalars).toEqual(dataset.grid.scalars);
  });
  it("keeps immutable dense sources only in the bounded session cache", () => {
    const {dataset,document} = fixture("point",true);
    const cache = new VolumeWorkspaceSourceCache(4096); cache.remember(document,dataset);
    dataset.grid.scalars[0] = 999; dataset.grid.origin![0] = 999;
    const restored = prepareVolumeWorkspaceSource(document,cache).dataset!;
    expect(restored.sourceRepresentation).toBe("dense-scalar-grid");
    expect(restored.grid.scalars[0]).toBe(28); expect(restored.grid.origin![0]).toBe(2);
    expect(JSON.stringify(document)).not.toContain('"scalars"');
    expect(() => prepareVolumeWorkspaceSource(document,new VolumeWorkspaceSourceCache(1))).toThrow(/payload is unavailable/);
  });
  it("does not advance history or invoke application when source preflight fails", () => {
    const initial = fixture("point",true).document, next = {...initial,savedAt:2,view:{...initial.view,layout:"3d" as const}};
    const history = new VolumeWorkspaceHistory(initial); history.push(next);
    expect(() => history.undo(() => true, target => { prepareVolumeWorkspaceSource(target,new VolumeWorkspaceSourceCache()); })).toThrow(/payload/);
    expect(history.current().savedAt).toBe(2); expect(history.summary()).toEqual({undoDepth:1,redoDepth:0});
  });
  it("requires source artifacts even if no Workbook blocks refer to them", () => {
    const initial = fixture("point",true).document;
    initial.artifacts = [{id:"raw",role:"source-grid",storage:"external-file",uri:"grid.raw",contentHash:"test",byteLength:500,scalarType:"float32",components:1}];
    const history = new VolumeWorkspaceHistory(initial); history.push({...initial,savedAt:2,view:{...initial.view,layout:"3d"}});
    expect(() => history.undo(() => false)).toThrow(/missing artifact raw/);
    expect(history.summary().undoDepth).toBe(1);
  });
  it("never reuses a revision when editing a restored branch", () => {
    const tracker: VolumeRevisionTracker = new Map();
    const {document,dataset} = fixture("point",true,tracker);
    dataset.grid.scalars[0] = 1;
    const args = {id:"restore",label:"Restore",dataset,grid:dataset.grid,tracker,sourceLabel:"test"};
    expect(adaptDenseGridVolume(args).identity.volumeRevision).toBe(2);
    hydrateVolumeRevisionTracker(tracker,document.volume);
    dataset.grid.scalars[0] = 2;
    expect(adaptDenseGridVolume(args).identity.volumeRevision).toBe(3);
  });
});


it("rejects corrupt view controls during preflight before history advances", () => {
  const initial = fixture("point").document;
  const history = new VolumeWorkspaceHistory({...initial,view:{...initial.view,transferFunction:null as never}});
  history.push(initial);
  expect(() => history.undo(() => true,target => {prepareVolumeWorkspaceSource(target,new VolumeWorkspaceSourceCache());})).toThrow(/transfer function/);
  expect(history.summary()).toEqual({undoDepth:1,redoDepth:0});
  expect(history.current().view.transferFunction).not.toBeNull();
});


it("preserves definition high-water marks through intervening grid-only edits", () => {
  const tracker: VolumeRevisionTracker = new Map();
  const {document,dataset} = fixture("point",true,tracker);
  const args = {id:"restore",label:"Restore",dataset,grid:dataset.grid,tracker,sourceLabel:"new"};
  expect(adaptDenseGridVolume(args).identity.definitionRevision).toBe(2);
  hydrateVolumeRevisionTracker(tracker,document.volume);
  dataset.grid.scalars[0] = 999;
  adaptDenseGridVolume({...args,sourceLabel:"test"});
  expect(adaptDenseGridVolume({...args,sourceLabel:"branch"}).identity.definitionRevision).toBe(3);
});

describe("selected scientific component restoration",()=>{
  const fixture=()=>{
    const metadata:ScientificVolumeMetadata={dimensions:[2,2,2],origin:[1,2,3],spacing:[1,2,3],direction:[1,0,0,0,1,0,0,0,1],
      scalarType:"float64",components:2,centering:"cell",coordinateSystem:"lab",positionUnits:"mm",valueUnits:"K",missingValuePolicy:"nan",missingValueSentinel:null,byteOrder:"little-endian"};
    const imported=importScientificVolume(exportScientificVolume("components","npy",Float64Array.from({length:16},(_,i)=>100+i),metadata));
    const dataset=scientificVolumeDataset(imported),tracker=new Map();
    const adapt=(data:typeof dataset)=>adaptDenseGridVolume({id:`import:${imported.externalReference.contentHash}`,label:data.label!,sourceLabel:imported.fileName,
      importRef:`content:${imported.externalReference.contentHash}`,dataset:data,grid:data.grid,tracker,positionUnits:"mm",valueUnits:"K",coordinateSystem:"lab",missingValuePolicy:"nan"});
    const active={dataset,volume:adapt(dataset)},selected=selectScientificVolumeComponent(dataset,1),volume=adapt(selected);
    return {active,selected,document:createVolumeWorkspaceDocument({volume,kernelDocument:volumeDocumentFromLegacyObject(volume),view})};
  };
  it("restores the chosen component from the loaded original after snapshot eviction or reimport",()=>{
    const {active,selected,document}=fixture(),cache=new VolumeWorkspaceSourceCache(1);
    cache.remember(document,selected);
    const parsed=parseVolumeWorkspace(JSON.stringify(document));
    const restored=prepareVolumeWorkspaceSource(parsed,cache,active).dataset!;
    expect(restored.scientific?.selectedComponent).toBe(1);
    expect(restored.grid.scalars).toEqual(selected.grid.scalars);
    expect(restored.scientific?.sourceValues).toBe(active.dataset.scientific?.sourceValues);
    expect(parsed.sourceRecipe).toMatchObject({selectedComponent:1,sourceComponents:2});
    expect(JSON.stringify(parsed)).not.toContain('"sourceValues"');
  });
  it("withholds changed samples and unit metadata before touching the active selection",()=>{
    const {active,document}=fixture(),cache=new VolumeWorkspaceSourceCache(1);
    active.dataset.scientific!.sourceValues![1]=999;
    expect(()=>prepareVolumeWorkspaceSource(document,cache,active)).toThrow(/payload is unavailable/);
    expect(active.dataset.scientific?.selectedComponent).toBe(0);
    const clean=fixture();clean.active.dataset.scientific!.positionUnits="cm";
    expect(()=>prepareVolumeWorkspaceSource(clean.document,cache,clean.active)).toThrow(/payload is unavailable/);
  });
  it("rejects a forged recipe that names another component despite an unchanged canonical source",()=>{
    const {document}=fixture();
    const forged={...document,sourceRecipe:{...document.sourceRecipe,selectedComponent:0}};
    expect(()=>parseVolumeWorkspace(JSON.stringify(forged))).toThrow(/recipe does not match/);
  });
});
