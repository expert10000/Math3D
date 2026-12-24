import { createContext, useContext } from "react";
import { createPortal } from "react-dom";

import type { ViewerMode } from "./studyWorkspace";

export const GeometryView = createContext<{ mode: ViewerMode; select: (mode: ViewerMode) => void } | null>(
  null,
);
export function GeometryViewerChoice() {
  const view = useContext(GeometryView);
  if (!view) return null;
  return (
    <div
      role="group"
      aria-label="Geometry viewer"
      className="flow-modes"
      data-testid="geometry-study-viewer"
      data-viewer={view.mode}
    >
      {(["guided", "full"] as const).map((mode) => (
        <button
          type="button"
          key={mode}
          aria-pressed={mode === view.mode}
          title={mode === "guided" ? "Focus on this study" : "Show Geometry tools and inspectors"}
          onClick={() => view.select(mode)}
        >
          {mode === "guided" ? "Guided" : "Full workspace"}
        </button>
      ))}
    </div>
  );
}
export type StudyPath = { title: string; steps: string[] };
type Props = StudyPath & {
  index: number;
  action: string;
  go?: (() => void) | null;
  back?: (index: number) => void;
  hint?: string;
};
export const StudySlot = createContext<{
  target: HTMLElement | null;
  path: StudyPath;
} | null>(null);

// The toolbar and the panel share the same validated command and current inputs.
export function StudyAction({ index, action, go }: Pick<Props, "index" | "action" | "go">) {
  const slot = useContext(StudySlot);
  if (!slot?.target) return null;
  const { path } = slot;
  return createPortal(
    <Strip
      {...path}
      index={index < 0 ? path.steps.length + index : index}
      action={action}
      go={go}
      hint={
        !go
          ? "Check the preview before continuing."
          : index === -1
            ? "Undo the complete study in one edit."
            : "Adjust the preview or continue with the current values."
      }
    />,
    slot.target,
  );
}
export function Strip({ title, steps, index, action, go, back, hint }: Props) {
  return (
    <nav className="steps31" aria-label="Study workflow" data-testid="study-strip">
      <strong>{title}</strong>
      <span>
        {index + 1} / {steps.length}
      </span>
      <ol>
        {steps.map((s, i) => (
          <li key={i} aria-current={index === i ? "step" : undefined}>
            {i < index && back ? (
              <button aria-label={"Return to " + s} onClick={() => back(i)}>
                {s}
              </button>
            ) : (
              s
            )}
          </li>
        ))}
      </ol>
      <GeometryViewerChoice />
      <small>{hint}</small>
      <button
        type="button"
        className="go31"
        data-testid="study-next"
        disabled={!go}
        onClick={go ?? undefined}
        aria-label={"Next action · " + action}
      >
        {action} {index === steps.length - 1 ? "↶" : "→"}
      </button>
    </nav>
  );
}
