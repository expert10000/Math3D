import { useMemo, useState } from "react";
import { graphImplicitComponents, promoteGraph2DToCurve, promoteGraph2DToGeometry, revolveGraph2DProfile, extrudeGraph2DProfile,
  graph2DPromotionStatus, isGraph2DPromotionTargetEdited, evaluateGraph2DPromotionGeometry,
  graph2DProfileJet, type Graph2DDocument, type Graph2DAnyPromotion, type Graph2DExtrudeOptions, type Graph2DRevolveOptions } from "@math3d/core";
import { PromotionGeometryView } from "./PromotionGeometryView";

export function Graph2DPromotionPanel({ document, promotions, onCreate, onLocate, onRegenerate, onRevolutionSave, existingStudy }: {
  document: Graph2DDocument; promotions: readonly Graph2DAnyPromotion[];
  onCreate: (promotion: Graph2DAnyPromotion) => void;
  onLocate: (id: string) => void;
  onRegenerate: (id: string, mode: "replace" | "fork") => void;
  onRevolutionSave?: (id: string, options: Graph2DRevolveOptions) => Promise<string>;
  existingStudy?: Graph2DRevolveOptions;
}) {
  const [profileOperation, setOperation] = useState<"curve" | "geometry" | "revolve" | "extrude">("curve");
  const [axis, setAxis] = useState<"x" | "y">("x");
  const [orientation, setOrientation] = useState<"positive" | "negative">("positive");
  const [angleMin, setAngleMin] = useState("0"), [angleMax, setAngleMax] = useState(String(Math.PI * 2));
  const [direction, setDirection] = useState("0,0,1"), [length, setLength] = useState("3");
  const [caps, setCaps] = useState<Graph2DExtrudeOptions["caps"]>("none");
  const [preview, setPreview] = useState<Graph2DAnyPromotion | null>(null), [error, setError] = useState("");
  const [sample, setSample] = useState<{ id: string; value: string } | null>(null);
  const [studyBusy, setStudyBusy] = useState(false), [studyMessage, setStudyMessage] = useState("");
  const source = document.source.objects.find((object) => object.id === document.selection.objectId);
  const allowed = source?.kind === "explicit-cartesian" || source?.kind === "parametric";
  const implicit = useMemo(()=>source?.kind==="implicit"?graphImplicitComponents(document,source):null,[source,document]);
  const [key,setKey]=useState(""), [reverse,setReverse]=useState(false);
  const [start,setStart]=useState(""), [end,setEnd]=useState("");
  const component=implicit?.components.find(c=>c.key===key);
  const operation = allowed ? profileOperation : "curve";
  const sampleValue = allowed ? sample?.id === source.id ? sample.value : String(source.domain.min / 2 + source.domain.max / 2) : "";
  const jet = allowed && sampleValue.trim() ? graph2DProfileJet(document, source, Number(sampleValue)) : null;
  const format = (value: number) => Number(value.toPrecision(7));
  const createPreview = () => {
    try {
      const id = source!.id;
      const next = operation === "curve" ? promoteGraph2DToCurve(document, id, implicit ? {
        key, reverse, ...(start?{start:Number(start)}:{}), ...(end?{end:Number(end)}:{}) } : undefined) : operation === "geometry" ?
        promoteGraph2DToGeometry(document, id) : operation === "revolve" ?
        revolveGraph2DProfile(document, id, { axis, orientation, angleMin: Number(angleMin), angleMax: Number(angleMax) }) :
        extrudeGraph2DProfile(document, id, { direction: direction.split(",").map(Number) as [number, number, number], length: Number(length), caps });
      evaluateGraph2DPromotionGeometry(next.document);
      setPreview(next); setError("");
    } catch (caught) { setError((caught as Error).message); setPreview(null); }
  };
  const currentPreview = preview && preview.trace.sourceObjectId === source?.id &&
    preview.relation.sources[0]!.structuralHash === document.identity.structuralHash &&
    preview.relation.sources[0]!.revision === document.identity.revision ? preview : null;
  const update = (action: () => void) => { action(); setPreview(null); setError(""); };
  return <section aria-label="Graph promotions" data-testid="graph2d-promotions">
    <h3>Curve, Geometry and Surface</h3>
    {allowed || source?.kind==="polar" || source?.kind==="implicit" ? <>
      <label>Operation <select aria-label="Promotion operation" value={operation}
        onChange={(event) => update(() => setOperation(event.target.value as typeof operation))}>
        <option value="curve">Promote to Curve</option>{allowed && <><option value="geometry">Promote to Geometry</option><option value="revolve">Revolve to Surface</option><option value="extrude">Extrude to Surface</option></>}
      </select></label>
      {operation === "revolve" && <>
        <label>Axis <select aria-label="Revolution axis" value={axis} onChange={(event) => update(() => setAxis(event.target.value as typeof axis))}>
          <option value="x">X</option><option value="y">Y</option></select></label>
        <label>Orientation <select aria-label="Revolution orientation" value={orientation} onChange={(event) => update(() => setOrientation(event.target.value as typeof orientation))}>
          <option value="positive">Positive</option><option value="negative">Negative</option></select></label>
        <label>Angle start (rad) <input aria-label="Revolution angle start" value={angleMin} onChange={(event) => update(() => setAngleMin(event.target.value))} /></label>
        <label>Angle end (rad) <input aria-label="Revolution angle end" value={angleMax} onChange={(event) => update(() => setAngleMax(event.target.value))} /></label>
      </>}
      {operation === "extrude" && <>
        <label>Direction <input aria-label="Extrusion direction" value={direction} onChange={(event) => update(() => setDirection(event.target.value))} /></label>
        <label>Length <input aria-label="Extrusion length" value={length} onChange={(event) => update(() => setLength(event.target.value))} /></label>
        <label>Caps <select aria-label="Extrusion caps" value={caps} onChange={(event) => update(() => setCaps(event.target.value as typeof caps))}>
          {(["none", "start", "end", "both"] as const).map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
      </>}
      {implicit && <fieldset><legend>Implicit component</legend>
        <p>{implicit.reason} {implicit.unresolvedCells} unresolved cells · {implicit.stops} correction stops</p>
        <label>Branch <select value={component?.key??""} onChange={event=>update(()=>{
          setKey(event.target.value); setStart(""); setEnd("");
        })}><option value="">Choose a branch</option>
          {implicit.components.map((c,i)=><option key={c.key} value={c.key}>
            {i+1} · {c.closed?"closed":c.clipped?"clipped":"open"} · length ≈ {format(c.length)}
          </option>)}
        </select></label>
        {component&&<>
          <p>Samples 0–{component.points.length-1} · maximum residual {format(component.maxResidual)}</p>
          <label>First sample <input type="number" min="0" placeholder="0" value={start} onChange={e=>update(()=>setStart(e.target.value))}/></label>
          <label>Last sample <input type="number" placeholder={String(component.points.length-1)} value={end} onChange={e=>update(()=>setEnd(e.target.value))}/></label>
          <label><input type="checkbox" checked={reverse} onChange={e=>update(()=>setReverse(e.target.checked))}/>Reverse traversal</label>
        </>}
      </fieldset>}
      <button type="button" disabled={!!implicit&&!component} onClick={createPreview}>Preview promotion</button>
      {currentPreview && <div><PromotionGeometryView document={currentPreview.document} />
        <p>{source.label} · {operation} · domain {source.domain.min} to {source.domain.max}</p>
        <button type="button" onClick={() => { onCreate(currentPreview); setPreview(null); }}>Create and open</button>
        <button type="button" onClick={() => setPreview(null)}>Cancel preview</button>
      </div>}
    </> : <p>Select an explicit, parametric, polar or implicit graph to promote.</p>}
    {error && <p role="alert">{error}</p>}
    {allowed && onRevolutionSave && <details open={operation === "revolve" || !!existingStudy || source.label === "Torus profile" || undefined}>
      <summary>Linked revolution study</summary>
      <p>Save the current Graph, its Curve, the Surface of revolution, and a Mesh with numerical curvature evidence in one Project.</p>
      <label>Profile parameter {source.kind === "parametric" ? "t" : "x"}
        <input aria-label="Profile parameter" type="number" step="any" value={sampleValue}
          onChange={event => setSample({ id: source.id, value: event.currentTarget.value })} /></label>
      {jet ? <dl data-testid="graph-profile-derivatives">
        <dt>First derivative</dt><dd>({jet.tangent.map(format).join(", ")})</dd>
        <dt>Second derivative</dt><dd>({jet.acceleration.map(format).join(", ")})</dd>
        <dt>Signed planar curvature</dt><dd>{jet.signedCurvature === null ? "Undefined" : format(jet.signedCurvature)}</dd>
      </dl> : <small>Derivatives are unavailable at this parameter.</small>}
      {!existingStudy && operation !== "revolve" && <label>Rotation axis <select aria-label="Study rotation axis" value={axis}
        onChange={event => update(() => setAxis(event.target.value as typeof axis))}>
        <option value="x">X</option><option value="y">Y</option>
      </select></label>}
      {existingStudy ? <small>Regeneration uses the saved {existingStudy.axis.toUpperCase()} axis, orientation and angle bounds.</small>
        : operation !== "revolve" && <small>Full revolution. Choose Revolve to Surface above to set an angular range.</small>}
      <button type="button" disabled={studyBusy} onClick={async () => {
        setStudyBusy(true); setStudyMessage(""); setError("");
        try {
          setStudyMessage(await onRevolutionSave(source.id, existingStudy ?? (operation === "revolve"
            ? { axis, orientation, angleMin: Number(angleMin), angleMax: Number(angleMax) } : { axis, orientation: "positive" })));
        } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
        finally { setStudyBusy(false); }
      }}>{studyBusy ? "Saving linked study…" : existingStudy ? "Regenerate linked study" : "Save linked revolution project"}</button>
      {studyMessage && <p role="status">{studyMessage}</p>}
    </details>}
    {promotions.filter((item) => item.trace.sourceObjectId === source?.id).map((item) => <div key={item.document.identity.id} data-testid="graph2d-promotion-record">
      <p>{item.document.metadata.title} · <span data-testid="promotion-source-status">{graph2DPromotionStatus(item, document)}</span>
        {isGraph2DPromotionTargetEdited(item) && " · target edited"}</p>
      <button type="button" onClick={() => onLocate(item.document.identity.id)}>Locate target</button>
      <button type="button" disabled={isGraph2DPromotionTargetEdited(item)} onClick={() => onRegenerate(item.document.identity.id, "replace")}>Regenerate target</button>
      <button type="button" onClick={() => onRegenerate(item.document.identity.id, "fork")}>Fork target</button>
    </div>)}
  </section>;
}
