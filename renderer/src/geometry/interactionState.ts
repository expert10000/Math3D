export type GeometryInteractionState = {
  phase: "idle" | "preparing" | "placing" | "previewing" | "selected" | "editing" | "transforming" | "computing" | "completed";
  instruction: string;
  placement?: { name: string };
};

type GeometryInteractionInputs = {
  placement: { name: string; preview: boolean; draft?: boolean } | null;
  computing: boolean;
  transform: "translate" | "rotate" | "scale" | null;
  editing: boolean;
  preparing: string | null;
  completed: boolean;
  selected: string | null;
};

export function deriveGeometryInteraction({ placement, computing, transform, editing, preparing, completed, selected }: GeometryInteractionInputs): GeometryInteractionState {
  if (placement) {
    return {
      phase: placement.preview ? "previewing" : "placing",
      instruction: placement.draft
        ? placement.preview ? `Confirm placement of ${placement.name} · Enter to confirm` : `Click the scene to position ${placement.name} · Esc to cancel`
        : placement.preview ? `Click to confirm placement of ${placement.name} · Esc to stop` : `Click to place ${placement.name} · Esc to stop`,
      placement: { name: placement.name },
    };
  }
  if (computing) return { phase: "computing", instruction: "Calculating geometric properties…" };
  if (transform && selected) {
    const action = { translate: "move", rotate: "rotate", scale: "scale" }[transform];
    return { phase: "transforming", instruction: `Drag a handle to ${action} ${selected}` };
  }
  if (editing && selected) return { phase: "editing", instruction: `Editing ${selected} parameters` };
  if (preparing) return { phase: "preparing", instruction: `Configure ${preparing} parameters` };
  if (completed) return { phase: "completed", instruction: "Calculation completed" };
  if (selected) return { phase: "selected", instruction: `${selected} selected` };
  return { phase: "idle", instruction: "Select or create an object" };
}
