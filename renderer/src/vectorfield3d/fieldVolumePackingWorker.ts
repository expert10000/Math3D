import { packRayVolume, type RayVolumeInput } from "./fieldVolumeModel";

export type VolumePackingResult = { ok: true; packed: ReturnType<typeof packRayVolume> } |
  { ok: false; message: string };

const worker = self as unknown as {
  onmessage: (event: MessageEvent<RayVolumeInput>) => void;
  postMessage: (message: VolumePackingResult, transfer?: Transferable[]) => void;
};
worker.onmessage = ({ data }: MessageEvent<RayVolumeInput>) => {
  try {
    const packed = packRayVolume(data);
    worker.postMessage({ ok: true, packed } satisfies VolumePackingResult, [packed.bytes.buffer]);
  } catch (error) {
    worker.postMessage({ ok: false, message: error instanceof Error ? error.message : String(error) } satisfies VolumePackingResult);
  }
};
