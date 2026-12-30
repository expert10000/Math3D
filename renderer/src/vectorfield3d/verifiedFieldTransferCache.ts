import {
  canonicalJsonStringify, readPackagedScientificField, scientificComponentResource,
  scientificManifestResource, sha256Checksum, type ScientificProjectResourceReader,
  type VectorField3DDocument, type VerifiedVectorFieldTransfer,
} from "@math3d/core";

const budgetBytes = 4 * 1024 * 1024;
const transfers = new Map<string, { bytes: number; value: VerifiedVectorFieldTransfer }>();
let retainedBytes = 0;

/** Re-read the owner on every call. Reuse decoded samples only after the current bytes match every pin. */
export function readVerifiedFieldTransfer(source: VectorField3DDocument, read: ScientificProjectResourceReader) {
  const field = source.source.field;
  if (field.kind !== "scientific-bundle") return undefined;
  const refs = [scientificManifestResource(field.references[0]), ...field.references.map(scientificComponentResource)];
  const currentBytes = new Map(refs.map(ref => [ref.kind + ":" + ref.id, read(ref)]));
  if (![...currentBytes.values()].some(Boolean)) return undefined;
  const reader: ScientificProjectResourceReader = ref => currentBytes.get(ref.kind + ":" + ref.id) ?? null;
  const key = canonicalJsonStringify(field);
  const cached = transfers.get(key);
  if (cached) {
    if (!refs.every(ref => {
      const bytes = reader(ref);
      return bytes !== null && sha256Checksum(bytes) === "sha256:" + ref.id;
    })) {
      transfers.delete(key);
      retainedBytes -= cached.bytes;
      // Use the ordinary verifier for the exact missing or changed source diagnostic.
      return readPackagedScientificField(source, reader);
    }
    transfers.delete(key);
    transfers.set(key, cached);
    return cached.value;
  }
  const value = readPackagedScientificField(source, reader);
  const bytes = value.manifestJson.length * 2 + key.length * 2 +
    value.volumes.reduce((total, volume) => total + volume.values.length * 8, 0);
  if (bytes <= budgetBytes) {
    for (const [oldKey, old] of transfers) {
      if (retainedBytes + bytes <= budgetBytes) break;
      transfers.delete(oldKey);
      retainedBytes -= old.bytes;
    }
    for (const volume of value.volumes) Object.freeze(volume.values);
    transfers.set(key, { value, bytes });
    retainedBytes += bytes;
  }
  return value;
}
