import { useEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { resizeWorkspaceDock, WORKSPACE_DOCK_MAX, WORKSPACE_DOCK_MIN } from "../workspaceDocks";
import "./professionalWorkspace.css";

type Props = {
  side: "left" | "right";
  width: number;
  min?: number;
  max?: number;
  onChange: (width: number) => void;
  onReset: () => void;
  style?: CSSProperties;
  testId?: string;
};

export function WorkspaceDockSeparator({ side, width, min = WORKSPACE_DOCK_MIN, max = WORKSPACE_DOCK_MAX,
  onChange, onReset, style, testId }: Props) {
  const drag = useRef<{ pointer: number; x: number; width: number; next: number } | null>(null);
  const frame = useRef(0);
  const direction = side === "left" ? 1 : -1;
  const bounded = (next: number) => resizeWorkspaceDock(next, min, max);
  const stopFrame = () => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    active.next = bounded(active.width + direction * (event.clientX - active.x));
    if (!frame.current) frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (drag.current === active) onChange(active.next);
    });
  }

  function finish(event: PointerEvent<HTMLDivElement>, cancel: boolean) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    drag.current = null;
    stopFrame();
    onChange(cancel ? active.width : active.next);
  }

  function resizeByKey(event: KeyboardEvent<HTMLDivElement>) {
    let next: number;
    const step = event.shiftKey ? 40 : 12;
    switch (event.key) {
      case "ArrowLeft": next = width - direction * step; break;
      case "ArrowRight": next = width + direction * step; break;
      case "Home": next = min; break;
      case "End": next = max; break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    onChange(bounded(next));
  }

  return <div
    data-testid={testId}
    className="professional-dock-separator"
    style={style}
    role="separator"
    aria-label={side === "left" ? "Resize object browser" : "Resize Inspector"}
    aria-orientation="vertical"
    aria-valuemin={min}
    aria-valuemax={max}
    aria-valuenow={bounded(width)}
    tabIndex={0}
    onKeyDown={resizeByKey}
    onPointerDown={(event) => {
      if (event.button !== 0 || drag.current) return;
      const start = bounded(width);
      drag.current = { pointer: event.pointerId, x: event.clientX, width: start, next: start };
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
      event.preventDefault();
    }}
    onPointerMove={move}
    onPointerUp={(event) => finish(event, false)}
    onPointerCancel={(event) => finish(event, true)}
    onLostPointerCapture={(event) => finish(event, true)}
    onDoubleClick={onReset}
  />;
}
