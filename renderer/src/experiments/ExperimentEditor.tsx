import type { ReactNode } from "react";
import type { Experiment, ExperimentScene } from "@math3d/core";

type Props = {
  draft: Experiment;
  scenes: readonly ExperimentScene[];
  onChange(draft: Experiment): void;
};

function Text({ label, value, onChange }: { label: string; value: string; onChange(value: string): void }) {
  return <label>{label}<input type="text" value={value} onChange={event => onChange(event.currentTarget.value)} /></label>;
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange(value: number): void }) {
  return <label>{label}<input type="number" step="any" value={Number.isFinite(value) ? value : ""}
    onChange={event => onChange(event.currentTarget.valueAsNumber)} /></label>;
}

function Items<T>({ label, singular, items, limit, onChange, create, render }: {
  label: string; singular: string; items: readonly T[]; limit: number;
  onChange(items: T[]): void; create(): T; render(item: T, update: (item: T) => void): ReactNode;
}) {
  return <details className="experiment-editor__section" open={items.length > 0 || undefined}>
    <summary>{label} ({items.length})</summary>
    {items.map((item, index) => <fieldset key={index}>
      <legend>{singular} {index + 1}</legend>
      <div className="experiment-editor__fields">{render(item, replacement => onChange(items.map((entry, key) => key === index ? replacement : entry)))}</div>
      <button type="button" onClick={() => onChange(items.filter((_, key) => key !== index))}>Remove {singular.toLowerCase()} {index + 1}</button>
    </fieldset>)}
    <button type="button" disabled={items.length >= limit} onClick={() => onChange([...items, create()])}>Add {singular.toLowerCase()}</button>
  </details>;
}

