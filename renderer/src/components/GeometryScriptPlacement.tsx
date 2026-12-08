import { createContext, useEffect, useRef, useState, type ReactNode } from "react";

export type GeometryScriptPlacement = "sidebar" | "viewport" | "docked";
export type GeometryScriptFeedback = { message: string; line?: number };
export const GeometryScriptPlacementContext = createContext<{
  placement: GeometryScriptPlacement;
  viewport: HTMLElement | null;
  dock?: HTMLElement | null;
  onChange: (placement: GeometryScriptPlacement) => void;
  sessionScope?: string;
  onFeedback?: (feedback: GeometryScriptFeedback | null) => void;
  dockWidth?: number;
  onDockWidthChange?: (width: number) => void;
}>({ placement: "sidebar", viewport: null, onChange: () => {} });

export function GeometryScriptOverlay({ children, onDock, onSidebar }: { children: ReactNode; onDock: () => void; onSidebar: () => void }) {
  const [collapsed, setCollapsed] = useState(false);
  const [position, setPosition] = useState({ x: 12, y: 12 });
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const move = (x: number, y: number) => {
    const bounds = panel.current?.parentElement?.getBoundingClientRect();
    const rect = panel.current?.getBoundingClientRect();
    if (!bounds || !rect) return;
    setPosition(previous => {
      const next = { x: Math.max(0, Math.min(x, bounds.width - rect.width)), y: Math.max(0, Math.min(y, bounds.height - rect.height)) };
      return previous.x === next.x && previous.y === next.y ? previous : next;
    });
  };
  useEffect(() => {
    const element = panel.current;
    if (!element?.parentElement) return;
    const observer = new ResizeObserver(() => {
      const bounds = element.parentElement!.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      setPosition(previous => {
        const next = { x: Math.max(0, Math.min(previous.x, bounds.width - rect.width)), y: Math.max(0, Math.min(previous.y, bounds.height - rect.height)) };
        return previous.x === next.x && previous.y === next.y ? previous : next;
      });
    });
    observer.observe(element.parentElement);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return <div ref={panel} className={`geometry-script-viewport-panel${collapsed ? " is-collapsed" : ""}`}
    data-testid="geometry-script-viewport-panel" style={{ left: position.x, top: position.y }}>
    <div className="geometry-script-overlay-heading">
      <button type="button" aria-label="Move script editor" title="Drag to move; arrow keys adjust position"
        onPointerDown={event => {
          drag.current = { x: event.clientX, y: event.clientY, left: position.x, top: position.y };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => { if (drag.current) move(drag.current.left + event.clientX - drag.current.x, drag.current.top + event.clientY - drag.current.y); }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onKeyDown={event => {
          const delta = ({ ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] } as Record<string, number[]>)[event.key];
          if (delta) { event.preventDefault(); move(position.x + delta[0], position.y + delta[1]); }
        }}>⋮⋮</button>
      <strong>Scene script</strong>
      <button type="button" onClick={() => setCollapsed(value => !value)} aria-expanded={!collapsed}
        aria-label={collapsed ? "Expand script editor" : "Collapse script editor"}>{collapsed ? "Expand" : "Collapse"}</button>
      <button type="button" onClick={onDock}>Dock beside scene</button>
      <button type="button" onClick={onSidebar}>Dock in sidebar</button>
    </div>
    <div hidden={collapsed} className="geometry-script-overlay-body">{children}</div>
  </div>;
}
