import { registerCurveReportSource } from "./curveReportSource";
import { buildSplineCurve, createSplineDefinition, createDocumentIdentity, createCurveDocument, canonicalJsonStringify, structuralHash, createCurveWorkspaceAttachment, createMixedWorkspaceDocument, sampleUniform, resolveCurveJoinEndpoints, CURVE_JOIN_SEAM_PARAMETER, type AnyCurve, type CanonicalJsonValue, type CurveDocument, type MixedWorkspaceDocument, type DerivedCurveParameters, type DerivedCurvePreview, type DerivedCurveOperation } from "@math3d/core";
import { inspectDerivedCurvePreview } from "./curveDerivedPreview";
import { evaluateCurveRecipe, readCurveRecipe, type CurveRecipe } from "./curveRecipe";
import { compileExpression } from "../math/expression";
import { createCurveIdentity } from "./infrastructure";
import { curveDocumentFromLegacyDefinition } from "./curveDocumentAdapter";
import type { CanonicalCurveDefinition } from "./contracts";
import type { CurveAnalysisWorkspaceDocument } from "./persistence";
export type CurveSceneOrigin = {
    operation: string;
    sources: {
        id: string;
        revision: number;
    }[];
    parameters: CanonicalJsonValue;
    fidelity: "sampled" | "recipe";
    state?: "live" | "frozen" | "detached";
    history?: {action:string;at:number;revision:number;detail:string}[];
    branch: number;
};
export type CurveSceneEntry = {
    id: string;
    name: string;
    visible: boolean;
    locked: boolean;
    group: string;
    definition: CanonicalCurveDefinition;
    previewPoints?: readonly (readonly number[])[];
    documentId?: string;
    origin?: CurveSceneOrigin;
};
export type CurveSceneState = {
    version: 1;
    entries: CurveSceneEntry[];
    activeId: string | null;
    selectedIds: string[];
};
export const CURVE_SCENE_SOURCE_LIMIT = 64;
export const CURVE_SCENE_VERTEX_EDIT_LIMIT = 8192;
export const emptyCurveScene = (): CurveSceneState => ({ version: 1, entries: [], activeId: null, selectedIds: [] });
/** Authored scene entries own their editing and CurveMesh state. Synthesized
 * native display copies retain documentId and defer to an existing replay editor. */
