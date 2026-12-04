export type FrameObjectMap = { frameId: string; objects: string[] }[];

/** Unassigned objects stay visible; assigned objects show only at their recorded frame. */
export function frameObjectVisibility(mapping: FrameObjectMap | undefined, frameIndex: number) {
  if (!mapping) return (_primitiveId: string | undefined) => true;
  const assigned = new Set(mapping.flatMap(frame => frame.objects));
  const active = new Set(mapping[frameIndex]?.objects ?? mapping[0]?.objects ?? []);
  return (primitiveId: string | undefined) => {
    if (!primitiveId) return true;
    const objectId = primitiveId.split(":")[0];
    return !assigned.has(objectId) || active.has(objectId);
  };
}
