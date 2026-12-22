import { useState } from "react";
import type { Graph2DDocument, Math3DProject } from "@math3d/core";
import {
  buildSectionProject,
  sectionBytes,
  importSectionProject,
} from "./sectionProjects";
import { loopVisits } from "./sectionVisits";
import { allLinks, type History } from "./sectionHistory";
import {
  projectPayloadKey,
  saveLibraryProject,
} from "../projects/projectLibrary";
import { fmt } from "../components/SectionInspectors";

function save(project: Math3DProject) {
  if (localStorage.getItem(projectPayloadKey(project.identity.id)))
    throw Error(
      "This project already exists. Open the saved project to avoid overwriting it.",
    );
  saveLibraryProject(localStorage, project, Date.now(), undefined, {
    activate: false,
  });
}
function download(raw: string) {
  const url = URL.createObjectURL(
    new Blob([raw], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "math3d-linked-sections.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function PortableSections({
  doc,
  history,
}: {
  doc: Graph2DDocument;
  history: History;
}) {
  const [visits, scan] = useState<ReturnType<typeof loopVisits>>();
  const [loop, capture] =
    useState<ReturnType<ReturnType<typeof loopVisits>[number]["capture"]>>();
  const [saved, preview] = useState<ReturnType<typeof importSectionProject>>();
  const [message, tell] = useState("");
  const [reverse, flip] = useState(false);
  const id = doc.selection.objectId;
  const parametric = doc.source.objects.some(
    (o) => o.id === id && o.kind === "parametric",
  );
  function run(fn: () => void) {
    try {
      tell("");
      fn();
    } catch (e) {
      tell((e as Error).message);
    }
  }
  function prepare() {
    return buildSectionProject(doc, history, crypto.randomUUID(), loop);
  }
  return (
    <details className="section-bar">
      <summary>Portable study and report</summary>
      <p>
        Save a new Project with this Graph, linked curves, section history and
        recorded evidence. The current Project stays open.
      </p>
      {parametric && (
        <details>
          <summary>Loop visits for {id}</summary>
          <button
            type="button"
            onClick={() =>
              run(() => {
                capture(undefined);
                scan(loopVisits(doc, id!));
              })
            }
          >
            Find closed visits
          </button>
          {visits && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={reverse}
                  onChange={(e) => {
                    flip(e.target.checked);
                    capture(undefined);
                  }}
                />{" "}
                Reverse traversal
              </label>
              {!visits.length && <p>No supported closed visit pairs</p>}
              {visits.map((v, i) => (
                <button
                  type="button"
                  key={i}
                  onClick={() => run(() => capture(v.capture(reverse)))}
                >
                  {v.label} · {fmt(v.min)} to {fmt(v.max)}
                </button>
              ))}
            </>
          )}
          {loop && (
            <p>
              Signed area {fmt(loop.area)} · traversal length {fmt(loop.length)}{" "}
              · Curve and report selected
            </p>
          )}
        </details>
      )}
      <button
        type="button"
        onClick={() =>
          run(() => {
            const project = prepare();
            sectionBytes(project);
            save(project);
            tell(
              "Saved in Projects Gallery. Open the Graph in that project to restore the study.",
            );
          })
        }
      >
        Save study in Projects
      </button>
      <button
        type="button"
        onClick={() => run(() => download(sectionBytes(prepare())))}
      >
        Export study
      </button>
      <label>
        Review study file
        <input
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = "";
            preview(undefined);
            tell("");
            try {
              if (file.size > 8000000) throw Error("File too large");
              preview(importSectionProject(await file.text()));
            } catch (err) {
              tell(String(err));
            }
          }}
        />
      </label>
      {saved && (
        <section aria-label="Imported study preview">
          <h4>{saved.project.metadata.title}</h4>
          <p>
            {saved.project.workspace.entries.length} documents ·{" "}
            {saved.project.workspace.relations.length} relations ·{" "}
            {saved.project.graphReports?.length ?? 0} reports
          </p>
          {allLinks(saved.history).map((l) => (
            <p key={l.id}>
              {l.id} ·{" "}
              {l.source.kind === "ring"
                ? "h = " + l.source.cut.h
                : l.source.f + " = " + l.source.g}
            </p>
          ))}
          <button
            type="button"
            onClick={() =>
              run(() => {
                save(saved.project);
                tell(
                  "Imported into Projects Gallery. Open this project's Graph to continue offline.",
                );
                preview(undefined);
              })
            }
          >
            Import into Projects
          </button>
          <button type="button" onClick={() => preview(undefined)}>
            Cancel import
          </button>
        </section>
      )}
      {history.evidence && (
        <details>
          <summary>
            Historical engine evidence · {history.evidence.recordedAt}
          </summary>
          <p>
            Saved receipt only. Recheck the current inputs for a new comparison.
          </p>
          <pre style={{ whiteSpace: "pre-wrap" }}>
            {JSON.stringify(history.evidence, null, 2)}
          </pre>
        </details>
      )}
      <p role="status">{message}</p>
    </details>
  );
}
