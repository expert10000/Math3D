import {describe,expect,it} from 'vitest';
import {analyzeAdaptiveComplexContinuation} from './complexBranchContinuation';
import {ComplexAnalysisCommandAdapter} from './complexCommandAdapter';
import {analyzeComplexExactMvp} from './complexExactAnalysis';
import {commitComplexExplorerContours,isComplexExplorerAnalysisContour} from './complexExplorerContours';
import {complexMapContourFromRecord,recordFromComplexMapContour,saveComplexMapContour} from './complexMapSavedContours';
import {contourPath,DEFAULT_CONTOUR} from './complexMapScience';
import {publishComplexNumericalAnalysis} from './complexNumericalAnalysis';
import {ComplexFunctionPreviewSession} from './complexPreviewArtifacts';

const source={inputMode:'fz',fExpr:'1/z',reExpr:'u',imExpr:'v',uMin:-2,uMax:2,vMin:-2,vMax:2,nu:24,nv:24,
  mapMode:'standard',sheetCount:1,sheetIndex:0,branchCutAngle:0} as const;
const loop=contourPath(DEFAULT_CONTOUR).map(({re,im})=>[re,im] as const);

describe('scoped Complex lab publication',()=>{
  it('uses the active path for both residue results and retains native shapes through replay',()=>{
    const {commands}=new ComplexFunctionPreviewSession(source);
    const outside={...DEFAULT_CONTOUR,center:{re:1.2,im:0},radius:.4};
    const clockwise={...DEFAULT_CONTOUR,kind:'polygon' as const,vertices:[...DEFAULT_CONTOUR.vertices].reverse()};
    saveComplexMapContour(commands,recordFromComplexMapContour(outside)!);
    saveComplexMapContour(commands,recordFromComplexMapContour(clockwise)!);
    const saved=commands.contours();

    const {document,contourIds}=commitComplexExplorerContours(commands,'circle',[loop]);
    commands.requestAnalysis('demo-residue','complex.numerical-analysis');
    const numerical=publishComplexNumericalAnalysis({document,contourIds});
    const exact=analyzeComplexExactMvp({document,contourIds}).contour;
    for (const result of [numerical,exact]) {
      expect(result.provenance.source.structuralHash).toBe(document.identity.structuralHash);
      expect(result.provenance.operation.parameters).toMatchObject({contourIds});
    }
    expect(numerical.summary.contour).toMatchObject({count:1,qualified:true,integral:{re:expect.closeTo(0,7),im:expect.closeTo(2*Math.PI,7)}});
    expect(exact.summary).toMatchObject({contourCount:1,qualified:true,integral:{re:expect.closeTo(0,7),im:expect.closeTo(2*Math.PI,7)}});
    const different=publishComplexNumericalAnalysis({document,contourIds:[saved[1].contourId]});
    expect(different.resultId).not.toBe(numerical.resultId);
    expect(different.summary.contour).toMatchObject({integral:{im:expect.closeTo(-2*Math.PI,7)}});
    expect(commitComplexExplorerContours(commands,'circle',[loop]).document.identity).toEqual(document.identity);

    const reopened=ComplexAnalysisCommandAdapter.restore(JSON.parse(JSON.stringify(commands.exportReplay())));
    expect(reopened.contours().filter(record=>!isComplexExplorerAnalysisContour(record))).toEqual(saved);
    expect(reopened.contours().filter(complexMapContourFromRecord)).toEqual(saved);
  });

  it('continues only its own loop and replaces only earlier lab inputs',()=>{
    const {commands}=new ComplexFunctionPreviewSession({...source,fExpr:'sqrt(z)'});
    const id=saveComplexMapContour(commands,recordFromComplexMapContour(DEFAULT_CONTOUR)!);
    commitComplexExplorerContours(commands,'polyline',[[[0,0],[1,0]],[[1,0],[2,0]]]);
    const {document,contourIds}=commitComplexExplorerContours(commands,'circle',[loop]);
    const {result}=analyzeAdaptiveComplexContinuation(document,undefined,contourIds);
    expect(result.summary).toMatchObject({outcome:'validated',monodromyPermutation:['0->1','1->0'],originalSamples:loop.length});
    expect(result.provenance.operation.parameters).toMatchObject({contourIds});
    expect(document.contours.map(record=>record.contourId)).toEqual([...contourIds,id]);
    expect(()=>analyzeAdaptiveComplexContinuation(document,undefined,['missing'])).toThrow('current document');
    expect(()=>publishComplexNumericalAnalysis({document,contourIds:[id,id]})).toThrow('distinct');
  });
});
