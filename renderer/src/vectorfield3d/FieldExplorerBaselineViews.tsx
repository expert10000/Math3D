import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { FieldRectangleCorner } from "./FieldRectangleCorner";
import { FieldRegionControls, type StudyActions } from "./FieldRegionControls";
import { brushLine, regionRecipe, returnToRegion } from "./FieldTransect";
import { FIELD_REGION, projectVectorField3DComparisonStatus, vectorField3DComparisonTransferKey, overlapSlices, type FieldRegionRecipe, defaultVectorField3DWorkspace, fieldExplorerWorkflow, type FieldExplorerDifferenceSettings,
  type Math3DProject, type VectorField3DDocument, type VectorField3DComparisonTransfers } from "@math3d/core";
import { VectorField3DSliceView } from "./VectorField3DSliceView";
import { fieldExplorerBaselineSlices } from "./fieldExplorerBaselineSlices";
import { loadVerifiedVectorFieldTransfer, SCIENTIFIC_FIELD_REVERIFY_EVENT } from "./loadVerifiedVectorFieldTransfer";
import { fieldExplorerDifferenceSlice, fieldExplorerDifferenceProbe } from "./fieldExplorerDifferenceSlice";
import { analyzeDifference, defaultPolicy } from "./fieldDifferenceAnalysis";
import { DifferenceControls } from "./DifferenceControls";
import { FieldExplorerDifferenceView } from "./FieldExplorerDifferenceView";

