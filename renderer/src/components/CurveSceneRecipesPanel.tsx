import { recordSceneChange } from "../curveAnalysis/curveSceneEvidence";
import { useState } from "react";
import type { AnyCurve, DerivedCurveOperation } from "@math3d/core";
import type { CurveAnalysisWorkspaceDocument } from "../curveAnalysis/persistence";
import { commitScenePreview, scenePreview } from "../curveAnalysis/curveScene";
import { regenerateSceneCurve, regenerateSceneDependents, setSceneRecipeState } from "../curveAnalysis/curveSceneRecipes";
export function CurveSceneRecipesPanel({ workspace, onChange, onPreview }: {
    workspace: CurveAnalysisWorkspaceDocument;
    onChange: (workspace: CurveAnalysisWorkspaceDocument) => void;
    onPreview: (curve: AnyCurve | null) => void;
}) {
    const [operation, setOperation] = useState<DerivedCurveOperation>("trim"), [start, setStart] = useState(0), [end, setEnd] = useState(1), [parameter, setParameter] = useState(.5), [distance, setDistance] = useState(.1), [tolerance, setTolerance] = useState(.00001), [notice, setNotice] = useState("");
    const scene = workspace.scene, active = scene.entries.find(e => e.id === scene.activeId);
    const run = (action: () => void) => { try {
        action();
    }
    catch (e) {
        setNotice(String(e));
    } };
    const change = (next: typeof scene) => { onChange(recordSceneChange(workspace, next, "Derived recipe change", "recipe", { source: "retained output recipe records" })); setNotice("Recipe state retained in the project."); };
    const parameters = () => ({ interval: [start, end], parameter, distance, tolerance });
    const selection = () => ({ ...scene, selectedIds: operation === "join" ? scene.selectedIds : active ? [active.id] : [] });
    return <section className="curve-scene-tool" data-testid="curve-scene-recipes"><h4>Editable dependency recipes</h4>
    <label>Recipe operation<select aria-label="Scene recipe operation" value={operation} onChange={e => setOperation(e.target.value as DerivedCurveOperation)}>{["trim", "split", "reverse", "join", "offset"].map(op => <option key={op}>{op}</option>)}</select></label>
    {operation === "trim" && <><label>Trim start<input aria-label="Recipe trim start" type="number" value={start} onChange={e => setStart(Number(e.target.value))}/></label><label>Trim end<input aria-label="Recipe trim end" type="number" value={end} onChange={e => setEnd(Number(e.target.value))}/></label></>}
    {operation === "split" && <label>Split parameter<input aria-label="Recipe split parameter" type="number" value={parameter} onChange={e => setParameter(Number(e.target.value))}/></label>}
    {operation === "offset" && <label>Offset distance<input aria-label="Recipe offset distance" type="number" step="0.01" value={distance} onChange={e => setDistance(Number(e.target.value))}/></label>}
    <label>Operation tolerance<input aria-label="Recipe tolerance" type="number" min="0.000000001" step="0.00001" value={tolerance} onChange={e => setTolerance(Number(e.target.value))}/></label>
    <p>Trim/split use the original parameter domain. Join uses the two selected sources in order. Other operations use the active source.</p>
    {operation === "offset" && <p>The contact scan samples the offset and can miss narrow features.</p>}
    <div className="curve-scene-actions"><button onClick={() => run(() => {
        onPreview(null);
        const p = scenePreview(selection(), operation, parameters());
        onPreview(p.branches[0] ?? null);
        setNotice([`${p.status}; ${p.branches.length} branches.`, p.joinDescription, ...p.warnings.map(w => w.message)].filter(Boolean).join(" "));
    })}>Preview recipe</button>
      <button onClick={() => run(() => { onPreview(null); const p = scenePreview(selection(), operation, parameters()); if (!p.branches.length || p.status === "error")
        throw new Error(p.warnings.map(w => w.message).join(" ")); change(commitScenePreview(scene, p)); })}>Commit evaluator recipe</button>
      <button onClick={() => run(() => change(regenerateSceneDependents(scene)))}>Regenerate stale recipes</button></div>
    {active?.origin && <><p>{active.name}: {active.origin.operation} · {active.origin.state ?? "live"} · branch {active.origin.branch + 1}</p>
      <label>Retained recipe parameters<textarea aria-label="Retained recipe parameters" defaultValue={JSON.stringify(active.origin.parameters, null, 2)} key={`${active.id}:${active.definition.identity.curveRevision}`} onBlur={e => { try {
            JSON.parse(e.target.value);
            setNotice("");
        }
        catch {
            setNotice("Recipe parameters must be valid JSON.");
        } }}/></label>
      <div className="curve-scene-actions"><button disabled={active.locked || active.origin.state === "frozen" || active.origin.state === "detached"} onClick={e => run(() => { const section = e.currentTarget.closest("section")!, input = section.querySelector<HTMLTextAreaElement>('[aria-label="Retained recipe parameters"]')!; change(regenerateSceneCurve(scene, active.id, JSON.parse(input.value))); })}>Apply parameters and regenerate</button>
        <button disabled={active.locked} onClick={() => run(() => change(setSceneRecipeState(scene, active.id, "frozen")))}>Freeze recipe</button>
        <button disabled={active.locked || active.origin.state === "detached"} onClick={() => run(() => change(setSceneRecipeState(scene, active.id, "live")))}>Resume recipe</button>
        <button disabled={active.locked} onClick={() => run(() => change(setSceneRecipeState(scene, active.id, "detached")))}>Detach recipe</button></div>
      <details><summary>Recipe history and generations</summary>{(active.origin.history ?? []).map((h, i) => <p key={i}>{h.action} · r{h.revision} · {new Date(h.at).toISOString()} · {h.detail}</p>)}</details></>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
