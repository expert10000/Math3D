import { useEffect, useMemo, useState } from "react";
import { prepareCurveDocumentDifferential, createCurveWorkspaceAttachment, type AnyCurve, type DerivedCurvePreview, type SplineCurve } from "@math3d/core";
import { adaptCurveDefinition } from "../curveAnalysis/infrastructure";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { addSceneCurve, editSceneCurve, curveSceneDocument, curveFromSceneDefinition, curvePlainJson, CURVE_SCENE_VERTEX_EDIT_LIMIT, identifySceneDefinition, sceneOriginStatus, scenePreview, commitScenePreview, sceneIntersections, type CurveSceneState } from "../curveAnalysis/curveScene";
import { SplineCurveEditor, type SplineCurveEditorProps } from "./SplineCurveEditor";
import "./curveScene.css";
import { appendWorkflowEvidence, recordSceneChange } from "../curveAnalysis/curveSceneEvidence";
import { CurveSceneLab } from "./CurveSceneLab";
import { CurveSceneRecipesPanel } from "./CurveSceneRecipesPanel";
import { fittedSplineCreationInfo } from "../curveAnalysis/splineFitScene";
import { fitRecheckMatches } from "../curveAnalysis/curveFitRecheck";
import { CurveFittedSplineRecheck } from "./CurveFittedSplineRecheck";
import type { CurveContactInspection } from "../curveAnalysis/curveContactInspection";
import { GEOMETRY_SECTION_CURVE_FAMILY, geometrySectionCurveSummary } from "../curveAnalysis/geometrySectionHandoff";
import type { CurveSectionAreaResult } from "../curveAnalysis/curveSectionArea";
import { ParametricDifferentialInspector } from "./ParametricDifferentialInspector";
import { CurveSceneSectionArea } from "./CurveSceneSectionArea";

const sectionSegments = (count: number) => `${count} ${count === 1 ? "segment" : "segments"}`;
const sectionLength = (length: number, unit: string) => `Length ${Number(length.toPrecision(7))} ${unit}`;

export type CurveSceneSourceHistory = {
    current: string;
    undo: CanonicalCurveDefinition[];
    redo: CanonicalCurveDefinition[];
};

function GeometrySectionSummary({ definition }: { definition: CanonicalCurveDefinition }) {
    const summary = useMemo(() => geometrySectionCurveSummary(definition), [definition]);
    if (!summary) return null;
    const { current, imported } = summary;
    const unit = definition.units.position;
    return <small data-testid="geometry-section-curve-summary">
        <span data-testid="geometry-section-curve-current">
            Current · {sectionSegments(current.segmentCount)} · {current.closed ? "Closed" : "Open"}
            {" · "}{current.length === null ? "Length unavailable" : sectionLength(current.length, unit)}
        </span>
        <br />
        <span data-testid="geometry-section-curve-provenance">
            Imported from Geometry{imported.geometryRevision && ` r${imported.geometryRevision}`}
            {imported.role && ` · ${imported.role}`}
            {imported.segmentCount !== null && ` · ${sectionSegments(imported.segmentCount)}`}
            {imported.length !== null && ` · ${sectionLength(imported.length, unit)}`}
        </span>
    </small>;
}

