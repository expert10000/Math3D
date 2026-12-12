import type { ExactCellularChain } from "./core/homology";
import type { IntegralOneChainCheck } from "./core/integralOneChain";

type CellLabel = (dimension: 0 | 1 | 2, cellId: string) => string;
type Props = {
  result?: IntegralOneChainCheck;
  verdict?: string;
  cellLabel: CellLabel;
  onInspectCell: (dimension: 0 | 1 | 2, cellId: string) => void;
};

export const OneChainEvidence = ({ result, verdict, cellLabel, onInspectCell }: Props) => {
  const linkedTerms = (dimension: 0 | 1 | 2, coefficients: ExactCellularChain["coefficients"]) => coefficients.length ? (
    <ul style={{ paddingInlineStart: 20, marginBlock: 4 }}>
      {coefficients.map(({ cellId, coefficient }) => (
        <li key={cellId} style={{ marginBlock: 4, overflowWrap: "anywhere" }}>
          {coefficient} · <button type="button" onClick={() => onInspectCell(dimension, cellId)}>{cellLabel(dimension, cellId)}</button>
        </li>
      ))}
    </ul>
  ) : <div>0</div>;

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
      {linkedTerms(0, result.boundary)}
    </div>}
    {result?.kind === "infinite-order" && <div data-testid="topology-one-chain-obstruction">
      This integral cocycle vanishes on all face boundaries and evaluates to {result.evaluation} on the cycle.
      {linkedTerms(1, result.cocycle)}
    </div>}
    {result?.kind === "finite-order" && <div data-testid="topology-one-chain-filling">
      {result.order === "1" ? "Verified filling for the cycle" : `Verified filling for ${result.order} times the cycle`}
      {linkedTerms(2, result.filling)}
    </div>}
  </>;
};
