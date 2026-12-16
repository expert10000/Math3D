import type { ComplexMapWorkbench } from './useComplexMapWorkbench';
import { DEFAULT_COMPLEX_MAP_MESH_OPTIONS, type ComplexMapMeshOptions, type ComplexMapSweepBuild, type ComplexMapSweepSpec } from '../math/complexMapSweep';
import { complexText, FAMILY_TEMPLATES, MAX_PREIMAGE_POLYGON_VERTICES } from '../math/complexMapScience';
import { compileAlgebraicEquation } from '../math/complexAlgebraic';
import { complexMapSavedContourLabel } from '../math/complexMapSavedContours';
import { ComplexMapSnapshotComparisons } from './ComplexMapSnapshotComparisons';
import { ComplexMapFamilyExchange } from './ComplexMapFamilyExchange';
import type { ComplexMapLinkedPoint } from '../math/complexMapInspection';

export type ComplexMapWorkbenchProps={workbench:ComplexMapWorkbench;spec:ComplexMapSweepSpec;onChange:(patch:Partial<ComplexMapSweepSpec>)=>void;meshOptions:ComplexMapMeshOptions;onMeshOptions:(options:ComplexMapMeshOptions)=>void;mesh:ComplexMapSweepBuild|null;showError:boolean;onShowError:(show:boolean)=>void;current:boolean};
const numberField=(label:string,value:number,set:(n:number)=>void,min=-1e4,max=1e4,step=.1)=><label>{label}<input type="number" aria-label={label} value={value} min={min} max={max} step={step} onChange={e=>{if(e.target.value.trim()&&Number.isFinite(+e.target.value))set(Math.max(min,Math.min(max,+e.target.value)));}}/></label>;
const windingExplanations = {
  open:'A polygon needs at least three vertices.',
  algebraic:'Use root continuation for algebraic contours.',
  pole:'A known pole lies on or near the contour.',
  cut:'Sampling detected a possible branch-cut crossing.',
  undefined:'The map is undefined at a sample or the contour leaves the domain.',
  'near-zero':'The mapped contour passes through or close to zero at a sample.',
  'phase-budget':'Phase sampling did not support a stable winding within the refinement limit.',
};

