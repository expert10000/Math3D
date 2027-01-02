import { useMemo } from "react";
import { rhExactReal, type Complex, type RHStudyState } from "@math3d/core";
import { RHSurfaceView } from "./RHSurfaceView";
import { RHDomainPlot } from "./RHDomainPlot";
import { ProfilePlot, readout } from "./ProfilePlot";
import { key, rhPrecisionDifferences, rhPrecisionProjection } from "./rhPrecisionProjection";

export function RHPrecisionGridView({ state, select, fieldOption, changePose }: {
  state: RHStudyState;
  select: (sigma: string, t: string) => void;
  fieldOption: <K extends keyof NonNullable<RHStudyState["field"]>>(key: K, value: NonNullable<RHStudyState["field"]>[K]) => void;
  changePose: (pose: RHStudyState["surfaceCamera"]) => void;
}) {
  const { precisionGrid: receipt, field } = state;
  const projected = useMemo(() => receipt && rhPrecisionProjection(receipt), [receipt]);
  const difference = useMemo(() => projected && rhPrecisionDifferences(projected.grid, state.end), [projected, state.end]);
  if (!receipt || !field) return <p>Evaluate a decimal grid in Evidence or open a saved precision grid from Parameters.</p>;
  if (!projected) return <p role="status">These distinct exact coordinates overlap in the native rendering precision. Read the original rows in Evidence.</p>;
  const { grid, index } = projected;
  function pick(point: Complex) {
    const station = index.get(key(point));
    if (station !== undefined) select(receipt!.cells[station].sigma, receipt!.cells[station].t);
  }
  const at = { re: rhExactReal(state.sigma)!.value, im: rhExactReal(state.t)!.value };
  const station = index.get(key(at));
  const row = station === undefined ? undefined : receipt.cells[station];
  const same = (a: string, b: string) => {
    const first = rhExactReal(a)!, second = rhExactReal(b)!;
    return first.numerator === second.numerator && first.denominator === second.denominator;
  };
  const selected = row && same(row.sigma, state.sigma) && same(row.t, state.t) ? station : undefined;
  const line = selected === undefined ? 0 : Math.floor(selected / receipt.size) * receipt.size;
  const slice = grid.cells.slice(line, line + receipt.size);
  return <section aria-label="Decimal grid visualization">
    <p>{receipt.provider} · {receipt.digits} output digits · {receipt.size} × {receipt.size}. The plots project decimal values to native rendering precision. Differences compare two approximate evaluations and include rounding.</p>
    <div className="rhw-views" data-count="2">
      <article><h4>Decimal grid landscape</h4>
        <RHSurfaceView grid={grid} mode={field.mode} landscape point={at}
          sample={selected === undefined ? undefined : grid.cells[selected].sample}
          pick={pick} pose={state.surfaceCamera} changePose={changePose} changeHeight={value => fieldOption("mode", value)} />
      </article>
      <article><h4>Decimal grid domain</h4>
        <RHDomainPlot grid={grid} settings={{...field, mode:"phase", slice:"horizontal"}} point={at} strip pick={pick}
          discrepancies={difference || undefined} discrepancyToggle="Show native vs decimal discrepancy" />
      </article>
    </div>
    <p aria-live="polite" style={{overflowWrap:"anywhere"}}>{selected === undefined || !row ? "Pick a sample to inspect its exact coordinate and provider values." :
      `σ = ${row.sigma}, t = ${row.t} · ${row.status === "pole" ? "Pole" : `ζ ≈ ${row.re} + (${row.im})i · observed |Δζ| ${readout(difference ? difference[selected] : null, 8)}`}`}</p>
    <ProfilePlot label="Decimal grid row discrepancy" profile={{ axis:"σ", unit:`Observed |Δζ| at t = ${receipt.cells[line].t}`,
      x:slice.map(cell=>cell.coordinate.re), series:[{label:"Observed modulus difference", color:"#9b2226",
        values:slice.map(cell=>difference ? difference[cell.index] : null)}] }}
      index={selected === undefined ? null : selected - line} onPick={i=>pick(slice[i].coordinate)} />
  </section>;
}