export function curveSceneNavigationTarget(scene: CurveSceneState, documentId: string, hasNativeEditor: boolean): CurveSceneEntry | null {
    return scene.entries.find(entry => (!hasNativeEditor || !entry.documentId) && curveSceneDocument(entry).identity.id === documentId) ?? null;
}
export const curvePlainJson = (value: unknown): CanonicalJsonValue => JSON.parse(JSON.stringify(value, (_key, v) => ArrayBuffer.isView(v) ? Array.from(v as unknown as ArrayLike<number>) : v));
export function parseCurveScene(value: unknown): CurveSceneState {
    if (value === undefined)
        return emptyCurveScene();
    const s = value as CurveSceneState;
    if (!s || s.version !== 1 || !Array.isArray(s.entries) || s.entries.length > CURVE_SCENE_SOURCE_LIMIT || !Array.isArray(s.selectedIds))
        throw new Error("Invalid Curve scene.");
    const ids = new Set<string>();
    for (const entry of s.entries) {
        const d = entry?.definition;
        if (!entry || typeof entry.id !== "string" || !entry.id || ids.has(entry.id) || typeof entry.name !== "string" || !entry.name.trim() || entry.name.length > 160
            || typeof entry.visible !== "boolean" || typeof entry.locked !== "boolean" || typeof entry.group !== "string" || entry.group.length > 80
            || !d || d.version !== 1 || d.identity?.curveId !== entry.id || !Number.isSafeInteger(d.identity.curveRevision) || d.identity.curveRevision < 1
            || !d.domain || !Number.isFinite(d.domain.min) || !Number.isFinite(d.domain.max) || d.domain.max <= d.domain.min)
            throw new Error("Invalid Curve scene entry.");
        ids.add(entry.id);
        curveSceneDocument(entry);
        readCurveRecipe(d);
        curveFromSceneDefinition(d);
        if(entry.previewPoints&&(!Array.isArray(entry.previewPoints)||entry.previewPoints.length>8192||entry.previewPoints.some(p=>!Array.isArray(p)||p.length!==d.dimension||!p.every(Number.isFinite))))throw new Error("Invalid Curve preview evidence.");
        if (entry.origin && (!Array.isArray(entry.origin.sources) || typeof entry.origin.operation !== "string"
            || entry.origin.sources.some(source => typeof source.id !== "string" || !Number.isSafeInteger(source.revision))))
            throw new Error("Invalid derived Curve lineage.");
        if(entry.origin&&(entry.origin.state!==undefined&&!["live","frozen","detached"].includes(entry.origin.state)||entry.origin.history!==undefined&&(!Array.isArray(entry.origin.history)||entry.origin.history.length>32||entry.origin.history.some(h=>typeof h.action!=="string"||typeof h.detail!=="string"||!Number.isFinite(h.at)||!Number.isSafeInteger(h.revision)))))throw new Error("Invalid retained Curve recipe history.");
    }
    if (s.activeId !== null && !ids.has(s.activeId) || s.selectedIds.some(id => !ids.has(id)) || new Set(s.selectedIds).size !== s.selectedIds.length)
        throw new Error("Invalid Curve scene selection.");
    const done=new Set<string>(),path=new Set<string>(),byId=new Map(s.entries.map(e=>[e.id,e]));
    const visit=(id:string)=>{if(path.has(id))throw new Error("Cyclic live Curve dependency; the scene was not restored.");if(done.has(id))return;const origin=byId.get(id)?.origin;if(!origin||origin.state==="frozen"||origin.state==="detached"){done.add(id);return;}path.add(id);for(const input of origin.sources)if(byId.has(input.id))visit(input.id);path.delete(id);done.add(id);};
    s.entries.forEach(entry=>visit(entry.id));
    return JSON.parse(canonicalJsonStringify(s));
}
export function identifySceneDefinition(definition: CanonicalCurveDefinition, id: string, name: string, revision: number): CanonicalCurveDefinition {
    const next = { ...definition, identity: createCurveIdentity({ id, revision, label: name, representation: definition.representation, sourceModule: definition.identity.sourceModule }) };
    return { ...next, fingerprint: structuralHash({ id, revision, representation: next.representation, dimension: next.dimension, domain: next.domain, source: next.source,
            units: next.units, sampling: next.sampling, orientation: next.orientation, dependencies: next.dependencies }) };
}
export function curveSceneDocument(entry: CurveSceneEntry): CurveDocument {
    const base = curveDocumentFromLegacyDefinition({ ...entry.definition, identity: { ...entry.definition.identity, label: entry.name } });
    return createCurveDocument({ ...base, identity: createDocumentIdentity((entry.documentId ?? base.identity.id) as typeof base.identity.id, base.source, entry.definition.identity.curveRevision) });
}
export function isDirectRecordedPolyline(definition: CanonicalCurveDefinition) {
    return definition.representation === "polyline" && definition.source.settings?.recipe === undefined;
}

export function scenePolylinePath(definition: CanonicalCurveDefinition): readonly (readonly number[])[] {
    const vertices = definition.source.points ?? [];
    if (vertices.some(point => point.length !== definition.dimension || !point.every(Number.isFinite)))
        throw new Error("Polyline vertices must be finite and match the source dimension.");
    if (vertices.length < 2)
        throw new Error("A stored polyline requires at least two points.");

    const first = vertices[0], last = vertices[vertices.length - 1];
    const needsClosingEdge = definition.domain.closed && Math.hypot(...first.map((value, index) => value - last[index])) > 1e-12;
    return needsClosingEdge ? [...vertices, first] : vertices;
}

