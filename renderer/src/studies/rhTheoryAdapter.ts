import { isStructuralHash, readRHProofExplorerReference, type RHProofExplorerReference } from "@math3d/core";

export const RH_THEORY_KINDS = ["Definition","Lemma","Proposition","Experiment","Reference"] as const;
export type TheoryNode = { reference: RHProofExplorerReference; prerequisites: string[];
  kind?: typeof RH_THEORY_KINDS[number]; title?: string; annotation?: string };

/** A read-only adapter for an authorized snapshot exported by a theory workspace. */
export function readRHTheorySnapshot(value: unknown): TheoryNode[] | null {
  if (!value || typeof value !== "object") return null;
  const body = value as { format?: string; version?: number; entries?: unknown[] };
  if (body.format !== "math3d.rh-theory-snapshot" || ![1,2].includes(body.version ?? 0) || !Array.isArray(body.entries) ||
      !body.entries.length || body.entries.length > 64) return null;
  const nodes: TheoryNode[] = [];
  for (const entry of body.entries) {
    if (!entry || typeof entry !== "object") return null;
    const node = entry as TheoryNode;
    const reference = readRHProofExplorerReference(node.reference);
    if (!reference || !Array.isArray(node.prerequisites) || node.prerequisites.length > 32 ||
        node.prerequisites.some(id => !isStructuralHash(id))) return null;
    const result:TheoryNode = { reference, prerequisites: [...new Set(node.prerequisites)] };
    if (body.version === 2) {
      if (!node.kind || !RH_THEORY_KINDS.includes(node.kind) || typeof node.title !== "string" ||
          !node.title.trim() || node.title.length > 120 || typeof node.annotation !== "string" || node.annotation.length > 1024) return null;
      Object.assign(result,{kind:node.kind,title:node.title,annotation:node.annotation});
    }
    nodes.push(result);
  }
  const ids = new Set(nodes.map(node => node.reference.checksum));
  if (ids.size !== nodes.length || nodes.some(node => node.prerequisites.some(id =>
    id === node.reference.checksum || !ids.has(id)))) return null;
  return nodes;
}
