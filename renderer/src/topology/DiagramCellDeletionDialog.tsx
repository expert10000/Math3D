import { useEffect, useId, useRef } from "react";
import type { DiagramCellDeletion } from "./editorTools";

type Props = {
  plan: DiagramCellDeletion;
  onCancel: () => void;
  onConfirm: () => void;
};

export const DiagramCellDeletionDialog = ({ plan, onCancel, onConfirm }: Props) => {
  const headingId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    cancelRef.current?.focus();
    return () => dialog.close();
  }, []);

  const close = (callback: () => void) => {
    dialogRef.current?.close();
    callback();
  };
  const cellType = ["vertex", "edge", "face"][plan.target.dimension];
  const groups = [
    { key: "vertices", label: "Vertices", ids: plan.vertices },
    { key: "edges", label: "Edges", ids: plan.edges },
    { key: "faces", label: "Faces", ids: plan.faces },
  ];
  return <dialog ref={dialogRef} data-testid="topology-cell-deletion-dialog" aria-labelledby={headingId}
    aria-describedby={descriptionId} onCancel={(event) => {
      event.preventDefault();
      close(onCancel);
    }} style={{ width: "min(90vw, 460px)", maxHeight: "80vh", boxSizing: "border-box", overflow: "auto", border: "1px solid #94a3b8", borderRadius: 10, padding: 20 }}>
    <h2 id={headingId}>Delete {cellType} {plan.target.id}?</h2>
    <p id={descriptionId}>This also removes its dependent source cells. Undo restores all listed cells together.</p>
    <dl>
      {groups.filter(({ ids }) => ids.length > 0).map(({ key, label, ids }) => <div key={key} style={{ marginBlock: 8 }}>
        <dt><strong>{label} ({ids.length})</strong></dt>
        <dd data-testid={`topology-deletion-${key}`} style={{ marginInlineStart: 0, overflowWrap: "anywhere" }}>{ids.join(", ")}</dd>
      </div>)}
    </dl>
    <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
      <button type="button" ref={cancelRef} onClick={() => close(onCancel)}>Cancel</button>
      <button type="button" onClick={() => close(onConfirm)}>Delete listed cells</button>
    </div>
  </dialog>;
};