const CURVE_RECIPE_DEPTH_LIMIT = 12;

export function curveFromSceneDefinition(d: CanonicalCurveDefinition, depth = 0): AnyCurve {
    return registerCurveReportSource(evaluateSceneCurveDefinition(d, depth), { kind: "definition", definition: d });
}
function evaluateSceneCurveDefinition(d: CanonicalCurveDefinition, depth: number): AnyCurve {
    if (depth > CURVE_RECIPE_DEPTH_LIMIT) throw new Error("Curve recipe nesting exceeds 12 generations. Sample an intermediate curve as a new independent source.");
    if(readCurveRecipe(d)) return evaluateCurveRecipe(d, input => curveFromSceneDefinition(input, depth+1));
    const domain = { tMin: d.domain.min, tMax: d.domain.max, closed: d.domain.closed, periodic: d.domain.periodic };
    if (["bezier", "b-spline", "nurbs"].includes(d.representation)) {
        const points = (d.source.controlPoints ?? []).map(p => d.dimension === 3 ? { x: p[0], y: p[1], z: p[2] } : { x: p[0], y: p[1] });
        return buildSplineCurve(createSplineDefinition({ id: d.identity.curveId, name: d.identity.label, kind: d.representation as "bezier" | "b-spline" | "nurbs", dimension: d.dimension,
            degree: Number(d.source.settings?.degree ?? Math.max(1, points.length - 1)), controlPoints: points, knotVector: d.source.knots, weights: d.source.weights,
            closed: d.domain.closed, periodic: d.domain.periodic, domain }));
    }
    if (d.representation === "polyline") {
        const points = scenePolylinePath(d);
        return { id: d.identity.curveId, name: d.identity.label, kind: "polyline", dimension: d.dimension, domain:{...domain,breakpoints:points.map((_,i)=>domain.tMin+i/(points.length-1)*(domain.tMax-domain.tMin))}, eval: (t: number) => {
                const u = Math.max(0, Math.min(1, (t - domain.tMin) / (domain.tMax - domain.tMin))) * (points.length - 1), i = Math.min(points.length - 2, Math.floor(u)), f = u - i;
                return { x: points[i][0] * (1 - f) + points[i + 1][0] * f, y: points[i][1] * (1 - f) + points[i + 1][1] * f, ...(d.dimension === 3 ? { z: points[i][2] * (1 - f) + points[i + 1][2] * f } : {}) };
            } } as AnyCurve;
    }
    const e = d.source.expressions ?? {}, parameter = d.domain.parameter;
    const x = e.x ?? (d.representation === "explicit" ? parameter : undefined), y = e.y ?? e.formula, z = e.z ?? "0";
    const compile = (expression: string | undefined) => { const compiled = compileExpression(expression ?? "", [parameter]); if (!compiled.fn)
        throw new Error(`This Curve definition cannot be evaluated: ${expression ?? "missing expression"}`); return compiled.fn; };
    const fx = compile(x), fy = compile(y), fz = d.dimension === 3 ? compile(z) : null;
    return { id: d.identity.curveId, name: d.identity.label, kind: "parametric", dimension: d.dimension, domain,
        eval: (t: number) => ({ x: fx({ [parameter]: t }), y: fy({ [parameter]: t }), ...(fz ? { z: fz({ [parameter]: t }) } : {}) }) } as AnyCurve;
}
export function addSceneCurve(scene: CurveSceneState, definition: CanonicalCurveDefinition, curve: AnyCurve | null, options: {
    id?: string;
    name?: string;
} = {}): CurveSceneState {
    if (scene.entries.length >= CURVE_SCENE_SOURCE_LIMIT)
        throw new Error(`A Curve scene supports up to ${CURVE_SCENE_SOURCE_LIMIT} sources.`);
    const id = options.id ?? `curve-${crypto.randomUUID()}`, name = options.name?.trim() || definition.identity.label;
    let saved = identifySceneDefinition(JSON.parse(JSON.stringify(definition)), id, name, 1);
    try {
        curveFromSceneDefinition(saved);
        curveSceneDocument({ id, name, visible: true, locked: false, group: "", definition: saved });
    }
    catch (error) {
        if (!curve)
            throw error;
        const rows = sampleUniform(curve, 257);
        if (rows.some(r => ![r.point.x, r.point.y, ...("z" in r.point ? [r.point.z] : [])].every(Number.isFinite)))
            throw new Error("This source has invalid samples. Resolve its diagnostics before adding a sampled copy.");
        saved = identifySceneDefinition({ ...saved, representation: "polyline", source: { familyId: `sampled:${definition.source.familyId}`, points: rows.map(r => "z" in r.point ? [r.point.x, r.point.y, r.point.z] : [r.point.x, r.point.y]) },
            warnings: [...saved.warnings, "Stored as a sampled polyline because this source has no portable evaluator."] }, id, name, 1);
    }
    return parseCurveScene({ ...scene, entries: [...scene.entries, { id, name, visible: true, locked: false, group: "", definition: saved }], activeId: id, selectedIds: [id] });
}
export function editSceneCurve(scene: CurveSceneState, id: string, patch: Partial<Pick<CurveSceneEntry, "name" | "visible" | "locked" | "group">> & {
    definition?: CanonicalCurveDefinition;
}): CurveSceneState {
    return parseCurveScene({ ...scene, entries: scene.entries.map(entry => {
            if (entry.id !== id)
                return entry;
            if (entry.locked && (patch.definition || patch.name !== undefined || patch.group !== undefined))
                throw new Error("Unlock the Curve before editing its source or metadata.");
            const name = patch.name?.trim() ?? entry.name;
            if (!name)
                throw new Error("A Curve name is required.");
            const d = patch.definition ? identifySceneDefinition(patch.definition, id, name, entry.definition.identity.curveRevision + 1) : { ...entry.definition, identity: { ...entry.definition.identity, label: name } };
            if (patch.definition)
                curveFromSceneDefinition(d);
            return { ...entry, ...patch, name, definition: d };
        }) });
}
export const sceneOriginStatus = (entry: CurveSceneEntry, scene: CurveSceneState) => !entry.origin ? "source" : entry.origin.state === "frozen" ? "frozen" : entry.origin.state === "detached" ? "detached" : entry.origin.sources.some(s => !scene.entries.some(e => e.id === s.id)) ? "missing-source"
    : entry.origin.sources.some(s => scene.entries.find(e => e.id === s.id)?.definition.identity.curveRevision !== s.revision) ? "stale" : "recorded";

