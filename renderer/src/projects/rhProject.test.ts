import { describe, expect, it } from "vitest";
import {
  createMath3DProject, createMixedWorkspaceDocument, createRHManifest, createRHProofExplorerReference,
  createRHStudyReport, defaultRHStudy, evaluateRHStudy, parseProjectPackage, readRHManifest,
  readRHProofExplorerReference, rhLocalPreset, rhProofExplorerLinks,
  normalizeRHStudy, rhStudyRevision,
} from "@math3d/core";
import { attachRHProject, exportRHProject, readRHProject } from "./rhProject";
import { previewProjectImport } from "./projectTransfer";

describe("RH Laboratory Project and local Proof Explorer handoff", () => {
  it("saves the workspace pane geometry while preserving its exact mathematical inputs", () => {
    const base = defaultRHStudy("RH-S09");
    const workspaceLayout = { count: 4, primary: 2, left: 192, right: 310 };
    const state = { ...base, sigma: "1/2", t: "141/10", workspaceLayout };
    expect(readRHProject(exportRHProject(createRHManifest(state)))?.state).toEqual(state);
    expect(rhStudyRevision(state)).toBe(rhStudyRevision({ ...state, workspaceLayout: undefined }));
    expect(normalizeRHStudy({ ...state, workspaceLayout: { ...workspaceLayout, count: 3 } })).toBeNull();
    expect(normalizeRHStudy({ ...state, workspaceLayout: { ...workspaceLayout, right: Infinity } })).toBeNull();
  });

  it("persists native workspace camera state outside the numerical revision", () => {
    const base = defaultRHStudy("RH-S09");
    const state = { ...base, view: "native", surfaceVisible: true,
      surfaceCamera: { eye: [3, 5, 6], target: [0, 0, 0] } } as const;
    expect(rhStudyRevision(state)).toBe(rhStudyRevision(base));
    expect(readRHProject(exportRHProject(createRHManifest(state)))?.state).toEqual(state);
    expect(normalizeRHStudy({ ...state, surfaceCamera: { eye: [0, 0, 0], target: [0, 0, 0] } })).toBeNull();
    expect(normalizeRHStudy({ ...state, surfaceCamera: { eye: [3, 5, Infinity], target: [0, 0, 0] } })).toBeNull();
  });
  it("cold replays a pinned exact study and preserves unrelated Project data", () => {
    const preset = rhLocalPreset("dirichlet-series")!;
    const manifest = createRHManifest({ ...preset.state, sigma: "7/4", t: "3/2", selected: 19, end: 321, view: "full" },
      "dirichlet-series");
    const packageText = exportRHProject(manifest);
    expect(previewProjectImport(packageText).canOpenWorkspace).toBe(true);
    const reopened = readRHProject(packageText)!;
    expect(reopened).toEqual(manifest);
    expect(reopened.theoremId).toBe("fixture:ordinary-series");
    expect(reopened.state).toMatchObject({ sigma: "7/4", t: "3/2", selected: 19, end: 321, view: "full" });
    expect(createRHStudyReport(reopened.state, evaluateRHStudy(reopened.state)).result)
      .toEqual(createRHStudyReport(manifest.state, evaluateRHStudy(manifest.state)).result);
    const scratch = { kind: "scratch", source: { content: "untouched" }, normalizedSceneScript: "Box[]" } as const;
    const base = createMath3DProject(createMixedWorkspaceDocument({
      entries: [], activeDocumentIds: [], artifacts: [], results: [], relations: [], committedSelection: null, constructions: [scratch],
    }), { stableKey: "rh-project-retention-fixture", title: "Existing research Project" });
    const attached = attachRHProject(manifest, base);
    expect(attached.identity.id).toBe(base.identity.id);
    expect(attached.metadata.title).toBe(base.metadata.title);
    expect(attached.workspace.constructions).toEqual([scratch]);
    expect(base.workspace.rhLaboratory).toBeUndefined();
  });

  it("refuses a missing source, malformed attachment, unsupported version and forged proof status", () => {
    const manifest = rhLocalPreset("first-zero-neighborhood")!;
    expect(manifest).toMatchObject({ formalStatus: "unverified", leanEvidence: "NOT_RUN" });
    expect(rhLocalPreset("dirichlet-series")).toMatchObject({ formalStatus: "conditional", leanEvidence: "NOT_RUN" });
    expect(createRHManifest(defaultRHStudy("RH-S01"))).toMatchObject({ formalStatus: "unsupported", leanEvidence: "NOT_RUN" });
    expect(rhLocalPreset("nonexistent")).toBeNull();
    expect(readRHManifest({ ...manifest, version: 2 })).toBeNull();
    expect(readRHManifest({ ...manifest, source: { ...manifest.source, revision: "missing" } })).toBeNull();
    expect(readRHManifest({ ...manifest, formalStatus: "verified" })).toBeNull();
    expect(readRHManifest({ ...manifest, state: { ...manifest.state, t: "17" } })).toBeNull();
    expect(readRHManifest({ ...manifest, preset: "dirichlet-series" })).toBeNull();
    const raw = JSON.parse(exportRHProject(manifest));
    raw.project.workspace.rhLaboratory.theoremId = "fixture:tampered";
    expect(() => parseProjectPackage(JSON.stringify(raw))).toThrow();
  });

  it("round-trips an external chapter pin without trusting imported formal status", () => {
    const ref = createRHProofExplorerReference({
      repository: "research/example", revision: "a".repeat(40), volume: "II", chapterId: "RH-F05",
      leanSource: { path: "foundations/volume-II/Lean/F05.lean", sha256: "b".repeat(64) },
      chapterCertificate: { path: "foundations/volume-II/evidence/F05.json", sha256: "c".repeat(64) },
    });
    const preset = rhLocalPreset("first-zero-neighborhood")!;
    const linked = createRHManifest(preset.state, preset.preset, ref);
    expect(readRHProject(exportRHProject(linked))).toMatchObject({
      external: ref, chapterId: "RH-F05", theoremId: null, formalStatus: "unverified", leanEvidence: "NOT_RUN",
    });
    expect(readRHProofExplorerReference({ ...ref, chapterId: "F04" })).toBeNull();
    expect(rhProofExplorerLinks(ref).lean).toBe("https://github.com/research/example/blob/" +
      "a".repeat(40) + "/foundations/volume-II/Lean/F05.lean");
    const { checksum: unusedChecksum, format: unusedFormat, version: unusedVersion, ...body } = ref;
    expect(() => createRHProofExplorerReference({ ...body,
      leanSource: { ...body.leanSource, path: "../F05.lean" } })).toThrow(/invalid/i);
    expect(() => createRHProofExplorerReference({ ...body, revision: "main" })).toThrow(/invalid/i);
  });
});
