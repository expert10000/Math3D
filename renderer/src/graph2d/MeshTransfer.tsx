import { loadProjectResources } from "../projects/projectResourceArchive";
import { exportProjectPackage } from "../projects/projectResources";
import type { Math3DProject } from "@math3d/core";
import { MAX_PROJECT_PACKAGE_BYTES } from "../projects/projectResources";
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
  project,
}: {
  doc: Graph2DDocument;
  history: History;
  project?: Math3DProject | null;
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
  async function reread(saved: Math3DProject) {
    lock(true);
    set(undefined);
    tell("");
    try {
      const raw = exportProjectPackage(
        saved,
        await loadProjectResources(saved, { primaryOnly: true }),
      );
      const read = inspectRingPackage(raw);
      set({ raw, data: read });
      tell(
        read.graph.identity.structuralHash === doc.identity.structuralHash
          ? "Rechecked stored mesh buffers."
          : "Historical mesh. This Graph has changed.",
      );
    } catch (e) {
      tell((e as Error).message);
    } finally {
      lock(false);
    }
  }
  async function review(file: File) {
    lock(true);
    set(undefined);
    tell("");
    try {
      if (file.size > MAX_PROJECT_PACKAGE_BYTES)
        throw Error("Package exceeds the project size limit");
      const raw = await file.text();
      set({ raw, data: inspectRingPackage(raw) });
      tell("Review complete. Save explicitly to add this project.");
    } catch (e) {
      tell((e as Error).message);
    } finally {
      lock(false);
    }
  }
  function download(raw: string) {
    const url = URL.createObjectURL(
      new Blob([raw], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "ring-section.math3d.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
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
      {project?.metadata.tags?.includes("ring-sections") && (
        <button
          disabled={busy}
          type="button"
          onClick={() => void reread(project)}
        >
          Recheck stored mesh
        </button>
      )}
      <label>
        Review mesh package
        <input
          type="file"
          disabled={busy}
          accept=".json,application/json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void review(f);
          }}
        />
      </label>
      {data && preview && (
        <section aria-label="Mesh package review">
          <h4>{data.project.metadata.title}</h4>
          <p>
            {data.project.workspace.entries.length} documents · {data.triangles}{" "}
            triangles · {data.meshBytes} bytes of mesh data
          </p>
          <MeasuredCuts data={data} />
          <button type="button" onClick={() => download(preview.raw)}>
            Export mesh package
          </button>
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
