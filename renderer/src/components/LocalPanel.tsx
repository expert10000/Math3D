import { useRef, useState, type ReactNode } from "react";
import {
  checkValues,
  localValue,
  runGraphCommand,
  type PanelDescription,
  type PanelValues,
  type PanelNode,
} from "@math3d/core";
import { GraphCommandView } from "./GraphCommandView";
import { useLatestPreview } from "./useLatestPreview";
import "./interactiveTools.css";

export const derivativePanel = "Manipulate[3*a^2-3,{{a,2},1,5,1}]";
export const counterPanel =
  'DynamicModule[{a=2,show=True},Panel[Column[{Row[{"Input",InputField[Dynamic[a],Number]}],Slider[Dynamic[a],{1,5,1}],Dynamic[a^2],Button["Reset a",a=2],Checkbox[Dynamic[show]],Dynamic[show]}]]]';
export function LocalPanel({
  panel,
  values,
  revision = "",
  commit,
  preview,
  save,
}: {
  panel: PanelDescription;
  values?: PanelValues;
  revision?: string;
  commit?: (v: PanelValues) => void;
  preview?: (v: PanelValues) => ReactNode;
  save?: (v: PanelValues) => void;
}) {
  const [local, set] = useState(panel.initial),
    [draft, show] = useState<PanelValues>();
  const [error, warn] = useState(""),
    [notice, tell] = useState("");
  const drag = useRef<{ revision: string; values: PanelValues; pointer: number; cancelled: boolean } | null>(
    null,
  );
  const queue = useLatestPreview();
  const current = values ?? local;
  const visible = draft ?? current;
  function reset() {
    queue.clear();
    show(undefined);
    drag.current = null;
  }
  function apply(next: PanelValues) {
    const gesture = drag.current;
    reset();
    tell("");
    if (gesture?.cancelled) return;
    try {
      if (gesture && gesture.revision !== revision) throw Error("The document changed. Drag again.");
      checkValues(panel, next);
      if (Object.keys(current).every((k) => current[k] === next[k])) {
        warn("");
        return;
      }
      if (commit) commit(next);
      else set(next);
      warn("");
    } catch (e) {
      warn(String(e));
    }
  }
  function available(read: () => ReactNode): ReactNode {
    try {
      return read();
    } catch (e) {
      return <span role="alert">Preview unavailable · {String(e)}</span>;
    }
  }
  function draw(node: PanelNode, key: string): ReactNode {
    switch (node.kind) {
      case "text":
        return <span key={key}>{node.text}</span>;
      case "Cell":
        return (
          <div key={key} data-cell-style={node.style}>
            {node.style === "Title" ? <strong>{node.text}</strong> : node.text}
          </div>
        );
      case "Dynamic":
        return (
          <output key={key} aria-label="Dynamic value">
            {available(() => String(localValue(node.expression, visible)))}
          </output>
        );
      case "Button":
        return (
          <button
            key={key}
            type="button"
            onClick={() => {
              try {
                apply({ ...current, [node.name]: localValue(node.rhs, current) });
              } catch (e) {
                warn(String(e));
              }
            }}
          >
            {node.label}
          </button>
        );
      case "Checkbox":
        return (
          <label key={key}>
            <input
              type="checkbox"
              checked={Boolean(current[node.name])}
              onChange={(e) => apply({ ...current, [node.name]: e.target.checked })}
            />
            {node.name}
          </label>
        );
      case "InputField":
        return (
          <label key={key}>
            {node.name}
            <input
              key={String(current[node.name])}
              type="number"
              step="any"
              defaultValue={Number(current[node.name])}
              onBlur={(e) => {
                const el = e.currentTarget;
                if (el.valueAsNumber !== current[node.name])
                  apply({ ...current, [node.name]: el.valueAsNumber });
                el.value = String(current[node.name]);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.value = String(current[node.name]);
                  e.currentTarget.blur();
                }
              }}
            />
          </label>
        );
      case "plot": {
        return (
          <div key={key}>
            {draw({ kind: "Slider", spec: node.spec }, key + "-control")}
            {available(() => {
              const plot = runGraphCommand(panel.source, Number(visible[node.spec.variable]));
              return (
                <GraphCommandView key={String(plot.control!.value)} plot={{ ...plot, control: undefined }} />
              );
            })}
          </div>
        );
      }
      case "Slider": {
        const { variable, min, max, step } = node.spec;
        return (
          <label key={key}>
            {variable} = {String(visible[variable])}
            <input
              aria-label={"Control " + variable}
              type="range"
              min={min}
              max={max}
              step={node.spec.discrete ? step : "any"}
              value={Number(visible[variable])}
              onPointerDown={(e) => {
                if (!e.isPrimary) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { revision, values: current, pointer: e.pointerId, cancelled: false };
              }}
              onChange={(e) => {
                const next = { ...current, [variable]: e.target.valueAsNumber };
                if (!drag.current) {
                  apply(next);
                  return;
                }
                if (drag.current.cancelled) return;
                drag.current.values = next;
                queue.submit(
                  () => next,
                  show,
                  (e) => warn(String(e)),
                );
              }}
              onPointerUp={(e) => {
                if (drag.current?.pointer === e.pointerId) apply(drag.current.values);
              }}
              onPointerCancel={reset}
              onLostPointerCapture={reset}
              onKeyDown={(e) => {
                if (e.key === "Escape" && drag.current) {
                  e.preventDefault();
                  e.stopPropagation();
                  drag.current.cancelled = true;
                  queue.clear();
                  show(undefined);
                }
              }}
            />
          </label>
        );
      }
      default:
        return (
          <div className={"tool-" + node.kind} key={key}>
            {node.children.map((c, i) => draw(c, key + "-" + i))}
          </div>
        );
    }
  }
  let content: ReactNode;
  try {
    content = (
      <>
        {draw(panel.root, "root")}
        {available(() => preview?.(visible))}
      </>
    );
  } catch (e) {
    content = <p role="alert">Preview unavailable · {String(e)}</p>;
  }
  return (
    <section className="math-local-panel" aria-label="Interactive controls">
      {content}
      <div className="tool-Row">
        {Object.keys(panel.initial).length > 0 && (
          <button type="button" onClick={() => apply({ ...panel.initial })}>
            Reset controls
          </button>
        )}
        {save && (
          <button
            type="button"
            onClick={() => {
              try {
                save(current);
                tell("Added to Project tools. Save the command project to keep it.");
                warn("");
              } catch (e) {
                warn(String(e));
              }
            }}
          >
            Keep as project tool
          </button>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
