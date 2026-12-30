import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { planeDownload } from "../graph2d/PlaneActions";
import { GeometryView, Strip } from "./StudyStrip";
import { encodeGuidedStudyReport, type GuidedStudyEvidence } from "./guidedStudyEvidence";
import "./studyDialog.css";

export type StudyModule = "Mesh" | "Graph" | "Curves";
export const BrowseStudies = createContext<(() => void) | null>(null);
export function StudyDialog({ module, title, steps, index, change, close, controls, children, report, evidence, hint, full, toggleView }: {
  module: StudyModule; title: string; steps: string[]; index: number; change: (index: number) => void;
  close: () => void; controls: ReactNode; children: ReactNode; report?: object; evidence?: () => GuidedStudyEvidence; hint: string;
  full?: boolean; toggleView?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const browse = useContext(BrowseStudies);
  const [focus, setFocus] = useState(false);
  const [exportError, setExportError] = useState("");
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    const body = content.current;
    body?.scrollTo(0, 0);
    body?.querySelector("section")?.scrollTo(0, 0);
    body?.querySelector("aside")?.scrollTo(0, 0);
    setFocus(false);
  }, [index]);
  const last = index === steps.length - 1;
  const continueInWorkspace = toggleView ?? close;
  return (
    <dialog ref={ref} className="module-study" data-testid="module-study" data-focus={focus}
      aria-labelledby="study-title" onCancel={e => { e.preventDefault(); close(); }}
      onKeyDown={e => e.stopPropagation()}>
      <header>
        <div>
          <small>Math3D · {module} · Native</small>
          <h2 id="study-title">{title}</h2>
        </div>
        <div className="study-actions">
          {browse && <button type="button" aria-haspopup="dialog" onClick={browse}>Studies</button>}
          <button type="button" aria-pressed={focus} onClick={() => {
            setFocus(!focus);
            content.current?.scrollTo(0, 0);
          }}>{focus ? "Show controls" : "Expand results"}</button>
          {report && evidence && <button type="button" onClick={() => {
            try {
              planeDownload("math3d-" + module.toLowerCase() + "-study.json", encodeGuidedStudyReport(module, steps[index], report, evidence()));
              setExportError("");
            } catch (error) { setExportError((error as Error).message); }
          }}>Export report</button>}
          <button type="button" data-testid="study-full-workspace" onClick={continueInWorkspace}>{full ? "Guided" : "Full workspace"}</button>
          {toggleView && <button type="button" onClick={close}>Close study</button>}
        </div>
      </header>
      {!full && <GeometryView.Provider value={null}>
        <Strip title={steps[index]} steps={steps} index={index} action={last ? "Full workspace" : "Next · " + steps[index + 1]}
          go={last ? continueInWorkspace : () => change(index + 1)} back={change} hint={hint} />
      </GeometryView.Provider>}
      <div className="study-body" ref={content}>
        <aside hidden={focus}>
          {!full && <nav aria-label={module + " study steps"}>
            {steps.map((step, i) => <button type="button" key={step} aria-current={i === index ? "step" : undefined}
              onClick={() => change(i)}><b>{i + 1}</b>{step}</button>)}
          </nav>}
          <p>{hint}</p>
          {controls}
        </aside>
        <section aria-label={steps[index]} className="study-results">
          {exportError && <p role="alert">{exportError}</p>}
          {children}
          {!full && <div className="study-actions study-footer">
            {index > 0 && <button type="button" onClick={() => change(index - 1)}>← {steps[index - 1]}</button>}
            <button type="button" className="primary" onClick={last ? continueInWorkspace : () => change(index + 1)}>
              {last ? "Continue in workspace" : "Continue to " + steps[index + 1]} →
            </button>
          </div>}
        </section>
      </div>
    </dialog>
  );
}

export function Measures({ values }: { values: ReadonlyArray<readonly [string, ReactNode]> }) {
  return <dl className="study-measures">{values.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function StudyRange({ label, value, min, max, step = 1, change }: {
  label: string; value: number; min: number; max: number; step?: number; change: (value: number) => void;
}) {
  const id = useId();
  const [draft, edit] = useState<string | null>(null);
  const discard = useRef(false);
  return <div className="study-range">
    <label htmlFor={id}>{label}</label>
    <input type="number" aria-label={label + " value"} min={min} max={max} step={step}
      value={draft ?? value} onChange={e => edit(e.currentTarget.value)}
      onKeyDown={e => {
        if (e.key === "Escape" || e.key === "Enter") {
          e.preventDefault();
          discard.current = e.key === "Escape";
          e.currentTarget.blur();
        }
      }}
      onBlur={e => {
        const n = e.currentTarget.valueAsNumber;
        if (!discard.current && draft !== null && Number.isFinite(n)) {
          const snapped = min + Math.round((n - min) / step) * step;
          change(Math.min(max, Math.max(min, Number(snapped.toPrecision(14)))));
        }
        edit(null);
        discard.current = false;
      }} />
    <input id={id} type="range" aria-label={label} min={min} max={max} step={step} value={value}
      onChange={e => change(e.currentTarget.valueAsNumber)} />
  </div>;
}
