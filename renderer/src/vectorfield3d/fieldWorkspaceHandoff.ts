import { defaultVectorField3DWorkspace, isDocumentIdentity, reviseVectorField3DWorkspace, sameFieldGeneration,
  structuralHash, type DocumentIdentity, type VectorField3DDocument, type VectorField3DWorkspace } from "@math3d/core";

export const fieldHandoffDestinations = ["graph2d", "curve", "surface", "mesh", "volume", "kernel-lab"] as const;
export type FieldHandoffDestination = typeof fieldHandoffDestinations[number];
export type FieldHandoffContext = Readonly<{ projectId: string | null; scalar: DocumentIdentity | null }>;
export type FieldWorkspaceHandoff = Readonly<{
  format: "math3d.field-workspace-return"; version: 1;
  destination: FieldHandoffDestination; source: DocumentIdentity; context: FieldHandoffContext;
  workspace: VectorField3DWorkspace; workspaceHash: string;
}>;

/** Hosts can attach this record to their existing promotion payloads and navigation stacks. */
export function prepareFieldWorkspaceHandoff(document: VectorField3DDocument,
  destination: FieldHandoffDestination, context: FieldHandoffContext): FieldWorkspaceHandoff {
  const workspace = document.workspace ?? defaultVectorField3DWorkspace(document.source);
  return { format: "math3d.field-workspace-return", version: 1, destination, source: document.identity,
    context, workspace, workspaceHash: structuralHash(workspace) };
}

export function restoreFieldWorkspaceHandoff(document: VectorField3DDocument, value: unknown,
  context: FieldHandoffContext): VectorField3DDocument {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new TypeError("Invalid Field Explorer return record.");
  const record = value as Partial<FieldWorkspaceHandoff>;
  if (Object.keys(record).length !== 7 || record.format !== "math3d.field-workspace-return" || record.version !== 1 ||
      !record.destination || !fieldHandoffDestinations.includes(record.destination) || !isDocumentIdentity(record.source) ||
      !record.workspace || !record.context || Object.keys(record.context).length !== 2 ||
      record.workspaceHash !== structuralHash(record.workspace))
    throw new TypeError("Field Explorer return record is malformed or the view checksum changed.");
  if (!sameFieldGeneration(document.identity, record.source) || context.projectId !== record.context.projectId ||
      (context.scalar ? !isDocumentIdentity(record.context.scalar) || !sameFieldGeneration(context.scalar, record.context.scalar)
        : record.context.scalar !== null))
    throw new RangeError("Open the matching Project and source revision before restoring this selection.");
  return reviseVectorField3DWorkspace(document, record.workspace);
}
