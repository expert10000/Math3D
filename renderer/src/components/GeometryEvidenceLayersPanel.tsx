import type {GeometryEvidenceField,EvidenceLayerSettings,EvidenceQuantity} from "../geometry/evidenceLayers";
import {EVIDENCE_QUALITY_COLORS,geometryEvidenceProbe} from "../geometry/evidenceLayers";
import {evidenceRange,evidenceValues,EVIDENCE_GRADIENT} from "../geometry/evidenceLayerRendering";
import {keepsDistanceSource,normalizeSurfaceColor,type SurfaceColorConfig,type SurfaceColorMode} from "../geometry/surfaceColorTypes";
import {distanceRouteMeasurements,isPinnedDistanceTarget,pinDistanceRoute,type DistanceRouteMeasurements,type PinnedDistanceRoute} from "../geometry/distanceSourceSession";
import { GeometryDeviationTolerance } from "./GeometryDeviationTolerance";
import "./geometryEvidenceLayers.css";

function DistanceRouteCells({measurements}:{measurements:DistanceRouteMeasurements}) {
  return <><td>{measurements.length.toPrecision(7)}</td><td>{measurements.chord.toPrecision(7)}</td><td>{measurements.detour.toPrecision(7)}</td></>;
}

export function GeometryEvidenceLayersPanel({field:recordedField,settings,onChange,onCompute,busy,error,stale,probeIndex,onProbeIndex,pinnedRoute,onPinRoute,onClearPinnedRoute,references=[]}:{
  field:GeometryEvidenceField|null;settings:EvidenceLayerSettings;onChange:(settings:EvidenceLayerSettings)=>void;onCompute:()=>void;
  busy:boolean;error:string;stale:boolean;probeIndex:number|null;onProbeIndex:(index:number)=>void;references?:{id:string;name:string}[];
  pinnedRoute:PinnedDistanceRoute|null;onPinRoute:()=>void;onClearPinnedRoute:()=>void;
}){
  const field=stale?null:recordedField;
  const probe=field&&probeIndex!==null?geometryEvidenceProbe(field,probeIndex):null;
  const range=field?evidenceRange(field,settings):{min:settings.min,max:settings.max};
  const config=normalizeSurfaceColor(settings.colorBy),isColor=settings.quantity==="color",color=isColor?field?.coloring:null;
  const changeColor=(patch:Partial<SurfaceColorConfig>)=>onChange({...settings,colorBy:{...config,...patch}});
  const hasValues=field&&settings.quantity!=="quality"&&evidenceValues(field,settings.quantity).some(value=>value!==null);
  const rgb=isColor&&config.mode==="normal"&&config.normalMode==="rgb";
  const hasRouteB=!!pinnedRoute&&!!config.targetPoint&&!isPinnedDistanceTarget(pinnedRoute,config.targetPoint);
  const routeB=hasRouteB?distanceRouteMeasurements(color):null;
  const modes:[SurfaceColorMode,string][]=[["normal","Normal direction"],["height","Height along axis"],["distance","Geodesic distance"],["distortion","Parameter distortion"],["thickness","Thickness"],["deviation","Signed reference deviation"],["custom","Custom scalar field"]];
  return <section className="geometry-evidence-panel" data-testid="geometry-evidence-panel" aria-label="Geometry Evidence Layers">
    <header><strong>Color by · Evidence Layers</strong><label><input type="checkbox" checked={settings.enabled} onChange={event=>onChange({...settings,enabled:event.target.checked})}/> Visible</label></header>
    <div className="geometry-evidence-controls"><label>Color by<select aria-label="Quantity" value={isColor?`color:${config.mode}`:settings.quantity} onChange={event=>{
      const value=event.target.value;if(value.startsWith("color:")){const mode=value.slice(6) as SurfaceColorMode;onChange({...settings,enabled:true,quantity:"color",directions:false,colorBy:{...config,mode},rangeMode:mode==="custom"||mode==="deviation"?"symmetric":"auto"});}
      else onChange({...settings,quantity:value as EvidenceQuantity});}}>
      {(["K","H","k1","k2","quality"] as const).map(key=><option key={key} value={key}>{key==="quality"?"Analysis quality":key==="k1"?"k1 · maximum principal curvature":key==="k2"?"k2 · minimum principal curvature":key}</option>)}
      {modes.map(([key,label])=><option key={key} value={`color:${key}`}>{label}</option>)}</select></label>
      {!isColor&&<label><input type="checkbox" checked={settings.directions} onChange={event=>onChange({...settings,directions:event.target.checked})}/> Principal directions</label>}
      <button type="button" disabled={busy} onClick={onCompute}>{busy?"Computing field…":"Compute / refresh field"}</button></div>
    {isColor&&<div data-testid="geometry-color-controls">
      {config.mode==="custom"&&<><label>Formula<input aria-label="Scalar formula" value={config.formula} onChange={e=>changeColor({formula:e.target.value})}/></label>
        <label>Variables<select aria-label="Scalar variables" value={config.variables} onChange={e=>changeColor({variables:e.target.value as "xyz"|"uv"})}><option value="xyz">World x, y, z</option><option value="uv">Source u, v</option></select></label>
        <details><summary>Surface handbook examples</summary><p>Choose the matching surface, then try a field. Formula changes update signs and contours immediately.</p>
          <button type="button" onClick={()=>changeColor({formula:"z-0.5",variables:"xyz",contours:true})}>Sphere · z − 0.5</button>{" "}<button type="button" onClick={()=>changeColor({formula:"x*y",variables:"xyz",contours:true})}>Torus · xy</button>
          <p>A unit sphere with z − 0.5 has a circular zero contour at z = 0.5, radius √3/2. On a torus, xy separates positive and negative quadrants.</p>
          <a href="https://github.com/expert10000/Math3D/blob/main/docs/surface-handbook/surfaces/foundations/geometry-color-by.md" target="_blank" rel="noreferrer">Geometry color fields in the Surface handbook</a></details></>}
      {config.mode==="normal"&&<label>Normal display<select aria-label="Normal display" value={config.normalMode} onChange={e=>changeColor({normalMode:e.target.value as "rgb"|"angle"})}><option value="rgb">RGB components</option><option value="angle">Angle to direction</option></select></label>}
      {(config.mode==="height"||config.mode==="normal"&&config.normalMode==="angle")&&<div className="geometry-evidence-controls">Direction {(["X","Y","Z"] as const).map((axis,i)=><label key={axis}>{axis}<input aria-label={`Color direction ${axis}`} type="number" step="any" value={Number.isFinite(config.axis[i])?config.axis[i]:""} onChange={e=>{const v=[...config.axis] as [number,number,number];v[i]=e.target.value===""?0:Number(e.target.value);changeColor({axis:v});}}/></label>)}</div>}
      {config.mode==="distortion"&&<label>Distortion<select aria-label="Parameter distortion" value={config.distortion} onChange={e=>changeColor({distortion:e.target.value as SurfaceColorConfig["distortion"]})}><option value="u">u directional stretch</option><option value="v">v directional stretch</option><option value="anisotropy">Anisotropy</option><option value="obliqueness">Grid obliqueness</option></select></label>}
      {config.mode==="deviation"&&<>
        <label>Reference<select aria-label="Deviation reference" value={config.referenceId??""} onChange={e=>changeColor({referenceId:e.target.value||null})}><option value="">Select an oriented surface</option>{references.filter(r=>r.id!==settings.sourceId).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
        <GeometryDeviationTolerance field={field} tolerance={settings.deviationTolerance??null}
          onChange={deviationTolerance=>onChange({...settings,deviationTolerance})}/>
      </>}
      {config.mode==="distance"&&<><label>Path solver<select aria-label="Distance path solver" value={config.distanceSolver} onChange={e=>changeColor({distanceSolver:e.target.value as SurfaceColorConfig["distanceSolver"]})}><option value="automatic">Automatic · analytic or smooth source</option><option value="triangles">Continuous display triangles</option><option value="edge-graph">Display edge graph preview</option></select></label>{config.distanceSolver!=="edge-graph"&&<label>Distance detail<select aria-label="Distance detail" value={config.distanceDetail} onChange={e=>changeColor({distanceDetail:e.target.value as "balanced"|"fine"})}><option value="balanced">Balanced</option><option value="fine">High detail</option></select></label>}{config.distanceSolver==="triangles"&&<label><input type="checkbox" checked={config.keepDistanceSource===true} onChange={e=>changeColor({keepDistanceSource:e.target.checked})}/> Keep source</label>}<p data-testid="geometry-distance-instruction">{!config.sourcePoint?"Click the surface to choose the distance source.":!config.targetPoint?"Source set. Click a second point for the path.":keepsDistanceSource(config)?"Source held. Click another destination to compare paths.":"Path set. Click again to start a new pair."}</p><button type="button" onClick={()=>changeColor({sourcePoint:null,targetPoint:null})}>Clear distance points</button></>}
      {!rgb&&<label><input type="checkbox" checked={config.contours} onChange={e=>changeColor({contours:e.target.checked})}/> Equal-value contours · zero in white</label>}
      {!rgb&&config.contours&&<label>Contour detail<select aria-label="Contour detail" value={config.contourDetail} onChange={e=>changeColor({contourDetail:e.target.value as "balanced"|"fine"})}><option value="balanced">Balanced</option><option value="fine">High detail</option></select></label>}
      {config.mode==="thickness"&&<p>Available on a closed, oriented boundary with an identifiable opposite wall. Grey samples have no qualified thickness.</p>}
    </div>}
    {error&&<p role="alert">{error}</p>}
    {stale&&<p className="geometry-evidence-warning" role="status">{isColor?"Source, settings or reference changed. Layer and probe values are withheld while the field refreshes.":"Source or tessellation changed. Layer and probe values are withheld; refresh this field."}</p>}
    {!field&&<p>Compute curvature or inspect a quality map for the selected object. Picking reports a display vertex and its method.</p>}
    {field&&<><p>{field.basis} · source r{field.sourceRevision} · {field.method}</p>
      {!isColor&&<p>k1 ≥ k2 are signed normal curvatures with II = −⟨rᵢⱼ,n⟩. Outward spheres are positive; reversing the normal negates and swaps k1, k2. Boundary and sharp-edge curvature is withheld.</p>}
      {settings.directions&&<p>Principal directions: white = k1, dark = k2. Glyphs follow the local tangent plane.</p>}
      {settings.quantity!=="quality"&&!hasValues&&<p>No qualified display samples. Colours show the quality mask; source-region results may still be available in the report.</p>}
      {settings.quantity!=="quality"&&hasValues&&!rgb&&<><label>Range<select aria-label="Range" value={settings.rangeMode} onChange={event=>onChange({...settings,rangeMode:event.target.value as EvidenceLayerSettings["rangeMode"]})}>
        <option value="auto">Automatic</option><option value="symmetric">Symmetric about zero</option><option value="manual">Manual</option></select></label>
        {settings.rangeMode==="manual"&&<div className="geometry-evidence-range">{(["min","max"] as const).map(key=><label key={key}>{key}<input aria-label={key} type="number" step="any" value={settings[key]} onChange={event=>onChange({...settings,[key]:Number(event.target.value)})}/></label>)}</div>}
        {settings.rangeMode==="manual"&&settings.min>=settings.max&&<p role="alert">Minimum must be smaller than maximum; the display uses a safe fallback range.</p>}
        <div className="geometry-evidence-gradient" style={{background:EVIDENCE_GRADIENT}}/><div className="geometry-evidence-range-label"><span>{range.min.toPrecision(4)}</span><b>{isColor?`${color?.label??config.mode} · ${color?.unit??""}`:`${settings.quantity} · ${settings.quantity==="K"?"1/scene-unit²":"1/scene-unit"}`}</b><span>{range.max.toPrecision(4)}</span></div></>}
      <div className="geometry-evidence-coverage" data-testid="geometry-evidence-coverage">{Object.entries(field.coverage).map(([quality,count])=><span key={quality}><i style={{background:EVIDENCE_QUALITY_COLORS[quality as keyof typeof EVIDENCE_QUALITY_COLORS]}}/>{quality} <b>{(count/field.quality.length*100).toFixed(1)}%</b></span>)}</div>
      {!isColor&&<p className="geometry-evidence-warning">Boundary and sharp-edge values are withheld. Uncertain values are estimates. Principal directions are hidden at umbilics and unreliable vertices.</p>}
      {color&&<div data-testid="geometry-color-details">{color.notes.map(note=><p key={note}>{note}</p>)}
        {color.contourSampling&&<p data-testid="geometry-contour-sampling">{color.contourSampling.method==="adaptive-source"?`Adaptive source contours · ${color.contourSampling.detail==="fine"?"High detail":"Balanced"}`:color.contourSampling.method==="adaptive-triangle"?`Adaptive triangle-surface contours · ${color.contourSampling.detail==="fine"?"High detail":"Balanced"}`:color.method==="triangle-interior-graph-approximation"?"Distance contours · sampled face interiors":"Triangle contours · detail follows display tessellation"}{color.contourSampling.budgetLimited||color.contourSampling.segmentLimitReached?" · incomplete: workload limit":color.contourSampling.depthLimitReached?" · unresolved fine detail":""}</p>}
        {color.smoothPath&&<p data-testid="geometry-smooth-path" role="status">{color.smoothPath.message}</p>}
        {color.continuousPath&&<p data-testid="geometry-continuous-path" role="status">{color.continuousPath.message}</p>}
        {!pinnedRoute&&color.pathLength!==null&&<p data-testid="geometry-color-path-length">{color.smoothPath?.status==="ready"?"Smooth-source refined path":color.continuousPath?.status==="ready"?"Continuous triangle-surface path":color.method.includes("graph-approximation")?(color.method.includes("triangle-interior")?"Triangle-interior preview path":"Edge-graph preview path"):"Surface path"} {color.pathLength.toPrecision(7)} scene-unit · straight chord {color.chordLength?.toPrecision(7)}</p>}
        {!pinnedRoute&&settings.enabled&&pinDistanceRoute(color)&&<button type="button" onClick={onPinRoute}>Pin as A</button>}
        {pinnedRoute&&<div data-testid="geometry-distance-comparison">
          <table className="geometry-evidence-measurements" aria-label="Route comparison in scene units">
            <thead><tr><th scope="col">Route</th><th scope="col">Length</th><th scope="col">Chord</th><th scope="col">Detour</th></tr></thead>
            <tbody>
              <tr data-testid="geometry-distance-route-a"><th scope="row">A · blue</th><DistanceRouteCells measurements={pinnedRoute}/></tr>
              <tr data-testid="geometry-distance-route-b"><th scope="row">B · magenta{routeB&&color.continuousPath?.status!=="ready"&&<small>Preview</small>}</th>
                {routeB?<DistanceRouteCells measurements={routeB}/>:<td colSpan={3}>{!hasRouteB?"Pick a different destination":color.continuousPath?.status==="disconnected"?"Disconnected":busy||(!error&&!color.continuousPath)?"Computing…":"Unavailable"}</td>}
              </tr>
            </tbody>
          </table>
          <button type="button" onClick={onClearPinnedRoute}>Remove A</button>
        </div>}
        {color.markers.map(marker=><p key={marker.label}>{marker.label}{marker.label.startsWith("Largest")?" · magenta marker":""}</p>)}</div>}
      {field.notes.filter(note=>note.startsWith("Box face interiors")).map(note=><p key={note}>{note}</p>)}
      <label>Probe vertex<input aria-label="Evidence probe vertex" type="number" min={0} max={field.quality.length-1} value={probeIndex??0} onChange={event=>onProbeIndex(Math.max(0,Math.min(field.quality.length-1,Math.floor(Number(event.target.value)||0))))}/></label>
      {probe&&!stale&&<div className="geometry-evidence-probe" data-testid="geometry-evidence-probe"><strong>Vertex {probe.index} · {probe.quality}</strong><p>{isColor?(color?.values[probe.index]===null?"Undefined sample; see availability guidance.":"Surface field sample."):probe.reason}</p>
        {isColor?<p>{color?.label}: {rgb&&color?.rgb?`RGB (${color.rgb.slice(probe.index*3,probe.index*3+3).map(v=>v.toFixed(4)).join(", ")})`:(color?.values[probe.index]?.toPrecision(7)??"undefined")} {color?.unit}</p>:<dl>{(["K","H","k1","k2"] as const).map(key=><div key={key}><dt>{key}</dt><dd>{probe[key]===null?"withheld":probe[key]!.toPrecision(6)}</dd></div>)}</dl>}<small>{probe.method} · nearest display vertex, not interpolation</small>{probe.warnings.map(warning=><p key={warning}>{warning}</p>)}</div>}
    </>}
  </section>;
}