type JoinEndpoints = ReturnType<typeof resolveCurveJoinEndpoints>;

const joinOutsideTolerance = ({ selected, tolerance }: JoinEndpoints) =>
    !Number.isFinite(selected.distance) || !(selected.distance <= tolerance);

function describeJoin({ selected, tolerance }: JoinEndpoints, [first, second]: readonly CanonicalCurveDefinition[]) {
    const format = (value: number) => Number.isFinite(value) ? String(Number(value.toPrecision(8))) : "unavailable";
    const point = (p: typeof selected.a) => `(${[p.x, p.y, ...("z" in p ? [p.z as number] : [])].map(format).join(", ")})`;
    const unit = first.units.position;
    const gap = Number.isFinite(selected.distance) ? `${format(selected.distance)} ${unit}` : "unavailable";
    return `${first.identity.label} ${selected.reverseA ? "start" : "end"} ${point(selected.a)} → ${second.identity.label} ${selected.reverseB ? "end" : "start"} ${point(selected.b)}. Endpoint gap ${gap} · Tolerance ${format(tolerance)} ${unit}.`;
}

export function retainedCurveJoinGap(definition: CanonicalCurveDefinition, domain: AnyCurve["domain"]) {
    let { tMin: lo, tMax: hi } = domain;
    for (let depth = 0; depth <= CURVE_RECIPE_DEPTH_LIMIT; depth++) {
        const recipe = readCurveRecipe(definition);
        if (!recipe) return null;
        const [first, second] = recipe.inputs;
        if (recipe.operation === "join") {
            // The evaluator takes the left branch at the seam itself. An interval
            // starting at the seam still jumps if it also samples its right side.
            if (!second || lo > CURVE_JOIN_SEAM_PARAMETER || hi <= CURVE_JOIN_SEAM_PARAMETER) return null;
            const endpoints = resolveCurveJoinEndpoints(curveFromSceneDefinition(first, depth + 1), curveFromSceneDefinition(second, depth + 1),
                (recipe.parameters ?? {}) as DerivedCurveParameters);
            if (!joinOutsideTolerance(endpoints)) return null;
            const { label, curveRevision } = definition.identity;
            const archivedJoin = depth ? `Saved join ${label} r${curveRevision}. ` : "";
            return {
                gap: Number.isFinite(endpoints.selected.distance) ? endpoints.selected.distance : null,
                tolerance: endpoints.tolerance,
                message: `Global distance is unavailable across the stored join. ${archivedJoin}${describeJoin(endpoints, recipe.inputs)}`,
            };
        }
        if (recipe.operation === "reverse") {
            const inputDomain = curveFromSceneDefinition(first, depth + 1).domain;
            const centerSum = inputDomain.tMin + inputDomain.tMax;
            [lo, hi] = [centerSum - hi, centerSum - lo];
        } else if (recipe.operation !== "trim" && recipe.operation !== "split") {
            return null;
        }
        definition = first;
    }
    return null;
}