export function CurveScenePanel({ workspace, definition, curve, histories, splineHistories, onChange, onPreview, onReports, onProbe, onInspectContact, onInspectSectionArea }: {
    workspace: CurveAnalysisWorkspaceDocument;
    definition: CanonicalCurveDefinition;
    curve: AnyCurve | null;
    histories: Map<string, CurveSceneSourceHistory>;
    splineHistories: Map<string, NonNullable<SplineCurveEditorProps["savedHistory"]>>;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
    onPreview: (curve: AnyCurve | null) => void;
    onReports: () => void;
    onProbe?: (u:number) => void;
    onInspectContact?: (inspection: CurveContactInspection | null) => void;
    onInspectSectionArea: (result: CurveSectionAreaResult | null) => void;
}) {
    const scene = workspace.scene, active = scene.entries.find(e => e.id === scene.activeId), [notice, setNotice] = useState(""), [group, setGroup] = useState("");
    const [draft, setDraft] = useState({ x: "", y: "", z: "", min: "0", max: "1", points: "" }), [preview, setPreview] = useState<DerivedCurvePreview | null>(null);
    const runtime = useMemo(() => { try {
        return active ? curveFromSceneDefinition(active.definition) : null;
    }
    catch {
        return null;
    } }, [active?.definition]);
    const fitCreation=useMemo(()=>active?fittedSplineCreationInfo(active.definition):null,[active?.definition]);
    useEffect(() => { const d = active?.definition; if (!d)
        return; setDraft({ x: d.source.expressions?.x ?? d.domain.parameter, y: d.source.expressions?.y ?? d.source.expressions?.formula ?? "", z: d.source.expressions?.z ?? "0", min: String(d.domain.min), max: String(d.domain.max), points: JSON.stringify(d.source.points ?? [], null, 2) }); }, [active?.definition.fingerprint]);
    const run = (action: () => void) => { try {
        action();
    }
    catch (error) {
        setNotice(String(error));
    } };
    const change = (next: CurveSceneState) => { onChange(recordSceneChange(workspace,next,"Scene source change",next.entries.some(e=>e.origin&&!workspace.scene.entries.some(old=>old.id===e.id))?"recipe":"source-edit",{})); setNotice(""); };
    const patch = (id: string, data: Parameters<typeof editSceneCurve>[2]) => run(() => change(editSceneCurve(scene, id, data)));
    const savedHistory = active && histories.get(active.id);
    const sourceHistory = savedHistory?.current === active?.definition.fingerprint ? savedHistory : undefined;
    const historyEnabled = !!active && !active.origin && ["explicit", "parametric", "polyline"].includes(active.definition.representation);
    function editSource(definition: CanonicalCurveDefinition, direction?: "undo" | "redo") {
        if (!active) return;
        if (!direction) {
            const revision = active.definition.identity.curveRevision;
            const fingerprint = (value: CanonicalCurveDefinition) => identifySceneDefinition(value, active.id, active.name, revision).fingerprint;
            if (fingerprint(active.definition) === fingerprint(definition)) { setNotice("The source already matches these values."); return; }
        }
        const nextScene = editSceneCurve(scene, active.id, { definition });
        const next = recordSceneChange(workspace, nextScene, direction ? `${direction === "undo" ? "Undo" : "Redo"} source edit` : "Scene source change", "source-edit", {});
        if (historyEnabled) {
            const { undo = [], redo = [] } = sourceHistory ?? {};
            const prior = active.definition;
            const current = nextScene.entries.find(entry => entry.id === active.id)!.definition.fingerprint;
            histories.set(active.id, { current,
                undo: direction === "undo" ? undo.slice(0, -1) : [...undo, prior].slice(-16),
                redo: direction === "undo" ? [...redo, prior].slice(-16) : direction === "redo" ? redo.slice(0, -1) : [],
            });
        }
        setPreview(null); onPreview(null); onInspectContact?.(null); onInspectSectionArea(null);
        onChange(next); setNotice("");
    }
    const activate = (id: string) => change({ ...scene, activeId: id, selectedIds: scene.selectedIds.includes(id) ? scene.selectedIds : [...scene.selectedIds, id] });
    const fresh = (dimension: 2 | 3) => run(() => {
        const d = adaptCurveDefinition({ id: "new", revision: 1, label: `Curve ${scene.entries.length + 1}`, representation: "parametric", dimension,
            domain: { parameter: "t", min: 0, max: 1, closed: false, periodic: false }, expressions: { x: "t", y: "t*t", ...(dimension === 3 ? { z: "sin(t)" } : {}) }, units: { position: "scene-unit", parameter: "unitless", angle: "rad" } });
        change(addSceneCurve(scene, d, null));
    });
    return <section className="curve-scene-panel" data-testid="curve-scene-panel"><h3>Curve scene</h3><p>Project-owned sources. Select curves in order for multi-source operations.</p>
    <div className="curve-scene-actions"><button onClick={() => run(() => change(addSceneCurve(scene, definition, curve, { name: active ? `${active.name} copy` : definition.identity.label })))}>{active ? "Duplicate active Curve" : "Add current Curve"}</button><button onClick={() => fresh(2)}>New 2D Curve</button><button onClick={() => fresh(3)}>New 3D Curve</button><button onClick={onReports}>Scene reports</button></div>
    {notice && <p role="status">{notice}</p>}
    {!scene.entries.length && <p>Add a Gallery curve or create a new source. Save project retains the entire scene and its reports.</p>}
    {scene.entries.map((entry, index) => <article key={entry.id} data-testid="curve-scene-entry" data-active={entry.id === scene.activeId}>
      <div className="curve-scene-row"><input aria-label={`Select ${entry.name}`} type="checkbox" checked={scene.selectedIds.includes(entry.id)} onChange={event => change({ ...scene, selectedIds: event.target.checked ? [...scene.selectedIds, entry.id] : scene.selectedIds.filter(id => id !== entry.id) })}/>
        <button type="button" aria-pressed={scene.activeId === entry.id} onClick={() => activate(entry.id)}>{entry.name}</button><small>r{entry.definition.identity.curveRevision} · {sceneOriginStatus(entry, scene)}</small></div>
      <div className="curve-scene-row"><label><input type="checkbox" checked={entry.visible} onChange={e => patch(entry.id, { visible: e.target.checked })}/>Visible {entry.name}</label>
        <label><input type="checkbox" checked={entry.locked} onChange={e => patch(entry.id, { locked: e.target.checked })}/>Lock {entry.name}</label>
        <button aria-label={`Move ${entry.name} up`} disabled={index === 0 || entry.locked} onClick={() => { const entries = [...scene.entries]; [entries[index - 1], entries[index]] = [entries[index], entries[index - 1]]; change({ ...scene, entries }); }}>↑</button></div>
      <input aria-label={`Rename ${entry.name}`} disabled={entry.locked} defaultValue={entry.name} key={`${entry.id}:${entry.name}`} maxLength={160} onBlur={event => { if (event.target.value.trim() !== entry.name)
            patch(entry.id, { name: event.target.value }); }}/>
      <small>{entry.definition.representation} · {entry.group || "No group"} · {entry.definition.units.position}</small>
      <GeometrySectionSummary definition={entry.definition}/>
      {entry.origin && <p>From {entry.origin.sources.map(s => `${scene.entries.find(e => e.id === s.id)?.name ?? s.id} r${s.revision}`).join(" + ")} · {entry.origin.operation} · sampled geometry</p>}
    </article>)}
    {!!scene.entries.length && <><div className="curve-scene-actions"><button onClick={() => change({ ...scene, selectedIds: scene.entries.map(e => e.id) })}>Select all curves</button><button onClick={() => change({ ...scene, selectedIds: [] })}>Clear curve selection</button><button onClick={() => change({ ...scene, activeId: null })}>Browse Gallery</button></div>
      <label>Group selected<input aria-label="Curve selection group" value={group} maxLength={80} onChange={e => setGroup(e.target.value)}/></label><button onClick={() => run(() => { let next = scene; for (const id of scene.selectedIds)
            next = editSceneCurve(next, id, { group: group.trim() }); change(next); })}>Apply group</button>
      <h4>Multi-source operations</h4><p>Selected order: {scene.selectedIds.map(id => scene.entries.find(e => e.id === id)?.name).join(" → ") || "None"}</p>
      <div className="curve-scene-actions"><button onClick={() => run(() => {
          setPreview(null); onPreview(null);
          const p = scenePreview(scene, "join");
          setPreview(p); onPreview(p.branches[0] ?? null);
          setNotice([p.joinDescription, ...p.warnings.map(w => w.message)].filter(Boolean).join(" "));
      })}>Preview selected join</button>
        <button disabled={!preview || !preview.branches.length || preview.status === "error" || preview.status === "capability-required"} onClick={() => run(() => { change(commitScenePreview(scene, preview!)); setPreview(null); onPreview(null); })}>Commit scene derivative</button>
        <button onClick={() => run(() => { const finding = sceneIntersections(scene); onChange({ ...workspace, sceneFindings: [...workspace.sceneFindings, finding].slice(-64) }); setNotice(`${finding.points.length} sampled crossing candidates. ${finding.method}`); })}>Inspect selected intersections</button></div>
      {preview && <p>{preview.status} · {preview.branches.length} output branches · sources retain IDs and revisions.</p>}
    </>}
    {scene.entries.some(entry => scene.selectedIds.includes(entry.id) && entry.definition.source.familyId === GEOMETRY_SECTION_CURVE_FAMILY)
        && <CurveSceneSectionArea workspace={workspace} onChange={onChange} onInspect={onInspectSectionArea}/>}
    <CurveSceneRecipesPanel workspace={workspace} onChange={onChange} onPreview={onPreview}/>
    <CurveSceneLab workspace={workspace} onChange={onChange} onPreview={onPreview} onProbe={onProbe} onInspectContact={onInspectContact}/>
    {active && <ParametricDifferentialInspector key={JSON.stringify([active.id,active.documentId,active.definition.fingerprint])}
      prepare={()=>prepareCurveDocumentDifferential(curveSceneDocument(active))} onLocate={onProbe?point=>onProbe(point[0]!):undefined}/>}
    {active && typeof active.definition.source.settings?.fitStudy === "string" && <CurveFittedSplineRecheck
      key={JSON.stringify([active.id, active.definition.identity.curveRevision, active.definition.fingerprint])}
      definition={active.definition} creation={fitCreation}
      saved={workspace.sceneEvidence.filter(evidence => fitRecheckMatches(evidence, active.definition)).at(-1)}
      onSave={evidence => {
          const next = appendWorkflowEvidence(workspace, evidence);
          createCurveWorkspaceAttachment(curvePlainJson(next));
          onChange(next);
      }}/>}
    {active && <fieldset disabled={active.locked} className="curve-scene-editor"><legend>Edit {active.name}{active.locked ? " (locked)" : ""}</legend>
      {historyEnabled && <div className="curve-scene-actions">
        <button type="button" disabled={!sourceHistory?.undo.length} onClick={() => run(() => editSource(sourceHistory!.undo.at(-1)!, "undo"))}>Undo source edit</button>
        <button type="button" disabled={!sourceHistory?.redo.length} onClick={() => run(() => editSource(sourceHistory!.redo.at(-1)!, "redo"))}>Redo source edit</button>
      </div>}
      {["parametric", "explicit"].includes(active.definition.representation) && <>{(["x", "y", ...(active.definition.dimension === 3 ? ["z"] : [])] as ("x" | "y" | "z")[]).map(axis => <label key={axis}>{axis}({active.definition.domain.parameter})<input aria-label={`Scene curve ${axis} expression`} value={draft[axis]} onChange={event => setDraft({ ...draft, [axis]: event.target.value })}/></label>)}
        <label>Domain minimum<input aria-label="Scene curve domain minimum" value={draft.min} type="number" onChange={event => setDraft({ ...draft, min: event.target.value })}/></label><label>Domain maximum<input aria-label="Scene curve domain maximum" value={draft.max} type="number" onChange={event => setDraft({ ...draft, max: event.target.value })}/></label>
        <button onClick={() => run(() => editSource({ ...active.definition, representation: "parametric", source: { ...active.definition.source, expressions: { x: draft.x, y: draft.y, ...(active.definition.dimension === 3 ? { z: draft.z } : {}) } }, domain: { ...active.definition.domain, min: Number(draft.min), max: Number(draft.max) } }))}>Apply scene definition</button></>}
      {active.definition.representation === "polyline" && <><label>Recorded vertices<textarea aria-label="Scene curve points" value={draft.points} onChange={e => setDraft({ ...draft, points: e.target.value })}/></label><button onClick={() => run(() => { const points = JSON.parse(draft.points); if (!Array.isArray(points) || points.length < 2 || points.length > CURVE_SCENE_VERTEX_EDIT_LIMIT || points.some(p => !Array.isArray(p) || p.length !== active.definition.dimension || !p.every(Number.isFinite)))
            throw new Error(`Enter between 2 and ${CURVE_SCENE_VERTEX_EDIT_LIMIT} finite points with the source dimension.`); editSource({ ...active.definition, source: { ...active.definition.source, points, pointCount: points.length } }); })}>Apply scene vertices</button></>}
      {runtime && "spline" in runtime && <SplineCurveEditor showSelfJoin={false} key={active.id} presetId={active.id}
        initialDefinition={(runtime as SplineCurve).spline} parameter={.5} onChange={() => { }}
        savedHistory={splineHistories.get(active.id)} onHistoryChange={history => splineHistories.set(active.id, history)}
        onCommitDefinition={spline => editSource({ ...active.definition, source: { ...active.definition.source,
          controlPoints: spline.controlPoints.map(p => "z" in p ? [p.x, p.y, p.z] : [p.x, p.y]), knots: [...spline.knotVector],
          weights: [...spline.weights], settings: { ...active.definition.source.settings, degree: spline.degree } },
          domain: { ...active.definition.domain, min: spline.domain.tMin, max: spline.domain.tMax,
            closed: spline.closed, periodic: spline.periodic } })}/>}
    </fieldset>}
  </section>;
}
