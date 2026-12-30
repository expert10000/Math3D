import { useState } from "react";
import { rhExactReal, type Complex, type RHDomainGrid, type RHFieldSettings, type RHManifest, type RHSample, type RHStudyState } from "@math3d/core";
import { Measures } from "./StudyDialog";
import { ProfilePlot, readout } from "./ProfilePlot";
import { RHDomainPlot } from "./RHDomainPlot";
import { RHSurfaceView } from "./RHSurfaceView";
import { rhScalarValue } from "./rhSurfaceMesh";
import "./rhStudy.css";

export type RHFieldHandoff = Readonly<{
  grid: RHDomainGrid;
  state: RHStudyState & { field: RHFieldSettings };
  probe: RHSample;
  method: string;
  manifest: RHManifest;
}>;

const modes = { re: "Real", im: "Imaginary", modulus: "Modulus", "log-modulus": "Log modulus", phase: "Phase" } as const;

export function RHFieldExplorer({ delivery, returnToStudy, close }: {
  delivery: RHFieldHandoff; returnToStudy: (state: RHStudyState) => void; close: () => void;
}) {
  const { grid, state, probe, method } = delivery;
  const [mode, setMode] = useState(state.field.mode);
  const [direction, setDirection] = useState(state.field.slice ?? "horizontal");
  const [display3D, setDisplay3D] = useState(!!state.surfaceVisible);
  const [pose, setPose] = useState(state.surfaceCamera);
  const [selected, setSelected] = useState<number | null>(() => {
    const re = rhExactReal(state.sigma)!.value, im = rhExactReal(state.t)!.value;
    return grid.cells.find(cell => cell.coordinate.re === re && cell.coordinate.im === im)?.index ?? null;
  });
  const [refined, setRefined] = useState<(typeof grid.cells)[number]>();
  const activeCell = selected === null ? null : grid.cells[selected];
  const point = refined?.coordinate ?? activeCell?.coordinate ?? { re: rhExactReal(state.sigma)!.value, im: rhExactReal(state.t)!.value };
  const sample = refined?.sample ?? activeCell?.sample ?? probe;
  const settings = { ...state.field, mode, slice: direction };
  const size = grid.region.size;
  const vertical = direction === "vertical";
  const slice = activeCell ? Array.from({ length: size }, (_, i) => grid.cells[vertical
    ? (size - 1 - i) * size + activeCell.index % size : Math.floor(activeCell.index / size) * size + i]) : [];
  function pick(coordinate: Complex) {
    const match = grid.cells.find(cell => cell.coordinate.re === coordinate.re && cell.coordinate.im === coordinate.im);
    if (match) { setSelected(match.index); setRefined(undefined); }
    else {
      const midpoint = grid.refined?.find(cell => cell.coordinate.re === coordinate.re && cell.coordinate.im === coordinate.im);
      if (midpoint) { setSelected(null); setRefined(midpoint); }
    }
  }
  return <section className="lab-fields native-study" aria-label="RH sampled Field Explorer">
    <article>
      <h3>Sampled complex field</h3>
      <p>{grid.source} · {method} · {grid.valid} available and {grid.masked} masked source samples</p>
      <div className="architecture-nav-actions">
        <label>Field component <select value={mode} onChange={event => setMode(event.target.value as RHFieldSettings["mode"])}>
          {Object.entries(modes).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select></label>
        <label>Slice direction <select value={direction} onChange={event => setDirection(event.target.value as typeof direction)}>
          <option value="horizontal">Fixed Im(s)</option><option value="vertical">Fixed Re(s)</option>
        </select></label>
        <button type="button" aria-pressed={display3D} onClick={() => setDisplay3D(!display3D)}>3D surface</button>
        <button type="button" onClick={() => returnToStudy({ ...state, field: settings, surfaceVisible: display3D,
          ...(pose ? { surfaceCamera: pose } : {}),
          sigma: point.re === rhExactReal(state.sigma)!.value ? state.sigma : String(point.re),
          t: point.im === rhExactReal(state.t)!.value ? state.t : String(point.im) })}>Return to RH field probe</button>
        <button type="button" onClick={close}>Close sampled field</button>
      </div>
      <Measures values={[["Re(s)", String(point.re)], ["Im(s)", String(point.im)],
        [modes[mode], readout(rhScalarValue(sample, mode), 12)], ["Sample status", sample.status],
        ["Grid revision", grid.revision]]} />
    </article>
    <RHDomainPlot grid={grid} settings={settings} point={point} strip={state.id === "RH-S09"} contour={state.contour} pick={pick} />
    {slice.length > 0 && <ProfilePlot label={vertical ? "Selected field column" : "Selected field row"}
      index={slice.findIndex(cell => cell.index === selected)}
      profile={{ axis: vertical ? "Im(s)" : "Re(s)", unit: modes[mode], x: slice.map(cell => vertical ? cell.coordinate.im : cell.coordinate.re),
        series: [{ label: modes[mode], color: "#2563aa", values: slice.map(cell => rhScalarValue(cell.sample, mode)) }] }}
      onPick={index => setSelected(slice[index].index)} />}
    {display3D && <RHSurfaceView grid={grid} mode={mode} point={point} sample={sample} pick={pick} pose={pose} changePose={setPose} />}
  </section>;
}