function SavedContourPreimages({ workbench: w, canPin, onSelect }: {
  workbench: ComplexMapWorkbench; canPin: boolean; onSelect: (candidate: ComplexMapLinkedPoint) => void;
}) {
  const { re, im } = w.preimageTargetFields;
  const { preimageAvailability: availability, preimageJob: job } = w;
  const locations = w.preimageLocations;
  const approach = w.boundaryApproach;
  const target = { re: Number(re), im: Number(im) };
  const validTarget = re.trim() !== '' && im.trim() !== '' && [target.re, target.im].every(Number.isFinite);
  const unavailable = {
    map: 'Choose a standard rational function f(z).',
    contour: 'Save or open a circle or polygon to count preimages inside it.',
    size: `Preimage counts support polygons with up to ${MAX_PREIMAGE_POLYGON_VERTICES} vertices.`,
    draft: 'Reload the saved contour or replace it with the edited geometry.',
    build: 'Build the current map to use the saved contour.',
  };
  const polygon = w.openedContour?.kind === 'polyline';
  return <section className="complex-map-comparison" aria-labelledby="complex-map-preimages-title">
    <h3 id="complex-map-preimages-title">Preimages inside saved contour</h3>
    {availability !== 'ready' ? <small>{unavailable[availability]}</small> : <>
      {w.openedContour && <small>{complexMapSavedContourLabel(w.openedContour)}</small>}
      <form className="complex-map-comparison-results" onSubmit={event => {
        event.preventDefault();
        if (validTarget) w.setPreimageTarget(target);
      }}>
        <label>Target Re(w)<input aria-label="Target Re(w)" type="number" step="any" value={re}
          onChange={event => w.editPreimageTarget('re', event.target.value)} /></label>
        <label>Target Im(w)<input aria-label="Target Im(w)" type="number" step="any" value={im}
          onChange={event => w.editPreimageTarget('im', event.target.value)} /></label>
        <button type="submit" disabled={!validTarget || job.state === 'running'}>Count preimages</button>
      </form>
      {job.state === 'running' && <div role="status">Measuring target winding… <button type="button" onClick={job.cancel}>Cancel count</button></div>}
      {(job.state === 'error' || job.state === 'cancelled') && <div role="status">
        {job.error ?? 'Count cancelled.'} <button type="button" onClick={job.retry}>Retry count</button>
      </div>}
      {job.value && w.preimageTarget && <div role="status" data-testid="complex-map-preimage-result">
        <p>Target {complexText(w.preimageTarget)}</p>
        <p>Image winding about target: {job.value.winding ?? 'unresolved'}</p>
        {job.value.poleMultiplicity !== null && <p>Enclosed pole multiplicity: {job.value.poleMultiplicity}</p>}
        {job.value.excludedHoleMultiplicity !== null && <p>Excluded hole multiplicity: {job.value.excludedHoleMultiplicity}</p>}
        <p><strong>Estimated preimages: {job.value.count ?? 'unresolved'}</strong></p>
        {job.value.issue ? <small>{job.value.issue}</small>
          : job.value.windingIssue && <small>{job.value.windingIssue === 'near-zero'
            ? `The target lies on or near the mapped ${polygon ? 'polygon' : 'circle'}.` : windingExplanations[job.value.windingIssue]}</small>}
        {job.value.count !== null && <small>Counts multiplicity using numerical winding and rational pole estimates.{polygon && ' The count uses counterclockwise winding.'}</small>}
      </div>}
      {w.boundaryApproachAvailable && <>
        <button type="button" onClick={w.findBoundaryApproach} disabled={approach.state === 'running'}>
          Find closest boundary approach
        </button>
        {approach.state === 'running' && <div role="status">Searching the saved circle…
          <button type="button" onClick={approach.cancel}>Cancel boundary search</button>
        </div>}
        {(approach.state === 'error' || approach.state === 'cancelled') && <p role="status">
          {approach.error ?? 'Boundary search cancelled.'}
        </p>}
        {approach.value && <div role="status" data-testid="complex-map-boundary-approach">
          {approach.value.closest ? <>
            <p data-testid="complex-map-boundary-gap" data-gap={approach.value.closest.gap}>
              Sampled gap |f(z) − w| ≈ {approach.value.closest.gap.toExponential(3)}
            </p>
            <p>Boundary z ≈ {complexText(approach.value.closest.z)} · image ≈ {complexText(approach.value.closest.w)}</p>
            <small>Squares mark the sampled approach. Exact contact and other minima may be unresolved.</small>
          </> : <p>No finite image samples with a resolved distance to the target were found.</p>}
          {approach.value.unavailableSamples > 0 && <small>Unavailable samples: {approach.value.unavailableSamples}.</small>}
        </div>}
      </>}
      {(job.value?.count ?? 0) > 0 && <>
        <button type="button" onClick={w.locatePreimages} disabled={locations.state === 'running'}>Locate preimages</button>
        {locations.state === 'running' && <div role="status">
          Searching for locations… <button type="button" onClick={locations.cancel}>Cancel location search</button>
        </div>}
        {(locations.state === 'error' || locations.state === 'cancelled') && <p role="status">
          {locations.error ?? 'Location search cancelled.'}
        </p>}
        {locations.value && <div data-testid="complex-map-preimage-locations">
          <p role="status">{locations.value.candidates.length} numerically qualified {locations.value.candidates.length === 1 ? 'region' : 'regions'}
            {' · estimated count '}{job.value?.count}{' with multiplicity'}</p>
          <small>Each disk reports a local count with multiplicity.
            {locations.value.evidenceConflict ? ' The local counts disagree with the saved contour count.'
              : locations.value.remaining > 0 && (' Unlocated count with multiplicity: ' + locations.value.remaining + '.')}
            {locations.value.limited && ' A search or winding limit was reached.'}
            {locations.value.precisionLimited && ' Some positions could not be resolved at floating-point precision.'}
            {locations.value.boundaryUncertain && ' Regions too close to the saved boundary were withheld.'}</small>
          <div className="complex-map-row">
            {locations.value.candidates.map(candidate => <button type="button" data-testid="complex-map-contour-preimage-candidate"
              key={`${candidate.u},${candidate.v}`} disabled={!canPin}
              onClick={() => onSelect(candidate.count === 1 ? candidate : { ...candidate, inverse: undefined })}>
              {candidate.count === 1 ? 'Pin near z = ' : 'Pin region center at z = '}{complexText({ re: candidate.u, im: candidate.v })}
              {' · radius '}{candidate.radius.toPrecision(3)}{' · local count '}{candidate.count}
            </button>)}
          </div>
        </div>}
      </>}
    </>}
  </section>;
}

