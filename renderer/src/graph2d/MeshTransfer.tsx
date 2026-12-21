import { fmt } from "../components/SectionInspectors";
import { useState } from "react";
import type { Graph2DDocument } from "@math3d/core";
import {
  inspectRingPackage,
  ringPackageBytes,
  type RingReview,
} from "./ringPackage";
import type { History } from "./sectionHistory";
export function MeshTransfer({
  doc,
  history,
}: {
  doc: Graph2DDocument;
  history: History;
}) {
  const [preview, set] = useState<{ data: RingReview; raw: string }>();
  const [message, tell] = useState("");
  function prepare() {
    set(undefined);
    try {
      const raw = ringPackageBytes(doc, history, crypto.randomUUID());
      set({ raw, data: inspectRingPackage(raw) });
      tell("Prepared a separate snapshot. The current Graph stays open.");
    } catch (e) {
      tell((e as Error).message);
    }
  }
  const data = preview?.data;
  return (
    <details className="section-bar">
      <summary>Ring study with Surface and Mesh</summary>
      <p>
        Include the linked circles, a hidden meridian, the revolved Surface,
        triangle buffers and curvature. Use current sections of one ring. Use
        the portable study above for height fields and loop reports.
      </p>
      <button type="button" onClick={prepare}>
        Prepare mesh package
      </button>
      {data && (
        <section aria-label="Mesh package review">
          <h4>{data.project.metadata.title}</h4>
          <p>
            {data.project.workspace.entries.length} documents · {data.triangles}{" "}
            triangles · {data.meshBytes} bytes of mesh data
          </p>
          <MeasuredCuts data={data} />
          <button
            type="button"
            onClick={() => {
              set(undefined);
              tell("");
            }}
          >
            Discard preview
          </button>
        </section>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
function MeasuredCuts({ data }: { data: RingReview }) {
  return (
    <>
      <p>
        Mesh Y corresponds to section Z. Areas in squared model units exclude
        the inner disk.
      </p>
      <div style={{ overflowX: "auto" }}>
        <table aria-label="Saved mesh areas">
          <thead>
            <tr>
              <th>Cut</th>
              <th>Height</th>
              <th>Reference</th>
              <th>Measured</th>
              <th>Error</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <th>
                  {row.id} ·{" "}
                  {row.kind === "tangent"
                    ? "tangent"
                    : row.branch
                      ? "outer"
                      : "inner"}
                </th>
                {[row.h, row.referenceArea, row.area, row.areaError].map(
                  (x, i) => (
                    <td key={i}>{x === null ? "unresolved" : fmt(x)}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.rows.some((r) => !r.matched) && (
        <p role="alert">
          A sampled contour could not be matched. Inspect the plane near
          tangency.
        </p>
      )}
    </>
  );
}
