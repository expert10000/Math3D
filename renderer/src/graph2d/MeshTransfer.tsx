import { commitProjectResources } from "../projects/projectResourceArchive";
import {
  projectPayloadKey,
  saveLibraryProject,
  PROJECT_STORAGE_KEY,
} from "../projects/projectLibrary";
import { parseMath3DProject } from "@math3d/core";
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
  const [busy, lock] = useState(false);
  async function save(data: RingReview) {
    lock(true);
    try {
      const { project, resources } = data;
      await commitProjectResources(project, resources, () => {
        const active = localStorage.getItem(PROJECT_STORAGE_KEY);
        if (
          localStorage.getItem(projectPayloadKey(project.identity.id)) !==
            null ||
          (active &&
            parseMath3DProject(active).identity.id === project.identity.id)
        )
          throw Error("This project already exists. Open the saved copy.");
        saveLibraryProject(localStorage, project, Date.now(), undefined, {
          activate: false,
        });
      });
      tell("Mesh package saved in Projects Gallery. Open its Graph to resume.");
    } catch (e) {
      tell((e as Error).message);
    } finally {
      lock(false);
    }
  }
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
      <button type="button" disabled={busy} onClick={prepare}>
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
          <button type="button" disabled={busy} onClick={() => void save(data)}>
            Save package in Projects
          </button>
          <button
            type="button"
            disabled={busy}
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
