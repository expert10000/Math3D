import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { ComplexMapSweepSpec } from "../math/complexMapSweep";
import type { ComplexMapTaskResult } from "../math/complexMapTasks";
import { type ComplexMapInspector, type ComplexMapLinkedPoint, type MapValue } from "../math/complexMapInspection";
import { complexMapAnalysisKey, complexMapAnalysisSource } from '../math/complexMapAnalysis';

import { COMPLEX_MAP_FEATURE_COLORS, DEFAULT_COMPLEX_MAP_PRESENTATION, type ComplexMapPresentation } from "../math/complexMapPresentation";
import type { ComplexMapFeatures, buildComplexMapFeatureGeometry } from "../math/complexMapFeatures";
import { ComplexMapLegend } from "./ComplexMapLegend";
import { nearestComplexMapHover, ComplexMapHoverScheduler } from '../math/complexMapHover';
import { useComplexMapTask } from "./useComplexMapTask";
import type { useComplexMapPhaseColors } from "./useComplexMapPhaseColors";
import "./complexMapWorkspace.css";
import { ComplexMapWorkbenchPanel, type ComplexMapWorkbenchProps } from './ComplexMapWorkbenchPanel';

type Props = {
  workbenchProps: ComplexMapWorkbenchProps;
  spec: ComplexMapSweepSpec; builtSpec: ComplexMapSweepSpec | null;
  inspector: ComplexMapInspector | null; error: string | null; live: boolean;
  point: ComplexMapLinkedPoint | null; pinned: boolean; current: boolean;
  onChange: (patch: Partial<ComplexMapSweepSpec>) => void;
  onLive: (value: boolean) => void; onBuild: () => void;
  buildState: string; onCancelBuild: () => void;
  colorJob: ReturnType<typeof useComplexMapPhaseColors>;
  onSelect: (point: ComplexMapLinkedPoint | null, pin: boolean) => void;
  onUnpin: () => void; onFrame: (view: "fit" | "iso" | "top" | "front") => void;
  pinStatus: string; presentation: ComplexMapPresentation;
  features: ComplexMapFeatures | null; featureGeometry: ReturnType<typeof buildComplexMapFeatureGeometry> | null;
  onPresentation: (patch: Partial<ComplexMapPresentation>) => void;
};
const fmt = (n: number) => Number.isFinite(n) ? Number(n.toPrecision(5)).toString() : "undefined";
const COMPLEX_LAYER_PRESETS = [
  {
    title: "Phase and planes",
    description: "Follow phase on the surface and match a domain point to its image.",
    tab: "map",
    layers: DEFAULT_COMPLEX_MAP_PRESENTATION,
  },
  {
    title: "Phase and magnitude",
    description: "Read phase hue together with magnitude rings at |w| = 2ᵏ.",
    tab: "map",
    layers: { ...DEFAULT_COMPLEX_MAP_PRESENTATION, magnitudeBands: true, showBranchPoints: false, showCuts: false },
  },
  {
    title: "Zeros, poles and contours",
    description: "Open Contours with zero, pole and branch markers for interpreting the path.",
    tab: "contours",
    layers: { ...DEFAULT_COMPLEX_MAP_PRESENTATION, coloring: "solid" },
  },
  {
    title: "Branch structure",
    description: "Emphasize branch points and cuts on the current Riemann surface.",
    tab: "map",
    riemannOnly: true,
    layers: { ...DEFAULT_COMPLEX_MAP_PRESENTATION, showZeros: false, showPoles: false },
  },
] as const;
const complex = (w: MapValue) => `${fmt(w.re)} ${w.im < 0 ? "−" : "+"} ${fmt(Math.abs(w.im))}i`;

