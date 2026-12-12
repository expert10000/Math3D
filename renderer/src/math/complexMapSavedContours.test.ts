import {describe,expect,it} from 'vitest';
import {C,abs,sub} from './complex';
import {ComplexAnalysisCommandAdapter} from './complexCommandAdapter';
import {ComplexFunctionPreviewSession} from './complexPreviewArtifacts';
import {analyzeContour,contourPath,DEFAULT_CONTOUR} from './complexMapScience';
import {complexMapContourFromRecord,recordFromComplexMapContour,saveComplexMapContour} from './complexMapSavedContours';
import type {ComplexMapSweepSpec} from './complexMapSweep';
import {complexEditorSeed,complexSourceFromEditor} from '../projects/nativeScientificRestore';

const source:ComplexMapSweepSpec={
  inputMode:'fz',fExpr:'1/z',reExpr:'u',imExpr:'v',uMin:-2,uMax:2,vMin:-2,vMax:2,
  nu:24,nv:24,sweepAxis:'v',outputMode:'sweep',wScale:1,clampAbs:null,
  showIsolines:false,isolinesCountU:7,isolinesCountV:7,mapMode:'standard',sheetCount:1,
  sheetMode:'single',sheetIndex:0,branchCutAngle:0,
};
const circle={...DEFAULT_CONTOUR,center:C(1.2),radius:.4};
const triangle={...DEFAULT_CONTOUR,kind:'polygon' as const,vertices:[C(-.5,-.5),C(0,.5),C(.5,-.5)]};

function expectIntegral(spec:ComplexMapSweepSpec,contour:typeof circle,imaginary:number,winding:number) {
  const result=analyzeContour(spec,contour);
  expect(result.integral.qualified).toBe(true);
  expect(abs(sub(result.integral.value,C(0,imaginary)))).toBeLessThan(1e-7);
  expect(result.winding).toBe(winding);
}

describe('saved native Complex Map contours',()=>{
  it('replays exact geometry and recomputes after source changes without writing on selection',()=>{
    const session=new ComplexFunctionPreviewSession(source);
    const adapter=session.commands;
    const circleId=saveComplexMapContour(adapter,recordFromComplexMapContour(circle)!);
    const triangleId=saveComplexMapContour(adapter,recordFromComplexMapContour(triangle)!);
    const saved=adapter.contours();
    expect(saved).toEqual([
      {contourId:circleId,kind:'circle',center:C(1.2),radius:.4,points:[],innerRadius:null,closed:true,winding:0},
      {contourId:triangleId,kind:'polyline',center:null,radius:null,points:[...triangle.vertices,triangle.vertices[0]],
        innerRadius:null,closed:true,winding:-1},
    ]);

    const changed={...source,fExpr:'2/z'};
    expect(session.synchronize(changed).error).toBeUndefined();
    expect(adapter.contours()).toEqual(saved);
    const replay=JSON.parse(JSON.stringify(adapter.exportReplay()));
    const reopened=ComplexAnalysisCommandAdapter.restore(replay);
    const revision=reopened.revision();
    const [openedCircle,openedTriangle]=reopened.contours().map(record=>complexMapContourFromRecord(record)!);
    expect(contourPath(openedCircle)).toEqual(contourPath(circle));
    expect(contourPath(openedTriangle)).toEqual(contourPath(triangle));
    expectIntegral(source,openedCircle,0,0);
    expectIntegral(source,openedTriangle,-2*Math.PI,1);
    expectIntegral(changed,openedCircle,0,0);
    expectIntegral(changed,openedTriangle,-4*Math.PI,1);
    expect(reopened.revision()).toBe(revision);
    expect(reopened.document().function.sourceText).toBe('2/z');

    const restoredSession=new ComplexFunctionPreviewSession(complexEditorSeed(reopened.document()),reopened,complexSourceFromEditor);
    expect(restoredSession.synchronize({...changed,fExpr:'1/z'}).error).toBeUndefined();
    expect(reopened.contours()).toEqual(saved);
    expect(saveComplexMapContour(reopened,recordFromComplexMapContour({...openedCircle,radius:1.5})!,circleId)).toBe(circleId);
    const updated=ComplexAnalysisCommandAdapter.restore(reopened.exportReplay());
    expect(updated.contours()).toEqual([{...saved[0],radius:1.5,winding:1},saved[1]]);
    expect(updated.undo()?.contours).toEqual(saved);
  });

  it('freezes deformed shapes and rejects an unfinished or unsupported record',()=>{
    const deformedCircle={...circle,translation:C(.5,.2),scale:2,deformation:.5};
    const deformedTriangle={...triangle,translation:C(.5,.2),scale:2,deformation:.5};
    for (const [index,draft] of [deformedCircle,deformedTriangle].entries()) {
      const record={...recordFromComplexMapContour(draft)!,contourId:`deformed-${index}`};
      const opened=complexMapContourFromRecord(record)!;
      expect(opened.deformation).toBe(0);
      expect(contourPath(opened)).toEqual(contourPath(draft));
      expect(complexMapContourFromRecord({...record,closed:false})).toBeNull();
    }
    expect(recordFromComplexMapContour({...triangle,vertices:[C(),C(1),C()]})).toBeNull();
    expect(recordFromComplexMapContour({...circle,kind:'rectangle'})).toBeNull();
    expect(recordFromComplexMapContour({...circle,radius:0})).toBeNull();
  });
});
