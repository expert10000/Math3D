import { useId, useMemo, useState } from "react";
import {
  checkExperimentAnswer, evaluateExperimentExpression, initialExperimentValues, runExperiment, validExperimentValue,
  type ControlValues, type Experiment, type ExperimentScene, type qualifyExperimentScene,
} from "@math3d/core";

const colors = ["#2563c4", "#16825e", "#c23c46", "#7853aa", "#a46b05", "#007780", "#984964", "#42606e"];
const format = (value: number | null) => value === null ? "Undefined" : String(Number(value.toPrecision(8)));
const ticks = (min: number, max: number) => Array.from({ length: 5 }, (_, index) => min * (1 - index / 4) + max * (index / 4));

function Plot({ title, points, labels, horizontal }: {
  title: string; points: { x: number; values: (number | null)[] }[]; labels: string[]; horizontal: string;
}) {
  const clip = useId();
  const values = points.flatMap(point => point.values.filter(value => value !== null));
  if (!values.length) return <p>Every sampled value in this graph is undefined.</p>;
  const xMin = points[0].x, xMax = points.at(-1)!.x;
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const top = min === max ? 1 : max;
  const bottom = min === max ? -1 : min;
  const yScale = Math.max(1, Math.abs(bottom), Math.abs(top));
  const xScale = Math.max(1, Math.abs(xMin), Math.abs(xMax));
  const x = (value: number) => 77 + (xMin === xMax ? .5 : (value / xScale - xMin / xScale) / (xMax / xScale - xMin / xScale)) * 505;
  const y = (value: number) => 224 - (value / yScale - bottom / yScale) / (top / yScale - bottom / yScale) * 203;
  return <figure className="experiment-plot">
    <figcaption>{title}</figcaption>
    <svg viewBox="0 0 600 264" role="img" aria-label={title}>
      <defs><clipPath id={clip}><rect x="76" y="20" width="507" height="205" /></clipPath></defs>
      {ticks(bottom, top).map((tick, index) => <g key={index}>
        <line x1="77" x2="582" y1={y(tick)} y2={y(tick)} />
        <text x="69" y={y(tick) + 3} textAnchor="end">{format(tick)}</text>
      </g>)}
      {(xMin === xMax ? [xMin] : ticks(xMin, xMax)).map((tick, index) => <g key={index}>
        <line x1={x(tick)} x2={x(tick)} y1="21" y2="224" />
        <text x={x(tick)} y="240" textAnchor="middle">{format(tick)}</text>
      </g>)}
      <text x="330" y="258" textAnchor="middle">{horizontal}</text>
      <g clipPath={`url(#${clip})`}>
        {labels.map((label, index) => {
          let previousDefined = false;
          const commands = [];
          for (const point of points) {
            const value = point.values[index];
            if (value !== null) commands.push(`${previousDefined ? "L" : "M"}${x(point.x)},${y(value)}`);
            previousDefined = value !== null;
          }
          return <g key={index} style={{ color: colors[index] }}>
            <path d={commands.join(" ")}><title>{label}</title></path>
            {points.length < 85 && points.map(point => point.values[index] !== null &&
              <circle key={point.x} cx={x(point.x)} cy={y(point.values[index]!)} r="2.5" />)}
          </g>;
        })}
      </g>
    </svg>
    {labels.length > 1 && <div className="experiment-plot__legend">{labels.map((label, index) => <span key={index}>
      <i style={{ background: colors[index] }} />{label}</span>)}</div>}
  </figure>;
}

function Exercise({ exercise, values }: { exercise: Experiment["exercises"][number]; values: ControlValues }) {
  const [answer, setAnswer] = useState("");
  const [checked, setChecked] = useState<{ value: ControlValues; answer: string; result: ReturnType<typeof checkExperimentAnswer> } | null>(null);
  const result = checked?.value === values && checked.answer === answer ? checked.result : null;
  return <form className="experiment-worksheet__exercise" onSubmit={event => {
    event.preventDefault();
    setChecked({ value: values, answer, result: checkExperimentAnswer(exercise, answer, values) });
  }}>
    <label>{exercise.prompt}<input type="text" maxLength={2048} value={answer} autoComplete="off"
      placeholder="Enter a numeric answer" onChange={event => setAnswer(event.currentTarget.value)} required /></label>
    <button type="submit">Check answer</button>
    {result && <p role="status">{result === "correct" ? "Correct." : result === "incorrect" ? "Try again." : "Check the expression and current control values."}</p>}
  </form>;
}

export type ExperimentResults = ReturnType<typeof runExperiment>;

