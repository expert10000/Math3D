import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { planeDownload } from "../graph2d/PlaneActions";
import { GeometryView, Strip } from "./StudyStrip";
import "./studyDialog.css";

export type StudyModule = "Mesh" | "Graph" | "Curves";
export const BrowseStudies = createContext<(() => void) | null>(null);
export function StudyDialog({ module, title, steps, index, change, close, controls, children, report, hint }: {
  module: StudyModule; title: string; steps: string[]; index: number; change: (index: number) => void;
  close: () => void; controls: ReactNode; children: ReactNode; report?: object; hint: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const browse = useContext(BrowseStudies);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => { content.current?.scrollTo(0, 0); }, [index]);
  const last = index === steps.length - 1;
  return (
    <dialog ref={ref} className="module-study" data-testid="module-study"
      aria-labelledby="study-title" onCancel={e => { e.preventDefault(); close(); }}
      onKeyDown={e => e.stopPropagation()}>
      <header>
        <div>
          <small>Math3D · {module} · Native</small>
          <h2 id="study-title">{title}</h2>
        </div>
        <div className="study-actions">
          {browse && <button type="button" aria-haspopup="dialog" onClick={browse}>Studies</button>}
          {report && <button type="button" onClick={() =>
            planeDownload("math3d-" + module.toLowerCase() + "-study.json", JSON.stringify({
              schema: "math3d.study-report/v1", module, provider: "Math3D native", stage: steps[index], ...report,
            }, null, 2))}>Export report</button>}
          <button type="button" data-testid="study-full-workspace" onClick={close}>Full workspace</button>
        </div>
      </header>
      <GeometryView.Provider value={null}>
        <Strip title="Guided study" steps={steps} index={index} action={last ? "Full workspace" : steps[index + 1]}
          go={last ? close : () => change(index + 1)} back={change} hint={hint} />
      </GeometryView.Provider>
      <div className="study-body" ref={content}>
        <aside>
          <nav aria-label={module + " study steps"}>
            {steps.map((step, i) => <button type="button" key={step} aria-current={i === index ? "step" : undefined}
              onClick={() => change(i)}><b>{i + 1}</b>{step}</button>)}
          </nav>
          <p>{hint}</p>
          {controls}
        </aside>
        <section aria-label={steps[index]} className="study-results">{children}</section>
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
  return <label className="study-range"><span>{label} <output>{value}</output></span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value}
      onChange={e => change(e.currentTarget.valueAsNumber)} />
  </label>;
}
