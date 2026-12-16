import { useState } from "react";
import { MAX_SAGE_HENSEL_RESIDUES, scanHenselSeeds, type HenselSeedScanRow } from "@math3d/core";

type Props = {
  polynomial: string;
  prime: string;
  precision: string;
  busy: boolean;
  onChooseSeed(seed: number): void;
};

const descriptions = {
  simple: "Unique p-adic lift",
  singular: "Singular candidates",
  capped: "Capped at last complete level",
  "no-lift": "No lift at checked level",
};

export default function SageHenselSeedScan({ polynomial, prime, precision, busy, onChooseSeed }: Props) {
  const [result, setResult] = useState<{ rows: readonly HenselSeedScanRow[] } | { error: string } | null>(null);
  const scan = () => {
    try {
      if (!/^[0-9]+$/.test(prime.trim()) || !/^[0-9]+$/.test(precision.trim()))
        throw new TypeError("Prime and precision must be whole numbers.");
      const coefficients = polynomial.split(",").map((item) => item.trim());
      setResult({ rows: scanHenselSeeds(coefficients, Number(prime), Number(precision)) });
    } catch (failure) {
      setResult({ error: failure instanceof Error ? failure.message : String(failure) });
    }
  };
  const rows = result && "rows" in result ? result.rows : null;

  return <section aria-label="Hensel seed scan">
    <div className="sage-study-actions">
      <button type="button" disabled={busy || !polynomial.trim()} onClick={scan}>Scan roots</button>
    </div>
    {result && "error" in result && <p role="alert">{result.error}</p>}
    {rows && <div aria-live="polite">
      {rows.length === 0 ? <p>No roots modulo {Number(prime)}.</p> : <>
        <div className="sage-study-table">
          <table aria-label="Hensel seed scan results">
            <thead><tr>
              <th scope="col">Seed modulo {Number(prime)}</th><th scope="col">Checked modulus</th>
              <th scope="col">Residues</th><th scope="col">Result</th><th scope="col">Study seed</th>
            </tr></thead>
            <tbody>{rows.map((row) => <tr key={row.seed}>
              <th scope="row">{row.seed}</th>
              <td>{Number(prime)}<sup>{row.checkedPrecision}</sup> = {row.modulus}</td>
              <td>{row.rootResidues.length ? row.rootResidues.join(", ") : "None"}</td>
              <td>{descriptions[row.kind]}</td>
              <td><button type="button" disabled={busy} onClick={() => onChooseSeed(row.seed)}>
                Use seed {row.seed}
              </button></td>
            </tr>)}</tbody>
          </table>
        </div>
        {rows.some(({ kind }) => kind === "singular" || kind === "capped") &&
          <small>Singular residues are candidates at the displayed modulus.</small>}
        {rows.some(({ kind }) => kind === "capped") &&
          <p>For each capped seed, the next level exceeded {MAX_SAGE_HENSEL_RESIDUES} residues.</p>}
      </>}
    </div>}
  </section>;
}
