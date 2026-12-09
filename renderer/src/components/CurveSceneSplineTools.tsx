import { useEffect, useMemo, useRef, useState } from "react";
import { buildSplineCurve, createSplineDefinition, insertSplineKnot, moveSplineControlPoint, type CanonicalSplineDefinition, type SplineCurve } from "@math3d/core";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { curveFromSceneDefinition, editSceneCurve } from "../curveAnalysis/curveScene";
import { recordSceneChange } from "../curveAnalysis/curveSceneEvidence";
import { constrainSceneSplineJoin, elevateRationalBezier, splineJoinEvidence, splineJet } from "../curveAnalysis/curveSplineAuthoring";
import { point3, add, sub, scale, dot, norm, type Point3 } from "../curveAnalysis/curveNumericalWorkflows";
import type { CanonicalCurveDefinition } from "../curveAnalysis/contracts";
export function definitionWithSpline(d: CanonicalCurveDefinition, s: CanonicalSplineDefinition): CanonicalCurveDefinition { return { ...d, representation: s.kind, source: { ...d.source, controlPoints: s.controlPoints.map(p => "z" in p ? [p.x, p.y, p.z] : [p.x, p.y]), controlPointCount: s.controlPoints.length, knots: [...s.knotVector], weights: [...s.weights], settings: { ...d.source.settings, degree: s.degree } }, domain: { ...d.domain, min: s.domain.tMin, max: s.domain.tMax, closed: s.closed, periodic: s.periodic } }; }
function SplineHandles({ definition, onCommit, locked }: {
    definition: CanonicalSplineDefinition;
    onCommit: (s: CanonicalSplineDefinition) => void;
    locked: boolean;
}) {
    const [plane, setPlane] = useState<"xy" | "xz" | "yz">("xy"), [selected, setSelected] = useState(0), [step, setStep] = useState(.05), [draft, setDraft] = useState<Point3 | null>(null), [comb, setComb] = useState(.1);
    const drag = useRef<{
        index: number;
        point: Point3;
        view: {
            xmin: number;
            ymin: number;
            scale: number;
        };
        pointerId: number;
    } | null>(null);
    const axes = plane === "xy" ? ["x", "y"] as const : plane === "xz" ? ["x", "z"] as const : ["y", "z"] as const;
    useEffect(() => { setDraft(null); setSelected(i => Math.min(i, definition.controlPoints.length - 1)); }, [definition]);
    const preview = useMemo(() => draft ? createSplineDefinition({ ...definition, controlPoints: definition.controlPoints.map((p, i) => i === selected ? definition.dimension === 3 ? draft : { x: draft.x, y: draft.y } : p) }) : definition, [definition, draft, selected]);
    const controls = preview.controlPoints.map(point3), runtime = buildSplineCurve(preview), samples = Array.from({ length: 65 }, (_, i) => point3(runtime.eval(preview.domain.tMin + i / 64 * (preview.domain.tMax - preview.domain.tMin))));
    const all = [...controls, ...samples], xs = all.map(p => p[axes[0]]), ys = all.map(p => p[axes[1]]), xmin = Math.min(...xs), xmax = Math.max(...xs), ymin = Math.min(...ys), ymax = Math.max(...ys), view = drag.current?.view ?? { xmin, ymin, scale: Math.min(280 / Math.max(.5, xmax - xmin), 180 / Math.max(.5, ymax - ymin)) };
    const position = (p: Point3) => ({ x: 25 + (p[axes[0]] - view.xmin) * view.scale, y: 220 - (p[axes[1]] - view.ymin) * view.scale });
    const path = (points: Point3[]) => points.map((p, i) => { const v = position(p); return `${i ? "L" : "M"}${v.x},${v.y}`; }).join(" ");
    const begin = (e: React.PointerEvent<SVGCircleElement>, index: number) => { if (locked)
        return; e.preventDefault(); e.stopPropagation(); setSelected(index); drag.current = { index, point: point3(definition.controlPoints[index]), view, pointerId: e.pointerId }; e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId); };
    const move = (e: React.PointerEvent<SVGSVGElement>) => { const current = drag.current; if (!current)
        return; const rect = e.currentTarget.getBoundingClientRect(), x = (e.clientX - rect.left) * 340 / rect.width, y = (e.clientY - rect.top) * 260 / rect.height, p = { ...point3(definition.controlPoints[current.index]), [axes[0]]: current.view.xmin + (x - 25) / current.view.scale, [axes[1]]: current.view.ymin + (220 - y) / current.view.scale }; current.point = p; setDraft(p); };
    const end = (e: React.PointerEvent<SVGSVGElement>) => { const current = drag.current; if (!current)
        return; drag.current = null; if (e.currentTarget.hasPointerCapture(e.pointerId))
        e.currentTarget.releasePointerCapture(e.pointerId); setDraft(null); onCommit(moveSplineControlPoint(definition, current.index, definition.dimension === 3 ? current.point : { x: current.point.x, y: current.point.y })); };
    return <div data-testid="scene-spline-handles"><label>Handle projection<select aria-label="Spline handle projection" value={plane} onChange={e => setPlane(e.target.value as typeof plane)}><option value="xy">XY plane</option>{definition.dimension === 3 && <><option value="xz">XZ plane</option><option value="yz">YZ plane</option></>}</select></label>
    <label>Keyboard step<input aria-label="Spline handle step" type="number" min="0.000001" step="0.01" value={step} onChange={e => setStep(Number(e.target.value))}/></label>
    <label>Comb scale (length²)<input aria-label="Spline curvature comb scale" type="number" min="0" step="0.01" value={comb} onChange={e => setComb(Number(e.target.value))}/></label>
    <svg data-testid="scene-spline-handle-canvas" viewBox="0 0 340 260" style={{ width: "100%", background: "#f0f7f8", touchAction: "none" }} onPointerMove={move} onPointerUp={end} onPointerCancel={() => { drag.current = null; setDraft(null); }}>
      <path d={path(controls)} stroke="#94a3b8" fill="none" strokeDasharray="4 3"/><path d={path(samples)} stroke="#087c87" fill="none" strokeWidth="2"/>
      {samples.map((p, i) => { const t = preview.domain.tMin + i / 64 * (preview.domain.tMax - preview.domain.tMin), jet = splineJet(preview, t), speed = norm(jet.first); if (speed < 1e-10)
        return null; const curvature = scale(sub(jet.second, scale(jet.first, dot(jet.first, jet.second) / (speed * speed))), 1 / (speed * speed)), a = position(p), b = position(add(p, scale(curvature, Number.isFinite(comb) ? comb : 0))); return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#f59e0b" opacity=".55"/>; })}
      {controls.map((p, i) => { const v = position(p); return <g key={i}><circle data-testid={`scene-spline-handle-${i}`} cx={v.x} cy={v.y} r={5 + Math.min(3, Math.abs(Math.log(preview.weights[i])))} fill={i === selected ? "#c2410c" : "#6d28d9"} tabIndex={0} role="slider" aria-label={`Spline handle P${i}`} aria-valuetext={`${p.x}, ${p.y}, ${p.z}`} onPointerDown={e => begin(e, i)} onKeyDown={e => { if (locked || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key))
        return; e.preventDefault(); const delta = (Number.isFinite(step) && step > 0 ? step : .05) * (e.shiftKey ? 10 : 1), axis = e.key === "ArrowLeft" || e.key === "ArrowRight" ? axes[0] : axes[1], point = { ...p, [axis]: p[axis] + (e.key === "ArrowLeft" || e.key === "ArrowDown" ? -delta : delta) }; setSelected(i); onCommit(moveSplineControlPoint(definition, i, definition.dimension === 3 ? point : { x: point.x, y: point.y })); }}/><text x={v.x + 7} y={v.y - 7} fontSize="10">P{i}</text></g>; })}
      <text x="12" y="250" fontSize="10">{plane.toUpperCase()} handles · orange: projected curvature comb</text>
    </svg><p>Drag a handle in the selected coordinate plane, or focus it and use arrow keys. Unshown coordinates and NURBS weights are preserved.</p>
  </div>;
}
export function CurveSceneSplineTools({ workspace, onChange }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
}) {
    const scene = workspace.scene, active = scene.entries.find(e => e.id === scene.activeId), [continuity, setContinuity] = useState<"G1" | "G2" | "C0" | "C1" | "C2">("G1"), [knot, setKnot] = useState(.5), [notice, setNotice] = useState("");
    const runtime = active ? curveFromSceneDefinition(active.definition) : null, spline = runtime && "spline" in runtime ? (runtime as SplineCurve).spline : null;
    const run = (action: () => void) => { try {
        action();
    }
    catch (e) {
        setNotice(String(e));
    } };
    const commit = (next: CanonicalSplineDefinition, label: string) => run(() => { if (!active)
        throw new Error("Activate a spline first."); const edited = editSceneCurve(scene, active.id, { definition: definitionWithSpline(active.definition, next) }); onChange(recordSceneChange(workspace, edited, label, "spline-edit", { source: active.id, degree: next.degree, knots: [...next.knotVector], weights: [...next.weights] })); setNotice(`${label}; source revision and before/after evidence retained.`); });
    const constrain = () => run(() => {
        const sources = scene.selectedIds.map(id => scene.entries.find(e => e.id === id)!);
        if (sources.length !== 2)
            throw new Error("Select two distinct splines in order: left endpoint, then editable right start.");
        if (sources[0].definition.units.position !== sources[1].definition.units.position || sources[0].definition.coordinateSystem !== sources[1].definition.coordinateSystem)
            throw new Error("Join sources must share units and coordinates.");
        const curves = sources.map(s => curveFromSceneDefinition(s.definition));
        if (curves.some(c => !("spline" in c)))
            throw new Error("Select authored spline sources for endpoint continuity.");
        const [left, right] = curves.map(c => (c as SplineCurve).spline), before = splineJoinEvidence(left, right), next = constrainSceneSplineJoin(left, right, continuity), after = splineJoinEvidence(left, next), edited = editSceneCurve(scene, sources[1].id, { definition: definitionWithSpline(sources[1].definition, next) });
        const updated = recordSceneChange(workspace, edited, `${continuity} join: ${sources[0].name} → ${sources[1].name}`, "continuity", { continuity, left: sources[0].id, right: sources[1].id, method: "Rational Cox-de Boor endpoint jets; fixed knots/weights; solve the right endpoint controls; verify position, tangent and curvature." });
        const evidence = updated.sceneEvidence.at(-1)!;
        evidence.sources.unshift({ id: sources[0].id, revision: sources[0].definition.identity.curveRevision, fingerprint: sources[0].definition.fingerprint, name: sources[0].name, definition: JSON.parse(JSON.stringify(sources[0].definition)) });
        evidence.summary = { ...evidence.summary, "Before gap": before.gap, "After gap": after.gap, "Before tangent angle (rad)": before.tangentAngle, "After tangent angle (rad)": after.tangentAngle, "Before curvature-vector jump": before.curvatureJump, "After curvature-vector jump": after.curvatureJump };
        onChange(updated);
        setNotice(`Applied ${continuity} to ${sources[1].name}; actual-source endpoint evidence retained.`);
    });
    return <section className="curve-scene-tool" data-testid="curve-scene-spline-tools"><h4>Spline handles, knots and continuity</h4>
    {spline ? <><SplineHandles definition={spline} locked={!!active?.locked} onCommit={next => commit(next, "Moved spline handle")}/>
      <label>Knot insertion parameter<input aria-label="Scene knot parameter" type="number" value={knot} onChange={e => setKnot(Number(e.target.value))}/></label>
      <button disabled={active?.locked || spline.kind === "bezier"} onClick={() => run(() => commit(insertSplineKnot(spline, knot), "Inserted spline knot"))}>Insert scene knot</button>
      <button disabled={active?.locked || spline.controlPoints.length !== spline.degree + 1} onClick={() => run(() => commit(elevateRationalBezier(spline), "Elevated spline degree"))}>Elevate scene degree</button>
      <p>Degree elevation preserves a single clamped Bézier span, including rational weights. Multi-span elevation is withheld; knot insertion remains shape preserving.</p></> : <p>Activate a Bézier, B-spline or NURBS source to edit its handles. Point fitting can create a spline from imported data.</p>}
    <label>Actual-source endpoint continuity<select aria-label="Scene join continuity" value={continuity} onChange={e => setContinuity(e.target.value as typeof continuity)}>{["C0", "G1", "G2", "C1", "C2"].map(c => <option key={c}>{c}</option>)}</select></label>
    <button onClick={constrain}>Constrain selected spline pair</button><p>The first selected source supplies its end jet; the second source's start controls are edited. Locked sources, periodic endpoints and stationary tangent constraints are rejected.</p>
    {notice && <p role="status">{notice}</p>}
  </section>;
}
