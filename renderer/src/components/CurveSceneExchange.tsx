import { useState } from "react";
import { buildSplineCurve, type AnyCurve } from "@math3d/core";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { addSceneCurve } from "../curveAnalysis/curveScene";
import { adaptCurveDefinition } from "../curveAnalysis/infrastructure";
import { fitCurvePoints, parseCurvePoints, exportCurveSource, importCurveSource, exportSampledCurve, type CurveFitStudy, type CurveFitOptions } from "../curveAnalysis/curveFitExchange";
import { makeWorkflowEvidence, workflowSource, workflowSeriesSvg, type CurveWorkflowEvidence } from "../curveAnalysis/curveWorkflowEvidence";
import { appendWorkflowEvidence } from "../curveAnalysis/curveSceneEvidence";
export const downloadCurveText = (name: string, text: string, type = "text/plain") => { const url = URL.createObjectURL(new Blob([text], { type })), a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); };
export function CurveSceneExchange({ workspace, onChange, onEvidence, onPreview }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
    onEvidence: (e: CurveWorkflowEvidence) => void;
    onPreview: (curve: AnyCurve | null) => void;
}) {
    const [text, setText] = useState("x,y\n0,0\n0.125,0.015625\n0.25,0.0625\n0.375,0.140625\n0.5,0.25\n0.625,0.390625\n0.75,0.5625\n0.875,0.765625\n1,1"), [dimension, setDimension] = useState<2 | 3>(2), [degree, setDegree] = useState(3), [controls, setControls] = useState(6), [tolerance, setTolerance] = useState(.01), [parameterization, setParameterization] = useState<"chord" | "centripetal">("chord"), [ridge, setRidge] = useState(0), [units, setUnits] = useState("scene-unit"), [name, setName] = useState("Imported point curve"), [projection, setProjection] = useState<"xy" | "xz" | "yz">("xy"), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false), [result, setResult] = useState<{
        fit: CurveFitStudy;
        signature: string;
    } | null>(null);
    const active = workspace.scene.entries.find(e => e.id === workspace.scene.activeId), options: CurveFitOptions = { dimension, degree, controls, tolerance, parameterization, ridge, units }, signature = JSON.stringify({ text, options }), current = result?.signature === signature;
    const run = (action: () => void) => { setBusy(true); setTimeout(() => { try {
        action();
    }
    catch (e) {
        setNotice(String(e));
    }
    finally {
        setBusy(false);
    } }, 0); };
    const fitEvidence = (fit: CurveFitStudy, definition?: Parameters<typeof workflowSource>[0]) => makeWorkflowEvidence({ kind: "fit", label: `Point fit: ${name}`, sources: definition ? [workflowSource(definition)] : [], settings: { ...fit.options }, method: fit.method, warnings: [...(!fit.accepted ? ["The maximum corresponding-parameter residual exceeds the requested tolerance. This fit was not accepted for commitment."] : []), "Residuals refer to the supplied ordered points and retained parameterization; they are not a certified global Hausdorff error."], summary: { "Input points": fit.points.length, "Spline controls": fit.spline.controlPoints.length, "Degree": fit.spline.degree, "Maximum residual": fit.maximum, "RMS residual": fit.rms, "Tolerance accepted": fit.accepted, "Position unit": fit.options.units }, columns: ["Input index", "Parameter", "x", "y", "z", "Residual"], rows: fit.points.map((p, i) => [i, fit.parameters[i], p.x, p.y, p.z, fit.residuals[i]]), series: [{ label: "Corresponding-parameter fit residuals", xLabel: "input parameter", yLabel: fit.options.units, points: fit.residuals.map((r, i) => ({ x: fit.parameters[i], y: r })) }] });
    const updateText = (value: string) => { setText(value); try {
        const first = value.split(/\r?\n/).find(l => l.trim().startsWith("#"));
        if (first) {
            const metadata = JSON.parse(first.trim().slice(1));
            if (typeof metadata.units?.position === "string")
                setUnits(metadata.units.position);
        }
    }
    catch { /* Plain point tables need no metadata. */ } };
    return <section className="curve-scene-tool" data-testid="curve-scene-exchange"><h4>Point import, fitted splines and curve exchange</h4>
    <label>Curve source or point file<input aria-label="Curve point or source file" type="file" accept=".csv,.txt,.json" onChange={async (e) => { try {
        const file = e.target.files?.[0];
        if (!file)
            return;
        if (file.size > 3 * 1024 * 1024)
            throw new Error("Choose a point/source file below 3 MiB.");
        updateText(await file.text());
        setNotice(`Loaded ${file.name}; inspect the input before importing.`);
    }
    catch (error) {
        setNotice(String(error));
    }
    finally {
        e.target.value = "";
    } }}/></label>
    <label>Point CSV / JSON, or complete source JSON<textarea aria-label="Curve point input" value={text} onChange={e => updateText(e.target.value)}/></label>
    <label>New source name<input aria-label="Imported curve name" maxLength={160} value={name} onChange={e => setName(e.target.value)}/></label>
    <label>Point dimension<select aria-label="Point curve dimension" value={dimension} onChange={e => setDimension(Number(e.target.value) as 2 | 3)}><option value="2">2D x,y</option><option value="3">3D x,y,z</option></select></label>
    <label>Position units<input aria-label="Point curve units" maxLength={80} value={units} onChange={e => setUnits(e.target.value)}/></label>
    <div className="curve-scene-actions"><button disabled={busy} onClick={() => run(() => {
            const points = parseCurvePoints(text, dimension), d = adaptCurveDefinition({ id: "points", revision: 1, label: name, representation: "polyline", dimension, points: points.map(p => dimension === 3 ? [p.x, p.y, p.z] : [p.x, p.y]), domain: { parameter: "u", min: 0, max: 1, closed: false, periodic: false }, units: { position: units, parameter: "ordered-point parameter", angle: "rad" } }), scene = addSceneCurve(workspace.scene, d, null, { name }), entry = scene.entries.at(-1)!;
            const evidence = makeWorkflowEvidence({ kind: "exchange", label: `Imported ordered points: ${entry.name}`, sources: [workflowSource(entry.definition)], settings: { dimension, units, format: "CSV / JSON point array" }, method: "Finite ordered input vertices retained as an independent polyline. No interpolation smoothness or analytic fidelity is claimed.", warnings: [], summary: { "Input points": points.length, "Position unit": units }, columns: ["Index", "x", "y", "z"], rows: points.map((p, i) => [i, p.x, p.y, p.z]), series: [] });
            onChange(appendWorkflowEvidence({ ...workspace, scene }, evidence));
            setNotice(`Imported ${points.length} ordered points as ${entry.name}.`);
        })}>Import ordered point curve</button>
      <button disabled={busy} onClick={() => run(() => { const d = importCurveSource(text), scene = addSceneCurve(workspace.scene, d, null, { name: name.trim() || d.identity.label }); onChange({ ...workspace, scene }); setNotice(`Imported the complete ${d.representation} evaluator with original units and settings.`); })}>Import complete curve source</button></div>
    <h5>Least-squares B-spline fitting</h5><label>Fit degree<input aria-label="Fit degree" type="number" min="1" max="5" value={degree} onChange={e => setDegree(Number(e.target.value))}/></label>
    <label>Fit controls<input aria-label="Fit control count" type="number" min="2" max="64" value={controls} onChange={e => setControls(Number(e.target.value))}/></label>
    <label>Fit tolerance<input aria-label="Fit tolerance" type="number" min="0.000000001" step="0.001" value={tolerance} onChange={e => setTolerance(Number(e.target.value))}/></label>
    <label>Fit parameterization<select aria-label="Fit parameterization" value={parameterization} onChange={e => setParameterization(e.target.value as typeof parameterization)}><option value="chord">Chord length</option><option value="centripetal">Centripetal</option></select></label>
    <label>Interior-coordinate ridge<input aria-label="Fit ridge" type="number" min="0" step="0.00001" value={ridge} onChange={e => setRidge(Number(e.target.value))}/></label>
    <button disabled={busy} onClick={() => run(() => { const fit = fitCurvePoints(parseCurvePoints(text, dimension), options); onEvidence(fitEvidence(fit)); setResult({ fit, signature }); onPreview(buildSplineCurve(fit.spline)); setNotice(`Fit ${fit.accepted ? "accepted" : "exceeds tolerance"}: maximum ${fit.maximum.toPrecision(6)}, RMS ${fit.rms.toPrecision(6)} ${units}.`); })}>Preview and retain point fit</button>
    <button disabled={busy || !current || !result?.fit.accepted} onClick={() => run(() => { if (!result || !current || !result.fit.accepted)
        throw new Error("Recompute an accepted fit before committing."); const scene = addSceneCurve(workspace.scene, result.fit.definition, null, { name }); onChange(appendWorkflowEvidence({ ...workspace, scene }, fitEvidence(result.fit, scene.entries.at(-1)!.definition))); onPreview(null); setNotice("Committed a fitted spline with original points, parameters and residuals retained."); })}>Commit fitted spline</button>
    {result && <><p>{current ? "Current settings" : "Settings changed; recompute before commitment"} · max residual {result.fit.maximum.toPrecision(6)} · {result.fit.accepted ? "within tolerance" : "outside tolerance"}</p><div dangerouslySetInnerHTML={{ __html: workflowSeriesSvg({ label: "Point-fit residuals", xLabel: "input parameter", yLabel: result.fit.options.units, points: result.fit.residuals.map((y, i) => ({ x: result.fit.parameters[i], y })) }) }}/></>}
    <h5>Export active source</h5><p>Source JSON preserves the evaluator, controls, weights, recipes and units. CSV and OBJ retain sampled 3D geometry; SVG uses an explicitly labelled projection. Invalid gaps are preserved.</p>
    <label>SVG projection<select aria-label="Curve SVG projection" value={projection} onChange={e => setProjection(e.target.value as typeof projection)}>{["xy", "xz", "yz"].map(v => <option key={v}>{v}</option>)}</select></label>
    <div className="curve-scene-actions">{(["json", "csv", "svg", "obj"] as const).map(format => <button key={format} disabled={!active || busy} onClick={() => run(() => { if (!active)
        throw new Error("Activate a Curve first."); const raw = format === "json" ? exportCurveSource(active.definition) : exportSampledCurve(active.definition, format, { tolerance, projection }); downloadCurveText(`curve-source.${format}`, raw, format === "svg" ? "image/svg+xml" : format === "json" ? "application/json" : "text/plain"); setNotice(`Exported ${format.toUpperCase()} for ${active.name}.`); })}>Export curve {format.toUpperCase()}</button>)}</div>
    {notice && <p role="status">{notice}</p>}
  </section>;
}
