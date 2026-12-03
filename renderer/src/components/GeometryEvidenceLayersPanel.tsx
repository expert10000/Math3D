import type {GeometryEvidenceField,EvidenceLayerSettings,EvidenceQuantity} from "../geometry/evidenceLayers";
import {EVIDENCE_QUALITY_COLORS,geometryEvidenceProbe} from "../geometry/evidenceLayers";
import {evidenceRange,EVIDENCE_GRADIENT} from "../geometry/evidenceLayerRendering";
import "./geometryEvidenceLayers.css";
export function GeometryEvidenceLayersPanel({field,settings,onChange,onCompute,busy,error,stale,probeIndex,onProbeIndex}:{
  field:GeometryEvidenceField|null;settings:EvidenceLayerSettings;onChange:(settings:EvidenceLayerSettings)=>void;onCompute:()=>void;
  busy:boolean;error:string;stale:boolean;probeIndex:number|null;onProbeIndex:(index:number)=>void}){
  const probe=field&&probeIndex!==null?geometryEvidenceProbe(field,probeIndex):null;
  const range=field?evidenceRange(field,settings):{min:settings.min,max:settings.max};
  const hasValues=field&&settings.quantity!=="quality"&&field[settings.quantity].some(value=>value!==null);
  return <section className="geometry-evidence-panel" data-testid="geometry-evidence-panel" aria-label="Geometry Evidence Layers">
    <header><strong>Evidence Layers</strong><label><input type="checkbox" checked={settings.enabled} onChange={event=>onChange({...settings,enabled:event.target.checked})}/> Visible</label></header>
    <div className="geometry-evidence-controls"><label>Quantity<select aria-label="Quantity" value={settings.quantity} onChange={event=>onChange({...settings,quantity:event.target.value as EvidenceQuantity})}>
      {(["K","H","k1","k2","quality"] as const).map(key=><option key={key} value={key}>{key==="quality"?"Analysis quality":key}</option>)}</select></label>
      <label><input type="checkbox" checked={settings.directions} onChange={event=>onChange({...settings,directions:event.target.checked})}/> Principal directions</label>
      <button type="button" disabled={busy} onClick={onCompute}>{busy?"Computing field…":"Compute / refresh field"}</button></div>
    {error&&<p role="alert">{error}</p>}
    {stale&&<p className="geometry-evidence-warning" role="status">Source or tessellation changed. Layer and probe values are withheld; refresh this field.</p>}
    {!field&&<p>Compute curvature or inspect a quality map for the selected object. Picking reports a display vertex and its method.</p>}
    {field&&<><p>{field.basis} · source r{field.sourceRevision} · {field.method}</p>
      {settings.directions&&<p>Principal directions: white = k1, dark = k2. Glyphs follow the local tangent plane.</p>}
      {settings.quantity!=="quality"&&!hasValues&&<p>No qualified display samples. Colours show the quality mask; source-region results may still be available in the report.</p>}
      {settings.quantity!=="quality"&&hasValues&&<><label>Range<select aria-label="Range" value={settings.rangeMode} onChange={event=>onChange({...settings,rangeMode:event.target.value as EvidenceLayerSettings["rangeMode"]})}>
        <option value="auto">Automatic</option><option value="symmetric">Symmetric about zero</option><option value="manual">Manual</option></select></label>
        {settings.rangeMode==="manual"&&<div className="geometry-evidence-range">{(["min","max"] as const).map(key=><label key={key}>{key}<input aria-label={key} type="number" step="any" value={settings[key]} onChange={event=>onChange({...settings,[key]:Number(event.target.value)})}/></label>)}</div>}
        {settings.rangeMode==="manual"&&settings.min>=settings.max&&<p role="alert">Minimum must be smaller than maximum; the display uses a safe fallback range.</p>}
        <div className="geometry-evidence-gradient" style={{background:EVIDENCE_GRADIENT}}/><div className="geometry-evidence-range-label"><span>{range.min.toPrecision(4)}</span><b>{settings.quantity} · {settings.quantity==="K"?"1/scene-unit²":"1/scene-unit"}</b><span>{range.max.toPrecision(4)}</span></div></>}
      <div className="geometry-evidence-coverage" data-testid="geometry-evidence-coverage">{Object.entries(field.coverage).map(([quality,count])=><span key={quality}><i style={{background:EVIDENCE_QUALITY_COLORS[quality as keyof typeof EVIDENCE_QUALITY_COLORS]}}/>{quality} <b>{(count/field.quality.length*100).toFixed(1)}%</b></span>)}</div>
      <p className="geometry-evidence-warning">Boundary and sharp-edge values are withheld. Uncertain values are estimates. Principal directions are hidden at umbilics and unreliable vertices.</p>
      {field.notes.filter(note=>note.startsWith("Box face interiors")).map(note=><p key={note}>{note}</p>)}
      <label>Probe vertex<input aria-label="Evidence probe vertex" type="number" min={0} max={field.quality.length-1} value={probeIndex??0} onChange={event=>onProbeIndex(Math.max(0,Math.min(field.quality.length-1,Math.floor(Number(event.target.value)||0))))}/></label>
      {probe&&!stale&&<div className="geometry-evidence-probe" data-testid="geometry-evidence-probe"><strong>Vertex {probe.index} · {probe.quality}</strong><p>{probe.reason}</p>
        <dl>{(["K","H","k1","k2"] as const).map(key=><div key={key}><dt>{key}</dt><dd>{probe[key]===null?"withheld":probe[key]!.toPrecision(6)}</dd></div>)}</dl><small>{probe.method} · nearest display vertex, not interpolation</small>{probe.warnings.map(warning=><p key={warning}>{warning}</p>)}</div>}
    </>}
  </section>;
}
