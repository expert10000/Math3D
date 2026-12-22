import { useMemo, useState } from "react";
import { closedMeshBytes, sha256Checksum, type MeshInput, type SliceMesh } from "@math3d/core";
import type { DiagnosticReport } from "../graph2d/geometryEvidence";

// The inspector owns an orthographic local mesh view. Don't project face IDs
// onto a world-space scene, reordered index buffer, or regenerated surface.
export function GeometrySpatialPair({
  mesh,
  live,
  report,
  faces,
}: {
  mesh: MeshInput;
  live?: SliceMesh;
  report: Pick<DiagnosticReport, "frame" | "faceCount" | "meshChecksum">;
  faces: [number] | [number, number];
}) {
  const [yaw, rotate] = useState(35);
  const [pitch, tilt] = useState(25);
  const verified = useMemo(() => {
    try {
      return sha256Checksum(closedMeshBytes(live ?? mesh)) === report.meshChecksum;
    } catch {
      return false;
    }
  }, [mesh, live?.indices, live?.positions, report]);
  const projection = useMemo(() => {
    if (!verified) return null;
    const { origin, scale } = report.frame;
    const a = (yaw * Math.PI) / 180,
      b = (pitch * Math.PI) / 180;
    const vertices = Array.from({ length: mesh.positions.length / 3 }, (_, i) => {
      const [x, y, z] = origin.map((v, k) => (mesh.positions[3 * i + k] - v) / scale - 0.5);
      const u = x * Math.cos(a) - y * Math.sin(a),
        v = x * Math.sin(a) + y * Math.cos(a);
      return (140 + 148 * u).toFixed(2) + "," + (140 - 148 * (z * Math.cos(b) + v * Math.sin(b))).toFixed(2);
    });
    const paths = Array.from(
      { length: report.faceCount },
      (_, i) =>
        "M" +
        mesh.indices
          .slice(3 * i, 3 * i + 3)
          .map((j) => vertices[j])
          .join("L") +
        "Z",
    );
    return { paths, wire: paths.join("") };
  }, [mesh, report, verified, yaw, pitch]);
  if (!projection) return <p>Source frame unavailable. Face highlighting withheld.</p>;
  return (
    <section aria-label="Spatial face inspector">
      <strong>{live ? "Verified live mesh" : "Indexed mesh"} · local 3D view</strong>
      <svg
        role="img"
        aria-label="Highlighted source faces"
        viewBox="0 0 280 280"
        style={{ width: "100%", maxHeight: 280 }}
      >
        <path d={projection.wire} fill="none" stroke="currentColor" opacity=".28" strokeWidth=".7" />
        {faces.map((id, i) => (
          <path
            key={id}
            data-face-id={id}
            d={projection.paths[id]}
            fill={i ? "#ea850e" : "#0d9488"}
            fillOpacity=".52"
            stroke={i ? "#b45309" : "#0d9488"}
            strokeDasharray={i ? "5 2" : undefined}
            strokeWidth="2"
          >
            <title>Face {id}</title>
          </path>
        ))}
      </svg>
      <label>
        Yaw <input type="range" min="-180" max="180" value={yaw} onChange={(e) => rotate(+e.target.value)} />
        {yaw}°
      </label>
      <label>
        Pitch <input type="range" min="-90" max="90" value={pitch} onChange={(e) => tilt(+e.target.value)} />
        {pitch}°
      </label>
      <small>
        {faces.length === 1 ? "Face " + faces[0] + " is" : "Faces " + faces.join(" and ") + " are"} visible through the wireframe. World-space mapping is unavailable.
      </small>
    </section>
  );
}
