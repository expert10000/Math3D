import { useState } from "react";
import { analyzeFiniteSelfMap, type FiniteSelfMapResult } from "./finiteSelfMap";
import { formatFiniteSubset, type FiniteTopologyValidation } from "./finiteTopology";

type Props = { elements: readonly string[]; validation: FiniteTopologyValidation };

const formatSigned = (coefficient: string) => coefficient === "0" || coefficient.startsWith("-") ? coefficient : `+${coefficient}`;

export const FiniteSelfMapPanel = ({ elements, validation }: Props) => {
  const [images, setImages] = useState(() => elements.map((_, index) => index));
  const [checked, setChecked] = useState<{ validation: FiniteTopologyValidation; result: FiniteSelfMapResult }>();
  const result = checked?.validation === validation ? checked.result : undefined;
  const action = result?.kind === "continuous" ? result.action : undefined;
  const signedTriangles = (terms: readonly { vertices: readonly string[]; coefficient: string }[]) =>
    terms.map(({ vertices, coefficient }) => `${formatSigned(coefficient)} [${vertices.join(", ")}]`).join(" ") || "0";

  return <section aria-label="Check a self-map" style={{ borderTop: "1px solid #cbd5e1", marginTop: 12, paddingTop: 10 }}>
    <h4 style={{ margin: "0 0 6px" }}>Check a self-map</h4>
    <p>Choose an image for each point to check continuity and its action on integral H₂.</p>
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "end", gap: 8 }}>
      {elements.map((element, index) => (
        <label key={element} style={{ display: "grid", gap: 4 }}>
          Image of {element}
          <select value={images[index]} onChange={(event) => {
            const image = Number(event.currentTarget.value);
            setImages((previous) => previous.map((entry, point) => point === index ? image : entry));
            setChecked(undefined);
          }}>
            {elements.map((label, target) => <option key={label} value={target}>{label}</option>)}
          </select>
        </label>
      ))}
      <button type="button" onClick={() => setChecked({
        validation, result: analyzeFiniteSelfMap(elements, validation, images),
      })}>Check self-map</button>
    </div>
    <div role="status" aria-live="polite" style={{ marginTop: 6, overflowWrap: "anywhere" }}>
      {result?.kind === "invalid" && <p>{result.message}</p>}
      {result?.kind === "discontinuous" && <p>
        <strong>Discontinuous.</strong>{" "}
        The comparable pair {elements[result.from]} ≤ {elements[result.to]} has images {elements[result.imageFrom]} ≰ {elements[result.imageTo]} in the specialization preorder.
      </p>}
      {result?.kind === "continuous" && <>
        <p><strong>Continuous.</strong> The map preserves the specialization preorder.</p>
        <p>T₀ quotient map {result.quotient.length
          ? result.quotient.map(({ points, image }) =>
            `${formatFiniteSubset(elements, points)} → ${formatFiniteSubset(elements, image)}`).join(" · ")
          : "on the empty space"}</p>
        {action?.kind === "unavailable" && <p>{action.message}</p>}
        {action?.kind === "zero" && <p>The order complex has H₂ = 0.</p>}
        {action?.kind === "higher-rank" && <p>H₂ has rank {action.rank}. The multiplier requires rank one.</p>}
        {action?.kind === "multiplier" && <p>
          <strong data-testid="topology-self-map-multiplier">Induced H₂ multiplier {formatSigned(action.multiplier)}</strong>
        </p>}
      </>}
    </div>
    {action?.kind === "multiplier" && <details>
      <summary>Inspect signed triangle evidence</summary>
      <dl style={{ overflowWrap: "anywhere" }}>
        <dt>Generator z</dt><dd>{signedTriangles(action.generator)}</dd>
        <dt>Image f∗(z)</dt><dd>{signedTriangles(action.image)}</dd>
      </dl>
      <p>Triangle vertices are listed in increasing specialization order.</p>
    </details>}
  </section>;
};
