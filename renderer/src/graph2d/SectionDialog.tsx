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
  doc: Graph2DDocument;
  commit?: (a: Graph2DAuthoringAction) => void;
  promote?: (p: Graph2DAnyPromotion) => void;
  select?: (s: Graph2DSelection) => void;
  close: () => void;
};
export function SectionDialog({ doc, commit, select, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [source, change] = useState<CutSource>(startSection);
  const [link, attach] = useState<SectionLink>();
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
  function publish(action: Graph2DAuthoringAction) {
    if (!commit) return;
    const next = predictLink(doc, source, action);
    commit(action);
    attach(next);
  }
  return (
    <dialog
      ref={dialog}
      className="cut-lab"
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
      <SectionObjects doc={doc} link={link} source={source} select={select} />
      <SectionEditor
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
      <p role="status">{message}</p>
    </dialog>
  );
}
