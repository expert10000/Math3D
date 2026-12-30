import { useState } from "react";
import type { VectorField3DDocument } from "@math3d/core";
import { activeFieldStudy, fieldStudies } from "./fieldStudies";

export function FieldStudyPicker({ disabled, onOpen }: {
  disabled: boolean; onOpen: (document: VectorField3DDocument) => void;
}) {
  const [selected, setSelected] = useState(fieldStudies[0].id);
  return <details>
    <summary>Scientific studies</summary>
    <label>Study <select aria-label="Scientific field study" value={selected}
      onChange={event => setSelected(event.target.value)} disabled={disabled}>
      {fieldStudies.map(study => <option key={study.id} value={study.id}>{study.title}</option>)}
    </select></label>
    <button type="button" disabled={disabled}
      onClick={() => onOpen(fieldStudies.find(study => study.id === selected)!.document)}>Open study field</button>
  </details>;
}

export function FieldStudyReadout({ document }: { document: VectorField3DDocument }) {
  const study = activeFieldStudy(document);
  if (!study) return null;
  const probe = document.workspace?.probe;
  return <section aria-label="Scientific study reference" className="fex-analysis">
    <h4>{study.title}</h4>
    <p>{study.instructions}</p>
    {probe && <table>
      <caption>Analytic reference at ({probe.join(", ")})</caption>
      <tbody>{study.reference(probe).map(row => <tr key={row.label}>
        <th scope="row">{row.label}</th><td>{Number(row.value.toPrecision(8)).toLocaleString()} {row.unit}</td>
      </tr>)}</tbody>
    </table>}
  </section>;
}
