import { advanceDocumentIdentity, structuralHash, type CanonicalJsonValue } from "./documentIdentity";
import { type CommandDefinition } from "./commands";
import { graph2DRequiredCapabilities, normalizeGraph2DDocument, type Graph2DDocument,
  type Graph2DSelection, type Graph2DSource } from "./graph2dDocument";
import type { Graph2DConstructionSet } from "./graph2dConstructions";
import { isGraph2DViewport, type Graph2DViewport } from "./graph2dViewport";

export const GRAPH2D_COMMAND_TYPES = { setViewport: "graph2d.viewport.set", replaceScene: "graph2d.scene.replace",
  setSelection: "graph2d.selection.set", setConstructions: "graph2d.constructions.set" } as const;
export const GRAPH2D_SCENE_OPERATIONS = ["section-batch", "create", "edit", "math-input", "create-derivative-curve", "create-saved-derivative", "create-parametric", "edit-parametric",
  "create-polar", "edit-polar", "create-implicit", "edit-implicit",
  "create-inequality", "edit-inequality", "create-point-series", "create-point-series-pair",
  "create-point-series-group",
  "edit-point-series", "edit-point-series-pair",
  "create-piecewise", "edit-piecewise",
  "create-slope-field", "edit-slope-field",
  "create-trajectory", "edit-trajectory",
  "create-phase-portrait", "edit-phase-portrait",
  "create-time-ode", "edit-time-ode",
  "save-field-reference", "relink-field-reference", "remove-field-reference",
  "save-vector-field-reference", "relink-vector-field-reference", "remove-vector-field-reference",
  "create-parameter-study", "update-parameter-study", "delete-parameter-study",
  "parameter-create", "parameter-configure", "parameter-expression-create", "parameter-expression-configure", "parameter-value", "parameter-delete",
  "grid-mode", "pinned-probes", "duplicate", "reorder", "visibility", "style", "delete", "restore"] as const;
export type Graph2DSceneOperation = (typeof GRAPH2D_SCENE_OPERATIONS)[number];
export type Graph2DCommandState = Readonly<{ document: Graph2DDocument }>;

export const graph2dCommandDefinitions: readonly CommandDefinition<Graph2DCommandState>[] = [{
  type: GRAPH2D_COMMAND_TYPES.setViewport,
  validate: (payload: CanonicalJsonValue) =>
    payload && typeof payload === "object" && !Array.isArray(payload) &&
    Object.keys(payload).length === 1 && "viewport" in payload && isGraph2DViewport(payload.viewport)
      ? { ok: true, value: payload }
      : { ok: false, errors: ["Graph2D viewport command requires a valid viewport."] },
  project: (state, payload) => {
    const viewport = (payload as { viewport: Graph2DViewport }).viewport;
    const current = state.document as Graph2DDocument;
    const display = { ...current.display, viewport };
    const candidate = { ...current, display, requiredCapabilities: graph2DRequiredCapabilities(current.source, display) };
    const normalized = normalizeGraph2DDocument(candidate);
    if (!normalized.ok) throw new TypeError(normalized.errors.join(" "));
    return { document: normalized.value };
  },
}, {
  type: GRAPH2D_COMMAND_TYPES.replaceScene,
  validate: (payload: CanonicalJsonValue) =>
    payload && typeof payload === "object" && !Array.isArray(payload) &&
    Object.keys(payload).sort().join("|") === "display|operation|selection|source" &&
    GRAPH2D_SCENE_OPERATIONS.includes((payload as Record<string, CanonicalJsonValue>).operation as Graph2DSceneOperation)
      ? { ok: true, value: payload }
      : { ok: false, errors: ["Graph2D scene command requires a typed complete scene."] },
  project: (state, payload) => {
    const scene = payload as { source: Graph2DDocument["source"]; display: Graph2DDocument["display"]; selection: Graph2DDocument["selection"] };
    const current = state.document as Graph2DDocument;
    const changed = structuralHash(scene.source) !== current.identity.structuralHash;
    const candidate = { ...current, source: scene.source, display: scene.display, selection: scene.selection,
      requiredCapabilities: graph2DRequiredCapabilities(scene.source, scene.display),
      identity: changed ? advanceDocumentIdentity(current.identity, scene.source) : current.identity };
    const normalized = normalizeGraph2DDocument(candidate);
    if (!normalized.ok) throw new TypeError(normalized.errors.join(" "));
    return { document: normalized.value };
  },
}, {
  type: GRAPH2D_COMMAND_TYPES.setConstructions,
  validate: (payload: CanonicalJsonValue) =>
    payload && typeof payload === "object" && !Array.isArray(payload) &&
    Object.keys(payload).length === 1 && "constructions" in payload &&
    (payload.constructions === null || typeof payload.constructions === "object" && !Array.isArray(payload.constructions))
      ? { ok: true, value: payload }
      : { ok: false, errors: ["Graph2D construction command requires a typed construction set or null."] },
  project: (state, payload) => {
    const next = (payload as { constructions: Graph2DConstructionSet | null }).constructions;
    const current = state.document as Graph2DDocument;
    const source: Graph2DSource & { constructions?: Graph2DConstructionSet } = { ...current.source };
    if (next === null) delete source.constructions;
    else source.constructions = next;
    const changed = structuralHash(source) !== current.identity.structuralHash;
    const candidate = { ...current, source, requiredCapabilities: graph2DRequiredCapabilities(source, current.display),
      identity: changed ? advanceDocumentIdentity(current.identity, source) : current.identity };
    const normalized = normalizeGraph2DDocument(candidate);
    if (!normalized.ok) throw new TypeError(normalized.errors.join(" "));
    return { document: normalized.value };
  },
}, {
  type: GRAPH2D_COMMAND_TYPES.setSelection,
  validate: (payload: CanonicalJsonValue) =>
    payload && typeof payload === "object" && !Array.isArray(payload) &&
    Object.keys(payload).length === 1 && "selection" in payload &&
    payload.selection && typeof payload.selection === "object" && !Array.isArray(payload.selection)
      ? { ok: true, value: payload }
      : { ok: false, errors: ["Graph2D selection command requires a selection."] },
  project: (state, payload) => {
    const selection = (payload as { selection: Graph2DSelection }).selection;
    const normalized = normalizeGraph2DDocument({ ...state.document, selection });
    if (!normalized.ok) throw new TypeError(normalized.errors.join(" "));
    return { document: normalized.value };
  },
}];
