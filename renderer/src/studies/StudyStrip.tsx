import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import type { ViewerMode } from "./studyWorkspace";

export const GeometryView = createContext<{ mode: ViewerMode; select: (mode: ViewerMode) => void } | null>(
  null,
);
export function GeometryViewerChoice() {
  const view = useContext(GeometryView);
  const slot = useContext(GeometrySlot);
  if (!view) return null;
  if (slot?.journey) {
    const mode = view.mode === "guided" ? "guided" : slot.docked ? "split" : "native";
    return <div role="group" aria-label="Construction presentation" className="flow-modes">
      {(["guided", "native", "split"] as const).map(m => <button type="button" key={m}
        aria-pressed={mode === m} onClick={() => {
          slot.dock(m === "split");
          view.select(m === "guided" ? "guided" : "full");
        }}>{m[0].toUpperCase() + m.slice(1)}</button>)}
    </div>;
  }
  return (
    <div
      role="group"
      aria-label="Geometry viewer"
      className="flow-modes"
      data-testid="geometry-study-viewer"
      data-viewer={view.mode}
    >
      {slot && <button type="button" onClick={slot.start}>Start Journey</button>}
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
type Slot = { target: HTMLElement | null; path: StudyPath };
const GeometrySlot = createContext<(Slot & {
  journey: boolean; start: () => void; docked: boolean; dock: (value: boolean) => void;
}) | null>(null);

// App keeps this provider mounted while the active tool changes from
// construction through plane intersection, mirror and measurement.
function Provider({ value, children }: { value: Slot | null; children: ReactNode }) {
  const view = useContext(GeometryView);
  const [journey, enable] = useState(false);
  const [docked, dock] = useState(false);
  const active = !!value;
  useEffect(() => {
    if (!active) { enable(false); dock(false); }
  }, [active]);
  return <GeometrySlot.Provider value={value && { ...value, journey, start: () => enable(true),
    docked: docked && view?.mode === "full", dock }}>
    {children}
  </GeometrySlot.Provider>;
}
export const StudySlot = { Provider };

export function useConstructionDock() {
  return useContext(GeometrySlot)?.docked ?? false;
}

// The toolbar and the panel share the same validated command and current inputs.
export function StudyAction({ index, action, go }: Pick<Props, "index" | "action" | "go">) {
  const slot = useContext(GeometrySlot);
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
  const slot = useContext(GeometrySlot);
  return (
    <nav data-journey={slot?.journey || undefined} className="steps31" aria-label="Study workflow" data-testid="study-strip">
      <strong>{title}</strong>
      <span>
        {index + 1} / {steps.length}
      </span>
      <ol aria-label={slot?.journey ? "Construction progress" : undefined}>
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