const EMPTY_LINES:MapValue[][]=[];
type PlaneFeature = { kind: "zero" | "pole" | "branch"; value: MapValue; evidence: string };
function LinkedPlane({ name, bounds, lines, point, enabled, pinned, onPick, features, cuts, target, countTarget, approachPoint, extras, tiles, contourComparison }: {
  name: "Z" | "W"; bounds: [number, number, number, number]; lines: MapValue[][];
  point: MapValue | null; enabled: boolean; pinned: boolean;
  onPick: (value: MapValue, pin: boolean) => void;
  features: PlaneFeature[]; cuts: MapValue[][]; target?: MapValue | null;
  countTarget?: MapValue | null;
  approachPoint?: MapValue | null;
  extras?: {points:MapValue[];color:string;dashed?:boolean}[];
  tiles?: {z:MapValue;size:MapValue;error:number}[];
  contourComparison?: ComplexMapTaskResult<'contour-comparison'> | null;
}) {
  const [x0, x1, y0, y1] = bounds;
  const latestPick=useRef({onPick,enabled,pinned});latestPick.current={onPick,enabled,pinned};
  const scheduler=useRef<ComplexMapHoverScheduler|null>(null);
  if(!scheduler.current)scheduler.current=new ComplexMapHoverScheduler(value=>{const state=latestPick.current;if(state.enabled&&!state.pinned)state.onPick(value,false);});
  const scope=JSON.stringify([enabled,pinned,x0,x1,y0,y1]);
  const previousScope=useRef(scope);
  if(previousScope.current!==scope){scheduler.current.cancel();previousScope.current=scope;}
  useEffect(()=>()=>scheduler.current!.cancel(),[]);
  const x = (n: number) => 24 + (n - x0) / (x1 - x0) * 192;
  const y = (n: number) => 216 - (n - y0) / (y1 - y0) * 192;
  const pick = (event: PointerEvent<SVGSVGElement>, pin: boolean) => {
    if (!enabled || (!pin && (pinned || event.buttons))) {scheduler.current!.cancel();return;}
    const rect = event.currentTarget.getBoundingClientRect();
    // The square CSS aspect ratio keeps pointer and SVG coordinates identical.
    const px = (event.clientX - rect.left) / rect.width * 240;
    const py = (event.clientY - rect.top) / rect.height * 240;
    if (px < 24 || px > 216 || py < 24 || py > 216) {scheduler.current!.cancel();return;}
    const value={re:x0+(px-24)/192*(x1-x0),im:y0+(216-py)/192*(y1-y0)};
    if(pin){scheduler.current!.cancel();onPick(value,true);}else scheduler.current!.request(value);
  };
  const geometryGeneration=useRef(0);
  const staticGeometry=useMemo(()=>({generation:++geometryGeneration.current,drawing:<g data-testid={`complex-map-${name.toLowerCase()}-static-geometry`}>
        {tiles?.map((t,i)=><rect key={`tile${i}`} x={Math.min(x(t.z.re-t.size.re/2),x(t.z.re+t.size.re/2))} y={Math.min(y(t.z.im-t.size.im/2),y(t.z.im+t.size.im/2))} width={Math.abs(x(t.size.re)-x(0))+.5} height={Math.abs(y(t.size.im)-y(0))+.5} fill={`hsl(${240*(1-Math.max(0,Math.min(1,(Math.log10(Math.max(1e-6,t.error))+6)/6)))} 85% 55%)`} opacity=".35"/>)}
        {Array.from({ length: 9 }, (_, i) => <g key={i} stroke="#e2e8f0" strokeWidth="0.7"><path d={`M${24 + i * 24} 24V216 M24 ${24 + i * 24}H216`} /></g>)}
        <path d={`M${x(0)} 24V216 M24 ${y(0)}H216`} stroke="#94a3b8" strokeWidth="1" />
        {lines.map((line, i) => {
          let previous: MapValue | null = null;
          const d = line.map((p) => {
            if (!Number.isFinite(p.re) || !Number.isFinite(p.im)) { previous = null; return ""; }
            const split = !previous || Math.hypot(x(p.re) - x(previous.re), y(p.im) - y(previous.im)) > 80;
            previous = p; return `${split ? "M" : "L"}${x(p.re).toFixed(2)},${y(p.im).toFixed(2)}`;
          }).join(" ");
          return <path key={i} d={d} fill="none" stroke={i % 2 ? "#d97706" : "#0284c7"} strokeWidth="1.1" />;
        })}
        {extras?.map((line,i)=><path key={`extra${i}`} data-testid={`complex-map-${name.toLowerCase()}-lab-path`} d={line.points.map((p,k)=>`${k?'L':'M'}${x(p.re)},${y(p.im)}`).join(' ')} fill="none" stroke={line.color} strokeWidth="2.5" strokeDasharray={line.dashed?'4 3':undefined} opacity={contourComparison ? .35 : undefined}/>)}
        {contourComparison && (['a', 'b'] as const).map(side => {
          const points = contourComparison[side].path;
          if (!points.length) return null;
          const first = points[0];
          const isA = side === 'a';
          const color = isA ? '#155e75' : '#6d28d9';
          return <g key={side} data-testid={`complex-map-z-comparison-path-${side}`} pointerEvents="none">
            <path d={points.map((p, index) => `${index ? 'L' : 'M'}${x(p.re).toFixed(2)},${y(p.im).toFixed(2)}`).join(' ')}
              fill="none" stroke={color} strokeWidth="2.5" strokeDasharray={isA ? undefined : '5 3'} />
            <text x={x(first.re) + (isA ? -4 : 4)} y={y(first.im) + (isA ? -5 : 11)} textAnchor={isA ? 'end' : 'start'}
              fill={color} stroke="white" strokeWidth="2.5" paintOrder="stroke" fontSize="11" fontWeight="bold">{side.toUpperCase()}</text>
          </g>;
        })}
        <g pointerEvents="none" data-testid={`complex-map-${name.toLowerCase()}-features`}>
          {cuts.map((line, i) => <path key={`cut-${i}`} d={line.map((p, k) => `${k ? "L" : "M"}${x(p.re)},${y(p.im)}`).join(" ")} fill="none" stroke={COMPLEX_MAP_FEATURE_COLORS.cut} strokeWidth="2" strokeDasharray="4 2" />)}
          {features.map((feature, i) => <g key={i} data-feature-kind={feature.kind} transform={`translate(${x(feature.value.re)},${y(feature.value.im)})`} stroke={COMPLEX_MAP_FEATURE_COLORS[feature.kind]} strokeWidth="2" fill="white">
            <title>{feature.kind} · {feature.evidence}</title>
            {feature.kind === "zero" ? <circle r="4" /> : feature.kind === "pole" ? <path d="M-5 -5L5 5M-5 5L5 -5" /> : <path d="M0 -6L6 0L0 6L-6 0Z" />}
          </g>)}
        </g>
  </g>}),[name,x0,x1,y0,y1,lines,features,cuts,extras,tiles,contourComparison]);
  const visible = point && x(point.re) >= 24 && x(point.re) <= 216 && y(point.im) >= 24 && y(point.im) <= 216;
  const countTargetVisible = countTarget && countTarget.re >= x0 && countTarget.re <= x1 && countTarget.im >= y0 && countTarget.im <= y1;
  const approachVisible = approachPoint && approachPoint.re >= x0 && approachPoint.re <= x1 && approachPoint.im >= y0 && approachPoint.im <= y1;
  return <figure className="complex-map-plane">
    <figcaption>{name === "Z" ? "Z-plane · domain" : "W-plane · image"}{contourComparison && " · A solid, B dashed"}{countTargetVisible && " · diamond marks count target"}{approachVisible && " · square marks boundary approach"}</figcaption>
    <svg data-testid={`complex-map-${name.toLowerCase()}-plane`} data-static-generation={staticGeometry.generation} viewBox="0 0 240 240" role="img" aria-label={`${name}-plane linked inspection`}
      onPointerLeave={()=>scheduler.current!.cancel()} onPointerCancel={()=>scheduler.current!.cancel()} onPointerMove={(e) => pick(e, false)} onPointerDown={(e) => { if (e.button === 0) pick(e, true); }}>
      <defs><clipPath id={`complex-map-${name}-clip`}><rect x="24" y="24" width="192" height="192" /></clipPath></defs>
      <rect x="24" y="24" width="192" height="192" fill="var(--panel, #fff)" stroke="#cbd5e1" />
      <g clipPath={`url(#complex-map-${name}-clip)`}>
        {staticGeometry.drawing}
          {target && <circle data-testid="complex-map-inverse-target" cx={x(target.re)} cy={y(target.im)} r="9" fill="none" stroke="#db2777" strokeDasharray="2 2" />}
        {countTargetVisible && <g data-testid="complex-map-preimage-target" pointerEvents="none"
          transform={`translate(${x(countTarget.re)},${y(countTarget.im)})`}>
          <title>{`Preimage count target ${complex(countTarget)}`}</title>
          <path d="M0 -7L7 0L0 7L-7 0Z" fill="#fffbeb" stroke="#b45309" strokeWidth="2" />
        </g>}
        {approachVisible && <g data-testid={`complex-map-${name.toLowerCase()}-boundary-approach`} pointerEvents="none"
          data-re={approachPoint.re} data-im={approachPoint.im}>
          <title>{`Sampled boundary approach ${complex(approachPoint)}`}</title>
          {countTargetVisible && <line x1={x(approachPoint.re)} y1={y(approachPoint.im)}
            x2={x(countTarget.re)} y2={y(countTarget.im)} stroke="#0f766e" strokeWidth="1.5" strokeDasharray="3 2" />}
          <rect x={x(approachPoint.re) - 8} y={y(approachPoint.im) - 8} width="16" height="16"
            fill="none" stroke="#0f766e" strokeWidth="2" />
        </g>}
        {visible && <g data-testid={`complex-map-${name.toLowerCase()}-marker`}><circle cx={x(point.re)} cy={y(point.im)} r="5" fill="#db2777" stroke="white" strokeWidth="2" /><path d={`M${x(point.re) - 9} ${y(point.im)}h18 M${x(point.re)} ${y(point.im) - 9}v18`} stroke="#db2777" /></g>}
      </g>
      <g fill="currentColor" fontSize="10"><text x="24" y="231">{fmt(x0)}</text><text x="216" y="231" textAnchor="end">{fmt(x1)}</text><text x="22" y="18">{fmt(y1)}i</text><text x="22" y="211" textAnchor="end">{fmt(y0)}i</text><text x="217" y="18" textAnchor="end">Re({name.toLowerCase()})</text></g>
    </svg>
    {point && !visible && <small>Selected point lies outside this view.</small>}
    {countTarget && !countTargetVisible && <small data-testid="complex-map-preimage-target-offscreen">Preimage count target lies outside this view.</small>}
    {approachPoint && !approachVisible && <small>Sampled boundary approach lies outside this view.</small>}
  </figure>;
}

