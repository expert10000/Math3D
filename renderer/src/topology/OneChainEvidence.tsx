import type { ExactCellularChain } from "./core/homology";
import type { IntegralCycleDecomposition, IntegralOneChainCheck } from "./core/integralOneChain";

type CellLabel = (dimension: 0 | 1 | 2, cellId: string) => string;
type Props = {
  result?: IntegralOneChainCheck;
  verdict?: string;
  cellLabel: CellLabel;
  onInspectCell: (dimension: 0 | 1 | 2, cellId: string) => void;
};

const linkedTerms = (
  dimension: 0 | 1 | 2,
  coefficients: ExactCellularChain["coefficients"],
  cellLabel: CellLabel,
  onInspectCell: Props["onInspectCell"],
) => coefficients.length ? (
    <ul style={{ paddingInlineStart: 20, marginBlock: 4 }}>
      {coefficients.map(({ cellId, coefficient }) => (
        <li key={cellId} style={{ marginBlock: 4, overflowWrap: "anywhere" }}>
          {coefficient} · <button type="button" onClick={() => onInspectCell(dimension, cellId)}>{cellLabel(dimension, cellId)}</button>
        </li>
      ))}
    </ul>
  ) : <div>0</div>;

export const OneChainEvidence = ({ result, verdict, cellLabel, onInspectCell }: Props) => {
  return <>
    <div role="status" data-testid="topology-one-chain-verdict">
      {verdict ? <strong>{verdict}</strong> : (
        result?.kind === "not-cycle" ? <strong>The chain is not a cycle.</strong>
          : result?.kind === "infinite-order" ? <strong>The cycle has infinite order in integral H₁.</strong>
            : result?.kind === "finite-order" ? <strong>{result.order === "1" ? "The cycle bounds." : `The cycle has order ${result.order} in integral H₁.`}</strong>
              : null
      )}
    </div>
    {result?.kind === "not-cycle" && <div data-testid="topology-one-chain-boundary">
      Signed vertex boundary
      {linkedTerms(0, result.boundary, cellLabel, onInspectCell)}
    </div>}
    {result?.kind === "infinite-order" && <div data-testid="topology-one-chain-obstruction">
      This integral cocycle vanishes on all face boundaries and evaluates to {result.evaluation} on the cycle.
      {linkedTerms(1, result.cocycle, cellLabel, onInspectCell)}
    </div>}
    {result?.kind === "finite-order" && <div data-testid="topology-one-chain-filling">
      {result.order === "1" ? "Verified filling for the cycle" : `Verified filling for ${result.order} times the cycle`}
      {linkedTerms(2, result.filling, cellLabel, onInspectCell)}
    </div>}
  </>;
};

export const OneChainDecomposition = ({ decomposition, cellLabel, onInspectCell }: Pick<Props, "cellLabel" | "onInspectCell"> & {
  decomposition: IntegralCycleDecomposition;
}) => (
  <section aria-label="Integral H₁ coordinates" style={{ display: "grid", gap: 6, overflowWrap: "anywhere" }}>
    <strong>Integral H₁ coordinates</strong>
    {decomposition.coordinates.length === 0 ? <div>The integral H₁ group is zero.</div> : (
      <table style={{ width: "100%", textAlign: "left", verticalAlign: "top" }}>
        <thead><tr><th scope="col">Generator</th><th scope="col">Coordinate</th><th scope="col">Representative</th></tr></thead>
        <tbody>
          {decomposition.coordinates.map(({ generator, coefficient }) => (
            <tr key={generator.id}>
              <th scope="row">{generator.id}</th>
              <td>{coefficient}{generator.order ? ` mod ${generator.order}` : ""}</td>
              <td>{linkedTerms(1, generator.representative.coefficients, cellLabel, onInspectCell)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
    <div data-testid="topology-one-chain-reconstruction">
      <strong>Verified reconstruction filling</strong>
      <div>{decomposition.filling.length
        ? "The trace minus the displayed generator combination is the boundary of this filling."
        : "The trace equals the displayed generator combination."}</div>
      {linkedTerms(2, decomposition.filling, cellLabel, onInspectCell)}
    </div>
  </section>
);