function SavedContourComparison({ workbench: w }: { workbench: ComplexMapWorkbench }) {
  const { comparisonA, comparisonB, contourComparison: job } = w;
  const results = job.value;
  return <section className="complex-map-comparison" aria-labelledby="complex-map-contour-comparison-title" data-testid="complex-map-contour-comparison">
    <h3 id="complex-map-contour-comparison-title">Compare saved contours</h3>
    {!w.comparisonSupported ? <small>Available for standard maps.</small>
      : w.savedContours.length < 2 ? <small>Save two contours to compare their integrals and image windings.</small>
      : <>
        <div className="complex-map-fields">
          {(['a', 'b'] as const).map(side => {
            const selected = side === 'a' ? comparisonA : comparisonB;
            const other = side === 'a' ? comparisonB : comparisonA;
            return <label key={side}>Contour {side.toUpperCase()}
              <select value={selected?.contourId ?? ''} onChange={event => w.selectContourForComparison(side, event.target.value)}>
                <option value="">Choose a contour</option>
                {w.savedContours.map(record => <option key={record.contourId} value={record.contourId} disabled={record.contourId === other?.contourId}>
                  {complexMapSavedContourLabel(record)}
                </option>)}
              </select>
            </label>;
          })}
        </div>
        {comparisonA && comparisonB && !results && <div role="status" data-state={job.state}>
          {job.state === 'running' ? <>Computing both contours… <button type="button" onClick={job.cancel}>Cancel comparison</button></>
            : job.state === 'error' || job.state === 'cancelled' ? <>
              {job.error ?? 'Comparison cancelled.'} <button type="button" onClick={job.retry}>Retry comparison</button>
            </> : 'Build the current map to compare the selected contours.'}
        </div>}
        {results && <div data-testid="complex-map-contour-comparison-results">
          <div className="complex-map-comparison-results">
            {(['a', 'b'] as const).map(side => {
              const { integral, winding, windingIssue, notes } = results[side];
              const windingNote = windingIssue && windingExplanations[windingIssue];
              return <div key={side} data-testid={`complex-map-contour-comparison-${side}`}>
                <strong>Contour {side.toUpperCase()} · {side === 'a' ? 'solid' : 'dashed'}</strong>
                <p>Integral {integral.qualified ? `≈ ${complexText(integral.value)}` : 'unavailable'}</p>
                <small>{integral.qualified ? `Estimated quadrature error ${integral.error.toExponential(2)}`
                  : integral.limited ? 'Quadrature limit reached.' : notes}</small>
                <p>Image winding about 0: {winding ?? 'unresolved'}</p>
                {windingNote && (integral.qualified || windingNote !== notes) && <small>{windingNote}</small>}
              </div>;
            })}
          </div>
          <p data-testid="complex-map-contour-comparison-difference">
            <strong>I<sub>B</sub> − I<sub>A</sub></strong> {results.difference
              ? `≈ ${complexText(results.difference.value)} · sum of estimated quadrature errors ${results.difference.error.toExponential(2)}`
              : results.a.integral.qualified && results.b.integral.qualified
                ? 'unavailable at this numerical scale.' : 'unavailable until both integrals qualify.'}
          </p>
        </div>}
      </>}
  </section>;
}

