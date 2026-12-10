import { useMemo, type ReactNode } from 'react';
import type { ComplexMapSweepBuild, ComplexMapSweepSpec } from '../math/complexMapSweep';
import type { ComplexMapLinkedPoint } from '../math/complexMapInspection';
import type { ComplexMapFeatures } from '../math/complexMapFeatures';
import type { ComplexMapWorkbench } from './useComplexMapWorkbench';
import { complexText, localComplexAnalysis, mapFunction } from '../math/complexMapScience';

export function ComplexMathInspector({spec,point,features,mesh,workbench:w,current,children}:{spec:ComplexMapSweepSpec|null;point:ComplexMapLinkedPoint|null;features:ComplexMapFeatures|null;mesh:ComplexMapSweepBuild|null;workbench:ComplexMapWorkbench;current:boolean;children:ReactNode}){
  const local=useMemo(()=>spec&&point?localComplexAnalysis(mapFunction({...spec,sheetIndex:point.sheet}),{re:point.u,im:point.v}):null,[spec,point]);
  const seriesValue=point?w.seriesResult?.evaluate({re:point.u,im:point.v}):null;
  return <section className="complex-map-workspace complex-math-inspector" data-testid="complex-math-inspector">
    <header><span>COMPLEX ANALYSIS</span><h2>Mathematical inspector</h2></header>
    {!spec?<p>Build a complex map to inspect it.</p>:<>
      {!current&&<p role="status">Showing the last built function. Rebuild to use the current controls.</p>}
      {w.analysisState!=='ready'&&<p data-testid="complex-map-global-analysis-state">Global candidates: {w.analysisState==='running'?'computing':w.analysisState}. Local point inspection remains available.</p>}
      <div className="complex-map-card"><strong>{spec.algebraicEquation?`P(z,w): ${spec.algebraicEquation}`:spec.mapMode==='riemann'?`w^${spec.sheetCount} = ${spec.fExpr}`:spec.inputMode==='fz'?`f(z) = ${spec.fExpr}`:`w = (${spec.reExpr}) + i (${spec.imExpr})`}</strong><p>Domain: [{spec.uMin}, {spec.uMax}] + i [{spec.vMin}, {spec.vMax}]</p><p>{spec.sheetMode==='all'?'All sheets':`Sheet ${spec.sheetIndex+1}`} · display {spec.outputMode}</p></div>
      <div className="complex-map-card"><h3>Singularities & critical values</h3>{features?.points.map((p,i)=><p key={i}>{p.kind} at {complexText(p.z)}{p.order?` · order ${p.order}`:''}</p>)}{w.critical.map((p,i)=><p key={`c${i}`}>Critical z ≈ {complexText(p.z)} → w ≈ {complexText(p.w)}</p>)}{w.discriminant.map((p,i)=><p key={`d${i}`}>Branch collision z ≈ {complexText(p.z)} → w ≈ {complexText(p.w)}</p>)}<small>Numerical candidates; general searches may be incomplete.</small></div>
      <div className="complex-map-card" data-testid="complex-map-local-analysis"><h3>Local behavior</h3>{point?<>
        <p>z = {complexText({re:point.u,im:point.v})}<br/>w = {complexText(point.value)} · sheet {point.sheet+1}</p>
        {point.algebraicResidual!=null&&<p>Polynomial residual {point.algebraicResidual.toExponential(2)} · root separation {point.rootSeparation?.toExponential(2)}</p>}
        {local?<dl><dt>∂f/∂z estimate</dt><dd>{complexText(local.fz)}</dd><dt>CR residual</dt><dd>{local.cr.toExponential(2)}</dd><dt>Jacobian determinant</dt><dd>{local.jacobian.toPrecision(5)}</dd><dt>Local scale / rotation</dt><dd>{local.scale.toPrecision(5)} / {local.rotation.toPrecision(5)} rad</dd><dt>Conformality</dt><dd>{local.conformal?'Consistent with a conformal point':'Unresolved or nonconformal / critical'}</dd><dt>Step agreement</dt><dd>{local.agreement.toExponential(2)}</dd></dl>:<p>Derivative unavailable near the domain boundary or an undefined point.</p>}
        <small>Finite differences at two step sizes. Values across cuts or sheet-label seams can be misleading.</small>
        {seriesValue&&<p>Series ≈ {complexText(seriesValue)} · absolute error {Math.hypot(seriesValue.re-point.value.re,seriesValue.im-point.value.im).toExponential(3)}</p>}
      </>:<p>Select a point in either plane or on the surface.</p>}</div>
      {mesh?.quality&&<div className="complex-map-card"><h3>Sampling quality</h3><p>{mesh.quality.mode} · {mesh.quality.vertices} vertices · {mesh.quality.excludedCells} cells excluded</p><p>Maximum sampled relative error {mesh.quality.maximumError.toExponential(2)}</p><small>{mesh.quality.budgetLimited?'Refinement reached its depth or vertex budget.':'Requested sampled tolerance reached.'} Estimates do not certify the full surface.</small></div>}
    </>}
    <details data-testid="complex-map-display-details"><summary>Display mesh details</summary>{children}</details>
  </section>;
}