export function ExperimentRunner({ experiment, values, sceneLink, onOpenScene, onValues, onExportRun, onExportTable }: {
  experiment: Experiment;
  values: ControlValues;
  sceneLink?: ReturnType<typeof qualifyExperimentScene>;
  onOpenScene(scene: ExperimentScene): void;
  onValues(values: ControlValues): void;
  onExportRun(results: ExperimentResults): void;
  onExportTable(rows: (string | number | null)[][], suffix: string): void;
}) {
  const [message, setMessage] = useState("");
  const results = useMemo(() => runExperiment(experiment, values), [experiment, values]);
  function apply(action: Experiment["actions"][number]) {
    const control = experiment.controls.find(control => control.name === action.target);
    const next = evaluateExperimentExpression(action.expression, values);
    if (!control || !validExperimentValue(control, next)) {
      setMessage(`${action.label} produced an undefined or out-of-range value.`);
      return;
    }
    setMessage("");
    onValues({ ...values, [control.name]: next });
  }
  return <div className="experiment-worksheet">
    {experiment.theory && <p className="experiment-worksheet__theory">{experiment.theory}</p>}
    {experiment.scene && <div className="experiment-worksheet__scene">
      <strong>Linked scene</strong>
      <button type="button" disabled={!sceneLink?.canOpen} onClick={() => onOpenScene(experiment.scene!)}>{experiment.scene.label}</button>
      <small data-testid="experiment-scene-status" data-status={sceneLink?.status}>
        {sceneLink?.status === "current" ? `Verified scene revision ${experiment.scene.source?.revision}.` :
          sceneLink?.status === "stale" ? `The linked scene has changed since revision ${experiment.scene.source?.revision}.` :
            sceneLink?.status === "unverified" ? (sceneLink.canOpen ? "Unverified scene link." :
              "Unverified scene link. Open its Project and select the saved scene in the experiment editor.") :
              "Open the linked Math3D Project to view this scene."}
      </small>
    </div>}
    {(experiment.controls.length > 0 || experiment.actions.length > 0) && <section aria-label="Experiment controls">
      <h3>Controls</h3>
      <div className="experiment-worksheet__controls">
        {experiment.controls.map(control => control.kind === "checkbox"
          ? <label className="experiment-check" key={control.name}><input type="checkbox" checked={values[control.name] === 1}
            onChange={event => onValues({ ...values, [control.name]: Number(event.currentTarget.checked) })} />{control.label}</label>
          : <label key={control.name}><span>{control.label} <output>{format(values[control.name])}</output></span>
            <input type="range" aria-label={control.label} min={control.min} max={control.max} step={control.step}
              value={values[control.name]} onChange={event => onValues({ ...values, [control.name]: event.currentTarget.valueAsNumber })} /></label>)}
      </div>
      <div className="experiment-toolbar">
        {experiment.actions.map((action, index) => <button type="button" key={index} onClick={() => apply(action)}>{action.label}</button>)}
        <button type="button" onClick={() => { setMessage(""); onValues(initialExperimentValues(experiment)); }}>Reset controls</button>
      </div>
      {message && <p role="alert">{message}</p>}
    </section>}
    {(experiment.plot.curves.length > 0 || experiment.iteration || experiment.calculations.length > 0) && <details>
      <summary>Mathematical definitions</summary>
      <dl className="experiment-worksheet__definitions">
        {experiment.plot.curves.map((curve, index) => <div key={index}><dt>{curve.label}</dt><dd><code>{curve.expression}</code></dd></div>)}
        {experiment.calculations.map((item, index) => <div key={`c${index}`}><dt>{item.label}</dt><dd><code>{item.expression}</code></dd></div>)}
        {experiment.iteration && <div><dt>{experiment.iteration.label}</dt><dd><code>{experiment.iteration.recurrence}</code></dd></div>}
      </dl>
    </details>}
    {results.points.length > 0 && <Plot title="Function graph" points={results.points} labels={results.curves} horizontal="x" />}
    {results.rows.length > 0 && <details>
      <summary>Sample table ({results.rows.length} rows)</summary>
      <button type="button" onClick={() => onExportTable([["x", ...results.curves], ...results.rows.map(row => [row.x, ...row.values])], "samples")}>Export samples CSV</button>
      <div className="experiment-worksheet__table"><table aria-label="Function samples">
        <thead><tr>{["x", ...results.curves].map((label, index) => <th key={index} scope="col">{label}</th>)}</tr></thead>
        <tbody>{results.rows.map((row, index) => <tr key={index}><th scope="row">{format(row.x)}</th>
          {row.values.map((value, index) => <td key={index}>{format(value)}</td>)}</tr>)}</tbody>
      </table></div>
    </details>}
    {results.calculations.length > 0 && <section>
      <h3>Analysis</h3>
      <div className="experiment-worksheet__table"><table aria-label="Analysis results">
        <thead><tr><th scope="col">Calculation</th><th scope="col">Result</th><th scope="col">Method</th></tr></thead>
        <tbody>{results.calculations.map((row, index) => <tr key={index}><th scope="row">{row.label}</th><td>{format(row.value)}</td><td>{row.method}</td></tr>)}</tbody>
      </table></div>
    </section>}
    {experiment.iteration && <>
      <Plot title={experiment.iteration.label} labels={["xₙ"]} horizontal="Iteration n" points={results.iterates.map(row => ({ x: row.n, values: [row.x] }))} />
      <details>
        <summary>Iteration table ({results.iterates.length} rows)</summary>
        <button type="button" onClick={() => onExportTable([["n", "x"], ...results.iterates.map(row => [row.n, row.x])], "iterates")}>Export iterates CSV</button>
        <div className="experiment-worksheet__table"><table aria-label="Iteration values">
          <thead><tr><th scope="col">n</th><th scope="col">xₙ</th></tr></thead>
          <tbody>{results.iterates.map(row => <tr key={row.n}><th scope="row">{row.n}</th><td>{format(row.x)}</td></tr>)}</tbody>
        </table></div>
      </details>
    </>}
    {experiment.exercises.length > 0 && <section>
      <h3>Exercises</h3>
      {experiment.exercises.map((exercise, index) => <Exercise key={index} exercise={exercise} values={values} />)}
    </section>}
    <button type="button" onClick={() => onExportRun(results)}>Export reproducible run</button>
  </div>;
}