export function ComplexMapWorkbenchPanel(props:ComplexMapWorkbenchProps & {
  onSelectContourPreimage: (candidate: ComplexMapLinkedPoint) => void;
}){
  const {workbench:w,meshOptions:o,onMeshOptions:set}=props;
  const contourResult=w.contourResult;
  const seriesResult=w.seriesResult;
  const openedContour=w.openedContour;
  const contourControls=<>
    <label>Contour shape<select aria-label="Contour shape" value={w.contour.kind} onChange={e=>w.setContour(c=>({...c,kind:e.target.value as typeof c.kind}))}><option value="circle">Circle</option><option value="rectangle">Rectangle</option><option value="polygon">Polygon · click vertices</option></select></label>
    <div className="complex-map-fields">{numberField('Contour center real',w.contour.center.re,n=>w.setContour(c=>({...c,center:{...c.center,re:n}})))}{numberField('Contour center imaginary',w.contour.center.im,n=>w.setContour(c=>({...c,center:{...c.center,im:n}})))}{numberField('Contour radius',w.contour.radius,n=>w.setContour(c=>({...c,radius:n})),.001,100)}</div>
    {w.contour.kind==='polygon'&&<div className="complex-map-row"><button type="button" onClick={()=>{w.setAuthoring(!w.authoring);}}>{w.authoring?'Finish contour':'Add vertices in Z-plane'}</button><button type="button" onClick={()=>{w.setContour(c=>({...c,vertices:[]}));w.setAuthoring(true);}}>Clear vertices</button><small>{w.contour.vertices.length} vertices</small></div>}
    <div className="complex-map-fields">{numberField('Deform real',w.contour.translation.re,n=>w.setContour(c=>({...c,translation:{...c.translation,re:n}})))}{numberField('Deform imaginary',w.contour.translation.im,n=>w.setContour(c=>({...c,translation:{...c.translation,im:n}})))}{numberField('Deform radius factor',w.contour.scale,n=>w.setContour(c=>({...c,scale:n})),.05,10)}</div>
    <label>Deformation · {w.contour.deformation.toFixed(2)}<input aria-label="Contour deformation" type="range" min="0" max="1" step=".01" value={w.contour.deformation} onChange={e=>w.setContour(c=>({...c,deformation:+e.target.value}))}/></label>
  </>;
  return <div className="complex-map-card" data-testid="complex-map-workbench" data-analysis-generation={w.analysisGeneration}>
    <small>Algebraic equations and family comparison snapshots belong to this workspace session.</small>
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
    {w.tab==='contours'&&<><h3>Contour deformation</h3>{contourControls}
    <div data-testid="complex-map-saved-contours" data-document-revision={w.contourDocumentRevision}>
      {w.savedContours.length>0&&<label>Open saved contour
        <select value={openedContour?.contourId??''} onChange={event=>w.openSavedContour(event.target.value)}>
          <option value="" disabled>Choose a contour</option>
          {w.savedContours.map(record=><option key={record.contourId} value={record.contourId}>{complexMapSavedContourLabel(record)}</option>)}
        </select>
      </label>}
      <div className="complex-map-row">
        <button type="button" disabled={!w.canSaveContour} onClick={()=>w.saveContour()}>Save contour</button>
        {openedContour&&<>
          <button type="button" onClick={()=>w.openSavedContour(openedContour.contourId)}>Reload saved contour</button>
          <button type="button" disabled={!w.canSaveContour} onClick={()=>w.saveContour(true)}>Replace saved contour</button>
        </>}
      </div>
      {w.savedContourMessage&&<small role="status">{w.savedContourMessage}</small>}
    </div>
    <SavedContourPreimages workbench={w} canPin={props.current} onSelect={props.onSelectContourPreimage} />
    <SavedContourComparison workbench={w} />
    {contourResult&&<div data-testid="complex-map-contour-result">
      <p data-testid="complex-map-contour-integral">∮ f(z) dz {contourResult.integral.qualified?`≈ ${complexText(contourResult.integral.value)}`:'unavailable · unqualified contour'}</p>
      {contourResult.integral.evaluations>0&&<small>
        {contourResult.integral.qualified?`Estimated quadrature error ${contourResult.integral.error.toExponential(2)} · `:contourResult.integral.limited?'Quadrature limit reached · ':''}
        {contourResult.integral.evaluations} evaluations
      </small>}
      <p data-testid="complex-map-contour-winding">Image winding about 0: {contourResult.winding??'unresolved'}</p>
      <small>{contourResult.windingIssue?windingExplanations[contourResult.windingIssue]:'Numerical phase estimate.'}
        {contourResult.windingSamples>0&&` · ${contourResult.windingSamples} winding samples`}
      </small>
      {!contourResult.nearPole&&<p><small>{contourResult.notes}</small></p>}
      {contourResult.residuePrediction&&<p>2πi Σ winding × residue ≈ {complexText(contourResult.residuePrediction)} · difference {Math.hypot(contourResult.residuePrediction.re-contourResult.integral.value.re,contourResult.residuePrediction.im-contourResult.integral.value.im).toExponential(2)}<small>Residues estimated using separate small circles around supported rational poles.</small></p>}
      {contourResult.argumentPrediction!=null&&<p>Rational zeros − poles inside: {contourResult.argumentPrediction} (multiplicity and winding weighted)</p>}
      {contourResult.events.map((event,i)=><p key={i}>Known pole encounter near t={event.at.toFixed(4)} · z={complexText(event.z)}</p>)}
    </div>}</>}
    {w.tab==='series'&&<>
      <h3>Taylor / Laurent approximation</h3><label>Expansion<select aria-label="Series type" value={w.series.kind} onChange={e=>w.setSeries(s=>({...s,kind:e.target.value as typeof s.kind}))}><option value="taylor">Taylor</option><option value="laurent">Laurent</option></select></label>
      <div className="complex-map-fields">{numberField('Series center real',w.series.center.re,n=>w.setSeries(s=>({...s,center:{...s.center,re:n}})))}{numberField('Series center imaginary',w.series.center.im,n=>w.setSeries(s=>({...s,center:{...s.center,im:n}})))}{numberField('Series order',w.series.order,n=>w.setSeries(s=>({...s,order:Math.round(n)})),1,16,1)}{numberField('Coefficient circle radius',w.series.radius,n=>w.setSeries(s=>({...s,radius:n})),.001,100)}</div>
      <small>Click the Z-plane to move the expansion center. The violet circle samples coefficients. The heat map shows relative approximation error (blue below 10⁻⁶, red above 1).</small>
      {seriesResult&&<div data-testid="complex-map-series-result">{seriesResult.error?<p role="alert">{seriesResult.error}</p>:<>
        <p>{seriesResult.knownBounds?'Rational convergence region':'Known singularity bounds · completeness unverified'}: {seriesResult.inner} &lt; |z−c| &lt; {Number.isFinite(seriesResult.outer)?seriesResult.outer.toPrecision(5):'∞'}</p>
        <small>256/512-sample Fourier mode agreement {seriesResult.agreement.toExponential(2)}.{w.series.kind==='taylor'&&' Taylor estimates agree with the center value, with estimates from half the radius, and with eight negative modes near zero. Finite sampling can miss singularities.'}</small>
        {seriesResult.taylorResolution&&<p><small>
          The approximation and heat map omit locations where estimated coefficient uncertainty is too large.
          {seriesResult.coefficients.length<seriesResult.taylorResolution.modeUncertainty.length
            &&' Some terms are below sampling resolution. Try a larger coefficient radius or request fewer terms.'}
        </small></p>}
        <details><summary>Coefficients</summary>
          {seriesResult.taylorResolution ? seriesResult.taylorResolution.modeUncertainty.map((uncertainty,power)=>{
            const coefficient=seriesResult.coefficients.find(term=>term.power===power);
            return <p key={power}>(z−c)^{power}: {coefficient
              ? <>{complexText(coefficient.value)} <small>· estimated uncertainty {(uncertainty/w.series.radius**power).toExponential(1)}</small></>
              : 'Below sampling resolution'}</p>;
          }) : seriesResult.coefficients.map(c=><p key={c.power}>(z−c)^{c.power}: {complexText(c.value)}</p>)}
        </details>
      </>}</div>}
    </>}
    {w.tab==='families'&&<>
      <h3>Parameter families</h3><label>Family<select aria-label="Parameter family" value={w.family} onChange={e=>{const index=+e.target.value;w.setFamily(index);w.applyParameter(w.parameter,index);}}>{FAMILY_TEMPLATES.map((f,i)=><option key={i} value={i}>{f.label}</option>)}</select></label>
      <label>a = {w.parameter.toFixed(2)}<input aria-label="Family parameter" type="range" min="-2" max="2" step=".05" value={w.parameter} onChange={e=>w.applyParameter(+e.target.value)}/></label>
      <div className="complex-map-row"><button type="button" onClick={()=>{if(!w.playing)w.applyParameter(w.parameter);w.setPlaying(!w.playing);}}>{w.playing?'Stop animation':'Play family'}</button><button type="button" disabled={!props.current||!w.canSaveSnapshot} onClick={w.saveSnapshot}>Save comparison snapshot</button><button type="button" onClick={()=>w.setSnapshots([])}>Clear snapshots</button></div>
      {!w.canSaveSnapshot&&<small>Adjust the family parameter to reapply its function before saving a family snapshot.</small>}
      <small>Real parameter a ∈ [−2,2]. Enable Live update to animate the surface. Animation stops when leaving this tool or changing the function.</small>
      <ComplexMapFamilyExchange snapshots={w.snapshots} onOpen={w.openComparison} />
      <ComplexMapSnapshotComparisons workbench={w} />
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
