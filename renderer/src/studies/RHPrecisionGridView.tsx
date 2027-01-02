import { useMemo } from "react";
import { rhExactReal, validRHPrecisionGrid, type Complex, type RHPrecisionGrid, type RHStudyState } from "@math3d/core";
import { RHSurfaceView } from "./RHSurfaceView";
import { RHDomainPlot } from "./RHDomainPlot";
import { ProfilePlot, readout } from "./ProfilePlot";
import { key, rhComparePrecisionReceipts, rhPrecisionDifferences, rhPrecisionProjection } from "./rhPrecisionProjection";
import { useState } from "react";

export function RHPrecisionGridView({ state, select, fieldOption, changePose, setComparison, changeClip }: {
  state: RHStudyState;
  select: (sigma: string, t: string) => void;
  fieldOption: <K extends keyof NonNullable<RHStudyState["field"]>>(key: K, value: NonNullable<RHStudyState["field"]>[K]) => void;
  changePose: (pose: RHStudyState["precisionCamera"]) => void;
  setComparison: (receipt: RHPrecisionGrid) => void;
  changeClip: (value: number | undefined) => void;
}) {
  const { precisionGrid: receipt, field } = state;
  const projected = useMemo(() => receipt && rhPrecisionProjection(receipt), [receipt]);
  const difference = useMemo(() => projected && rhPrecisionDifferences(projected.grid, state.end), [projected, state.end]);
  const [message,setMessage] = useState("");
  const other = state.comparisonPrecisionGrid;
  const pair = useMemo(() => receipt && other && rhComparePrecisionReceipts(receipt,other), [receipt,other]);
  const second = useMemo(() => other && rhPrecisionProjection(other), [other]);
  const between = useMemo(() => pair && pair.map(row => row?.magnitude ?? null), [pair]);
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
          pick={pick} pose={state.precisionCamera} changePose={changePose} clip={field.clipHeight} changeClip={changeClip}
          changeHeight={value => fieldOption("mode", value)} />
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
    <details open={!!other}><summary>Compare two decimal grids</summary>
      <label>Open comparison grid B <input type="file" accept=".json" onChange={async event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try {
          const value:unknown = file.size <= 512_000 && JSON.parse(await file.text());
          if (!validRHPrecisionGrid(value)) throw Error("Open a valid numeric precision grid.");
          setComparison(value); setMessage("");
        } catch { setMessage("Open a valid numeric precision grid."); }
      }} /></label>
      {message && <p role="alert">{message}</p>}
      {other && <p>A · {receipt.provider} · {receipt.digits} digits. B · {other.provider} · {other.digits} digits.</p>}
      {other && !pair && <p>Differences and linked probes require identical exact lattice coordinates.</p>}
      {pair && second && <div className="rhw-views" data-count="2">
        <article><h4>Grid A</h4><RHDomainPlot grid={grid} settings={{...field,mode:"phase"}} point={at} strip pick={pick} /></article>
        <article><h4>Grid B</h4><RHDomainPlot grid={second.grid} settings={{...field,mode:"phase"}} point={at} strip pick={pick}
          discrepancies={between} discrepancyToggle="Show B − A discrepancy map" /></article>
      </div>}
      {pair && <div className="rh-table"><table><caption>Decimal differences B − A at t = {receipt.cells[line].t}
        {" "}(up to 24 significant digits displayed)</caption>
        <thead><tr><th>Exact σ</th><th>Real difference</th><th>Imaginary difference</th></tr></thead>
        <tbody>{receipt.cells.slice(line,line+receipt.size).map((cell,i) => <tr key={cell.sigma}>
          <th><button onClick={()=>select(cell.sigma,cell.t)}>{cell.sigma}</button></th>
          <td>{pair[line+i]?.real ?? "Masked"}</td><td>{pair[line+i]?.imaginary ?? "Masked"}</td></tr>)}</tbody>
      </table></div>}
      {pair && <p>The table subtracts the reported decimal values before rounding the display. The color map uses binary64 magnitudes. Neither comparison supplies a certified error bound.</p>}
    </details>
  </section>;
}
