import { MeshTransfer } from "./MeshTransfer";
import { PortableSections } from "./PortableSections";
import { readSectionProject } from "./sectionProjects";
import { previewUpdates, confirmUpdates } from "./sectionUpdates";
import { applyGraph2DAuthoring } from "@math3d/core";
import {
  validSection,
  allLinks,
  activate,
  restoreSection,
  recordSection,
  type History,
} from "./sectionHistory";
import { structuralHash, sectionFormula } from "@math3d/core";
import { readCircle, regenerateCut } from "./linkedSections";
import { useMemo } from "react";
import {
  linkStatus,
  cutRadius,
  regularWalks,
  matchVisit,
  walkVisit,
  liftSection,
} from "./linkedSections";
import { useState, useRef, useEffect } from "react";
import type {
  Graph2DDocument,
  Graph2DSelection,
  Graph2DAuthoringAction,
  Graph2DAnyPromotion,
} from "@math3d/core";
import { SectionObjects } from "./SectionObjects";
import { SectionEditor, startSection } from "./SectionEditor";
import {
  type CutSource,
  type SectionLink,
  sectionDraft,
  predictLink,
} from "./linkedSections";

type Props = {
  undo?: () => void;
  project?: import("@math3d/core").Math3DProject | null;
  doc: Graph2DDocument;
  commit?: (a: Graph2DAuthoringAction) => void;
  promote?: (p: Graph2DAnyPromotion) => void;
  select?: (s: Graph2DSelection) => void;
  close: () => void;
};
export function SectionDialog({
  doc,
  commit,
  select,
  close,
  promote,
  undo,
  project,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const storage = "math3d.sections.v1." + doc.identity.id;
  const [history, update] = useState<History>(() => {
    try {
      if (
        project?.notes?.some((n) =>
          n.title.startsWith("Linked sections · recipe "),
        )
      ) {
        const data = readSectionProject(project);
        if (data.graph.identity.id === doc.identity.id) return data.history;
      }
      return restoreSection(
        localStorage.getItem(storage) ?? "",
        doc.identity.id,
      );
    } catch {
      return { v: 1, steps: [startSection], index: 0 };
    }
  });
  const { steps, index, link } = history;
  const source = steps[index];
  const drag = useRef<{
    id: number;
    original: History;
    cancelled: boolean;
  } | null>(null);
  function change(v: CutSource) {
    const pending = drag.current;
    if (pending?.cancelled) return;
    update((t) => recordSection(pending?.original ?? t, v));
  }
  function attach(v?: SectionLink) {
    update((t) => activate(t, v));
  }
  function save() {
    const raw = JSON.stringify(history);
    restoreSection(raw, doc.identity.id);
    localStorage.setItem(storage, raw);
    tell("Section saved in this browser. Save the Graph document separately.");
  }
  const status = link && linkStatus(doc, link, source);
  const paths = useMemo(
    () =>
      link && status === "current" && source.kind === "fields"
        ? regularWalks(doc, link)
        : [],
    [doc, link, status, source.kind],
  );
  const keys = paths.map((p) => p.key);
  const key = matchVisit(paths, link?.visit);
  const [layout, layoutChange] = useState("Both");
  function choose(k: string, reverse = false) {
    if (!link) return;
    const visit = walkVisit(paths, k, reverse);
    attach({ ...link, visit });
    if (source.kind === "fields") {
      const [x, y] = visit.point;
      const z = sectionFormula(source.f).evaluate({ x, y });
      if (z.status === "value" && typeof z.value === "number")
        change({ ...source, probe: [x, y, z.value] });
      select?.({ objectId: link.id, probe: { objectId: link.id, x, y } });
    }
  }
  const [message, tell] = useState("");
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  function perform(run: () => void) {
    try {
      tell("");
      run();
    } catch (e) {
      tell((e as Error).message);
    }
  }
  const [preview, setPreview] = useState<ReturnType<typeof previewUpdates>>();
  const [previous, remember] = useState<{
    history: History;
    after: string;
    revision: number;
  }>();
  const canBatch =
    link?.source.kind === "ring" &&
    source.kind === "ring" &&
    status === "stale";
  const shared =
    canBatch &&
    link.source.kind === "ring" &&
    source.kind === "ring" &&
    (source.cut.R !== link.source.cut.R ||
      source.cut.r !== link.source.cut.r) &&
    allLinks(history).some(
      (l) => l.id !== link.id && l.family && l.family === link.family,
    );
  function publish(action: Graph2DAuthoringAction, fork = false) {
    if (!commit) return;
    const next = predictLink(doc, source, action);
    if (source.kind === "ring") {
      const same =
        link?.source.kind === "ring" &&
        link.source.cut.R === source.cut.R &&
        link.source.cut.r === source.cut.r;
      next.family =
        !fork && same && link?.family ? link.family : crypto.randomUUID();
    }
    const saved = activate(fork ? activate(history, undefined) : history, next);
    commit(action);
    update(saved);
  }
  return (
    <dialog
      ref={dialog}
      className="cut-lab"
      data-layout={layout}
      aria-label="Linked sections"
      style={{
        width: "min(90vw,800px)",
        maxWidth: "94vw",
        boxSizing: "border-box",
        maxHeight: "90dvh",
        overflowY: "auto",
        padding: "1rem",
        borderRadius: 14,
        border: "1px solid #8a9aab",
      }}
      onPointerDownCapture={(e) => {
        if (
          e.target instanceof Element &&
          e.target.closest('input[type="range"],.cut-pair svg')
        ) {
          drag.current = {
            id: e.pointerId,
            original: history,
            cancelled: false,
          };
        }
      }}
      onPointerUpCapture={(e) => {
        if (drag.current?.id === e.pointerId) drag.current = null;
      }}
      onPointerCancelCapture={() => {
        if (drag.current) update(drag.current.original);
        drag.current = null;
      }}
      onKeyDownCapture={(e) => {
        if (e.key === "Escape" && drag.current) {
          e.preventDefault();
          e.stopPropagation();
          drag.current.cancelled = true;
          update(drag.current.original);
        }
      }}
      onCancel={close}
    >
      <header
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h2>Linked sections</h2>
        <button type="button" onClick={close}>
          Close
        </button>
      </header>
      <SectionObjects
        links={allLinks(history)}
        pick={(l) => {
          update(activate(recordSection(history, l.source), l));
          tell("");
        }}
        doc={doc}
        link={link}
        source={source}
        select={select}
      />
      <button
        type="button"
        disabled={index === 0}
        onClick={() => {
          tell("");
          update({ ...history, index: index - 1 });
        }}
      >
        Undo parameters
      </button>
      <button
        type="button"
        disabled={index + 1 === steps.length}
        onClick={() => {
          tell("");
          update({ ...history, index: index + 1 });
        }}
      >
        Redo parameters
      </button>
      <button type="button" onClick={() => perform(save)}>
        Save section
      </button>
      {status === "missing" && (
        <p>
          Saved target missing. Add the section to this Graph again or reopen
          the source document.
        </p>
      )}
      <label>
        Section layout{" "}
        <select value={layout} onChange={(e) => layoutChange(e.target.value)}>
          {["Both", "XY", "3D"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </label>
      {source.kind === "ring" && (
        <details>
          <summary>Enter exact parameters</summary>
          <form
            key={JSON.stringify(source.cut)}
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              perform(() => {
                const [R, r, h, angle] = ["R", "r", "h", "angle"].map((k) =>
                  Number(data.get(k)),
                );
                const v: CutSource = {
                  kind: "ring",
                  cut: { ...source.cut, R, r, h, angle },
                };
                if (!validSection(v))
                  throw Error(
                    "Require 0.1 ≤ r ≤ 4, r < R ≤ 10, |h| ≤ 1.4r and 0° to 360°.",
                  );
                change(v);
              });
            }}
          >
            <div className="cut-controls">
              {(["R", "r", "h", "angle"] as const).map((k) => (
                <label key={k}>
                  Exact {k}
                  <input
                    required
                    type="number"
                    name={k}
                    step="any"
                    defaultValue={source.cut[k]}
                  />
                </label>
              ))}
            </div>
            <button type="submit">Apply parameters</button>
          </form>
        </details>
      )}
      <PortableSections
        key={[doc.identity.revision, doc.selection.objectId].join("/")}
        doc={doc}
        history={history}
      />
      <MeshTransfer project={project} key={structuralHash([doc.identity,JSON.stringify(history),project?.identity.id??null])} doc={doc} history={history} />
      <SectionEditor
        planeCommit={commit}
        onEvidence={(evidence) => update((t) => ({ ...t, evidence }))}
        source={source}
        change={(v) => {
          tell("");
          change(v);
        }}
      />
      <button
        type="button"
        disabled={!commit}
        onClick={() => perform(() => publish(sectionDraft(source)))}
      >
        Add to Graph
      </button>
      {link && status === "current" && (
        <>
          {source.kind === "ring" && select && (
            <button
              type="button"
              onClick={() =>
                perform(() => {
                  const t = (source.cut.angle * Math.PI) / 180,
                    q = cutRadius(source.cut);
                  select({
                    objectId: link.id,
                    probe: {
                      objectId: link.id,
                      parameter: t,
                      x: q * Math.cos(t),
                      y: q * Math.sin(t),
                    },
                  });
                  tell("Probe selected in Graph");
                })
              }
            >
              Select probe in Graph
            </button>
          )}
          {source.kind === "fields" &&
            (keys.length ? (
              <label>
                Regular component
                <select
                  value={key ?? ""}
                  onChange={(e) => choose(e.target.value)}
                >
                  {!key && (
                    <option value="" disabled>
                      Choose a current walk
                    </option>
                  )}
                  {keys.map((k, i) => (
                    <option key={k} value={k}>
                      {i + 1}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p>No regular component resolved in the Graph viewport.</p>
            ))}
          {source.kind === "fields" && key && (
            <button
              type="button"
              aria-pressed={!!link.visit?.reverse}
              onClick={() => choose(key, !link.visit?.reverse)}
            >
              Reverse walk
            </button>
          )}
          {promote && (
            <button
              type="button"
              disabled={source.kind === "fields" && !key}
              onClick={() =>
                perform(() => {
                  promote(liftSection(doc, link, source, key));
                  close();
                })
              }
            >
              Open 3D Curve
            </button>
          )}
        </>
      )}
      {link && (
        <>
          {canBatch && (
            <button
              type="button"
              onClick={() =>
                perform(() => setPreview(previewUpdates(doc, history)))
              }
            >
              Preview regeneration
            </button>
          )}
          {link && (
            <button
              type="button"
              disabled={!commit}
              onClick={() => perform(() => publish(sectionDraft(source), true))}
            >
              Fork as new object
            </button>
          )}
          {preview && (
            <div className="section-bar">
              <strong>
                {preview.changes.length} changes · {preview.conflicts.length}{" "}
                conflicts
              </strong>
              {preview.changes.map((c) => (
                <p key={c.link.id}>
                  {c.link.id} →{" "}
                  <code>
                    {c.source.kind === "ring" &&
                      "M3DRingSection[" +
                        [c.source.cut.R, c.source.cut.r, c.source.cut.h].join(
                          ",",
                        ) +
                        "]"}
                  </code>
                </p>
              ))}
              {preview.conflicts.map((c) => (
                <p key={c}>{c}</p>
              ))}
              <p>
                Existing saved curves and reports retain their original
                revision.
              </p>
              <button
                type="button"
                disabled={
                  !commit ||
                  !canBatch ||
                  !!preview.conflicts.length ||
                  !preview.changes.length
                }
                onClick={() =>
                  perform(() => {
                    const op = confirmUpdates(
                      doc,
                      history,
                      structuralHash(preview),
                    );
                    const after = structuralHash(
                      applyGraph2DAuthoring(doc, op.action).source,
                    );
                    commit!(op.action);
                    remember({
                      history,
                      after,
                      revision: doc.identity.revision + 1,
                    });
                    update(op.history);
                    setPreview(undefined);
                  })
                }
              >
                Apply regeneration
              </button>
              <button type="button" onClick={() => setPreview(undefined)}>
                Cancel preview
              </button>
            </div>
          )}
          {previous &&
            undo &&
            previous.revision === doc.identity.revision &&
            previous.after === structuralHash(doc.source) && (
              <button
                type="button"
                onClick={() => {
                  undo();
                  update(previous.history);
                  remember(undefined);
                }}
              >
                Undo regeneration
              </button>
            )}
          {status === "stale" && !shared && (
            <button
              type="button"
              disabled={!commit}
              onClick={() =>
                perform(() => publish(regenerateCut(doc, link, source)))
              }
            >
              Recompute linked object
            </button>
          )}
          {status === "edited" && (
            <>
              <p>Target edited. Add a new object to preserve it.</p>
              {link.source.kind === "ring" && (
                <button
                  type="button"
                  onClick={() =>
                    perform(() => {
                      const next: CutSource = {
                        kind: "ring",
                        cut: readCircle(doc, link),
                      };
                      const o = doc.source.objects.find(
                        (o) => o.id === link.id,
                      )!;
                      change(next);
                      attach({
                        ...link,
                        hash: structuralHash(o),
                        source: next,
                      });
                    })
                  }
                >
                  Read radius from Graph
                </button>
              )}
            </>
          )}
          <button type="button" onClick={() => attach(undefined)}>
            Detach
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </dialog>
  );
}
