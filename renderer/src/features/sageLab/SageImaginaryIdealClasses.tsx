import { useId, useMemo, useState } from "react";
import { listImaginaryQuadraticIdealClasses, type AlgebraObjectRecord, type Math3DProject } from "@math3d/core";
import { formatIntegralElement } from "./numberTheoryStudy";

type Props = {
  project: Math3DProject;
  field: Pick<AlgebraObjectRecord, "id" | "revision" | "label">;
  generator: string;
};

export default function SageImaginaryIdealClasses({ project, field, generator }: Props) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const computed = useMemo(() => {
    if (!expanded) return null;
    try {
      return { result: listImaginaryQuadraticIdealClasses(project, { objectId: field.id, revision: field.revision }) };
    } catch (failure) {
      return { error: failure instanceof Error ? failure.message : String(failure) };
    }
  }, [expanded, project, field.id, field.revision]);
  const result = computed?.result;
  const represented = result?.classes.filter(({ branches }) => branches.length > 0).length;

  return <>
    <button type="button" aria-expanded={expanded} aria-controls={expanded ? panelId : undefined}
      onClick={() => setExpanded(!expanded)}>Ideal classes</button>
    {computed && <section id={panelId} className="sage-study" aria-label="Imaginary quadratic ideal classes">
      <h4>Ideal classes for {field.label}@{field.revision}</h4>
      {computed.error && <p role="alert">{computed.error}</p>}
      {result && <>
        <p>Discriminant {String(result.discriminant)} · Field class number {result.classes.length}
          {" "}· {represented} of {result.classes.length} represented by degree-one branches.</p>
        <p>Each pair (p, r) denotes (p, ω − r) over an odd prime from 3 to 31.
          {" "}The integral basis is (1, ω), with {generator} = {formatIntegralElement(result.originalGenerator)}.</p>
        <div className="sage-study-table">
          <table aria-label="Reduced ideal classes">
            <thead><tr><th scope="col">Reduced form (a, b, c)</th><th scope="col">Degree-one branches (p, r)</th></tr></thead>
            <tbody>{result.classes.map(({ form, branches }) => <tr key={form.join(",")}>
              <th scope="row">({form.join(", ")}){form[0] === 1n && " · Principal"}</th>
              <td>{branches.length ? branches.map(({ prime, residue }) => `(${prime}, ${residue})`).join(", ")
                : "No degree-one branch from 3 to 31."}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </section>}
  </>;
}
