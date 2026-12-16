import { useState } from "react";
import { parseSageIntegerMatrixFormsInput } from "@math3d/core";
import { analyzeMatrixExplorer, analyzeMatrixResidues, MATRIX_EXPLORER_MAX_PRECISION,
  MATRIX_EXPLORER_MAX_SIZE, MATRIX_EXPLORER_PRIMES, MATRIX_EXPLORER_RESIDUE_MAX_SIZE,
  parseMatrixExplorerPaste, solveMatrixResidues } from "./matrixExplorer";

type Props = {
  hasProject: boolean;
  hasIntegerRing: boolean;
  onOpenForms: (matrix: readonly (readonly string[])[]) => Promise<void>;
};

const sizes = Array.from({ length: MATRIX_EXPLORER_MAX_SIZE }, (_, index) => index + 1);
const precisions = Array.from({ length: MATRIX_EXPLORER_MAX_PRECISION }, (_, index) => index + 1);
const formatVector = (entries: readonly bigint[]) => `(${entries.join(", ")})`;

export default function SageMatrixExplorer({ hasProject, hasIntegerRing, onOpenForms }: Props) {
  const [matrix, setMatrix] = useState([["1", "1"], ["1", "6"]]);
  const [prime, setPrime] = useState(5);
  const [finite, setFinite] = useState(false);
  const [precision, setPrecision] = useState(3);
  const [solve, setSolve] = useState(false);
  const [rightHandSide, setRightHandSide] = useState<string[]>(() => Array(MATRIX_EXPLORER_RESIDUE_MAX_SIZE).fill("0"));
  const [pasted, setPasted] = useState("");
  const [pasteError, setPasteError] = useState("");
  const [handoffError, setHandoffError] = useState("");
  const [opening, setOpening] = useState(false);
  const rows = matrix.length, columns = matrix[0].length;
  const canSolve = finite && rows === columns && rows <= MATRIX_EXPLORER_RESIDUE_MAX_SIZE;
  const solving = canSolve && solve;

  let analysis: ReturnType<typeof analyzeMatrixExplorer> | null = null;
  let residueAnalysis: ReturnType<typeof analyzeMatrixResidues> | null = null;
  let entryError = "";
  try {
    if (finite) residueAnalysis = analyzeMatrixResidues(matrix, prime, precision);
    else analysis = analyzeMatrixExplorer(matrix, prime);
  }
  catch (error) { entryError = String((error as Error).message); }

  let solution: ReturnType<typeof solveMatrixResidues> | null = null;
  let solutionError = "";
  if (solving && residueAnalysis) {
    try { solution = solveMatrixResidues(matrix, rightHandSide.slice(0, rows), prime, precision); }
    catch (error) { solutionError = String((error as Error).message); }
  }

  const family = solution && solution.kind !== "obstructed" ? solution.family : null;

  let formsInput: ReturnType<typeof parseSageIntegerMatrixFormsInput> | null = null;
  let formsLimit = "";
  if (analysis) {
    try { formsInput = parseSageIntegerMatrixFormsInput({ format: "math3d.sage-integer-matrix-forms",
      schemaVersion: 1, matrix: analysis.matrix }); }
    catch (error) { formsLimit = String((error as Error).message); }
  }

  const resize = (nextRows: number, nextColumns: number) => {
    setMatrix((current) => Array.from({ length: nextRows }, (_, row) =>
      Array.from({ length: nextColumns }, (_, column) => current[row]?.[column] ?? "0")));
    setHandoffError("");
  };
  const pasteMatrix = (text: string) => {
    try {
      setMatrix(parseMatrixExplorerPaste(text));
      setPasteError(""); setPasted(""); setHandoffError("");
    } catch (error) { setPasteError(String((error as Error).message)); }
  };
  const openForms = async () => {
    if (!formsInput || opening) return;
    setHandoffError(""); setOpening(true);
    try { await onOpenForms(formsInput.matrix); }
    catch (error) { setHandoffError(String((error as Error).message)); }
    finally { setOpening(false); }
  };

  return <details className="sage-workspace-card sage-matrix-explorer" data-testid="cas-matrix-explorer">
    <summary>p-adic Matrix Explorer</summary>
    <div className="sage-study sage-matrix-explorer-layout">
      <div className="sage-matrix-explorer-inputs">
        <div className="sage-study-actions sage-matrix-explorer-controls">
          <label>Entry type <select value={finite ? "finite" : "exact"} onChange={(event) => {
            setFinite(event.target.value === "finite");
            setHandoffError("");
          }}>
            <option value="exact">Exact integers</option>
            <option value="finite">p-adic residues</option>
          </select></label>
          <label>Rows <select value={rows} onChange={(event) => resize(Number(event.target.value), columns)}>
            {sizes.map((size) => <option key={size}>{size}</option>)}
          </select></label>
          <label>Columns <select value={columns} onChange={(event) => resize(rows, Number(event.target.value))}>
            {sizes.map((size) => <option key={size}>{size}</option>)}
          </select></label>
          <label>Prime p <select value={prime} onChange={(event) => setPrime(Number(event.target.value))}>
            {MATRIX_EXPLORER_PRIMES.map((value) => <option key={value}>{value}</option>)}
          </select></label>
          {finite && <label>Precision N <select value={precision} onChange={(event) => setPrecision(Number(event.target.value))}>
            {precisions.map((value) => <option key={value}>{value}</option>)}
          </select></label>}
          {finite && <label>
            <input type="checkbox" checked={solving} disabled={!canSolve}
              onChange={(event) => setSolve(event.target.checked)} />
            Solve Ax = b
          </label>}
        </div>
        {finite && <p className="sage-study-note">
          Enter integer representatives for residues modulo {prime}^{precision}. Choose N according to how many digits you know for every entry.
        </p>}
        <div className="sage-matrix-explorer-grid-scroll">
          <table aria-label={finite ? "p-adic residue matrix" : "Integer matrix"} className="sage-matrix-explorer-grid">
            {solving && <thead><tr><th colSpan={columns} scope="colgroup">A</th><th scope="col">b</th></tr></thead>}
            <tbody>{matrix.map((row, i) => <tr key={i}>
              {row.map((entry, j) => <td key={j}>
                <input aria-label={`Row ${i + 1}, column ${j + 1}`} inputMode="text" maxLength={19}
                  value={entry} onChange={(event) => {
                    const value = event.target.value;
                    setMatrix((current) => current.map((cells, rowIndex) => rowIndex !== i ? cells :
                      cells.map((previous, columnIndex) => columnIndex === j ? value : previous)));
                    setHandoffError("");
                  }} onPaste={(event) => {
                    const text = event.clipboardData.getData("text");
                    if (!/[\t,\r\n]/.test(text.replace(/[\r\n]+$/, ""))) return;
                    event.preventDefault();
                    pasteMatrix(text);
                  }} />
              </td>)}
              {solving && <td>
                <input aria-label={`Right-hand side, row ${i + 1}`} inputMode="text" maxLength={19}
                  value={rightHandSide[i]} onChange={(event) => {
                    const value = event.target.value;
                    setRightHandSide((current) => current.map((entry, rowIndex) => rowIndex === i ? value : entry));
                  }} />
              </td>}
            </tr>)}</tbody>
          </table>
        </div>
        <details>
          <summary>Paste matrix</summary>
          <label className="sage-matrix-explorer-paste">Tab- or comma-separated rows
            <textarea rows={3} maxLength={4096} value={pasted} onChange={(event) => {
              setPasted(event.target.value); setPasteError("");
            }} />
          </label>
          <button type="button" disabled={!pasted.trim()} onClick={() => pasteMatrix(pasted)}>Use pasted matrix</button>
        </details>
        {pasteError && <p role="alert">{pasteError}</p>}
      </div>
      <div className="sage-matrix-explorer-results">
        <h3>{finite ? "Finite-precision results" : "Exact integer input"}</h3>
        {entryError && <p role="status">{entryError}</p>}
        {analysis && <dl className="sage-matrix-explorer-facts" data-testid="cas-matrix-analysis">
          <dt>Dimensions</dt><dd>{analysis.rows} × {analysis.columns}</dd>
          <dt>Rank over ℚ</dt><dd>{analysis.rank}</dd>
          <dt>Determinant</dt><dd>{analysis.determinant?.toString() ?? "Square matrices only"}</dd>
          <dt>Determinant valuation at {prime}</dt><dd>{analysis.determinantValuation === Infinity ? "∞ (exact zero)" :
            analysis.determinantValuation ?? "Square matrices only"}</dd>
          <dt>Rank modulo {prime}</dt><dd>{analysis.modularRank}</dd>
        </dl>}
        {residueAnalysis && <dl className="sage-matrix-explorer-facts" data-testid="cas-matrix-residue-analysis">
          <dt>Dimensions</dt><dd>{residueAnalysis.rows} × {residueAnalysis.columns}</dd>
          <dt>Rank over ℚ<sub>{prime}</sub></dt>
          <dd>{residueAnalysis.rankLower === residueAnalysis.rankUpper
            ? `${residueAnalysis.rankLower} (certified)`
            : `${residueAnalysis.rankLower} to ${residueAnalysis.rankUpper} (bounds)`}</dd>
          <dt>Determinant</dt><dd>{residueAnalysis.determinant === null ? "Square matrices only"
            : `${residueAnalysis.determinant === 0n ? "" : `${residueAnalysis.determinant} + `}O(${prime}^${precision})`}</dd>
          <dt>Determinant valuation at {prime}</dt><dd>{residueAnalysis.determinantValuation === null ? "Square matrices only"
            : `${residueAnalysis.determinantValuation.kind === "lower-bound" ? "≥ " : ""}${residueAnalysis.determinantValuation.value}`}</dd>
          <dt>Rank modulo {prime}</dt><dd>{residueAnalysis.modularRank}</dd>
          <dt>Local Smith exponents</dt>
          <dd>{residueAnalysis.smithExponents.map((exponent) =>
            exponent === precision ? `≥ ${precision}` : String(exponent)).join(", ")}</dd>
        </dl>}
        {residueAnalysis && <p className="sage-study-note">
          A Smith exponent e gives a factor {prime}<sup>e</sup>. When the determinant residue vanishes, these factors can still determine its valuation.
        </p>}
        {solving && <section data-testid="cas-matrix-residue-solution" aria-label="p-adic linear system">
          <h4>Linear system Ax = b</h4>
          {solutionError && <p role="status">{solutionError}</p>}
          {solution?.kind === "solved" && <p role="status">
            x ≡ {formatVector(solution.residues)} (mod {(BigInt(prime) ** BigInt(solution.precision)).toString()})
            {" · "}{solution.precision} certified {solution.precision === 1 ? "digit" : "digits"} per coordinate
          </p>}
          {solution?.kind === "obstructed" && <p role="status">
            No integral solution. Reduced row {solution.row} requires divisibility by {prime}<sup>{solution.requiredExponent}</sup>.
            Its right-hand side has valuation {solution.rightValuation}.
          </p>}
          {solution?.kind === "unresolved" && <p role="status">
            Rank unresolved at this precision. {solution.certifiedPivots} of {rows} pivots are certified.
          </p>}
          {family && <section data-testid="cas-matrix-residue-family" aria-label="Complete solution family">
            <h5>Complete solution family modulo {String(family.modulus)}</h5>
            <p>Particular solution {formatVector(family.particular)}</p>
            {family.generators.length > 0 && <>
              <p>Add the generator vectors multiplied by their parameters, then reduce each coordinate modulo {String(family.modulus)}.</p>
              <div className="sage-study-table">
                <table aria-label="Solution generators">
                  <thead><tr><th scope="col">Parameter</th><th scope="col">Generator</th><th scope="col">Integer range</th></tr></thead>
                  <tbody>{family.generators.map(({ direction, order }, index) => {
                    const parameter = `t${index + 1}`;
                    return <tr key={parameter}>
                      <th scope="row">{parameter}</th><td>{formatVector(direction)}</td>
                      <td>0 ≤ {parameter} &lt; {String(order)}</td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>
            </>}
            <p>{String(family.solutionCount)} {family.solutionCount === 1n ? "solution" : "solutions"} modulo {String(family.modulus)}</p>
          </section>}
        </section>}
        {!finite && <>
          <button type="button" disabled={!hasProject || !formsInput || opening} onClick={() => { void openForms(); }}>
            {opening ? "Opening…" : hasProject && !hasIntegerRing ? "Save ℤ and open Smith and Hermite forms" : "Open Smith and Hermite forms"}
          </button>
          {!hasProject && <p className="sage-study-note">Open a Project to run and save Smith or Hermite evidence.</p>}
          {formsLimit && <p className="sage-study-note">{formsLimit}</p>}
          {handoffError && <p role="alert">{handoffError}</p>}
        </>}
      </div>
    </div>
  </details>;
}
