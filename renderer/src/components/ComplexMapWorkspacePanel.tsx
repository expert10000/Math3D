import { useMemo, useRef, useState, type PointerEvent } from "react";
import type { ComplexMapSweepSpec } from "../math/complexMapSweep";
import type { ComplexMapInspector, ComplexMapLinkedPoint, MapValue } from "../math/complexMapInspection";
import "./complexMapWorkspace.css";

type Props = {
  spec: ComplexMapSweepSpec; builtSpec: ComplexMapSweepSpec | null;
  inspector: ComplexMapInspector | null; error: string | null; live: boolean;
  point: ComplexMapLinkedPoint | null; pinned: boolean; current: boolean;
  onChange: (patch: Partial<ComplexMapSweepSpec>) => void;
  onLive: (value: boolean) => void; onBuild: () => void;
  onSelect: (point: ComplexMapLinkedPoint | null, pin: boolean) => void;
  onUnpin: () => void; onFrame: (view: "fit" | "iso" | "top" | "front") => void;
};
const fmt = (n: number) => Number.isFinite(n) ? Number(n.toPrecision(5)).toString() : "undefined";
const complex = (w: MapValue) => `${fmt(w.re)} ${w.im < 0 ? "−" : "+"} ${fmt(Math.abs(w.im))}i`;

function LinkedPlane({ name, bounds, lines, point, enabled, pinned, onPick }: {
  name: "Z" | "W"; bounds: [number, number, number, number]; lines: MapValue[][];
  point: MapValue | null; enabled: boolean; pinned: boolean;
  onPick: (value: MapValue, pin: boolean) => void;
}) {
  const [x0, x1, y0, y1] = bounds;
  const lastMove = useRef(0);
  const x = (n: number) => 24 + (n - x0) / (x1 - x0) * 192;
  const y = (n: number) => 216 - (n - y0) / (y1 - y0) * 192;
  const pick = (event: PointerEvent<SVGSVGElement>, pin: boolean) => {
    if (!enabled || (!pin && (pinned || event.buttons))) return;
    if (!pin && performance.now() - lastMove.current < 60) return;
    lastMove.current = performance.now();
    const rect = event.currentTarget.getBoundingClientRect();
    // The square CSS aspect ratio keeps pointer and SVG coordinates identical.
    const px = (event.clientX - rect.left) / rect.width * 240;
    const py = (event.clientY - rect.top) / rect.height * 240;
    if (px < 24 || px > 216 || py < 24 || py > 216) return;
    onPick({ re: x0 + (px - 24) / 192 * (x1 - x0), im: y0 + (216 - py) / 192 * (y1 - y0) }, pin);
  };
  const visible = point && x(point.re) >= 24 && x(point.re) <= 216 && y(point.im) >= 24 && y(point.im) <= 216;
  return <figure className="complex-map-plane">
    <figcaption>{name === "Z" ? "Z-plane · domain" : "W-plane · image"}</figcaption>
    <svg data-testid={`complex-map-${name.toLowerCase()}-plane`} viewBox="0 0 240 240" role="img" aria-label={`${name}-plane linked inspection`}
      onPointerMove={(e) => pick(e, false)} onPointerDown={(e) => { if (e.button === 0) pick(e, true); }}>
      <defs><clipPath id={`complex-map-${name}-clip`}><rect x="24" y="24" width="192" height="192" /></clipPath></defs>
      <rect x="24" y="24" width="192" height="192" fill="var(--panel, #fff)" stroke="#cbd5e1" />
      <g clipPath={`url(#complex-map-${name}-clip)`}>
        {Array.from({ length: 9 }, (_, i) => <g key={i} stroke="#e2e8f0" strokeWidth="0.7"><path d={`M${24 + i * 24} 24V216 M24 ${24 + i * 24}H216`} /></g>)}
        <path d={`M${x(0)} 24V216 M24 ${y(0)}H216`} stroke="#94a3b8" strokeWidth="1" />
        {lines.map((line, i) => {
          let previous: MapValue | null = null;
          const d = line.map((p) => {
            if (!Number.isFinite(p.re) || !Number.isFinite(p.im)) { previous = null; return ""; }
            const split = !previous || Math.hypot(x(p.re) - x(previous.re), y(p.im) - y(previous.im)) > 80;
            previous = p; return `${split ? "M" : "L"}${x(p.re).toFixed(2)},${y(p.im).toFixed(2)}`;
          }).join(" ");
          return <path key={i} d={d} fill="none" stroke={i % 2 ? "#d97706" : "#0284c7"} strokeWidth="1.1" />;
        })}
        {visible && <g data-testid={`complex-map-${name.toLowerCase()}-marker`}><circle cx={x(point.re)} cy={y(point.im)} r="5" fill="#db2777" stroke="white" strokeWidth="2" /><path d={`M${x(point.re) - 9} ${y(point.im)}h18 M${x(point.re)} ${y(point.im) - 9}v18`} stroke="#db2777" /></g>}
      </g>
      <g fill="currentColor" fontSize="10"><text x="24" y="231">{fmt(x0)}</text><text x="216" y="231" textAnchor="end">{fmt(x1)}</text><text x="22" y="18">{fmt(y1)}i</text><text x="22" y="211" textAnchor="end">{fmt(y0)}i</text><text x="217" y="18" textAnchor="end">Re({name.toLowerCase()})</text></g>
    </svg>
    {point && !visible && <small>Selected point lies outside this view.</small>}
  </figure>;
}