export function ComplexMapWorkspacePanel(props: Props) {
  const { spec, builtSpec, inspector, point, pinned, current, onChange, onSelect } = props;
  const [probeU, setProbeU] = useState("0.5"), [probeV, setProbeV] = useState("0.5");
  const [probeMessage, setProbeMessage] = useState("");
  const [targetRe, setTargetRe] = useState("1"), [targetIm, setTargetIm] = useState("0");
  const [allSheets, setAllSheets] = useState(true);
  const [inverseTarget, setInverseTarget] = useState<MapValue|null>(null);
  const mathKey = complexMapAnalysisKey(spec);
  const inverseSource=builtSpec?{...complexMapAnalysisSource(builtSpec),sheetMode:builtSpec.sheetMode}:null;
  const inverseCurrent=builtSpec&&mathKey===complexMapAnalysisKey(builtSpec)&&spec.sheetMode===builtSpec.sheetMode;
  const inverseJob=useComplexMapTask(inverseCurrent&&inverseSource&&inverseTarget?{kind:'inverse',spec:inverseSource,target:inverseTarget,allSheets}:null);
  const inverse=inverseJob.value;
  const appliedInverse=useRef<typeof inverse>(null);
  useEffect(()=>{
    if(!inverse){appliedInverse.current=null;return;}
    if(!current||appliedInverse.current===inverse)return;
    appliedInverse.current=inverse;
    const candidate=inverse.solutions[0];
    const selected=candidate?inspector?.evaluate(candidate.u,candidate.v,candidate.sheet,'w'):null;
    onSelect(selected?{...selected,inverse:candidate.inverse}:null,true);
  },[inverse,current,inspector,onSelect]);
  useEffect(() => { setInverseTarget(null); setProbeMessage(""); }, [mathKey, spec.sheetMode, allSheets]);
  useEffect(() => { if (point) { setProbeMessage(""); if (point.source === 'surface') setInverseTarget(null); } }, [point]);
  const gridJob=useComplexMapTask(current&&builtSpec?{kind:'grid',spec:builtSpec}:null);
  const grid=gridJob.value??{zLines:EMPTY_LINES,wLines:EMPTY_LINES,candidates:[],extent:3,hoverIndex:null};
  const approach = props.workbenchProps.workbench.boundaryApproach.value?.closest;
  const chooseZ = (value: MapValue, pin: boolean) => { if(pin&&props.workbenchProps.workbench.planeAction(value))return; setInverseTarget(null); onSelect(inspector?.evaluate(value.re, value.im) ?? null, pin); };
  const solveW = (target: MapValue) => {
    if (!builtSpec || !current || ![target.re, target.im].every(Number.isFinite)) return;
    if (inverseTarget?.re === target.re && inverseTarget.im === target.im) inverseJob.retry();
    setInverseTarget(target); setTargetRe(String(target.re)); setTargetIm(String(target.im));
  };
  const selectInverseCandidate = (candidate: ComplexMapLinkedPoint | null) => {
    if (!candidate) return;
    const updated = inspector?.evaluate(candidate.u, candidate.v, candidate.sheet, "w");
    if (updated) onSelect({ ...updated, inverse: candidate.inverse }, true);
  };
  const chooseW = (target: MapValue, pin: boolean) => {
    if (!inspector || !builtSpec) return;
    if (pin) { solveW(target); return; }
    setInverseTarget(null);
    const found=grid.hoverIndex?nearestComplexMapHover(grid.hoverIndex,target):null;
    const best=found?grid.candidates[found.sample]:null;
    onSelect(best&&found?{...best,source:'w',inverse:{target,residual:found.distance,converged:false,iterations:0}}:null,false);
  };
  const numeric = (key: keyof ComplexMapSweepSpec, label: string, min?: number, max?: number, step = 0.1) => <label>{label}<input type="number" aria-label={label} value={spec[key] as number} min={min} max={max} step={step} onChange={(e) => {
    if (!e.target.value.trim()) return;
    let value = Number(e.target.value); if (!Number.isFinite(value)) return;
    if (min != null) value = Math.max(min, value); if (max != null) value = Math.min(max, value);
    if (step === 1) value = Math.round(value);
    onChange({ [key]: value });
  }} /></label>;
  const boundsSpec = builtSpec ?? spec;
  const zCenterU = (boundsSpec.uMin + boundsSpec.uMax) / 2, zCenterV = (boundsSpec.vMin + boundsSpec.vMax) / 2;
  const zHalf = Math.max(Math.abs(boundsSpec.uMax - boundsSpec.uMin), Math.abs(boundsSpec.vMax - boundsSpec.vMin)) / 2 * 1.08 || 1;
  const visibleFeatures = useMemo(()=>(props.features?.points??[]).filter(p=>p.kind==='zero'?props.presentation.showZeros:p.kind==='pole'?props.presentation.showPoles:props.presentation.showBranchPoints),[props.features,props.presentation.showZeros,props.presentation.showPoles,props.presentation.showBranchPoints]);
  const zFeatures = useMemo<PlaneFeature[]>(()=>visibleFeatures.map(p=>({kind:p.kind,value:p.z,evidence:p.evidence})),[visibleFeatures]);
  const wFeatures = useMemo<PlaneFeature[]>(()=>visibleFeatures.flatMap(p=>{
    if(p.kind==='pole')return [];
    const sample=inspector?.evaluate(p.z.re,p.z.im);
    return sample?[{kind:p.kind,value:sample.value,evidence:p.evidence}]:[];
  }),[visibleFeatures,inspector]);
  return <section className="complex-map-workspace" data-testid="complex-map-controls" aria-label="Complex map controls">
    <header><span>COMPLEX ANALYSIS</span><h2>Complex map</h2><p>Explore a function across its domain, image, and 3D surface.</p></header>
    <div className="complex-map-card">
      <div className="complex-map-row"><strong>Function</strong><select aria-label="Map input" value={spec.inputMode} onChange={(e) => onChange({ inputMode: e.target.value as "fz" | "reim" })}><option value="fz">Direct f(z)</option><option value="reim">Re / Im components</option></select></div>
      {spec.algebraicEquation && <p>Active equation: {spec.algebraicEquation} · edit in Algebraic, or enter f(z) to return.</p>}
      {spec.inputMode === "fz" ? <label>{spec.mapMode === "riemann" ? "p(z) =" : "f(z) ="}<input aria-label="Complex map function" value={spec.fExpr} onChange={(e) => onChange({ fExpr: e.target.value, algebraicEquation:undefined })} /></label> : <div className="complex-map-fields"><label>Re(w)<input aria-label="Complex map real expression" value={spec.reExpr} onChange={(e) => onChange({ reExpr: e.target.value })} /></label><label>Im(w)<input aria-label="Complex map imaginary expression" value={spec.imExpr} onChange={(e) => onChange({ imExpr: e.target.value })} /></label></div>}
      <div className="complex-map-row">{["z^2", "1/z", "exp(z)", "sin(z)"].map((expr) => <button key={expr} type="button" onClick={() => onChange({ algebraicEquation:undefined, inputMode: "fz", fExpr: expr, mapMode: "standard" })}>{expr}</button>)}</div>
      <div className="complex-map-fields">{numeric("uMin", "Re(z) min")}{numeric("uMax", "Re(z) max")}{numeric("vMin", "Im(z) min")}{numeric("vMax", "Im(z) max")}</div>
      <div className="complex-map-row"><button type="button" onClick={props.onBuild}>Build surface</button><label className="complex-map-check"><input type="checkbox" checked={props.live} onChange={(e) => props.onLive(e.target.checked)} />Live update</label></div>
      {props.buildState==='running'&&<p role="status" data-testid="complex-map-mesh-job">Building surface… <button type="button" onClick={props.onCancelBuild}>Cancel surface build</button></p>}
      {props.buildState==='cancelled'&&<p role="status">Surface build cancelled. Use Build surface to retry.</p>}
      {props.error && <p role="alert" className="complex-map-error">{props.error}</p>}
      <p data-testid="complex-map-build-status" role="status">{current ? "Surface matches controls" : "Controls changed · rebuild required"}</p>
    </div>
    <section className="complex-map-card" aria-labelledby="complex-map-layer-presets-title" data-testid="complex-map-layer-presets">
      <header>
        <span>ANALYSIS</span>
        <h3 id="complex-map-layer-presets-title">Layer presets</h3>
      </header>
      <div className="complex-map-layer-presets">
        {COMPLEX_LAYER_PRESETS.filter(preset => !("riemannOnly" in preset) || spec.mapMode === "riemann").map(preset => {
          const active = current && !props.workbenchProps.showError && props.workbenchProps.workbench.tab === preset.tab &&
            (Object.keys(preset.layers) as (keyof ComplexMapPresentation)[]).every(key => props.presentation[key] === preset.layers[key]);
          return <button key={preset.title} type="button" disabled={!current} aria-pressed={active} onClick={() => {
            props.onPresentation(preset.layers);
            props.workbenchProps.onShowError(false);
            props.workbenchProps.workbench.setTab(preset.tab);
          }}>
            <strong>{preset.title}</strong>
            <small>{preset.description}</small>
          </button>;
        })}
      </div>
    </section>
    <ComplexMapWorkbenchPanel {...props.workbenchProps} onSelectContourPreimage={candidate => {
      if (!current) return;
      setInverseTarget(null);
      selectInverseCandidate(candidate);
    }}/>
    <div className="complex-map-card" data-testid="complex-map-appearance">
      <div className="complex-map-row"><strong>Color & mathematical overlays</strong><select aria-label="Complex map coloring" value={props.presentation.coloring} onChange={(e) => props.onPresentation({ coloring: e.target.value as "phase" | "solid" })}><option value="phase">Phase · arg(w)</option><option value="solid">Solid</option></select></div>
      {props.presentation.coloring==='phase'&&<div role="status" data-testid="complex-map-color-status" data-state={props.colorJob.state}>Phase colors: {props.colorJob.state}
        {props.colorJob.state==='running'&&<button type="button" onClick={props.colorJob.cancel}>Cancel phase colors</button>}
        {['error','cancelled'].includes(props.colorJob.state)&&<button type="button" onClick={props.colorJob.retry}>Retry phase colors</button>}
        {props.colorJob.error&&<p>{props.colorJob.error}</p>}
      </div>}
      <label className="complex-map-check"><input aria-label="Magnitude bands" type="checkbox" checked={props.presentation.magnitudeBands} disabled={props.presentation.coloring !== "phase"} onChange={(e) => props.onPresentation({ magnitudeBands: e.target.checked })} />Magnitude bands · |w| = 2ᵏ</label>
      {props.presentation.coloring === "phase" && <ComplexMapLegend bands={props.presentation.magnitudeBands} />}
      <div className="complex-map-row">{([['showZeros', 'Zeros'], ['showPoles', 'Poles'], ['showBranchPoints', 'Branch points'], ['showCuts', 'Branch cuts']] as const).map(([key, label]) => <label className="complex-map-check" key={key}><input aria-label={`Show ${label.toLowerCase()}`} type="checkbox" checked={props.presentation[key]} onChange={(e) => props.onPresentation({ [key]: e.target.checked })} />{label}</label>)}</div>
      <div className="complex-map-feature-key"><span style={{ color: COMPLEX_MAP_FEATURE_COLORS.zero }}>○ zero</span><span style={{ color: COMPLEX_MAP_FEATURE_COLORS.pole }}>× pole</span><span style={{ color: COMPLEX_MAP_FEATURE_COLORS.branch }}>◇ branch point</span><span style={{ color: COMPLEX_MAP_FEATURE_COLORS.cut }}>┄ cut banks</span></div>
      <details data-testid="complex-map-feature-summary"><summary>Feature estimates · {props.features?.points.length ?? 0} {(props.features?.points.length ?? 0) === 1 ? "point" : "points"}</summary>
        {(props.features?.points ?? []).map((p, i) => <p key={i}>{p.kind} at {complex(p.z)}{p.order ? ` · order ${p.order}` : ""}<small>{p.evidence}</small></p>)}
        {props.features?.notes.map(note => <small key={note}>{note}</small>)}
        <small>Poles have no finite image. Colored 3D rims mark finite neighborhoods of undefined points.</small>
      </details>
    </div>
    <div className="complex-map-card" data-testid="complex-map-linked-inspector">
      <div className="complex-map-row"><strong>Linked point</strong><span>{pinned ? "Pinned" : "Hover to inspect"}</span><button type="button" onClick={props.onUnpin} disabled={!pinned}>Unpin point</button><button type="button" onClick={() => onSelect(null, false)}>Clear point</button></div>
      <div role="status" data-testid="complex-map-grid-status" data-state={gridJob.state}>Plane grids: {gridJob.state}
        {gridJob.state==='running'&&<button type="button" onClick={gridJob.cancel}>Cancel plane grids</button>}
        {['error','cancelled'].includes(gridJob.state)&&<button type="button" onClick={gridJob.retry}>Retry plane grids</button>}
        {gridJob.error&&<p>{gridJob.error}</p>}
      </div>
      <small>Plane grids show sheet {inspector ? inspector.activeSheet + 1 : 1}. Hover to preview; click to pin. A W-plane click refines inverse candidates and lists alternatives.</small>
      {props.pinStatus && <small role="status" data-testid="complex-map-pin-status">{props.pinStatus}</small>}
      <div className="complex-map-plane-pair">
        <LinkedPlane name="Z" approachPoint={approach?.z} extras={props.workbenchProps.workbench.visuals.zLines} contourComparison={props.workbenchProps.workbench.contourComparison.value} tiles={props.workbenchProps.workbench.errorTiles} bounds={[zCenterU - zHalf, zCenterU + zHalf, zCenterV - zHalf, zCenterV + zHalf]} lines={grid.zLines} point={point ? { re: point.u, im: point.v } : null} enabled={current} pinned={pinned} onPick={chooseZ} features={zFeatures} cuts={props.presentation.showCuts ? props.features?.cuts ?? EMPTY_LINES : EMPTY_LINES} />
        <LinkedPlane name="W" approachPoint={approach?.w} extras={props.workbenchProps.workbench.visuals.wLines} bounds={[-grid.extent, grid.extent, -grid.extent, grid.extent]} lines={grid.wLines} point={point?.value ?? null} enabled={current&&gridJob.state==='ready'} pinned={pinned} onPick={chooseW} features={wFeatures} cuts={props.featureGeometry?.wCuts ?? EMPTY_LINES} target={inverseTarget} countTarget={props.workbenchProps.workbench.preimageTarget} />
      </div>
      <div className="complex-map-fields"><label>Probe Re(z)<input aria-label="Probe real coordinate" type="number" value={probeU} onChange={(e) => setProbeU(e.target.value)} /></label><label>Probe Im(z)<input aria-label="Probe imaginary coordinate" type="number" value={probeV} onChange={(e) => setProbeV(e.target.value)} /></label></div>
      <button type="button" disabled={!current} onClick={() => {
        setInverseTarget(null); const next = probeU.trim() && probeV.trim() ? inspector?.evaluate(Number(probeU), Number(probeV)) : null;
        setProbeMessage(next ? "" : "Choose a finite point inside the domain, away from poles."); onSelect(next || null, true);
      }}>Inspect coordinates</button>
      {probeMessage && <p role="status">{probeMessage}</p>}
      {point ? <dl data-testid="complex-map-point-values" data-source={point.source} data-u={point.u} data-v={point.v} data-sheet={point.sheet}>
        <dt>z</dt><dd>{complex({ re: point.u, im: point.v })}</dd><dt>w</dt><dd>{complex(point.value)}</dd><dt>|w| · arg(w)</dt><dd>{fmt(Math.hypot(point.value.re, point.value.im))} · {Math.hypot(point.value.re, point.value.im) === 0 ? "undefined at zero" : `${fmt(Math.atan2(point.value.im, point.value.re))} rad`}</dd><dt>Sheet</dt><dd>{point.sheet + 1}{inspector ? ` / ${inspector.count}` : ""}</dd><dt>3D display w</dt><dd>{complex(point.displayed)}{point.clipped ? " · clipped" : ""}</dd><dt>Selected in</dt><dd>{point.source === "surface" ? "3D surface" : `${point.source.toUpperCase()}-plane`}{point.source === "w" ? point.inverse?.converged ? " · refined numerical preimage" : " · sampled preimage" : ""}</dd>
        {point.inverse && <><dt>Inverse residual</dt><dd data-testid="complex-map-inverse-residual">{point.inverse.residual.toExponential(3)} · {point.inverse.converged ? "converged" : "approximate"}</dd></>}
      </dl> : <p>No point selected.</p>}
      <details open={inverseTarget != null || inverse != null}><summary>Find preimages of w</summary>
        <div className="complex-map-fields"><label>Target Re(w)<input aria-label="Inverse target real" type="number" value={targetRe} onChange={(e) => setTargetRe(e.target.value)} /></label><label>Target Im(w)<input aria-label="Inverse target imaginary" type="number" value={targetIm} onChange={(e) => setTargetIm(e.target.value)} /></label></div>
        <label className="complex-map-check"><input type="checkbox" checked={allSheets} onChange={(e) => setAllSheets(e.target.checked)} />Search all visible sheets</label>
        <button type="button" disabled={!current || !targetRe.trim() || !targetIm.trim()} onClick={() => solveW({ re: Number(targetRe), im: Number(targetIm) })}>Find preimages</button>
        <div role="status" data-testid="complex-map-inverse-status" data-state={inverseJob.state}>Preimage search: {inverseJob.state}
          {inverseJob.state==='running'&&<button type="button" onClick={inverseJob.cancel}>Cancel preimage search</button>}
          {['error','cancelled'].includes(inverseJob.state)&&<button type="button" onClick={inverseJob.retry}>Retry preimage search</button>}
          {inverseJob.error&&<p>{inverseJob.error}</p>}
        </div>
        {inverse && <div data-testid="complex-map-inverse-results">
          <p>{inverse.solutions.length ? `${inverse.solutions.length} converged numerical ${inverse.solutions.length === 1 ? "candidate" : "candidates"}` : "No converged preimage found"}{inverse.limited ? " · search budget reached" : ""}</p>
          {inverse.precisionLimited && !inverse.solutions.length && <p>The samples cannot resolve an isolated preimage at floating-point precision.</p>}
          <small>Bounded search in this domain · tolerance {inverse.tolerance.toExponential(1)} · not guaranteed exhaustive.</small>
          {inverse.solutions.map((p, i) => <button type="button" data-testid="complex-map-inverse-candidate" key={i} disabled={!current} onClick={() => selectInverseCandidate(p)}>z = {complex({ re: p.u, im: p.v })} · sheet {p.sheet + 1} · residual {p.inverse!.residual.toExponential(1)}{p.positionUncertainty !== undefined && ` · estimated position uncertainty ${p.positionUncertainty.toExponential(1)}`}</button>)}
          {!inverse.solutions.length && inverse.approximation && <button type="button" disabled={!current} onClick={() => selectInverseCandidate(inverse.approximation)}>Inspect nearest approximation · residual {inverse.approximation.inverse!.residual.toExponential(2)}</button>}
        </div>}
      </details>
    </div>
    <div className="complex-map-card">
      <strong>Surface view</strong>
      <label>Representation<select aria-label="Complex map representation" value={spec.outputMode} onChange={(e) => onChange({ outputMode: e.target.value as ComplexMapSweepSpec["outputMode"] })}><option value="sweep">Sweep · (axis, Re w, Im w)</option><option value="re">Re(w) height</option><option value="im">Im(w) height</option><option value="both">Re + Im heights</option></select></label>
      <div className="complex-map-fields"><label>Domain axis<select aria-label="Complex map domain axis" value={spec.sweepAxis} onChange={(e) => onChange({ sweepAxis: e.target.value as "u" | "v" })}><option value="u">u = Re(z)</option><option value="v">v = Im(z)</option></select></label>{numeric("wScale", "Value scale", 0.05, 10, 0.05)}</div>
      <input type="range" aria-label="Complex map value scale slider" min="0.05" max="10" step="0.05" value={Math.max(0.05, Math.min(10, spec.wScale))} onChange={(e) => onChange({ wScale: Number(e.target.value) })} />
      <div className="complex-map-row">{([['fit', 'Fit surface'], ['iso', 'Isometric'], ['top', 'Top'], ['front', 'Front']] as const).map(([view, label]) => <button type="button" key={view} onClick={() => props.onFrame(view)} disabled={!builtSpec}>{label}</button>)}</div>
      <small>Fits on entry; live edits preserve your camera.</small>
      <details><summary>Sheets, sampling & clipping</summary><div className="complex-map-fields">
        <label>Map model<select aria-label="Complex map model" value={spec.mapMode} onChange={(e) => onChange({ mapMode: e.target.value as "standard" | "riemann" })}><option value="standard">w = f(z)</option><option value="riemann">wᵏ = p(z)</option></select></label>
        {spec.mapMode === "riemann" && <>{numeric("sheetCount", "Sheet count", 2, 12, 1)}<label>Visible sheets<select aria-label="Visible sheets" value={spec.sheetMode} onChange={(e) => onChange({ sheetMode: e.target.value as "all" | "single" })}><option value="all">All sheets</option><option value="single">Active sheet</option></select></label>{numeric("sheetIndex", "Active sheet (0-based)", 0, spec.sheetCount - 1, 1)}{numeric("branchCutAngle", "Cut rotation (radians)", -Math.PI, Math.PI)}</>}
        {numeric("nu", "Samples u", 12, 200, 1)}{numeric("nv", "Samples v", 12, 200, 1)}
        <label className="complex-map-check"><input type="checkbox" checked={spec.clampAbs != null} onChange={(e) => onChange({ clampAbs: e.target.checked ? 4 : null })} />Clip displayed |w|</label>
        {spec.clampAbs != null && numeric("clampAbs", "Display magnitude limit", 0.1, 1000)}
      </div></details>
    </div>
  </section>;
}
