import { useEffect, useMemo, useRef, useState } from "react";
import { rhPhaseContours } from "./rhPhaseContours";
import {
  rhExactReal, rhMidpointDeviation, type Complex, type RHCandidateSource, type RHContour,
  type RHDomainGrid, type RHFieldSettings, type RHRootCandidate,
} from "@math3d/core";
import { complexMapPhaseColor } from "../math/complexMapPresentation";
import { readout } from "./ProfilePlot";

type Props = {
  grid: RHDomainGrid; settings: RHFieldSettings; point: Complex; strip: boolean; pick: (point: Complex) => void;
  candidates?: readonly RHRootCandidate[];
  contour?: RHContour;
  external?: RHCandidateSource;
  pickExternal?: (re: string, im: string) => void;
  changePhaseContour?: (degrees: number | undefined) => void;
};

export function RHDomainPlot({ grid, settings, point, strip, pick, candidates, contour, external, pickExternal, changePhaseContour }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [localLevel, setLocalLevel] = useState("");
  const phaseLevel = changePhaseContour ? String(settings.phaseContour ?? "") : localLevel;
  const phasePath = useMemo(() => phaseLevel && settings.mode === "phase"
    ? rhPhaseContours(grid, Number(phaseLevel) * Math.PI / 180) : "", [grid, phaseLevel, settings.mode]);
  const { size, minRe, maxRe, minIm, maxIm } = grid.region;
  const column = (re: number) => (re - minRe) / (maxRe - minRe) * (size - 1);
  const row = (im: number) => (maxIm - im) / (maxIm - minIm) * (size - 1);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const bitmap = ctx.createImageData(size, size);
    for (const cell of grid.cells) {
      const sample = cell.sample;
      let r = 80, g = 82, b = 91;
      if (sample.status === "ok") {
        if (settings.mode === "phase") {
          const color = sample.modulus <= 1e-12 ? { r: .65, g: .65, b: .65 } : complexMapPhaseColor(sample.value, true);
          [r, g, b] = [color.r * 255, color.g * 255, color.b * 255];
        } else {
          const scalar = settings.mode === "re" ? sample.value.re : settings.mode === "im" ? sample.value.im :
            settings.mode === "modulus" ? sample.modulus : sample.modulus > 0 ? Math.log(sample.modulus) : null;
          if (scalar !== null) {
            const fraction = Math.tanh(Math.abs(scalar) / 2);
            [r, g, b] = scalar < 0 ? [240 - 200 * fraction, 240 - 120 * fraction, 240 - 20 * fraction] :
              [240 - 20 * fraction, 240 - 155 * fraction, 240 - 195 * fraction];
          }
        }
      } else if (sample.status === "pole") [r, g, b] = [248, 248, 248];
      else if (sample.status === "branch_cut") [r, g, b] = [25, 28, 38];
      bitmap.data.set([r, g, b, 255], cell.index * 4);
    }
    ctx.putImageData(bitmap, 0, 0);
  }, [grid, settings.mode, size]);
  function navigate(x: number, y: number) {
    const clipped = (n: number) => Math.min(size - 1, Math.max(0, Math.round(n)));
    pick(grid.cells[clipped(y) * size + clipped(x)].coordinate);
  }
  const x = column(point.re), y = row(point.im);
  const details = grid.refined?.map(cell => ({ cell, deviation: rhMidpointDeviation(grid, cell) })) ?? [];
  return <figure className="rh-domain">
    <figcaption>{strip ? "Critical-strip domain" : "Complex input domain"} · {size} × {size} · {grid.masked} masked</figcaption>
    {settings.mode === "phase" && <label>Sampled phase contour <select value={phaseLevel}
      onChange={event => changePhaseContour ? changePhaseContour(event.target.value === "" ? undefined : Number(event.target.value))
        : setLocalLevel(event.target.value)}><option value="">Off</option>
      {[-135,-90,-45,0,45,90,135,180].map(angle => <option key={angle} value={angle}>{angle}°</option>)}
    </select></label>}
    <div className="rh-domain-image">
      <canvas ref={canvas} width={size} height={size} tabIndex={0} role="img"
        aria-label="Complex domain grid. Use the arrow keys to select a sample."
        onClick={event => {
          const box = event.currentTarget.getBoundingClientRect();
          navigate((event.clientX - box.left) / box.width * size - .5,
            (event.clientY - box.top) / box.height * size - .5);
        }} onKeyDown={event => {
          const delta = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[event.key];
          if (!delta) return;
          event.preventDefault();
          navigate(x + delta[0], y + delta[1]);
        }} />
      <svg viewBox={`-0.5 -0.5 ${size} ${size}`} preserveAspectRatio="none" aria-hidden="true">
        {phasePath && <path d={phasePath} fill="none" stroke="white" strokeWidth=".2" />}
        {settings.overlays && strip && [0, .5, 1].filter(re => re >= minRe && re <= maxRe).map(re =>
          <path key={re} d={`M${column(re)},0V${size - 1}`} stroke="white" opacity={re === .5 ? 1 : .65}
            strokeWidth={re === .5 ? .32 : .15} />)}
        {contour?.loops.map((loop, index) => <polyline key={index}
          points={loop.map(vertex => column(vertex.re) + "," + row(vertex.im)).join(" ")}
          fill="none" stroke="#fbbf24" strokeWidth=".2" />)}
        {details.map(({ cell, deviation }) => <circle key={cell.index} cx={column(cell.coordinate.re)} cy={row(cell.coordinate.im)}
          r={deviation === null ? .22 : .17 + .17 * Math.tanh(deviation)}
          className="rh-domain-marker" onClick={() => pick(cell.coordinate)}
          fill={deviation === null ? "#111827" : "#fbbf24"} stroke="#111827" strokeWidth=".06">
          <title>{deviation === null ? "Midpoint deviation unavailable" : "Midpoint deviation " + readout(deviation, 8)}</title>
        </circle>)}
        {candidates?.map(candidate => candidate.t === null ? null :
          <circle key={candidate.t} cx={column(.5)} cy={row(candidate.t)} r={size / 58} fill="#ffd12e"
            stroke="#29200b" strokeWidth=".2" className="rh-domain-marker"
            onClick={() => pick({ re: .5, im: candidate.t! })} />)}
        {external?.rows.map(candidate => {
          const cx = column(rhExactReal(candidate.re)!.value), cy = row(rhExactReal(candidate.im)!.value);
          if (cx < 0 || cx > size - 1 || cy < 0 || cy > size - 1) return null;
          const r = size / 65;
          return <path key={candidate.id} d={`M${cx},${cy - r}L${cx + r},${cy}L${cx},${cy + r}L${cx - r},${cy}Z`}
            fill="#f3e8ff" stroke="#581c87" strokeWidth=".2" className="rh-domain-marker"
            onClick={() => pickExternal?.(candidate.re, candidate.im)}><title>{candidate.id}</title></path>;
        })}
        {settings.slice === "vertical"
          ? x >= 0 && x <= size - 1 && <path d={`M${x},0V${size - 1}`} stroke="white" opacity=".8" strokeWidth=".2" />
          : y >= 0 && y <= size - 1 && <path d={`M0,${y}H${size - 1}`} stroke="white" opacity=".8" strokeWidth=".2" />}
        {x >= 0 && x <= size - 1 && y >= 0 && y <= size - 1 &&
          <circle cx={x} cy={y} r={size / 55} fill="none" stroke="white" strokeWidth={size / 130} />}
      </svg>
    </div>
    <small>Re [{readout(minRe)}, {readout(maxRe)}] · Im [{readout(minIm)}, {readout(maxIm)}]</small>
    <small>{settings.mode === "phase"
      ? "Phase hue runs from red at 0 to cyan at ±π. Brightness bands mark log magnitude. Gray marks tiny values or masked cells."
      : "Blue indicates negative values, red positive values, and gray unavailable samples."} White marks sampled poles and dark cells mark sampled cuts.</small>
    {details.length > 0 && <small>Dots show sampled midpoints. Larger amber dots indicate larger observed differences from bilinear interpolation.
      Dark dots have a masked sample or corner. {grid.unresolvedRefinements ?? 0} flagged cells exceeded the refinement budget.</small>}
    {!!candidates?.length && <small>Yellow markers are numerical Hardy Z candidates on Re(s) = ½.</small>}
    {external && <small>Purple diamonds mark imported candidate coordinates within this viewport.</small>}
  </figure>;
}
