import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMixedWorkspaceDocument, replaceMath3DProjectWorkspace, type CanonicalJsonValue } from "@math3d/core";
import { meshResourceFixture } from "../../../tests/fixtures/unified-projects/meshResources";
import { MIXED_REPLAY_FORMATS, verifyMixedWorkspaceReplay } from "../kernel/mixedWorkspaceReplay";
import type { MeshReplayBundle } from "../mesh/meshReplay";
import { openKernelMeshArchive, serializeKernelMeshArchiveBinding } from "./kernelMeshArchive";
import { restoreNativeMeshAdapter } from "./nativeMeshRestore";
import { loadLibraryProject } from "./projectLibrary";
import { loadProjectResources } from "./projectResourceArchive";
import { captureProjectResources, parseProjectPackage, VerifiedProjectResources } from "./projectResources";

vi.mock("./projectLibrary", () => ({ loadLibraryProject: vi.fn() }));
vi.mock("./projectResourceArchive", () => ({ loadProjectResources: vi.fn() }));

const setup = () => {
  const { project, resources } = parseProjectPackage(meshResourceFixture().raw);
  const entry = project.workspace.entries[0]!;
  const document = verifyMixedWorkspaceReplay(project.workspace).get(entry.expected.id);
  if (document?.format !== "math3d.mesh-document") throw new Error("Missing Mesh fixture.");
  const mesh = restoreNativeMeshAdapter(document, entry.replay?.payload as unknown as MeshReplayBundle,
    reference => resources.bytes({ kind: "mesh-buffers", id: reference.id }));
  const before = mesh.mesh();
  mesh.replaceMesh({ ...before, positions: before.positions.map((value, index) => index % 3 === 0 ? value + 5 : value) }, "object-edit");
  const redo = mesh.document();
  mesh.undo();
  const replay = mesh.replayBundle();
  const workspace = createMixedWorkspaceDocument({ ...project.workspace,
    entries: [{ ...entry, expected: mesh.document().identity, checkpoint: replay.checkpoint.document,
      replay: { format: MIXED_REPLAY_FORMATS.mesh, payload: replay as unknown as CanonicalJsonValue } },
    ...project.workspace.entries.slice(1)] });
  const owner = replaceMath3DProjectWorkspace(project, workspace);
  const archived = captureProjectResources(owner, item =>
    mesh.resources.bytes(item.reference as Parameters<typeof mesh.resources.bytes>[0]) ?? resources.bytes(item));
  const binding = serializeKernelMeshArchiveBinding(workspace, { documentId: document.identity.id, projectId: owner.identity.id });
  vi.mocked(loadLibraryProject).mockReturnValue(owner);
  vi.mocked(loadProjectResources).mockResolvedValue(archived);
  return { workspace, owner, archived, binding, documentId: document.identity.id, redo };
};

describe("mixed workspace Mesh archive", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("localStorage", {});
  });
  afterEach(() => { vi.unstubAllGlobals(); });

  it("restores the same source generation and the archived redo buffer", async () => {
    const { workspace, owner, binding, documentId, redo } = setup();
    const resolved = verifyMixedWorkspaceReplay(workspace);
    const opened = await openKernelMeshArchive(binding, workspace, resolved);
    expect(loadProjectResources).toHaveBeenCalledWith(owner, { primaryOnly: true });
    if (!opened || !("adapter" in opened)) throw new Error("Expected an editable Mesh.");
    expect(opened.adapter.document().identity).toEqual(resolved.get(documentId)?.identity);
    expect(Array.from(opened.adapter.mesh().positions.slice(0, 3))).toEqual([2, 0, 0]);
    opened.adapter.redo();
    expect(opened.adapter.document().identity.structuralHash).toBe(redo.identity.structuralHash);
    expect(opened.adapter.document().identity.revision).toBeGreaterThan(resolved.get(documentId)!.identity.revision);
    expect(Array.from(opened.adapter.mesh().positions.slice(0, 3))).toEqual([7, 0, 0]);
  });

  it("refuses a missing redo-only buffer while the current source is still archived", async () => {
    const { workspace, owner, archived, binding, documentId, redo } = setup();
    const resolved = verifyMixedWorkspaceReplay(workspace);
    const missing = redo.source.resource.id;
    const available = archived.byteEntries().filter(item => item.id !== missing);
    expect(available).toHaveLength(archived.byteEntries().length - 1);
    vi.mocked(loadProjectResources).mockResolvedValue(new VerifiedProjectResources(owner, [], available));
    await expect(openKernelMeshArchive(binding, workspace, resolved)).resolves.toMatchObject({
      documentId, error: `Missing Mesh source resource '${missing}'.`,
    });
  });

  it("ignores a binding from a different snapshot before reading the archive", async () => {
    const { workspace, binding } = setup();
    const other = createMixedWorkspaceDocument({ ...workspace, activeDocumentIds: [] });
    await expect(openKernelMeshArchive(binding, other, verifyMixedWorkspaceReplay(other))).resolves.toBeNull();
    expect(loadProjectResources).not.toHaveBeenCalled();
  });
});
