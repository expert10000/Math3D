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
  discrepancies?: readonly (number | null)[] | null;
  discrepancyToggle?: string;
  changeContour?: (value: RHContour) => void;
};

export function RHDomainPlot({ grid, settings, point, strip, pick, candidates, contour, external, pickExternal,
  changePhaseContour, discrepancies, discrepancyToggle = "Show budget discrepancy map", changeContour }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [localLevel, setLocalLevel] = useState("");
  const [compare, setCompare] = useState(false);
  const [path, setPath] = useState<Complex[] | null>(null);
  const differences = compare ? discrepancies : undefined;
  const peak = useMemo(() => differences?.reduce<number>((max, v) => Math.max(max, v ?? 0), 0) ?? 0, [differences]);
  const phaseLevel = changePhaseContour ? String(settings.phaseContour ?? "") : localLevel;
  const phasePath = useMemo(() => phaseLevel && settings.mode === "phase"
    ? rhPhaseContours(grid, Number(phaseLevel) * Math.PI / 180) : "", [grid, phaseLevel, settings.mode]);
  const { size, minRe, maxRe, minIm, maxIm } = grid.region;
  const overlayScale = Math.min(1, size / 33);
  const column = (re: number) => (re - minRe) / (maxRe - minRe) * (size - 1);
  const row = (im: number) => (maxIm - im) / (maxIm - minIm) * (size - 1);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const bitmap = ctx.createImageData(size, size);
    for (const cell of grid.cells) {
      const sample = cell.sample;
      let r = 80, g = 82, b = 91;
      if (differences) {
        const difference = differences[cell.index];
        if (difference !== null) {
          const light = peak === 0 ? 0 : (difference / peak) ** .25;
          [r,g,b] = [20 + 235 * light, 28 + 170 * light, 70 + 15 * light];
        }
      } else if (sample.status === "ok") {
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
  }, [grid, settings.mode, size, differences, peak]);
  function navigate(x: number, y: number) {
    const clipped = (n: number) => Math.min(size - 1, Math.max(0, Math.round(n)));
    const coordinate = grid.cells[clipped(y) * size + clipped(x)].coordinate;
    if (path) {
      if (path.length < 128 && Math.abs(coordinate.re) <= 400 && Math.abs(coordinate.im) <= 400)
        setPath([...path, coordinate]);
    } else pick(coordinate);
  }
  const x = column(point.re), y = row(point.im);
  const details = grid.refined?.map(cell => ({ cell, deviation: rhMidpointDeviation(grid, cell) })) ?? [];
  return <figure className="rh-domain">
    <figcaption>{strip ? "Critical-strip domain" : "Complex input domain"} · {size} × {size} · {grid.masked} masked</figcaption>
    {discrepancies && <label><input type="checkbox" checked={compare} onChange={event => setCompare(event.target.checked)} />
      {discrepancyToggle}</label>}
    {differences && <small>Observed |Δf|, from 0 to {readout(peak, 8)}. Gray means unavailable. Colors use fourth-root scaling.</small>}
    {changeContour && (path ? <div>
      <small>Pick grid vertices in order · {path.length}/128</small>
      <button disabled={!path.length} onClick={() => setPath(path.slice(0, -1))}>Undo vertex</button>
      <button disabled={path.length < 2} onClick={() => { changeContour({ source: grid.source, loops: [path] }); setPath(null); }}>Save open path</button>
      <button disabled={path.length < 3} onClick={() => { changeContour({ source: grid.source, loops: [[...path, path[0]]] }); setPath(null); }}>Close and save path</button>
      <button onClick={() => setPath(null)}>Cancel path</button>
    </div> : <button onClick={() => setPath([])}>Draw integration path</button>)}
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
        {phasePath && !differences && <path d={phasePath} fill="none" stroke="white" strokeWidth={.2 * overlayScale} />}
        {path && <polyline points={path.map(vertex => column(vertex.re) + "," + row(vertex.im)).join(" ")}
          fill="none" stroke="#f8fafc" strokeWidth=".4" />}
        {settings.overlays && strip && [0, .5, 1].filter(re => re >= minRe && re <= maxRe).map(re =>
          <path key={re} d={`M${column(re)},0V${size - 1}`} stroke="white" opacity={re === .5 ? 1 : .65}
            strokeWidth={(re === .5 ? .32 : .15) * overlayScale} />)}
        {contour?.loops.map((loop, index) => <polyline key={index}
          points={loop.map(vertex => column(vertex.re) + "," + row(vertex.im)).join(" ")}
          fill="none" stroke="#fbbf24" strokeWidth=".2" />)}
        {details.map(({ cell, deviation }, i) => <circle key={i} cx={column(cell.coordinate.re)} cy={row(cell.coordinate.im)}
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
          ? x >= 0 && x <= size - 1 && <path d={`M${x},0V${size - 1}`} stroke="white" opacity=".8" strokeWidth={.2 * overlayScale} />
          : y >= 0 && y <= size - 1 && <path d={`M0,${y}H${size - 1}`} stroke="white" opacity=".8" strokeWidth={.2 * overlayScale} />}
        {x >= 0 && x <= size - 1 && y >= 0 && y <= size - 1 &&
          <circle cx={x} cy={y} r={size / 55} fill="none" stroke="white" strokeWidth={size / 130} />}
      </svg>
    </div>
    <small>Re [{readout(minRe)}, {readout(maxRe)}] · Im [{readout(minIm)}, {readout(maxIm)}]</small>
    {!differences && <small>{settings.mode === "phase"
      ? "Phase hue runs from red at 0 to cyan at ±π. Brightness bands mark log magnitude. Gray marks tiny values or masked cells."
      : "Blue indicates negative values, red positive values, and gray unavailable samples."} White marks sampled poles and dark cells mark sampled cuts.</small>}
    {details.length > 0 && <small>Dots show refinement samples. Larger amber dots indicate larger observed differences from bilinear interpolation.
      Dark dots have a masked sample or corner. {grid.unresolvedRefinements ?? 0} flagged cells exceeded the refinement budget.</small>}
    {grid.unresolvedSubdivision !== undefined && <small>{grid.unresolvedSubdivision} sampled cells lacked budget for their four subcell samples. Displayed facets still use the base lattice.</small>}
    {!!candidates?.length && <small>Yellow markers are numerical Hardy Z candidates on Re(s) = ½.</small>}
    {external && <small>Purple diamonds mark imported candidate coordinates within this viewport.</small>}
  </figure>;
}