export function ExperimentEditor({ draft, scenes, onChange }: Props) {
  const patch = <K extends keyof Experiment,>(field: K, value: Experiment[K]) => onChange({ ...draft, [field]: value });
  const setPlot = (plot: Partial<Experiment["plot"]>) => patch("plot", { ...draft.plot, ...plot });
  const name = () => {
    let index = 1;
    while (draft.controls.some(control => control.name === `p${index}`)) index++;
    return `p${index}`;
  };
  const sceneKey = (scene: ExperimentScene) => JSON.stringify([scene.projectId, scene.documentId, scene.source?.revision, scene.source?.structuralHash]);
  const sceneSelect = draft.scene ? sceneKey(draft.scene) : "";
  const selectedIsMissing = draft.scene && !scenes.some(scene => sceneKey(scene) === sceneSelect);
  return <div className="experiment-editor">
    <Text label="Title" value={draft.title} onChange={value => patch("title", value)} />
    <label>Theory and instructions<textarea rows={4} value={draft.theory} onChange={event => patch("theory", event.currentTarget.value)} /></label>
    <p>Use control names in formulas. Use <code>x</code> as the graph variable and <code>n</code> as the recurrence step. Enter powers with <code>^</code> and multiplication with <code>*</code>.</p>
    <Items<Experiment["controls"][number]> label="Sliders and checkboxes" singular="Control" items={draft.controls} limit={10} onChange={items => patch("controls", items)}
      create={() => ({ kind: "slider", name: name(), label: "Parameter", min: 0, max: 10, step: .1, initial: 1 })}
      render={(control, update) => <>
        <label>Kind<select value={control.kind} onChange={event => {
          const { name, label } = control;
          update(event.currentTarget.value === "slider" ? { kind: "slider", name, label, initial: 1, min: 0, max: 10, step: .1 }
            : { kind: "checkbox", name, label, initial: 1 });
        }}><option value="slider">Slider</option><option value="checkbox">Checkbox</option></select></label>
        <Text label="Variable name" value={control.name} onChange={name => update({ ...control, name })} />
        <Text label="Visible label" value={control.label} onChange={label => update({ ...control, label })} />
        {control.kind === "slider" ? <>
          <NumberField label="Minimum" value={control.min} onChange={min => update({ ...control, min })} />
          <NumberField label="Maximum" value={control.max} onChange={max => update({ ...control, max })} />
          <NumberField label="Step" value={control.step} onChange={step => update({ ...control, step })} />
          <NumberField label="Initial value" value={control.initial} onChange={initial => update({ ...control, initial })} />
        </> : <label className="experiment-check"><input type="checkbox" checked={control.initial === 1}
          onChange={event => update({ ...control, initial: Number(event.currentTarget.checked) })} /> Initially checked</label>}
      </>} />
    <Items label="Buttons" singular="Button" items={draft.actions} limit={8} onChange={items => patch("actions", items)}
      create={() => ({ label: "Set value", target: draft.controls[0]?.name ?? "", expression: "1" })}
      render={(action, update) => <>
        <Text label="Button label" value={action.label} onChange={label => update({ ...action, label })} />
        <label>Target control<select value={action.target} onChange={event => update({ ...action, target: event.currentTarget.value })}>
          <option value="">Choose control</option>{draft.controls.map((control, index) => <option key={index} value={control.name}>{control.label}</option>)}
        </select></label>
        <Text label="Assign this expression" value={action.expression} onChange={expression => update({ ...action, expression })} />
      </>} />
    <details className="experiment-editor__section">
      <summary>Graph and sample table settings</summary>
      <div className="experiment-editor__fields">
        <NumberField label="Minimum x" value={draft.plot.min} onChange={min => setPlot({ min })} />
        <NumberField label="Maximum x" value={draft.plot.max} onChange={max => setPlot({ max })} />
        <NumberField label="Table rows" value={draft.plot.rows} onChange={rows => setPlot({ rows })} />
      </div>
    </details>
    <Items label="Graph curves" singular="Curve" items={draft.plot.curves} limit={8} onChange={curves => setPlot({ curves })}
      create={() => ({ label: "Function", expression: "x", when: "" })}
      render={(curve, update) => <>
        <Text label="Legend label" value={curve.label} onChange={label => update({ ...curve, label })} />
        <Text label="Function of x" value={curve.expression} onChange={expression => update({ ...curve, expression })} />
        <label>Visibility<select value={curve.when} onChange={event => update({ ...curve, when: event.currentTarget.value })}>
          <option value="">Always visible</option>{draft.controls.filter(control => control.kind === "checkbox")
            .map((control, index) => <option key={index} value={control.name}>{control.label}</option>)}
        </select></label>
      </>} />
    <Items<Experiment["calculations"][number]> label="Scientific calculations" singular="Calculation" items={draft.calculations} limit={12} onChange={items => patch("calculations", items)}
      create={() => ({ label: "Function value", kind: "value", expression: "x", from: "0", to: "1" })}
      render={(calculation, update) => <>
        <Text label="Result label" value={calculation.label} onChange={label => update({ ...calculation, label })} />
        <label>Operation<select value={calculation.kind} onChange={event =>
          update({ ...calculation, kind: event.currentTarget.value as Experiment["calculations"][number]["kind"] })}>
          <option value="value">Function value</option><option value="derivative">Symbolic derivative</option><option value="integral">Definite integral estimate</option>
        </select></label>
        <Text label="Function of x" value={calculation.expression} onChange={expression => update({ ...calculation, expression })} />
        <Text label={calculation.kind === "integral" ? "Lower bound" : "Evaluate at"} value={calculation.from}
          onChange={from => update({ ...calculation, from })} />
        {calculation.kind === "integral" && <Text label="Upper bound" value={calculation.to} onChange={to => update({ ...calculation, to })} />}
      </>} />
    <details className="experiment-editor__section" open={!!draft.iteration || undefined}>
      <summary>Recurrence and iteration table</summary>
      {draft.iteration ? <div className="experiment-editor__fields">
        <Text label="Iteration label" value={draft.iteration.label} onChange={label => patch("iteration", { ...draft.iteration!, label })} />
        <Text label="Initial value expression" value={draft.iteration.seed} onChange={seed => patch("iteration", { ...draft.iteration!, seed })} />
        <Text label="Next value as a function of x and n" value={draft.iteration.recurrence}
          onChange={recurrence => patch("iteration", { ...draft.iteration!, recurrence })} />
        <NumberField label="Steps" value={draft.iteration.steps} onChange={steps => patch("iteration", { ...draft.iteration!, steps })} />
        <button type="button" onClick={() => patch("iteration", null)}>Remove recurrence</button>
      </div> : <button type="button" onClick={() => patch("iteration", { label: "Iterates", seed: "1", recurrence: "x/2", steps: 20 })}>Add recurrence</button>}
    </details>
    <Items label="Exercises" singular="Exercise" items={draft.exercises} limit={8} onChange={items => patch("exercises", items)}
      create={() => ({ prompt: "Calculate the expected value.", answer: "1", tolerance: 1e-4 })}
      render={(exercise, update) => <>
        <Text label="Prompt" value={exercise.prompt} onChange={prompt => update({ ...exercise, prompt })} />
        <Text label="Expected numeric expression" value={exercise.answer} onChange={answer => update({ ...exercise, answer })} />
        <NumberField label="Absolute tolerance" value={exercise.tolerance} onChange={tolerance => update({ ...exercise, tolerance })} />
      </>} />
    <label>Linked Project scene<select value={sceneSelect} onChange={event => {
      const link = scenes.find(scene => sceneKey(scene) === event.currentTarget.value);
      patch("scene", link ?? null);
    }}>
      <option value="">No scene</option>
      {selectedIsMissing && <option value={sceneSelect}>{draft.scene?.label}
        {draft.scene?.source ? ` (recorded revision ${draft.scene.source.revision})` : " (unverified link)"}</option>}
      {scenes.map(scene => <option key={sceneKey(scene)} value={sceneKey(scene)}>{scene.label}
        {scene.source ? ` (revision ${scene.source.revision})` : ""}</option>)}
    </select></label>
  </div>;
}
