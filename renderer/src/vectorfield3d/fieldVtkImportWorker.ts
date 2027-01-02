import { importLegacyVtkField, importLegacyVtkSeries, type VtkLengthUnit } from "./fieldVtk";

export type VtkImportRequest = { unit: VtkLengthUnit; frames: readonly { time: number; raw: Uint8Array }[] };
export type VtkImportResponse = { serialized: string; hashes: readonly string[] } | { error: string };
const worker = self as unknown as {
  onmessage: (event: MessageEvent<VtkImportRequest>) => void;
  postMessage: (message: VtkImportResponse) => void;
};

worker.onmessage = ({ data: { unit, frames } }) => {
  try {
    if (frames.length === 1) {
      const { serialized, sourceHash } = importLegacyVtkField(frames[0]!.raw, unit);
      worker.postMessage({ serialized, hashes: [sourceHash] });
    } else {
      const { serialized, sourceHashes } = importLegacyVtkSeries(frames, unit);
      worker.postMessage({ serialized, hashes: sourceHashes });
    }
  } catch (error) {
    worker.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
