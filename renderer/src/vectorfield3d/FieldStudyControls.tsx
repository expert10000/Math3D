import { useState } from "react";
import type { VectorField3DDocument } from "@math3d/core";
import { activeFieldStudy, fieldStudies } from "./fieldStudies";
import { downloadGraph2DResultJson } from "../graph2d/downloadGraph2DResultJson";

export function FieldStudyPicker({ disabled, onOpen }: {
  disabled: boolean; onOpen: (document: VectorField3DDocument) => void;
}) {
  const [selected, setSelected] = useState(fieldStudies[0]!.id);
  const study = fieldStudies.find(s => s.id === selected)!;
  return <details>
    <summary>Scientific studies</summary>
    <label>Study <select aria-label="Scientific field study" value={selected}
      onChange={event => setSelected(event.target.value)} disabled={disabled}>
      {fieldStudies.filter((item, index) => !item.family ||
        fieldStudies.findIndex(s => s.family === item.family) === index || item.id === selected)
        .map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
    </select></label>
    {study.family && <label>Experiment parameter <select value={selected}
      onChange={event => setSelected(event.target.value)} disabled={disabled}>
      {fieldStudies.filter(item => item.family === study.family)
        .map(item => <option key={item.id} value={item.id}>{item.parameter}</option>)}
    </select></label>}
    <button type="button" disabled={disabled}
      onClick={() => onOpen(study.document)}>Open study field</button>
  </details>;
}

export function FieldStudyReadout({ document }: { document: VectorField3DDocument }) {
  const study = activeFieldStudy(document);
  if (!study) return null;
  const probe = document.workspace?.probe;
  return <section aria-label="Scientific study reference" className="fex-analysis">
    <h4>{study.title}</h4>
    {study.equation && <p><code>{study.equation}</code> · {study.parameter}</p>}
    <p>{study.instructions}</p>
    {probe && <table>
      <caption>Analytic reference at ({probe.join(", ")})</caption>
      <tbody>{study.reference(probe).map(row => <tr key={row.label}>
        <th scope="row">{row.label}</th><td>{Number(row.value.toPrecision(8)).toLocaleString()} {row.unit}</td>
      </tr>)}</tbody>
    </table>}
    {probe && <button type="button" onClick={() => downloadGraph2DResultJson("field-study-reference.json", {
      format: "math3d.analytic-field-study", version: 1, title: study.title, recipe: study.id,
      parameter: study.parameter, equation: study.equation, source: document.identity,
      physicalPoint: probe, reference: study.reference(probe), instructions: study.instructions,
      expressions: document.source.field, axes: document.source.axes,
    })}>Export study reference</button>}
  </section>;
}