type SliceProps = ComponentProps<typeof VectorField3DSliceView>;
export function FieldExplorerBaselineViews({ document, baseline, project, onProbeSelect, onClose,
  onSendLineToGraphs, onSendDerivedLineToGraphs, onDifferenceChange, camera, onRegionChange, ...actions }: StudyActions & {
  onRegionChange?: SliceProps["onOverlayRegionChange"];
  camera?: Pick<SliceProps, "zoom" | "center" | "onZoomChange" | "onCenterChange">;
  document: VectorField3DDocument; baseline: VectorField3DDocument | null;
  project?: Math3DProject | null;
  onProbeSelect: NonNullable<SliceProps["onProbeSelect"]>; onClose: () => void;
  onSendLineToGraphs?: SliceProps["onSendLineToGraphs"];
  onSendDerivedLineToGraphs?: SliceProps["onSendDerivedLineToGraphs"];
  onDifferenceChange?: (settings: FieldExplorerDifferenceSettings) => void;
}) {
  const view = document.workspace ?? defaultVectorField3DWorkspace(document.source);
  const differenceSettings = fieldExplorerWorkflow(document).differenceView ?? { visible: false, channel: "magnitude" };
  const opacity = differenceSettings.opacity ?? [100, 100, 100];
  const setOpacity = (opacity: number[]) => onDifferenceChange?.({ ...differenceSettings, opacity });
  const scientific = document.source.field.kind === "scientific-bundle" || baseline?.source.field.kind === "scientific-bundle";
  const pairKey = JSON.stringify([project?.identity, document.identity, baseline?.identity]);
  const [verification, setVerification] = useState<{ key: string; transfers: VectorField3DComparisonTransfers | null; error: string } | null>(null);
  useEffect(() => {
    if (!scientific || !baseline) return;
    let active = true, epoch = 0;
    const verify = async () => {
      const run = ++epoch;
      setVerification(null);
      try {
        const context = project ? { project } : undefined;
        const [a, b] = await Promise.all([loadVerifiedVectorFieldTransfer(document, undefined, context), loadVerifiedVectorFieldTransfer(baseline, undefined, context)]);
        if (active && run === epoch) setVerification({ key: pairKey, transfers: { a, b }, error: "" });
      } catch (cause) {
        if (active && run === epoch) setVerification({ key: pairKey, transfers: null,
          error: `Sources unavailable or changed. Values withheld. ${(cause as Error).message}` });
      }
    };
    void verify();
    window.addEventListener("focus", verify);
    window.addEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, verify);
    return () => { active = false; epoch++; window.removeEventListener("focus", verify);
      window.removeEventListener(SCIENTIFIC_FIELD_REVERIFY_EVENT, verify); };
  }, [pairKey, scientific]);
  const currentVerification = verification?.key === pairKey ? verification : null;
  const overlap = differenceSettings.alignment==="overlap" && differenceSettings.visible;
  const sampled = useMemo(() => { try {
    if (!baseline) throw new TypeError("Pinned baseline missing or changed. Values are withheld.");
    if (scientific && !currentVerification?.transfers)
      return { slices: null, difference: null, error: currentVerification?.error ?? "" };
    const axis=view.selectedLayer==="yz"?0:view.selectedLayer==="xz"?1:2;
    const slices = overlap ? overlapSlices(document,baseline,axis,view.sliceCoordinates[axis],
      differenceSettings.channel,currentVerification?.transfers??{}) : {interpolation:null,...fieldExplorerBaselineSlices(document, baseline, currentVerification?.transfers ?? {},
      differenceSettings.visible ? differenceSettings.channel : undefined)};
    const difference = differenceSettings.visible ?
      fieldExplorerDifferenceSlice(slices.a, slices.b, differenceSettings.channel) : null;
    return { slices, difference, error: "" };
  } catch (cause) { return { slices: null, difference: null, error: (cause as Error).message }; }
  }, [pairKey, overlap, view.selectedLayer, view.sliceChannel, document.source.display.colorBy,
    view.sliceCoordinates.join(","), currentVerification, scientific, differenceSettings.visible, differenceSettings.channel]);
  const policy = differenceSettings.analysis ?? defaultPolicy;
  const analysis = useMemo(() => sampled.difference ?
    analyzeDifference(sampled.difference, policy, view.clipBounds, view.overlayRegion) : null,
    [sampled.difference, policy, view.clipBounds, view.overlayRegion]);
  const region = view.overlayRegion?.visible && analysis && !analysis.mismatch ? view.overlayRegion : null;
  const brush = actions.linkedBrush?.brush;
  const studies = project?.workspace.results.filter(r=>r.provenance.operation.type===FIELD_REGION &&
    r.provenance.source.documentId===document.identity.id && r.provenance.source.revision===document.identity.revision &&
    r.provenance.source.structuralHash===document.identity.structuralHash &&
    (r.provenance.operation.parameters.secondSource as {documentId:string})?.documentId===baseline?.identity.id &&
    projectVectorField3DComparisonStatus(project,r,d=>{
      const transfer=currentVerification?.transfers?.[d.identity.id===document.identity.id?"a":"b"];
      return transfer?vectorField3DComparisonTransferKey(transfer):null;
    }).status==="current")??[];
  const linked = studies.find(r=>r.resultId===brush?.resultId &&
    r.provenance.operation.type===FIELD_REGION && r.provenance.source.documentId===document.identity.id &&
    r.provenance.source.revision===document.identity.revision &&
    r.provenance.source.structuralHash===document.identity.structuralHash &&
    (r.provenance.operation.parameters.secondSource as {documentId:string})?.documentId===baseline?.identity.id);
  const studyKey=JSON.stringify([document.identity,baseline?.identity,region,overlap]);
  const [edited,setEdited]=useState<{key:string;line:FieldRegionRecipe["line"]}>();
  const linkedHere=linked && region && JSON.stringify(regionRecipe(linked).region.bounds)===JSON.stringify(region.bounds)
    && regionRecipe(linked).region.fixedCoordinate===region.fixedCoordinate && regionRecipe(linked).region.normalAxis===region.normalAxis ? linked : null;
  const line:FieldRegionRecipe["line"]|null = !region ? null : edited?.key===studyKey ? edited.line :
    linkedHere ? regionRecipe(linkedHere).line : [[region.bounds[0][0],region.bounds[1][0]],[region.bounds[0][1],region.bounds[1][1]]];
  const [selection, setSelection] = useState<{ key: string; first?: readonly [number, number, number] } | null>(null);
  const selectionKey = JSON.stringify([pairKey, view.selectedLayer, sampled.difference?.fixedCoordinate, differenceSettings.visible]);
  const selecting = selection?.key === selectionKey;
  const select: typeof onProbeSelect = point => {
    if (!selecting || !sampled.difference || !onRegionChange) return onProbeSelect(point);
    if (!selection.first) return setSelection({ key: selectionKey, first: point });
    const bounds = sampled.difference.planeAxes.map(axis =>
      [Math.min(selection.first![axis], point[axis]), Math.max(selection.first![axis], point[axis])]) as
      [[number, number], [number, number]];
    if (bounds.some(([lo, hi]) => lo >= hi || lo < -1e9 || hi > 1e9)) return;
    onRegionChange({ normalAxis: sampled.difference.normalAxis, fixedCoordinate: sampled.difference.fixedCoordinate,
      visible: true, bounds, vectorChannel: view.overlayRegion?.vectorChannel ?? "speed" });
    setSelection(null);
  };
  const differenceProbe = sampled.difference && sampled.slices ?
    fieldExplorerDifferenceProbe(sampled.difference, sampled.slices.a, sampled.slices.b, view.probe) : null;
  return <section className="field-explorer-baseline-views" aria-label="Linked A/B field views">
    <header><div><strong>Live A / pinned B</strong>
      <span> · Linked plane, camera and probe</span></div>
      <button type="button" onClick={onClose}>Return to single field</button></header>
    <fieldset className="field-explorer-difference-controls" disabled={!onDifferenceChange}>
      <legend>Difference view</legend>
      {!!studies.length && project && <label>Restore saved region<select value="" disabled={!actions.onRestoreStudy}
        onChange={e=>{
          const study=studies.find(r=>r.resultId===e.target.value);
          if(!study)return;
          setEdited(undefined);
          actions.linkedBrush?.onBrush({resultId:study.resultId,interval:[0,1]});
          actions.onRestoreStudy?.(returnToRegion(project,document,study));
        }}>
        <option value="">Select verified study</option>
        {studies.map(r=><option key={r.resultId} value={r.resultId}>{regionRecipe(r).policy.metric} · {JSON.stringify(regionRecipe(r).region.bounds)} · {r.resultId.slice(-8)}</option>)}
      </select></label>}
      {scientific && differenceSettings.visible && <label>Slice alignment
        <select value={differenceSettings.alignment??"native"} onChange={e=>onDifferenceChange?.({
          ...differenceSettings, alignment:e.target.value as "native"|"overlap" })}>
          <option value="native">Matching native grids only</option>
          <option value="overlap">Physical overlap · interpolate B on A</option>
        </select></label>}
      <label><input type="checkbox" aria-label="Show A−B difference" checked={differenceSettings.visible}
        onChange={event => onDifferenceChange?.({ ...differenceSettings, visible: event.target.checked })} /> Show A−B difference</label>
      <label>Difference channel <select aria-label="Difference channel" value={differenceSettings.channel}
        disabled={!differenceSettings.visible} onChange={event => onDifferenceChange?.({ ...differenceSettings,
          channel: event.target.value as FieldExplorerDifferenceSettings["channel"],
          analysis: differenceSettings.analysis ?? defaultPolicy })}>
        <option value="magnitude">Vector-difference magnitude ‖A−B‖</option>
        <option value="p">Signed p component · A−B</option>
        <option value="q">Signed q component · A−B</option>
        <option value="r">Signed r component · A−B</option>
      </select></label>
      {differenceSettings.visible && <>
        <label>Δ color range <select value={differenceSettings.scale ?? "full"}
          onChange={event => onDifferenceChange?.({
            ...differenceSettings, scale: event.target.value as FieldExplorerDifferenceSettings["scale"],
          })}>
          <option value="full">Full range</option>
          <option value="p95">95th percentile</option>
          <option value="p99">99th percentile</option>
        </select></label>
        <label>Δ palette <select value={differenceSettings.palette ?? "blue-red"}
          onChange={event => onDifferenceChange?.({
            ...differenceSettings, palette: event.target.value as FieldExplorerDifferenceSettings["palette"],
          })}>
          <option value="blue-red">Blue and red</option>
          <option value="blue-orange">Blue and orange</option>
          <option value="grayscale">Grayscale with patterns</option>
        </select></label>
        <label><input type="checkbox" checked={differenceSettings.patterns || differenceSettings.palette === "grayscale"}
          disabled={differenceSettings.palette === "grayscale"} onChange={event => onDifferenceChange?.({
            ...differenceSettings, patterns: event.target.checked,
          })} /> Show Δ patterns</label>
      </>}
    </fieldset>
    {sampled.slices && baseline && <div className="field-explorer-baseline-grid" data-difference={differenceSettings.visible}>
      {([document, baseline] as const).map((source, i) => <section key={source.identity.id} hidden={!opacity[i]} style={{ "--map-alpha": opacity[i]! / 100 } as React.CSSProperties}
        aria-label={i === 0 ? "Live field A" : "Pinned baseline B"}>
        <h4>{i === 0 ? "A · live" : "B · frozen"} · {source.metadata.title}</h4>
        <small>Revision {source.identity.revision} · {source.identity.structuralHash.slice(0, 20)}…</small>
        <VectorField3DSliceView {...camera} document={source} slice={i === 0 ? sampled.slices!.a : sampled.slices!.b}
          sharedValueRange={sampled.slices!.range} probe={view.probe}
          clipBounds={view.clipBounds} overlayRegion={view.overlayRegion} onProbeSelect={select}
          onSendLineToGraphs={i === 0 && source.source.field.kind === "expressions" ? onSendLineToGraphs : undefined}
          onSendDerivedLineToGraphs={i === 0 ? onSendDerivedLineToGraphs : undefined} />
      </section>)}
      {sampled.difference && !!opacity[2] && <FieldExplorerDifferenceView policy={policy} interpolation={sampled.slices?.interpolation} overlap={overlap} appearance={differenceSettings}
        transect={line && linkedHere && JSON.stringify(line)===JSON.stringify(regionRecipe(linkedHere).line)
          ? brushLine(linkedHere,brush) : line??undefined} selecting={selecting} firstCorner={selecting ? selection.first : undefined} zoom={camera?.zoom} center={camera?.center} opacity={opacity[2]! / 100} document={document} slice={sampled.difference}
        probe={view.probe} clipBounds={view.clipBounds} analysis={analysis} onProbeSelect={select} />}
    </div>}
    <fieldset className="fex-maps" disabled={!onDifferenceChange}><legend>Map layers · shared A/B scale</legend>
      {["Live A", "Baseline B", "Difference Δ"].slice(0, differenceSettings.visible ? 3 : 2).map((label, index) =>
        <label key={label}><input type="checkbox" aria-label={`Show ${label} map`} checked={!!opacity[index]}
          onChange={event => setOpacity(opacity.map((v, i) => i === index ? Number(event.target.checked) * 100 : v))} />
          {label} <input aria-label={label + " opacity"} type="range" min={0} max={100} value={opacity[index]}
            onChange={event => setOpacity(opacity.map((v, i) => i === index ? event.target.valueAsNumber : v))} />
          {opacity[index]}%</label>)}
    </fieldset>
    {differenceSettings.visible && <p>A and B show the chosen vector channel with a shared color range.
      Difference uses its own range starting at zero for magnitude, or centered on zero for signed components.</p>}
    {scientific && <div>
      <p role="status">{sampled.slices ? "Both scientific sources verified." :
        sampled.error ? "Scientific views withheld." : "Verifying both scientific sources…"}</p>
      <button type="button" onClick={() => window.dispatchEvent(new Event(SCIENTIFIC_FIELD_REVERIFY_EVENT))}>Reverify A/B sources</button>
    </div>}
    {sampled.slices?.interpolation && <p role="status">
      B samples · {sampled.slices.interpolation.native} native · {sampled.slices.interpolation.interpolated} interpolated.
      Maximum vector sensitivity to a wider interpolation stencil: {sampled.slices.interpolation.spread.includes(null)?
        "unavailable":Math.max(...sampled.slices.interpolation.spread as number[]).toPrecision(5)+" "+sampled.slices.b.unit}.
      This measures resolution sensitivity, not a guaranteed error bound.</p>}
    {analysis && <DifferenceControls overlap={overlap} onSample={index => {
      const slice = sampled.difference;
      if (!slice || index < 0 || !analysis.cells[index]) return;
      const point: [number, number, number] = [0, 0, 0];
      point[slice.normalAxis] = slice.fixedCoordinate;
      point[slice.planeAxes[0]] = slice.coordinates[0][Math.floor(index / slice.shape[1])]!;
      point[slice.planeAxes[1]] = slice.coordinates[1][index % slice.shape[1]]!;
      onProbeSelect(point);
    }} analysis={analysis} policy={policy}
      disabled={!onDifferenceChange} onChange={analysis => onDifferenceChange?.({ ...differenceSettings, analysis })}>
      <button type="button" aria-pressed={selecting} disabled={!onRegionChange}
        onClick={() => setSelection(selecting ? null : { key: selectionKey })}>
        {selecting ? "Cancel rectangle" : "Select rectangle"}</button>
      {selecting && <span role="status">{selection.first ? "Choose opposite corner on a different row and column" :
        "Choose first corner"} in A, B or Δ. On Δ use arrows and Enter.</span>}
      {view.overlayRegion?.visible && <button type="button" onClick={() => onRegionChange?.(null)}>Clear linked rectangle</button>}
      {selecting && sampled.difference && <FieldRectangleCorner key={selectionKey}
        document={document} slice={sampled.difference} clip={view.clipBounds}
        first={selection.first} onSelect={select} />}
    </DifferenceControls>}
    {region && line && baseline && project && <FieldRegionControls {...actions} a={document} b={baseline} project={project}
      transfers={currentVerification?.transfers??{}} recipe={{region,clip:view.clipBounds,line,
        channel:differenceSettings.channel,policy,alignment:overlap?"overlap":"native"}}
      setLine={line=>setEdited({key:studyKey,line})}/>}
    {sampled.error && <p role="alert">{sampled.error}</p>}
    {sampled.difference && <div className="field-explorer-difference-probe" data-testid="field-difference-probe-readout">
      {differenceProbe ? <table aria-label="A/B difference probe">
        <caption>Linked probe ({view.probe!.map(value => value.toPrecision(6)).join(", ")}) ·
          {" "}coordinate units {document.source.axes.map(axis => axis.unit).join(", ")}. Values in {sampled.difference.unit}.</caption>
        <thead><tr><th scope="col">Quantity</th><th scope="col">A</th><th scope="col">B</th><th scope="col">Δ = A−B</th></tr></thead>
        <tbody>{["p", "q", "r"].map((component, i) => <tr key={component}>
          <th scope="row">{component} ({sampled.difference!.unit})</th>
          {[differenceProbe.a[i]!, differenceProbe.b[i]!, differenceProbe.delta[i]!].map((value, column) =>
            <td key={column} data-probe-quantity={component} data-probe-source={["a", "b", "delta"][column]}>{value.toPrecision(6)}</td>)}
        </tr>)}<tr><th scope="row">Vector norm ({sampled.difference.unit})</th>
          {[differenceProbe.a, differenceProbe.b, differenceProbe.delta].map((vector, i) =>
            <td key={i} data-probe-quantity="norm" data-probe-source={["a", "b", "delta"][i]}>{Math.hypot(...vector).toPrecision(6)}</td>)}
        </tr></tbody>
      </table> : <p>Select a sampled cell in A, B or Difference to inspect the linked probe.</p>}
      <p>The Δ vector norm is ‖A−B‖. {overlap ? "B is sampled at A coordinates within the overlap." : "A and B use matching native coordinates."}</p>
    </div>}
  </section>;
}