export function ComplexMapWorkspacePanel(props: Props) {
  const { spec, builtSpec, inspector, point, pinned, current, onChange, onSelect } = props;
  const [probeU, setProbeU] = useState("0.5"), [probeV, setProbeV] = useState("0.5");
  const [probeMessage, setProbeMessage] = useState("");
  const grid = useMemo(() => {
    const zLines: MapValue[][] = [], wLines: MapValue[][] = [], candidates: ComplexMapLinkedPoint[] = [];
    if (!builtSpec || !inspector) return { zLines, wLines, candidates, extent: 3 };
    for (let k = 0; k < 9; k++) for (const axis of ["u", "v"] as const) {
      const zLine: MapValue[] = [], wLine: MapValue[] = [];
      for (let j = 0; j <= 64; j++) {
        const u = builtSpec.uMin + (builtSpec.uMax - builtSpec.uMin) * (axis === "u" ? k / 8 : j / 64);
        const v = builtSpec.vMin + (builtSpec.vMax - builtSpec.vMin) * (axis === "v" ? k / 8 : j / 64);
        zLine.push({ re: u, im: v });
        const sample = inspector.evaluate(u, v);
        wLine.push(sample?.value ?? { re: NaN, im: NaN });
      }
      zLines.push(zLine); wLines.push(wLine);
    }
    const nu = Math.max(2, Math.round(builtSpec.nu)), nv = Math.max(2, Math.round(builtSpec.nv));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const sample = inspector.evaluate(builtSpec.uMin + (builtSpec.uMax - builtSpec.uMin) * i / (nu - 1), builtSpec.vMin + (builtSpec.vMax - builtSpec.vMin) * j / (nv - 1));
      if (sample) candidates.push(sample);
    }
    const magnitudes = candidates.map((p) => Math.max(Math.abs(p.value.re), Math.abs(p.value.im))).sort((a, b) => a - b);
    const extent = Math.max(0.1, Math.min(1e8, (magnitudes[Math.floor(magnitudes.length * 0.97)] ?? 3) * 1.15));
    return { zLines, wLines, candidates, extent };
  }, [builtSpec, inspector]);
  const chooseZ = (value: MapValue, pin: boolean) => onSelect(inspector?.evaluate(value.re, value.im) ?? null, pin);
  const chooseW = (target: MapValue, pin: boolean) => {
    // W generally has several preimages. Search the displayed active sheet's sampled domain.
    if (!inspector || !builtSpec) return;
    let best: ComplexMapLinkedPoint | null = null, distance = Infinity;
    for (const sample of grid.candidates) {
      const d = Math.hypot(sample.value.re - target.re, sample.value.im - target.im);
      if (d < distance) { distance = d; best = sample; }
    }
    onSelect(best ? { ...best, source: "w" } : null, pin);
  };
  const numeric = (key: keyof ComplexMapSweepSpec, label: string, min?: number, max?: number, step = 0.1) => <label>{label}<input type="number" aria-label={label} value={spec[key] as number} min={min} max={max} step={step} onChange={(e) => {
    if (!e.target.value.trim()) return;
    let value = Number(e.target.value); if (!Number.isFinite(value)) return;
    if (min != null) value = Math.max(min, value); if (max != null) value = Math.min(max, value);
    if (step === 1) value = Math.round(value);
    onChange({ [key]: value });
  }} /></label>;
  const boundsSpec = builtSpec ?? spec;
  const zCenterU = (boundsSpec.uMin + boundsSpec.uMax) / 2, zCenterV = (boundsSpec.vMin + boundsSpec.vMax) / 2;
  const zHalf = Math.max(Math.abs(boundsSpec.uMax - boundsSpec.uMin), Math.abs(boundsSpec.vMax - boundsSpec.vMin)) / 2 * 1.08 || 1;
  return <section className="complex-map-workspace" data-testid="complex-map-controls" aria-label="Complex map controls">
    <header><span>COMPLEX ANALYSIS</span><h2>Complex map</h2><p>Explore a function across its domain, image, and 3D surface.</p></header>
    <div className="complex-map-card">
      <div className="complex-map-row"><strong>Function</strong><select aria-label="Map input" value={spec.inputMode} onChange={(e) => onChange({ inputMode: e.target.value as "fz" | "reim" })}><option value="fz">Direct f(z)</option><option value="reim">Re / Im components</option></select></div>
      {spec.inputMode === "fz" ? <label>{spec.mapMode === "riemann" ? "p(z) =" : "f(z) ="}<input aria-label="Complex map function" value={spec.fExpr} onChange={(e) => onChange({ fExpr: e.target.value })} /></label> : <div className="complex-map-fields"><label>Re(w)<input aria-label="Complex map real expression" value={spec.reExpr} onChange={(e) => onChange({ reExpr: e.target.value })} /></label><label>Im(w)<input aria-label="Complex map imaginary expression" value={spec.imExpr} onChange={(e) => onChange({ imExpr: e.target.value })} /></label></div>}
      <div className="complex-map-row">{["z^2", "1/z", "exp(z)", "sin(z)"].map((expr) => <button key={expr} type="button" onClick={() => onChange({ inputMode: "fz", fExpr: expr, mapMode: "standard" })}>{expr}</button>)}</div>
      <div className="complex-map-fields">{numeric("uMin", "Re(z) min")}{numeric("uMax", "Re(z) max")}{numeric("vMin", "Im(z) min")}{numeric("vMax", "Im(z) max")}</div>
      <div className="complex-map-row"><button type="button" onClick={props.onBuild}>Build surface</button><label className="complex-map-check"><input type="checkbox" checked={props.live} onChange={(e) => props.onLive(e.target.checked)} />Live update</label></div>
      {props.error && <p role="alert" className="complex-map-error">{props.error}</p>}
      <p data-testid="complex-map-build-status" role="status">{current ? "Surface matches controls" : "Controls changed · rebuild required"}</p>
    </div>
    <div className="complex-map-card" data-testid="complex-map-linked-inspector">
      <div className="complex-map-row"><strong>Linked point</strong><span>{pinned ? "Pinned" : "Hover to inspect"}</span><button type="button" onClick={props.onUnpin} disabled={!pinned}>Unpin point</button><button type="button" onClick={() => onSelect(null, false)}>Clear point</button></div>
      <small>Plane grids show sheet {inspector ? inspector.activeSheet + 1 : 1}. Hover either plane or the surface. Click to pin. W picks the nearest sampled preimage on the active sheet.</small>
      <div className="complex-map-plane-pair">
        <LinkedPlane name="Z" bounds={[zCenterU - zHalf, zCenterU + zHalf, zCenterV - zHalf, zCenterV + zHalf]} lines={grid.zLines} point={point ? { re: point.u, im: point.v } : null} enabled={current} pinned={pinned} onPick={chooseZ} />
        <LinkedPlane name="W" bounds={[-grid.extent, grid.extent, -grid.extent, grid.extent]} lines={grid.wLines} point={point?.value ?? null} enabled={current} pinned={pinned} onPick={chooseW} />
      </div>
      <div className="complex-map-fields"><label>Probe Re(z)<input aria-label="Probe real coordinate" type="number" value={probeU} onChange={(e) => setProbeU(e.target.value)} /></label><label>Probe Im(z)<input aria-label="Probe imaginary coordinate" type="number" value={probeV} onChange={(e) => setProbeV(e.target.value)} /></label></div>
      <button type="button" disabled={!current} onClick={() => {
        const next = probeU.trim() && probeV.trim() ? inspector?.evaluate(Number(probeU), Number(probeV)) : null;
        setProbeMessage(next ? "" : "Choose a finite point inside the domain, away from poles."); onSelect(next || null, true);
      }}>Inspect coordinates</button>
      {probeMessage && <p role="status">{probeMessage}</p>}
      {point ? <dl data-testid="complex-map-point-values" data-source={point.source} data-u={point.u} data-v={point.v} data-sheet={point.sheet}>
        <dt>z</dt><dd>{complex({ re: point.u, im: point.v })}</dd><dt>w</dt><dd>{complex(point.value)}</dd><dt>|w| · arg(w)</dt><dd>{fmt(Math.hypot(point.value.re, point.value.im))} · {fmt(Math.atan2(point.value.im, point.value.re))} rad</dd><dt>Sheet</dt><dd>{point.sheet + 1}{inspector ? ` / ${inspector.count}` : ""}</dd><dt>3D display w</dt><dd>{complex(point.displayed)}{point.clipped ? " · clipped" : ""}</dd><dt>Selected in</dt><dd>{point.source === "surface" ? "3D surface" : `${point.source.toUpperCase()}-plane`}{point.source === "w" ? " · sampled preimage" : ""}</dd>
      </dl> : <p>No point selected.</p>}
    </div>
    <div className="complex-map-card">
      <strong>Surface view</strong>
      <label>Representation<select aria-label="Complex map representation" value={spec.outputMode} onChange={(e) => onChange({ outputMode: e.target.value as ComplexMapSweepSpec["outputMode"] })}><option value="sweep">Sweep · (axis, Re w, Im w)</option><option value="re">Re(w) height</option><option value="im">Im(w) height</option><option value="both">Re + Im heights</option></select></label>
      <div className="complex-map-fields"><label>Domain axis<select aria-label="Complex map domain axis" value={spec.sweepAxis} onChange={(e) => onChange({ sweepAxis: e.target.value as "u" | "v" })}><option value="u">u = Re(z)</option><option value="v">v = Im(z)</option></select></label>{numeric("wScale", "Value scale", 0.05, 10, 0.05)}</div>
      <input type="range" aria-label="Complex map value scale slider" min="0.05" max="10" step="0.05" value={Math.max(0.05, Math.min(10, spec.wScale))} onChange={(e) => onChange({ wScale: Number(e.target.value) })} />
      <div className="complex-map-row">{([['fit', 'Fit surface'], ['iso', 'Isometric'], ['top', 'Top'], ['front', 'Front']] as const).map(([view, label]) => <button type="button" key={view} onClick={() => props.onFrame(view)} disabled={!builtSpec}>{label}</button>)}</div>
      <small>Fits on entry; live edits preserve your camera.</small>
      <details><summary>Sheets, sampling & clipping</summary><div className="complex-map-fields">
        <label>Map model<select aria-label="Complex map model" value={spec.mapMode} onChange={(e) => onChange({ mapMode: e.target.value as "standard" | "riemann" })}><option value="standard">w = f(z)</option><option value="riemann">wᵏ = p(z)</option></select></label>
        {spec.mapMode === "riemann" && <>{numeric("sheetCount", "Sheet count", 2, 12, 1)}<label>Visible sheets<select aria-label="Visible sheets" value={spec.sheetMode} onChange={(e) => onChange({ sheetMode: e.target.value as "all" | "single" })}><option value="all">All sheets</option><option value="single">Active sheet</option></select></label>{numeric("sheetIndex", "Active sheet (0-based)", 0, spec.sheetCount - 1, 1)}{numeric("branchCutAngle", "Cut rotation (radians)", -Math.PI, Math.PI)}</>}
        {numeric("nu", "Samples u", 12, 200, 1)}{numeric("nv", "Samples v", 12, 200, 1)}
        <label className="complex-map-check"><input type="checkbox" checked={spec.clampAbs != null} onChange={(e) => onChange({ clampAbs: e.target.checked ? 4 : null })} />Clip displayed |w|</label>
        {spec.clampAbs != null && numeric("clampAbs", "Display magnitude limit", 0.1, 1000)}
      </div></details>
    </div>
  </section>;
}
