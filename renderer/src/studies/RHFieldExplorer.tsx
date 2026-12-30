import { useMemo, useState } from "react";
import type { Complex, RHFieldSettings, RHStudyState } from "@math3d/core";
import { receiveRHField, type RHFieldHandoff } from "../vectorfield3d/rhFieldReceiver";
import { Measures } from "./StudyDialog";
import { ProfilePlot, readout } from "./ProfilePlot";
import { RHDomainPlot } from "./RHDomainPlot";
import { RHSurfaceView } from "./RHSurfaceView";
import { rhScalarValue } from "./rhSurfaceMesh";
import "./rhStudy.css";

export type { RHFieldHandoff } from "../vectorfield3d/rhFieldReceiver";

const modes = { re: "Real", im: "Imaginary", modulus: "Modulus", "log-modulus": "Log modulus", phase: "Phase" } as const;

export function RHFieldExplorer({ delivery, returnToStudy, close }: {
  delivery: RHFieldHandoff; returnToStudy: (state: RHStudyState) => void; close: () => void;
}) {
  const received = useMemo(() => {
    try { return { context: receiveRHField(delivery) }; }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [delivery]);
  if (!received.context) return <section aria-label="RH sampled Field Explorer">
    <p role="alert">{received.error}</p><button type="button" onClick={close}>Close sampled field</button>
  </section>;
  return <ReceivedRHField key={delivery.manifest.checksum + delivery.grid.revision} delivery={delivery}
    context={received.context} returnToStudy={returnToStudy} close={close} />;
}

function ReceivedRHField({ delivery, context, returnToStudy, close }: {
  delivery: RHFieldHandoff; context: ReturnType<typeof receiveRHField>;
  returnToStudy: (state: RHStudyState) => void; close: () => void;
}) {
  const { grid, state, probe, method } = delivery;
  const [mode, setMode] = useState(state.field.mode);
  const [direction, setDirection] = useState(state.field.slice ?? "horizontal");
  const [display3D, setDisplay3D] = useState(!!state.surfaceVisible);
  const [pose, setPose] = useState(state.surfaceCamera);
  const [selected, setSelected] = useState<number | null>(() => {
    const { re, im } = context.initial;
    return grid.cells.find(cell => cell.coordinate.re === re && cell.coordinate.im === im)?.index ?? null;
  });
  const [refined, setRefined] = useState<(typeof grid.cells)[number]>();
  const activeCell = selected === null ? null : grid.cells[selected];
  const point = refined?.coordinate ?? activeCell?.coordinate ?? context.initial;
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
        <button type="button" onClick={() =>
          returnToStudy({ ...context.restore(point, settings, display3D), ...(pose && { surfaceCamera: pose }) })}>Return to RH field probe</button>
        <button type="button" onClick={close}>Close sampled field</button>
      </div>
      <Measures values={[["Re(s)", String(point.re)], ["Im(s)", String(point.im)],
        [modes[mode], readout(rhScalarValue(sample, mode), 12)], ["Units", mode === "phase" ? "rad" : "1"],
        ["Sample status", sample.status],
        ["Grid revision", grid.revision]]} />
    </article>
    <RHDomainPlot grid={grid} settings={settings} point={point} strip={state.id === "RH-S09"} contour={state.contour} pick={pick} />
    {slice.length > 0 && <ProfilePlot label={vertical ? "Selected field column" : "Selected field row"}
      index={slice.findIndex(cell => cell.index === selected)}
      profile={{ axis: vertical ? "Im(s)" : "Re(s)", unit: mode === "phase" ? "rad" : "1", x: slice.map(cell => vertical ? cell.coordinate.im : cell.coordinate.re),
        series: [{ label: modes[mode], color: "#2563aa", values: slice.map(cell => rhScalarValue(cell.sample, mode)) }] }}
      onPick={index => setSelected(slice[index].index)} />}
    {display3D && <RHSurfaceView grid={grid} mode={mode} point={point} sample={sample} pick={pick} pose={pose} changePose={setPose} />}
  </section>;
}
