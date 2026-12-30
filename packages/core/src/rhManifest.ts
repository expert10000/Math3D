import { canonicalJsonStringify, sha256Checksum, structuralHash } from "./documentIdentity";
import { defaultRHStudy, normalizeRHStudy, RH_STUDIES, rhStudyRevision, type RHStudyState } from "./rhStudy";
import { readRHProofExplorerReference, type RHProofExplorerReference } from "./rhProofExplorerReference";

export const RH_LOCAL_PRESETS = {
  "dirichlet-series": { chapter: "Dirichlet series", theorem: "fixture:ordinary-series", studyId: "RH-S05",
    statement: "The ordinary Dirichlet series converges absolutely for Re(s) > 1.",
    assumption: "Re(s) > 1", obligation: "Resolve an authorized research source and any Lean declaration." },
  "first-zero-neighborhood": { chapter: "Critical line", theorem: "fixture:first-zero-neighborhood", studyId: "RH-S11",
    statement: "Inspect numerical candidates near the first positive Hardy Z sign change.",
    assumption: null, obligation: "Supply a formally verified zero enclosure if one is to be asserted." },
} as const;

export type RHPresetId = keyof typeof RH_LOCAL_PRESETS;
export const RH_LOCAL_SOURCE = Object.freeze({ repository: "Math3D", revision: "rh-local-fixture-v1", kind: "local_fixture" } as const);

export type RHManifest = Readonly<{
  format: "math3d.rh-proof-handoff";
  version: 1;
  preset: RHPresetId | null;
  source: typeof RH_LOCAL_SOURCE;
  state: RHStudyState;
  method: string;
  studyRevision: string;
  chapterId: string | null;
  theoremId: string | null;
  statement: string;
  assumptions: readonly string[];
  formalStatus: "conditional" | "unverified" | "unsupported";
  leanEvidence: "NOT_RUN";
  unresolved: readonly string[];
  external?: RHProofExplorerReference;
  checksum: string;
}>;

const hash = (value: unknown) => sha256Checksum(new TextEncoder().encode(canonicalJsonStringify(value)));

export function createRHManifest(state: RHStudyState, preset: RHPresetId | null = null,
  external?: RHProofExplorerReference): RHManifest {
  if (!normalizeRHStudy(state)) throw Error("Invalid RH study state.");
  if (preset !== null && !Object.hasOwn(RH_LOCAL_PRESETS, preset)) throw Error("Unknown RH manifest source.");
  const entry = preset === null ? null : RH_LOCAL_PRESETS[preset];
  if (entry && entry.studyId !== state.id) throw Error("The study does not match the selected manifest preset.");
  if (external && !readRHProofExplorerReference(external)) throw Error("The external source must be pinned and valid.");
  const result = {
    format: "math3d.rh-proof-handoff", version: 1, preset, source: RH_LOCAL_SOURCE,
    state, method: RH_STUDIES[state.id].method, studyRevision: rhStudyRevision(state),
    chapterId: external?.chapterId ?? entry?.chapter ?? null,
    theoremId: external ? external.declaration?.name ?? null : entry?.theorem ?? null,
    statement: entry?.statement ?? RH_STUDIES[state.id].scope,
    assumptions: entry?.assumption ? [entry.assumption] : [],
    formalStatus: external ? "unverified" : entry?.assumption ? "conditional" : entry ? "unverified" : "unsupported",
    leanEvidence: "NOT_RUN", unresolved: [external ? "This link identifies a research chapter. Math3D has no Lean execution receipt for this experiment." :
      entry?.obligation ?? "No external theorem source is bound to this experiment."],
    ...(external ? { external } : {}),
  } as const;
  return { ...result, checksum: hash(result) };
}

export function readRHManifest(value: unknown): RHManifest | null {
  if (!value || typeof value !== "object") return null;
  try {
    const manifest = value as RHManifest;
    if (manifest.format !== "math3d.rh-proof-handoff" || manifest.version !== 1) return null;
    const state = normalizeRHStudy(manifest.state);
    if (!state || structuralHash(manifest.source) !== structuralHash(RH_LOCAL_SOURCE)) return null;
    const expected = createRHManifest(state, manifest.preset, manifest.external);
    return expected.checksum === manifest.checksum && hash(expected) === hash(manifest) ? expected : null;
  } catch {
    return null;
  }
}

export function rhLocalPreset(preset: string | null): RHManifest | null {
  if (!preset || !Object.hasOwn(RH_LOCAL_PRESETS, preset)) return null;
  const id = preset as RHPresetId;
  const base = defaultRHStudy(RH_LOCAL_PRESETS[id].studyId);
  const state = id === "dirichlet-series" ? { ...base, sigma: "2", t: "3", end: 100, selected: 100 } :
    { ...base, a: "14", b: "15", t: "14.1347251417" };
  return createRHManifest(state, id);
}
