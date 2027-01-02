import { verifyVectorField3DVolumes, type VectorField3DDocument,
  type VerifiedVectorFieldTransfer } from "@math3d/core";
import { readProjectScientificResources, type ProjectScientificSourceContext,
  type ScientificVectorSourceVerifier } from "./projectScientificSourceVerifier";

import { readVerifiedFieldTransfer } from "./verifiedFieldTransferCache";

export const SCIENTIFIC_FIELD_REVERIFY_EVENT = "math3d:field-sources-reverify";

/** Reopen pinned Project bytes or native sources before using sampled values. */
export async function loadVerifiedVectorFieldTransfer(source: VectorField3DDocument,
  verifier?: ScientificVectorSourceVerifier, context?: ProjectScientificSourceContext, signal?: AbortSignal):
  Promise<VerifiedVectorFieldTransfer> {
  signal?.throwIfAborted();
  if (source.source.field.kind !== "scientific-bundle")
    throw new TypeError("A scientific vector bundle is required.");
  if (context) {
    const resources = await readProjectScientificResources(context);
    signal?.throwIfAborted();
    const packed = readVerifiedFieldTransfer(source, resources);
    if (packed) return packed;
  }
  const bridge = verifier ?? (typeof window !== "undefined" ? window.scientificScenes : undefined);
  if (!bridge?.openGraphDatasetReference || !bridge.previewVectorVolume ||
      !bridge.closeGraphDataset)
    throw new TypeError("Scientific source verifier is unavailable.");
  const first = source.source.field.references[0];
  const opened = await bridge.openGraphDatasetReference({ locator: first.locator,
    sceneFingerprint: first.sceneFingerprint });
  if (!opened.ok) throw new TypeError(`Saved source ${opened.status}: ${opened.error}`);
  try {
    signal?.throwIfAborted();
    const transfer = { manifestJson: opened.source.manifestJson,
      fingerprint: opened.source.fingerprint,
      volumes: await bridge.previewVectorVolume({ fingerprint: opened.source.fingerprint,
        datasetId: first.datasetId,
        components: source.source.field.references.map(item => item.component) as
          [string, string, string] }) };
    signal?.throwIfAborted();
    verifyVectorField3DVolumes(source, transfer.manifestJson, transfer.fingerprint,
      transfer.volumes);
    return transfer;
  } finally { await bridge.closeGraphDataset(opened.source.fingerprint); }
}
