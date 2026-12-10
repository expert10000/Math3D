import { formatSagePadicEntry, type SagePadicEntry } from "@math3d/core";

type DigitEntry = Pick<SagePadicEntry, "zeroStatus" | "valuation" | "digits" | "absolutePrecision" | "relativePrecision">;

type Props = {
  label: string;
  prime: number;
  entry: DigitEntry;
  precision: number;
  baseline?: { entry: DigitEntry; precision: number };
};

function firstPower(entry: DigitEntry) {
  if (entry.absolutePrecision === null) return Infinity;
  return entry.valuation ?? entry.absolutePrecision - 1;
}

function digitAtPower(entry: DigitEntry, power: number) {
  if (entry.absolutePrecision === null) return 0;
  if (power >= entry.absolutePrecision) return null;
  if (entry.valuation === null || power < entry.valuation) return 0;
  return entry.digits[power - entry.valuation];
}

const digitStateLabels = {
  stable: "Stable digit",
  new: "Newly known digit",
  mismatch: "Digits disagree",
  unknown: "Unknown at this precision",
};

export default function SagePadicDigits({ label, prime, entry, precision, baseline }: Props) {
  const rows = baseline ? [baseline, { entry, precision }] : [{ entry, precision }];
  const start = Math.min(...rows.map((row) => firstPower(row.entry)));
  const end = Math.max(...rows.map((row) => row.entry.absolutePrecision ?? -Infinity));
  const powers = Number.isFinite(start) ? Array.from({ length: end - start + 1 }, (_, index) => start + index) : [];
  const columns = powers.map((power) => {
    const digit = digitAtPower(entry, power);
    const previousDigit = baseline ? digitAtPower(baseline.entry, power) : undefined;
    const sharedState = digit !== null && previousDigit != null
      ? digit === previousDigit ? "stable" as const : "mismatch" as const
      : undefined;
    return { power, digit, previousDigit, sharedState };
  });
  const stableCount = columns.filter(({ sharedState }) => sharedState === "stable").length;
  const newCount = columns.filter(({ digit, previousDigit }) => digit !== null && previousDigit === null).length;

  return <section className="sage-study sage-padic-digits" aria-label={`${label} digits`}>
    <h3>{label} digits</h3>
    <strong className="sage-padic-expansion">{formatSagePadicEntry(entry, prime)}</strong>
    {baseline && <p>Comparing {baseline.precision} and {precision} requested digits.</p>}
    {(powers.length > 0 || baseline) &&
      <div className="sage-study-table">
        <table aria-label={`${label} digits by power of ${prime}`}>
          <thead><tr>
            <th scope="col">{baseline ? "Requested precision" : "Power"}</th>
            {baseline && <><th scope="col">Absolute cutoff</th><th scope="col">Relative precision</th></>}
            {columns.map(({ power }) => <th key={power} scope="col">{prime}<sup>{power}</sup></th>)}
          </tr></thead>
          <tbody>{rows.map((row) => <tr key={row.precision}>
            <th scope="row">{baseline ? `${row.precision} digits` : "Coefficient"}</th>
            {baseline && <>
              <td>{row.entry.absolutePrecision === null ? "Exact (∞)" : row.entry.absolutePrecision}</td>
              <td>{row.entry.absolutePrecision === null ? "—" : row.entry.relativePrecision}</td>
            </>}
            {columns.map(({ power, digit, previousDigit, sharedState }) => {
              const value = row === baseline ? previousDigit : digit;
              const state = value === null ? "unknown" : sharedState ??
                (row !== baseline && previousDigit === null ? "new" : "known");
              const status = state === "known" ? undefined : digitStateLabels[state];
              return <td key={power} data-digit-state={state} title={status}
                aria-label={status && `${value ?? "?"}, ${status}`}>{value ?? "?"}</td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>}
    {powers.length > 0 ?
      <p className="sage-study-note">
        {baseline && <>
          <span className="sage-padic-stable-label">{stableCount} stable</span> ·{" "}
          <span className="sage-padic-new-label">{newCount} newly known</span> among the displayed digits.{" "}
        </>}
        Lower powers have coefficient zero. <strong>?</strong> marks an unknown digit.
      </p> : <p>All coefficients are exactly zero.</p>}
  </section>;
}