export function buildSceneRecipeEntry(scene:CurveSceneState,preview:DerivedCurvePreview,branchIndex:number,options:{id?:string;name?:string;revision?:number}={}):CurveSceneEntry {
    if(preview.status==="error"||preview.status==="capability-required"||preview.request.sources.some(source=>scene.entries.find(entry=>entry.id===source.curveId)?.definition.identity.curveRevision!==source.revision))throw new Error("A preview source changed or the operation failed. Generate a new preview before committing.");
    if (preview.joinEndpoints && joinOutsideTolerance(preview.joinEndpoints))
        throw new Error("The selected join endpoints must meet within the operation tolerance.");
    const branch=preview.branches[branchIndex],source=scene.entries.find(e=>e.id===preview.request.sources[0]?.curveId)?.definition;
    if(!branch||!source)throw new Error("The requested recipe branch or source is missing.");
    const points=sampleUniform(branch,257).map(r=>"z" in r.point?[r.point.x,r.point.y,r.point.z]:[r.point.x,r.point.y]);
    if(points.some(p=>!p.every(Number.isFinite)))throw new Error("The derivative contains invalid samples and was not committed.");
    const recipe:CurveRecipe={version:1,operation:preview.request.operation,branch:branchIndex,parameters:curvePlainJson(preview.request.parameters??{}),inputs:preview.request.sources.map(s=>{
      const input=JSON.parse(JSON.stringify(scene.entries.find(e=>e.id===s.curveId)!.definition)) as CanonicalCurveDefinition;
      // Fingerprints are opaque digests. Older scenes used the entire source JSON as
      // a fingerprint; copying that redundant text into nested recipes grows archives exponentially.
      if(!/^sha256:[a-f0-9]{64}$/.test(input.fingerprint))input.fingerprint=structuralHash(input.fingerprint);
      return input;
    })};
    const id=options.id??`curve-${crypto.randomUUID()}`,name=options.name??(preview.branches.length>1?`${branch.name} · branch ${branchIndex+1}`:branch.name),revision=options.revision??1;
    const definition=identifySceneDefinition({...source,representation:"derived",dimension:branch.dimension,domain:{...source.domain,min:branch.domain.tMin,max:branch.domain.tMax,closed:!!branch.domain.closed,periodic:!!branch.domain.periodic},
      source:{familyId:`derived:${preview.request.operation}`,settings:{recipe:JSON.stringify(recipe)}},derivatives:{position:"provided",first:"sampled",second:"sampled",third:"sampled",arcLength:"quadrature"},
      dependencies:recipe.inputs.map(d=>({module:"curves" as const,objectId:d.identity.curveId,revision:String(d.identity.curveRevision),relation:preview.request.operation,correspondence:"retained evaluator recipe"})),
      warnings:[...source.warnings,...preview.warnings.map(w=>w.message),"Evaluator recipe and input definitions retained; sampled geometry is a separate portable evidence preview.",...(recipe.inputs.some(d=>d.representation==="polyline")?["Sampled-polyline inputs: numerical differential estimates are not analytic geometry and are undefined at corners."]:[])]},id,name,revision);
    curveFromSceneDefinition(definition);
    return{id,name,visible:true,locked:false,group:"",definition,previewPoints:points,origin:{operation:recipe.operation,sources:recipe.inputs.map(d=>({id:d.identity.curveId,revision:d.identity.curveRevision})),parameters:recipe.parameters,fidelity:recipe.inputs.some(d=>d.representation==="polyline")?"sampled":"recipe",state:"live",branch:branchIndex,history:[{action:"created",at:Date.now(),revision,detail:`${recipe.operation}; ${recipe.inputs.length} retained input definitions`}]}};
}
export function commitScenePreview(scene:CurveSceneState,preview:DerivedCurvePreview):CurveSceneState {
    if(scene.entries.length+preview.branches.length>64)throw new Error("A Curve scene supports up to 64 sources.");
    if(!preview.branches.length)throw new Error("The operation produced no usable Curve branches.");
    const entries=[...scene.entries,...preview.branches.map((_,index)=>buildSceneRecipeEntry(scene,preview,index))],activeId=entries.at(-1)!.id;
    return parseCurveScene({...scene,entries,activeId,selectedIds:[activeId]});
}
export function scenePreview(scene: CurveSceneState, operation: DerivedCurveOperation, parameters: Record<string, unknown> = {}): DerivedCurvePreview & { joinDescription?: string } {
    if(!parameters||typeof parameters!=="object"||Array.isArray(parameters)||Object.values(parameters).some(v=>typeof v==="number"&&!Number.isFinite(v))||parameters.tolerance!==undefined&&(!(typeof parameters.tolerance==="number")||parameters.tolerance<=0))throw new Error("Recipe parameters require finite numbers and a positive tolerance.");
    const definitions = scene.selectedIds.map(id => scene.entries.find(e => e.id === id)!.definition);
    if (definitions.some(d => d.units.position !== definitions[0].units.position || d.coordinateSystem !== definitions[0].coordinateSystem))
        throw new Error("Source units and coordinate systems must match; no implicit conversion is performed.");
    const sources = scene.selectedIds.map(id => scene.entries.find(e => e.id === id)!).map(e => ({ curveId: e.id, revision: e.definition.identity.curveRevision, curve: curveFromSceneDefinition(e.definition) }));
    if (!sources.length || operation === "join" && sources.length !== 2)
        throw new Error(operation === "join" ? "Select exactly two source curves, in order." : "Select a source curve.");
    const domain=sources[0].curve.domain;
    if(operation==="trim"&&parameters.interval!==undefined){const interval=parameters.interval as number[];if(!Array.isArray(interval)||interval.length!==2||!interval.every(Number.isFinite)||interval[0]<domain.tMin||interval[1]>domain.tMax||interval[1]<=interval[0])throw new Error("The trim interval must have positive extent inside the source domain.");}
    if(operation==="split"&&parameters.parameter!==undefined&&(typeof parameters.parameter!=="number"||parameters.parameter<=domain.tMin||parameters.parameter>=domain.tMax))throw new Error("The split parameter must be strictly inside the source domain.");
    if (operation === "join" && parameters.branch !== undefined && typeof parameters.branch !== "number")
        throw new Error("The join pairing must be numeric.");
    const preview = inspectDerivedCurvePreview({ id: `preview-${operation}-${sources.map(s => s.curveId).join("-")}`, name: `${operation} of selected curves`, operation, sources, parameters: { tolerance: 1e-5, ...parameters } });
    if (!preview.joinEndpoints) return preview;
    const joinDescription = describeJoin(preview.joinEndpoints, definitions);
    if (joinOutsideTolerance(preview.joinEndpoints))
        return { ...preview, status: "error", branches: [], warnings: [
            { code: "join-endpoint-gap", message: `The selected join endpoints must meet within the operation tolerance. ${joinDescription}` },
        ] };
    return { ...preview, joinDescription };
}
export function attachCurveWorkspace(workspace: MixedWorkspaceDocument, state: CurveAnalysisWorkspaceDocument): MixedWorkspaceDocument {
    const entries = [...workspace.entries];
    // A native editor can advance a Curve while its scene display copy still
    // describes an older generation. Keep the replay and omit that stale copy.
    const sceneEntries = state.scene.entries.filter(row => {
        const document = curveSceneDocument(row);
        const native = entries.find(entry => entry.module === "curve" && entry.expected.id === document.identity.id && entry.replay);
        return !native || native.expected.revision === document.identity.revision && native.expected.structuralHash === document.identity.structuralHash;
    });
    const scene = { ...state.scene, entries: sceneEntries,
        activeId: sceneEntries.some(row => row.id === state.scene.activeId) ? state.scene.activeId : null,
        selectedIds: state.scene.selectedIds.filter(id => sceneEntries.some(row => row.id === id)) };
    const documents = sceneEntries.map(curveSceneDocument);
    for (const row of sceneEntries) {
        const document = curveSceneDocument(row), entry = { module: "curve" as const, checkpoint: document, expected: document.identity, replay: null };
        const index = entries.findIndex(e => e.expected.id === document.identity.id);
        if (index < 0)
            entries.push(entry);
        else if (!entries[index]!.replay)
            entries[index] = entry;
    }
    const nativeIds = new Set<string | null | undefined>(state.scene.entries.map(row => row.id));
    const payload = { ...state, scene, kernelDocuments: [...state.kernelDocuments.filter(d => !nativeIds.has(d.metadata.legacyCurveId)), ...documents] };
    const selection = workspace.committedSelection, expected = entries.find(e => e.expected.id === selection?.source.documentId)?.expected;
    const committedSelection = selection && expected && selection.source.revision === expected.revision && selection.source.structuralHash === expected.structuralHash ? selection : null;
    return createMixedWorkspaceDocument({ ...workspace, entries, committedSelection, curveWorkspace: createCurveWorkspaceAttachment(curvePlainJson(payload)) });
}
export function sceneFromNativeDocuments(documents: CurveDocument[]): CurveSceneState {
    const scene = emptyCurveScene();
    for (const doc of documents) {
        const id = doc.metadata.legacyCurveId && !scene.entries.some(e => e.id === doc.metadata.legacyCurveId) ? doc.metadata.legacyCurveId : doc.identity.id;
        const source = doc.source;
        const definition: CanonicalCurveDefinition = { version: 1, fingerprint: canonicalJsonStringify(source), identity: createCurveIdentity({ id, revision: doc.identity.revision, label: doc.metadata.title, representation: source.representation, sourceModule: "curves" }),
            representation: source.representation, dimension: source.dimension, domain: { ...source.domain }, source: source.definition, units: { ...source.units }, coordinateSystem: "world-cartesian",
            sampling: { strategy: source.representation === "polyline" ? "source-samples" : "adaptive", tolerance: .001 }, orientation: source.orientation as unknown as CanonicalCurveDefinition["orientation"],
            derivatives: source.derivatives as unknown as CanonicalCurveDefinition["derivatives"],
            dependencies: Array.isArray(source.dependencies) ? source.dependencies as unknown as CanonicalCurveDefinition["dependencies"] : [], warnings: [] };
        try {
            curveFromSceneDefinition(definition);
            scene.entries.push({ id, name: doc.metadata.title, visible: true, locked: false, group: "", documentId: doc.identity.id, definition });
        }
        catch { /* Unsupported native sources remain intact in the Project tree. */ }
    }
    scene.activeId = scene.entries[0]?.id ?? null;
    scene.selectedIds = scene.activeId ? [scene.activeId] : [];
    return parseCurveScene(scene);
}
export function persistSceneDerivative(state: CurveAnalysisWorkspaceDocument, definition: CanonicalCurveDefinition, curve: AnyCurve | null, preview: DerivedCurvePreview): CurveAnalysisWorkspaceDocument {
    let scene = state.scene;
    if (!scene.entries.some(e => e.id === definition.identity.curveId)) {
        scene = addSceneCurve(scene, definition, curve, { id: definition.identity.curveId, name: definition.identity.label });
        scene.entries.at(-1)!.definition = identifySceneDefinition(scene.entries.at(-1)!.definition, definition.identity.curveId, definition.identity.label, Math.max(1, definition.identity.curveRevision));
    }
    return { ...state, scene: commitScenePreview(scene, preview) };
}
export type CurveSceneFinding = {
    id: string;
    type: "sampled-intersections";
    sources: {
        id: string;
        revision: number;
    }[];
    tolerance: number;
    points: {
        tA: number;
        tB: number;
        x: number;
        y: number;
    }[];
    method: string;
};
export function sceneIntersections(scene: CurveSceneState, tolerance = 1e-6): CurveSceneFinding {
    const sources = scene.selectedIds.map(id => scene.entries.find(e => e.id === id)!);
    if (sources.length !== 2 || sources.some(s => s.definition.dimension !== 2))
        throw new Error("Select two planar curves for sampled intersection analysis.");
    if (sources[0].definition.units.position !== sources[1].definition.units.position || sources[0].definition.coordinateSystem !== sources[1].definition.coordinateSystem)
        throw new Error("Intersection sources must share position units and coordinates.");
    const [a, b] = sources.map(s => sampleUniform(curveFromSceneDefinition(s.definition), 257)), points: CurveSceneFinding["points"] = [];
    for (let i = 1; i < a.length; i++)
        for (let j = 1; j < b.length; j++) {
            const p = a[i - 1].point, q = b[j - 1].point, r = { x: a[i].point.x - p.x, y: a[i].point.y - p.y }, s = { x: b[j].point.x - q.x, y: b[j].point.y - q.y };
            const cross = r.x * s.y - r.y * s.x;
            if (!Number.isFinite(cross) || Math.abs(cross) < 1e-14)
                continue;
            const dx = q.x - p.x, dy = q.y - p.y, u = (dx * s.y - dy * s.x) / cross, v = (dx * r.y - dy * r.x) / cross;
            if (u < 0 || u > 1 || v < 0 || v > 1)
                continue;
            const x = p.x + u * r.x, y = p.y + u * r.y;
            if (points.some(hit => Math.hypot(hit.x - x, hit.y - y) <= tolerance))
                continue;
            points.push({ x, y, tA: a[i - 1].t + u * (a[i].t - a[i - 1].t), tB: b[j - 1].t + v * (b[j].t - b[j - 1].t) });
        }
    return { id: crypto.randomUUID(), type: "sampled-intersections", sources: sources.map(s => ({ id: s.id, revision: s.definition.identity.curveRevision })), tolerance, points,
        method: "257 samples per source; planar segment-crossing candidates. Tangencies and overlapping spans are not certified; refine before making exact claims." };
}
