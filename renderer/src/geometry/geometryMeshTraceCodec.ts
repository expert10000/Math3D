import { canonicalJsonStringify } from "@math3d/core";
import { strFromU8, strToU8, unzlibSync, zlibSync } from "fflate";
import type { GeometryMeshTraceMapSnapshot } from "./geometryMeshTraceMap";

const PREFIX = "math3d.trace.zlib.v1:";
const encodedSnapshots = new WeakMap<GeometryMeshTraceMapSnapshot, string>();

export function encodeGeometryMeshTrace(snapshot: GeometryMeshTraceMapSnapshot): string {
  const cached = encodedSnapshots.get(snapshot);
  if (cached) return cached;

  // Match the JSON representation of legacy snapshots, including optional fields.
  const json = canonicalJsonStringify(JSON.parse(JSON.stringify(snapshot)));
  const bytes = zlibSync(strToU8(json));
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  const encoded = PREFIX + btoa(binary);
  encodedSnapshots.set(snapshot, encoded);
  return encoded;
}

export function decodeGeometryMeshTrace(
  trace: GeometryMeshTraceMapSnapshot | string | null | undefined,
): GeometryMeshTraceMapSnapshot | null | undefined {
  if (typeof trace !== "string") return trace;
  if (!trace.startsWith(PREFIX)) throw new TypeError("Unsupported Geometry mesh trace encoding.");
  const bytes = Uint8Array.from(atob(trace.slice(PREFIX.length)), character => character.charCodeAt(0));
  const snapshot = JSON.parse(strFromU8(unzlibSync(bytes))) as GeometryMeshTraceMapSnapshot;
  if (snapshot?.version !== 1) throw new TypeError("Unsupported Geometry mesh trace version.");
  encodedSnapshots.set(snapshot, trace);
  return snapshot;
}
