import { evaluateAdvancedTensorMeasures, vectorFieldDerivedShape,
  type VectorField3DDifferentialArtifact, type VectorField3DDocument } from "@math3d/core";

export function FieldTensorInspector({ document, differential }: {
  document: VectorField3DDocument; differential: VectorField3DDifferentialArtifact;
}) {
  if (!differential.jacobian || differential.source.documentId !== document.identity.id ||
      differential.source.structuralHash !== document.identity.structuralHash ||
      differential.source.revision !== document.identity.revision) return null;
  try {
    const shape = vectorFieldDerivedShape(document);
    const measures = evaluateAdvancedTensorMeasures(differential.jacobian, shape);
    const gradientUnit = "(" + shape.unit + ")/(" + shape.axes[0]!.unit + ")";
    return <details><summary>Strain rate and vortex diagnostics</summary>
      <table aria-label="Symmetric velocity gradient"><caption>Strain rate S · {gradientUnit}</caption>
        <tbody>{measures.strain.map((row, i) => <tr key={i}>
          <th scope="row">{shape.axes[i]?.name}</th>
          {row.map((n, j) => <td key={j}>{n.toPrecision(5)}</td>)}</tr>)}</tbody></table>
      <p>Q = {measures.qCriterion.value?.toPrecision(6)} · λ₂ = {
        measures.lambda2.value?.toPrecision(6) ?? measures.lambda2.reason} · ({gradientUnit})²</p>
      <p>Q uses half the difference of squared spin and strain norms. λ₂ is the middle
        eigenvalue of S² + Ω². Negative λ₂ indicates a local vortex candidate.</p>
    </details>;
  } catch (error) {
    return <p>Tensor diagnostics unavailable · {String(error)}</p>;
  }
}
