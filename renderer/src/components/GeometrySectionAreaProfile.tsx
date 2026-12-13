import type { SectionAreaProfileResult, SectionAreaProfileSample } from "../geometry/sectionAreaProfile";
import "./geometrySectionAreaProfile.css";

const format = (value: number) => Number(value.toPrecision(5)).toString();
const sampleLabel = ({ offset, area }: SectionAreaProfileSample) =>
  `Offset ${format(offset)} · ${area === null ? "area unavailable" : `area ${format(area)}`}`;

const plot = { left: 52, right: 388, top: 26, bottom: 116, gapY: 130 };

export function GeometrySectionAreaProfile({ offset, result, pending, blockedReason, onSample, onSelectOffset }: {
  offset: number;
  result: SectionAreaProfileResult | null;
  pending: boolean;
  blockedReason: string | null;
  onSample: () => void;
  onSelectOffset: (offset: number) => void;
}) {
  const samples = result && "samples" in result ? result.samples : null;
  const error = result && "reason" in result ? result.reason : blockedReason;

  return <section className="geometry-section-profile" aria-label="Section area profile">
    <button type="button" disabled={pending || blockedReason !== null} onClick={onSample}>Sample area profile</button>
    {pending && <p role="status">Sampling section areas…</p>}
    {error && <p role="status">{error}</p>}
    {samples && <SectionAreaPlot samples={samples} offset={offset} onSelectOffset={onSelectOffset} />}
  </section>;
}

function SectionAreaPlot({ samples, offset, onSelectOffset }: {
  samples: readonly SectionAreaProfileSample[];
  offset: number;
  onSelectOffset: (offset: number) => void;
}) {
  const active = samples.findIndex((sample) => sample.offset === offset);
  const maxArea = Math.max(0, ...samples.map(({ area }) => area ?? 0));
  const hasGaps = samples.some(({ area }) => area === null);
  const points = samples.map(({ area }, index) => ({
    x: plot.left + index * (plot.right - plot.left) / (samples.length - 1),
    y: area === null ? plot.gapY : plot.bottom - (area / (maxArea || 1)) * (plot.bottom - plot.top),
  }));
  const path = samples.flatMap(({ area }, index) => area === null ? [] : [
    `${index === 0 || samples[index - 1].area === null ? "M" : "L"} ${points[index].x} ${points[index].y}`,
  ]).join(" ");
  const current = samples[active];

  return <>
    <svg viewBox="0 0 420 166" role="img" aria-label="Sampled material area by section offset" className="geometry-section-profile-plot">
      <path className="geometry-section-profile-axes" d={`M ${plot.left} ${plot.top} V ${plot.bottom} H ${plot.right}`} />
      <text x="0" y="13">Area (scene units²)</text>
      {maxArea > 0 && <text x={plot.left - 5} y={plot.top + 4} textAnchor="end">{format(maxArea)}</text>}
      <text x={plot.left - 5} y={plot.bottom + 4} textAnchor="end">0</text>
      <text x={plot.left} y="148" textAnchor="middle">{format(samples[0].offset)}</text>
      <text x={plot.right} y="148" textAnchor="middle">{format(samples[samples.length - 1].offset)}</text>
      <text x={(plot.left + plot.right) / 2} y="163" textAnchor="middle">Offset (scene units)</text>
      <path className="geometry-section-profile-line" d={path} data-testid="geometry-section-profile-line" />
      {samples.map((sample, index) => {
        const { x, y } = points[index];
        return <g
          key={index}
          className="geometry-section-profile-marker"
          data-testid={`geometry-section-profile-point-${index}`}
          data-available={sample.area !== null}
          data-selected={active === index}
          onClick={() => onSelectOffset(sample.offset)}
        >
          <title>{sampleLabel(sample)}{sample.reason ? ` · ${sample.reason}` : ""}</title>
          <circle cx={x} cy={y} r={10} fill="transparent" />
          {sample.area === null ? (
            <path className="geometry-section-profile-gap" d={`M ${x - 3} ${y - 3} l 6 6 m 0 -6 l -6 6`} />
          ) : (
            <circle className="geometry-section-profile-dot" cx={x} cy={y} r={active === index ? 5 : 3} />
          )}
        </g>;
      })}
    </svg>
    {hasGaps && <p>× marks an unavailable area.</p>}
    <label className="geometry-section-profile-pick">
      Profile sample
      <select value={active < 0 ? "" : active} onChange={(event) => onSelectOffset(samples[Number(event.currentTarget.value)].offset)}>
        <option value="" disabled>Choose an offset</option>
        {samples.map((sample, index) => <option key={index} value={index}>{sampleLabel(sample)}</option>)}
      </select>
    </label>
    {current && <output aria-label="Selected profile sample">{current.reason ?? sampleLabel(current)}</output>}
  </>;
}
