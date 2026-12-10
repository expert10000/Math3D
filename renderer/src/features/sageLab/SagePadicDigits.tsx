import { formatSagePadicEntry, type SagePadicEntry } from "@math3d/core";

type Props = {
  label: string;
  prime: number;
  entry: SagePadicEntry;
  precision: number;
  baseline?: { entry: SagePadicEntry; precision: number };
};

function firstPower(entry: SagePadicEntry) {
  if (entry.absolutePrecision === null) return Infinity;
  return entry.valuation ?? entry.absolutePrecision - 1;
}

function digitAtPower(entry: SagePadicEntry, power: number) {
  if (entry.absolutePrecision === null) return 0;
  if (power >= entry.absolutePrecision) return null;
  if (entry.valuation === null || power < entry.valuation) return 0;
  return entry.digits[power - entry.valuation];
}

export default function SagePadicDigits({ label, prime, entry, precision, baseline }: Props) {
  const rows = baseline ? [baseline, { entry, precision }] : [{ entry, precision }];
  const start = Math.min(...rows.map((row) => firstPower(row.entry)));
  const end = Math.max(...rows.map((row) => row.entry.absolutePrecision ?? -Infinity));
  const powers = Number.isFinite(start) ? Array.from({ length: end - start + 1 }, (_, index) => start + index) : [];

  return <section className="sage-study sage-padic-digits" aria-label={`${label} digits`}>
    <h3>{label} digits</h3>
    <strong className="sage-padic-expansion">{formatSagePadicEntry(entry, prime)}</strong>
    {powers.length ? <>
      {baseline && <p>Comparing {baseline.precision} and {precision} requested digits.</p>}
      <div className="sage-study-table">
        <table aria-label={`${label} digits by power of ${prime}`}>
          <thead><tr><th scope="col">Power</th>
            {powers.map((power) => <th key={power} scope="col">{prime}<sup>{power}</sup></th>)}
          </tr></thead>
          <tbody>{rows.map((row) => <tr key={row.precision}>
            <th scope="row">{baseline ? `${row.precision} digits` : "Coefficient"}</th>
            {powers.map((power) => {
              const digit = digitAtPower(row.entry, power);
              const newlyKnown = baseline && row.precision === precision && digit !== null &&
                digitAtPower(baseline.entry, power) === null;
              return <td key={power} data-digit-state={digit === null ? "unknown" : newlyKnown ? "new" : "known"}
                title={digit === null ? "Unknown at this precision" : newlyKnown ? "Newly known digit" : undefined}>
                {digit ?? "?"}
              </td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
      <p className="sage-study-note">
        Lower powers have coefficient zero. <strong>?</strong> marks an unknown digit.
        {baseline && <> <span className="sage-padic-new-label">Highlighted digits</span> became known at higher precision.</>}
      </p>
    </> : <p>All coefficients are exactly zero.</p>}
  </section>;
}
