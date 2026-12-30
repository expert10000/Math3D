import { useEffect, useRef } from "react";
import type { Complex, RHDomainGrid, RHFieldSettings, RHRootCandidate } from "@math3d/core";
import { complexMapPhaseColor } from "../math/complexMapPresentation";
import { readout } from "./ProfilePlot";

type Props = {
  grid: RHDomainGrid; settings: RHFieldSettings; point: Complex; strip: boolean; pick: (point: Complex) => void;
  candidates?: readonly RHRootCandidate[];
};

export function RHDomainPlot({ grid, settings, point, strip, pick, candidates }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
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
  return <figure className="rh-domain">
    <figcaption>{strip ? "Critical-strip domain" : "Complex input domain"} · {size} × {size} · {grid.masked} masked</figcaption>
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
        {settings.overlays && strip && [0, .5, 1].filter(re => re >= minRe && re <= maxRe).map(re =>
          <path key={re} d={`M${column(re)},0V${size - 1}`} stroke="white" opacity={re === .5 ? 1 : .65}
            strokeWidth={re === .5 ? .32 : .15} />)}
        {grid.refined?.map(cell => <circle key={cell.index} cx={column(cell.coordinate.re)} cy={row(cell.coordinate.im)}
          r=".14" fill={cell.sample.status === "ok" ? "white" : "#12131a"} opacity=".75" />)}
        {candidates?.map(candidate => candidate.t === null ? null :
          <circle key={candidate.t} cx={column(.5)} cy={row(candidate.t)} r={size / 58} fill="#ffd12e"
            stroke="#29200b" strokeWidth=".2" className="rh-domain-marker"
            onClick={() => pick({ re: .5, im: candidate.t! })} />)}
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
    {!!grid.refined?.length && <small>Small dots show additional samples in cells flagged for variation.</small>}
    {!!candidates?.length && <small>Yellow markers are numerical Hardy Z candidates on Re(s) = ½.</small>}
  </figure>;
}
