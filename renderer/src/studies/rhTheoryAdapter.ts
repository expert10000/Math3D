import { isStructuralHash, readRHProofExplorerReference, type RHProofExplorerReference } from "@math3d/core";

type TheoryNode = { reference: RHProofExplorerReference; prerequisites: string[] };

/** A read-only adapter for an authorized snapshot exported by a theory workspace. */
export function readRHTheorySnapshot(value: unknown): TheoryNode[] | null {
  if (!value || typeof value !== "object") return null;
  const body = value as { format?: string; version?: number; entries?: unknown[] };
  if (body.format !== "math3d.rh-theory-snapshot" || body.version !== 1 || !Array.isArray(body.entries) ||
      !body.entries.length || body.entries.length > 64) return null;
  const nodes: TheoryNode[] = [];
  for (const entry of body.entries) {
    if (!entry || typeof entry !== "object") return null;
    const node = entry as TheoryNode;
    const reference = readRHProofExplorerReference(node.reference);
    if (!reference || !Array.isArray(node.prerequisites) || node.prerequisites.length > 32 ||
        node.prerequisites.some(id => !isStructuralHash(id))) return null;
    nodes.push({ reference, prerequisites: [...new Set(node.prerequisites)] });
  }
  const ids = new Set(nodes.map(node => node.reference.checksum));
  if (ids.size !== nodes.length || nodes.some(node => node.prerequisites.some(id =>
    id === node.reference.checksum || !ids.has(id)))) return null;
  return nodes;
}
