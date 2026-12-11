import type { ComplexMapWorkbench } from './useComplexMapWorkbench';
import { DEFAULT_COMPLEX_MAP_MESH_OPTIONS, type ComplexMapMeshOptions, type ComplexMapSweepBuild, type ComplexMapSweepSpec } from '../math/complexMapSweep';
import { complexText, FAMILY_TEMPLATES } from '../math/complexMapScience';
import { compileAlgebraicEquation } from '../math/complexAlgebraic';
import type { SnapshotPreviewBreak } from '../math/complexMapTasks';

const snapshotBreakText: Record<SnapshotPreviewBreak, string> = {
  pole: 'A detected pole lies on or near the slice.',
  'branch-cut': 'A sampled segment may touch or cross a branch cut.',
  'branch-collision': 'An estimated algebraic branch collision is near the slice.',
  'sheet-match': 'Root matching could not confirm the same sheet across a segment.',
  unresolved: 'A sample or segment could not be drawn reliably. The cause is uncertain.',
};
const previewCoordinate = (value:number) => Number(value.toPrecision(7)).toString();

export type ComplexMapWorkbenchProps={workbench:ComplexMapWorkbench;spec:ComplexMapSweepSpec;onChange:(patch:Partial<ComplexMapSweepSpec>)=>void;meshOptions:ComplexMapMeshOptions;onMeshOptions:(options:ComplexMapMeshOptions)=>void;mesh:ComplexMapSweepBuild|null;showError:boolean;onShowError:(show:boolean)=>void;current:boolean};
const numberField=(label:string,value:number,set:(n:number)=>void,min=-1e4,max=1e4,step=.1)=><label>{label}<input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={e=>{if(e.target.value.trim()&&Number.isFinite(+e.target.value))set(Math.max(min,Math.min(max,+e.target.value)));}}/></label>;
export function ComplexMapWorkbenchPanel(props:ComplexMapWorkbenchProps){
  const {workbench:w,meshOptions:o,onMeshOptions:set}=props;
  const contourControls=<>
    <label>Contour shape<select aria-label="Contour shape" value={w.contour.kind} onChange={e=>w.setContour(c=>({...c,kind:e.target.value as typeof c.kind}))}><option value="circle">Circle</option><option value="rectangle">Rectangle</option><option value="polygon">Polygon · click vertices</option></select></label>
    <div className="complex-map-fields">{numberField('Contour center real',w.contour.center.re,n=>w.setContour(c=>({...c,center:{...c.center,re:n}})))}{numberField('Contour center imaginary',w.contour.center.im,n=>w.setContour(c=>({...c,center:{...c.center,im:n}})))}{numberField('Contour radius',w.contour.radius,n=>w.setContour(c=>({...c,radius:n})),.001,100)}</div>
    {w.contour.kind==='polygon'&&<div className="complex-map-row"><button type="button" onClick={()=>{w.setAuthoring(!w.authoring);}}>{w.authoring?'Finish contour':'Add vertices in Z-plane'}</button><button type="button" onClick={()=>{w.setContour(c=>({...c,vertices:[]}));w.setAuthoring(true);}}>Clear vertices</button><small>{w.contour.vertices.length} vertices</small></div>}
    <div className="complex-map-fields">{numberField('Deform real',w.contour.translation.re,n=>w.setContour(c=>({...c,translation:{...c.translation,re:n}})))}{numberField('Deform imaginary',w.contour.translation.im,n=>w.setContour(c=>({...c,translation:{...c.translation,im:n}})))}{numberField('Deform radius factor',w.contour.scale,n=>w.setContour(c=>({...c,scale:n})),.05,10)}</div>
    <label>Deformation · {w.contour.deformation.toFixed(2)}<input aria-label="Contour deformation" type="range" min="0" max="1" step=".01" value={w.contour.deformation} onChange={e=>w.setContour(c=>({...c,deformation:+e.target.value}))}/></label>
  </>;
  return <div className="complex-map-card" data-testid="complex-map-workbench" data-analysis-generation={w.analysisGeneration}>
    <small>Lab controls, algebraic equations and comparison snapshots belong to this workspace session.</small>
    <nav className="complex-map-row" aria-label="Complex map tools">{(['map','contours','series','families','algebraic'] as const).map(tab=><button type="button" key={tab} aria-pressed={w.tab===tab} onClick={()=>{w.setTab(tab);if(tab==='families')w.applyParameter(w.parameter);}}>{({map:'Sampling',contours:'Contours',series:'Series',families:'Families',algebraic:'Algebraic'})[tab]}</button>)}</nav>
    <div role="status" data-testid="complex-map-analysis-status" data-state={w.analysisState}>
      Mathematical analysis: {w.analysisState==='running'?'computing':w.analysisState}
      {w.analysisState==='running'&&<button type="button" onClick={w.cancelSourceAnalysis}>Cancel source analysis</button>}
      {['cancelled','error'].includes(w.analysisState)&&<button type="button" onClick={w.retrySourceAnalysis}>Retry source analysis</button>}
      {w.analysisError&&<p>{w.analysisError}</p>}
    </div>
    {w.tab!=='map'&&<div role="status" data-testid="complex-map-tool-status" data-state={w.toolJob.state}>Tool calculation: {w.toolJob.state}
      {w.toolJob.state==='running'&&<button type="button" onClick={w.toolJob.cancel}>Cancel tool calculation</button>}
      {['error','cancelled'].includes(w.toolJob.state)&&<button type="button" onClick={w.toolJob.retry}>Retry tool calculation</button>}
      {w.toolJob.error&&<p>{w.toolJob.error}</p>}
    </div>}
    {w.tab!=='map'&&<div role="status" data-testid="complex-map-overlay-status" data-state={w.overlayJob.state}>Tool overlays: {w.overlayJob.state}
      {w.overlayJob.state==='running'&&<button type="button" onClick={w.overlayJob.cancel}>Cancel tool overlays</button>}
      {['error','cancelled'].includes(w.overlayJob.state)&&<button type="button" onClick={w.overlayJob.retry}>Retry tool overlays</button>}
      {w.overlayJob.error&&<p>{w.overlayJob.error}</p>}
    </div>}
    {w.tab==='map'&&<>
      <h3>Adaptive surface sampling</h3>
      <label className="complex-map-check"><input aria-label="Adaptive sampling" type="checkbox" checked={o.adaptive} onChange={e=>set({...o,adaptive:e.target.checked})}/>Refine by interpolation error and phase</label>
      <div className="complex-map-fields">{numberField('Refinement tolerance',o.tolerance,n=>set({...o,tolerance:n}),.0001,1,.005)}{numberField('Refinement depth',o.maximumDepth,n=>set({...o,maximumDepth:Math.round(n)}),0,6,1)}{numberField('Mesh vertex budget',o.maximumVertices,n=>set({...o,maximumVertices:Math.round(n)}),1000,120000,1000)}{numberField('Pole exclusion radius',o.exclusionRadius,n=>set({...o,exclusionRadius:n}),0,10,.01)}{numberField('Exclude magnitude above',o.maximumMagnitude,n=>set({...o,maximumMagnitude:n}),1,1e6,10)}</div>
      <label className="complex-map-check"><input aria-label="Show sampling error" type="checkbox" checked={props.showError} disabled={!props.mesh?.errors} onChange={e=>props.onShowError(e.target.checked)}/>Color interpolation error · blue low, red high</label>
      {props.mesh?.quality&&<p data-testid="complex-map-sampling-quality">{props.mesh.quality.cells} cells · {props.mesh.quality.vertices} vertices · {props.mesh.quality.excludedCells} excluded cells · max sampled error {props.mesh.quality.maximumError.toExponential(2)}{props.mesh.quality.budgetLimited?' · depth or budget reached':''}</p>}
      <small>Relative midpoint and edge estimates, not a certified global bound. Uniform sampling uses the Samples u/v controls. Algebraic surfaces always use adaptive patches.</small>
    </>}
    {w.tab==='contours'&&<><h3>Contour deformation</h3>{contourControls}{w.contourResult&&<div data-testid="complex-map-contour-result"><p>∮ f(z) dz {w.contourResult.integral.qualified?`≈ ${complexText(w.contourResult.integral.value)}`:'unavailable · unqualified contour'}</p><small>Estimated quadrature error {w.contourResult.integral.error.toExponential(2)} · {w.contourResult.integral.evaluations} evaluations</small><p>Image winding about 0: {w.contourResult.winding??'unresolved'}</p><small>{w.contourResult.notes}</small>{w.contourResult.residuePrediction&&<p>2πi Σ winding × residue ≈ {complexText(w.contourResult.residuePrediction)} · difference {Math.hypot(w.contourResult.residuePrediction.re-w.contourResult.integral.value.re,w.contourResult.residuePrediction.im-w.contourResult.integral.value.im).toExponential(2)}<small>Residues estimated using separate small circles around supported rational poles.</small></p>}{w.contourResult.argumentPrediction!=null&&<p>Rational zeros − poles inside: {w.contourResult.argumentPrediction} (multiplicity and winding weighted)</p>}{w.contourResult.events.map((event,i)=><p key={i}>Known pole encounter near t={event.at.toFixed(4)} · z={complexText(event.z)}</p>)}</div>}</>}
    {w.tab==='series'&&<>
      <h3>Taylor / Laurent approximation</h3><label>Expansion<select aria-label="Series type" value={w.series.kind} onChange={e=>w.setSeries(s=>({...s,kind:e.target.value as typeof s.kind}))}><option value="taylor">Taylor</option><option value="laurent">Laurent</option></select></label>
      <div className="complex-map-fields">{numberField('Series center real',w.series.center.re,n=>w.setSeries(s=>({...s,center:{...s.center,re:n}})))}{numberField('Series center imaginary',w.series.center.im,n=>w.setSeries(s=>({...s,center:{...s.center,im:n}})))}{numberField('Series order',w.series.order,n=>w.setSeries(s=>({...s,order:Math.round(n)})),1,16,1)}{numberField('Coefficient circle radius',w.series.radius,n=>w.setSeries(s=>({...s,radius:n})),.001,100)}</div>
      <small>Click the Z-plane to move the expansion center. The violet circle samples coefficients; the heat map shows relative truncation error (blue below 10⁻⁶, red above 1).</small>
      {w.seriesResult&&<div data-testid="complex-map-series-result">{w.seriesResult.error?<p role="alert">{w.seriesResult.error}</p>:<><p>{w.seriesResult.knownBounds?'Rational convergence region':'Known singularity bounds · completeness unverified'}: {w.seriesResult.inner} &lt; |z−c| &lt; {Number.isFinite(w.seriesResult.outer)?w.seriesResult.outer.toPrecision(5):'∞'}</p><small>256/512-sample coefficient agreement {w.seriesResult.agreement.toExponential(2)}. Fourier coefficient estimates.</small><details><summary>Coefficients</summary>{w.seriesResult.coefficients.map(c=><p key={c.power}>(z−c)^{c.power}: {complexText(c.value)}</p>)}</details></>}</div>}
    </>}
    {w.tab==='families'&&<>
      <h3>Parameter families</h3><label>Family<select aria-label="Parameter family" value={w.family} onChange={e=>{const index=+e.target.value;w.setFamily(index);w.applyParameter(w.parameter,index);}}>{FAMILY_TEMPLATES.map((f,i)=><option key={i} value={i}>{f.label}</option>)}</select></label>
      <label>a = {w.parameter.toFixed(2)}<input aria-label="Family parameter" type="range" min="-2" max="2" step=".05" value={w.parameter} onChange={e=>w.applyParameter(+e.target.value)}/></label>
      <div className="complex-map-row"><button type="button" onClick={()=>{if(!w.playing)w.applyParameter(w.parameter);w.setPlaying(!w.playing);}}>{w.playing?'Stop animation':'Play family'}</button><button type="button" disabled={!props.current||!w.canSaveSnapshot} onClick={w.saveSnapshot}>Save comparison snapshot</button><button type="button" onClick={()=>w.setSnapshots([])}>Clear snapshots</button></div>
      {!w.canSaveSnapshot&&<small>Adjust the family parameter to reapply its function before saving a family snapshot.</small>}
      <small>Real parameter a ∈ [−2,2]. Enable Live update to animate the surface. Animation stops when leaving this tool or changing the function.</small>
      <div data-testid="complex-map-family-snapshots">{w.snapshots.map((snapshot,i)=>{
        const diagnostics=w.snapshotFeatures[i];
        const gaps=w.overlayJob.value?.snapshotGaps[i];
        return <div key={i}><p>Snapshot {i+1} · {FAMILY_TEMPLATES[snapshot.family].label} · a={snapshot.parameter.toFixed(2)}
          {diagnostics&&` · ${diagnostics.critical.length} critical points · ${diagnostics.branches.length} branch collisions`}{' '}
          <button type="button" onClick={()=>w.restoreSnapshot(snapshot)}>Restore snapshot {i+1}</button></p>
          {!!gaps?.length && <ul aria-label={`Snapshot ${i+1} preview gaps`} data-testid="complex-map-snapshot-preview-gaps">
            {gaps.map(gap => <li key={gap.imaginary}>
              <strong>Gap at Im(z) = {gap.imaginary}.</strong>{' '}
              {gap.reasons.map(reason => snapshotBreakText[reason]).join(' ')}{' '}
              <small>Sampled Re(z) {gap.intervals.length === 1 ? 'range' : 'ranges'} {gap.intervals.slice(0,3).map(({start,end})=>`[${previewCoordinate(start)}, ${previewCoordinate(end)}]`).join(', ')}{gap.intervals.length>3 && ` and ${gap.intervals.length-3} more`}.</small>
            </li>)}
          </ul>}
        </div>;
      })}</div>
      <p>Current critical values: {w.critical.map(p=>complexText(p.w)).join('; ')||'none found'}</p>
      <p>Family zeros: {w.familyFeatures.zeros.map(p=>complexText(p)).join('; ')||'none'} · branch locations: {w.familyFeatures.branches.map(p=>complexText(p)).join('; ')||'none'}</p><small>Dashed trajectories: green zeros in Z, violet branch locations in Z, orange critical values in W. Gray curves compare saved snapshots.</small>
    </>}
    {w.tab==='algebraic'&&<>
      <h3>Algebraic surface P(z,w) = 0</h3><label>Equation<input aria-label="Algebraic equation" value={w.equation} onChange={e=>w.setEquation(e.target.value)}/></label>
      <div className="complex-map-row">{['w^3-w-z=0','w^2-z=0','w^2-z^2+1=0'].map(e=><button type="button" key={e} onClick={()=>w.setEquation(e)}>{e}</button>)}<button type="button" onClick={()=>{const result=compileAlgebraicEquation(w.equation);if(result.model){props.onChange({algebraicEquation:w.equation,inputMode:'fz',fExpr:'z',mapMode:'riemann',sheetCount:result.model.degree,sheetIndex:0,sheetMode:'all'});set({...DEFAULT_COMPLEX_MAP_MESH_OPTIONS,adaptive:true});w.setSessionMessage('');}else w.setSessionMessage(result.error??'Invalid equation.');}}>Apply equation</button><button type="button" onClick={()=>props.onChange({algebraicEquation:undefined,mapMode:'standard'})}>Return to f(z)</button></div>
      {w.sessionMessage&&<p role="alert">{w.sessionMessage}</p>}
      <small>Degree 1–6 in w; controlled expressions in z as coefficients. Root labels are local patches. Faces across label changes and collisions are omitted.</small>
      {w.discriminant.map((p,i)=><p key={i}>P = ∂P/∂w = 0 near z={complexText(p.z)}, w={complexText(p.w)} · residual {p.residual.toExponential(1)}</p>)}
      <details open><summary>Root continuation & monodromy</summary>{contourControls}{w.continuation&&<div data-testid="complex-map-monodromy"><p>{w.continuation.permutation?`Sheet permutation: ${w.continuation.permutation.map((p,i)=>`${i+1}→${p+1}`).join(', ')}`:'Permutation unresolved · path must close and avoid collisions'}</p><small>Numerical root matching with adaptive path subdivision · minimum separation {w.continuation.minimumSeparation.toExponential(2)} · residual {w.continuation.maximumResidual.toExponential(2)}</small></div>}</details>
    </>}
  </div>;
}
