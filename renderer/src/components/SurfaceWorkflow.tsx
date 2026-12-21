import { useState } from "react";
import {
  atlasCommand,
  createAtlasReference,
  previewRingEdit,
  surfaceProjection,
  surfaceReceipt,
  structuralHash,
  compareSurfaceLandmarks,
  type AtlasSurfaceReference,
} from "@math3d/core";
import { commitRing, exportSurface, recordSurface, resolveSurfaceExport } from "../kernel/surfaceWorkflow";
import { recordStudy } from "../kernel/studyHistory";
import { SurfaceDocumentAdapter } from "../surfaceAnalysis/surfaceDocumentAdapter";
import { surfaceEditorSeed } from "../projects/nativeProjectRestore";

export function AtlasCommandPreview({ reference }: { reference: () => AtlasSurfaceReference }) {
  let text: string;
  try {
    text = atlasCommand(reference());
  } catch (e) {
    return <p>{String(e)}</p>;
  }
  return (
    <div>
      <small>Command snapshot · open chart</small>
      <code style={{ display: "block", overflowWrap: "anywhere" }}>{text}</code>
    </div>
  );
}

export function SurfaceWorkflow({
  adapter,
  refresh,
}: {
  adapter: SurfaceDocumentAdapter;
  refresh: (a: SurfaceDocumentAdapter, newDocument: boolean) => void;
}) {
  const doc = adapter.document();
  const [message, tell] = useState(""),
    [draft, edit] = useState<string>(),
    [preview, stage] = useState<ReturnType<typeof previewRingEdit>>();
  const [restored, review] = useState<SurfaceDocumentAdapter>();
  const [open, setOpen] = useState(false);
  const [comparison, compare] = useState<ReturnType<typeof compareSurfaceLandmarks>>();
  function attempt(fn: () => void) {
    tell("");
    try {
      fn();
    } catch (e) {
      tell(String(e));
    }
  }
  function project() {
    try {
      return surfaceProjection(doc);
    } catch (e) {
      return { loss: String(e), snapshot: undefined, reference: undefined };
    }
  }
  const p = project(),
    ref = p.reference;
  const text = draft ?? p.snapshot ?? "";
  function change(s: string) {
    edit(s);
    stage(undefined);
    tell("");
    review(undefined);
  }
  function guard() {
    if (structuralHash(doc.identity) !== structuralHash(adapter.document().identity))
      throw Error("Source changed. Refresh first.");
  }
  function navigate(action: "undo" | "redo") {
    guard();
    const probe = adapter.replayBundle();
    const next = probe.cursor + (action === "undo" ? -1 : 1);
    if (next < 0 || next > probe.transactions.length) throw Error("No further history");
    surfaceEditorSeed(SurfaceDocumentAdapter.fromReplayBundle({ ...probe, cursor: next }).document());
    const updated = adapter[action]();
    recordSurface(updated, "history");
    refresh(adapter, false);
  }
  function download(kind: "snapshot" | "history" | "reference") {
    guard();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([exportSurface(adapter, kind)], { type: "application/json" }));
    a.download = "surface-" + kind + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return (
    <section aria-label="Surface commands" style={{ minWidth: 0, overflowWrap: "anywhere" }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Show surface command
      </button>
      {open && (
        <>
          <p>
            Source {doc.identity.id} · revision {doc.identity.revision}
          </p>
          <p>{p.loss}</p>
          {p.snapshot && (
            <>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(p.snapshot!);
                    tell("Snapshot copied");
                  } catch {
                    tell("Clipboard unavailable");
                  }
                }}
              >
                Copy as command
              </button>
              <textarea
                rows={5}
                aria-label="Surface command draft"
                style={{ width: "100%" }}
                value={text}
                maxLength={1024}
                onChange={(e) => change(e.target.value)}
              />
              {ref?.surfaceId === "torus" && (
                <>
                  <p>Change all instances of R and r, or adjust the major radius for a draft.</p>
                  <input
                    type="range"
                    min={ref.parameters.r + 0.001}
                    max={Math.max(8, ref.parameters.R)}
                    step="0.001"
                    aria-label="Draft major radius"
                    defaultValue={ref.parameters.R}
                    onChange={(e) =>
                      attempt(() =>
                        change(
                          atlasCommand(
                            createAtlasReference("torus", { R: Number(e.target.value), r: ref.parameters.r }),
                          ),
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    onClick={() =>
                      attempt(() => {
                        guard();
                        stage(previewRingEdit(doc, text));
                      })
                    }
                  >
                    Preview radius edit
                  </button>
                  {preview && (
                    <>
                      <p>
                        Preview R = {preview.reference.parameters.R}, r = {preview.reference.parameters.r}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          attempt(() => {
                            guard();
                            commitRing(adapter, preview);
                            refresh(adapter, false);
                          })
                        }
                      >
                        Apply to this surface
                      </button>
                    </>
                  )}
                </>
              )}
              <button type="button" onClick={() => change(p.snapshot!)}>
                Reset draft
              </button>
              <button
                type="button"
                onClick={() =>
                  attempt(() => {
                    guard();
                    const result = compareSurfaceLandmarks(doc);
                    compare(result);
                    recordStudy(
                      "Surface · four chart landmarks",
                      { source: doc.identity },
                      result,
                      result.status,
                    );
                  })
                }
              >
                Compare committed chart with command
              </button>
              {comparison && (
                <details open>
                  <summary>Four landmarks · {comparison.status}</summary>
                  <pre style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify(comparison, null, 2)}</pre>
                </details>
              )}
              <details>
                <summary>Inspect mathematical representation</summary>
                <pre style={{ whiteSpace: "pre-wrap" }}>
                  {JSON.stringify(surfaceReceipt(doc, "inspector"), null, 2)}
                </pre>
              </details>
              {(["snapshot", "reference", "history"] as const).map((kind) => (
                <button type="button" key={kind} onClick={() => attempt(() => download(kind))}>
                  Export {kind}
                </button>
              ))}
            </>
          )}
          <button type="button" onClick={() => attempt(() => navigate("undo"))}>
            Undo surface edit
          </button>
          <button type="button" onClick={() => attempt(() => navigate("redo"))}>
            Redo surface edit
          </button>
          <label>
            Review surface file
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                review(undefined);
                stage(undefined);
                if (!file) return;
                try {
                  if (file.size > 1000000) throw Error("Surface export too large");
                  const item = resolveSurfaceExport(await file.text(), adapter.document());
                  guard();
                  if (item.kind === "history") {
                    review(item.adapter);
                    tell("History verified · " + item.adapter.document().metadata.title);
                  } else if (item.kind === "snapshot") {
                    change(item.source);
                    tell("Snapshot loaded as draft");
                  } else tell("Reference matches this revision");
                } catch (error) {
                  tell(String(error));
                }
              }}
            />
          </label>
          {restored && (
            <button
              type="button"
              onClick={() =>
                attempt(() => {
                  guard();
                  refresh(restored, true);
                })
              }
            >
              Open verified history
            </button>
          )}
          {message && <p role="status">{message}</p>}
        </>
      )}
    </section>
  );
}
