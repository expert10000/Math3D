import { useRef, useState } from "react";
export type GraphAction = { group: string; label: string; run: () => void; reason?: string | null };
export function GraphActions({ actions }: { actions: GraphAction[] }) {
  const [layout, change] = useState("Hidden");
  const opener = useRef<HTMLSelectElement>(null);
  function close() {
    change("Hidden");
    opener.current?.focus();
  }
  return (
    <div
      className="gux-tools"
      data-layout={layout}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}
    >
      <select
        ref={opener}
        aria-label="Graph toolstrip"
        value={layout}
        onChange={(e) => change(e.target.value)}
      >
        <option value="Hidden">Actions</option>
        <option>Inline</option>
        <option>Panel</option>
      </select>
      {layout !== "Hidden" && (
        <div role="group" aria-label="Graph actions">
          {actions.map((a) => (
            <div key={a.group}>
              <button
                type="button"
                disabled={!!a.reason}
                title={a.reason ?? a.label}
                onClick={() => {
                  if (layout === "Panel") close();
                  a.run();
                }}
              >
                {a.group} · {a.label}
              </button>
              {a.reason && <small>{a.reason}</small>}
            </div>
          ))}
          <button type="button" onClick={close}>
            Hide actions
          </button>
        </div>
      )}
    </div>
  );
}
