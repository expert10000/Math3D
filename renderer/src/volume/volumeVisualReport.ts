/** Bounded, portable samples of qualified fields. Values are sampled, never interpolated. */
export type VolumeReportMapCategory = { value: number; label: string; color: string };
export type VolumeReportMap = {
  id: string; title: string; caption: string; unit: string;
  width: number; height: number; values: (number | null)[];
  range: [number, number]; diverging: boolean;
  columns?: string[]; rows?: string[];
  categories?: readonly VolumeReportMapCategory[];
};
const finite = (value: number) => Number.isFinite(value) ? value : null;
const escape = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const format = (value: number) => value !== 0 && (Math.abs(value) < 1e-4 || Math.abs(value) >= 1e9)
  ? value.toExponential(4) : Number(value.toPrecision(5)).toLocaleString(undefined, { maximumSignificantDigits: 5 });

export function volumeFieldMaps(id: string, title: string, field: ArrayLike<number>, dimensions: readonly number[],
  unit: string, mask?: ArrayLike<number> | null, diverging = false, categories?: readonly VolumeReportMapCategory[]): VolumeReportMap[] {
  const [nx, ny, nz] = dimensions;
  const count = nx * ny * nz;
  if (dimensions.length !== 3 || !dimensions.every(n => Number.isSafeInteger(n) && n > 0) ||
    field.length !== count || mask && mask.length !== count) return [];
  let low = Infinity; let high = -Infinity;
  if (categories) {
    low = Math.min(...categories.map(category => category.value));
    high = Math.max(...categories.map(category => category.value));
  } else {
    for (let i = 0; i < count; i++) if ((!mask || mask[i]) && Number.isFinite(field[i])) {
      low = Math.min(low, field[i]); high = Math.max(high, field[i]);
    }
  }
  if (!Number.isFinite(low)) return [];
  if (diverging) { high = Math.max(Math.abs(low), Math.abs(high)); low = -high; }
  return ([{ name: "XY", u: 0, v: 1, axis: 2 }, { name: "XZ", u: 0, v: 2, axis: 1 },
    { name: "YZ", u: 1, v: 2, axis: 0 }] as const).map(plane => {
    const width = Math.min(32, dimensions[plane.u]); const height = Math.min(32, dimensions[plane.v]);
    const slice = Math.floor(dimensions[plane.axis] / 2);
    const values: (number | null)[] = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const p = [0, 0, 0]; p[plane.axis] = slice;
      p[plane.u] = width === 1 ? 0 : Math.round(x * (dimensions[plane.u] - 1) / (width - 1));
      p[plane.v] = height === 1 ? 0 : Math.round(y * (dimensions[plane.v] - 1) / (height - 1));
      const index = p[0] + nx * (p[1] + ny * p[2]);
      values.push(mask && !mask[index] ? null : finite(field[index]));
    }
    return { id: `${id}-${plane.name.toLowerCase()}`, title: `${title} · ${plane.name}`, unit, width, height, values,
      range: [low, high], diverging, ...(categories ? { categories } : {}),
      caption: `${"XYZ"[plane.axis]} slice ${slice + 1}/${dimensions[plane.axis]} · index-space axes · nearest samples (${width} × ${height})` +
        (categories ? "." : "; full-field color range. Gray = invalid.") };
  });
}

export function volumeConfusionMap(confusion: readonly { labelA: number; labelB: number; count: number }[]): VolumeReportMap | null {
  if (!confusion.length || confusion.some(c => !Number.isSafeInteger(c.count) || c.count < 0 ||
    !Number.isSafeInteger(c.labelA) || !Number.isSafeInteger(c.labelB))) return null;
  const totals = new Map<number, number>();
  for (const cell of confusion) for (const label of [cell.labelA, cell.labelB]) totals.set(label, (totals.get(label) ?? 0) + cell.count);
  const ranked = [...totals].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([label]) => label);
  const retained = (ranked.length > 12 ? ranked.slice(0, 11) : ranked).sort((a, b) => a - b);
  const labels = retained.map(label => label === 0 ? "0 · background" : String(label));
  const other = ranked.length > retained.length;
  if (other) labels.push("Other");
  const size = labels.length; const values = Array<number>(size * size).fill(0);
  const coordinate = (label: number) => { const i = retained.indexOf(label); return i < 0 ? size - 1 : i; };
  for (const cell of confusion) values[coordinate(cell.labelA) * size + coordinate(cell.labelB)] += cell.count;
  return { id: "segmentation-confusion", title: "Label confusion · A → B", unit: "voxels", width: size, height: size,
    values, range: [0, Math.max(...values)], diverging: false, columns: labels, rows: labels,
    caption: `Rows: captured labels A. Columns: current labels B. Exact-grid counts include background.${other ? " Less frequent labels are combined as Other; all counts retained." : ""}` };
}

export function volumeMapColor(value: number | null, range: readonly number[], diverging: boolean) {
  if (value == null || !Number.isFinite(value)) return "#d8dee5";
  const scale = Number.isFinite(range[1] - range[0]) ? 1 : .5;
  const low = range[0] * scale, high = range[1] * scale;
  const bounded = Math.max(range[0], Math.min(range[1], value));
  const t = high > low ? (bounded * scale - low) / (high - low) : .5;
  const blend = (a: number[], b: number[], f: number) => `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * f)).join(",")})`;
  return diverging ? t < .5 ? blend([37, 92, 161], [246, 249, 250], t * 2)
    : blend([246, 249, 250], [185, 49, 67], (t - .5) * 2) : blend([236, 248, 243], [12, 105, 117], t);
}

export function volumeReportMapsHtml(maps: readonly VolumeReportMap[]) {
  return maps.map(map => {
    if (map.values.length !== map.width * map.height || map.width > 32 || map.height > 32) return "";
    const matrix = !!map.columns && !!map.rows;
    const categories = new Map(map.categories?.map(category => [category.value, category]));
    const midpointSum = map.range[0] + map.range[1];
    const midpoint = Number.isFinite(midpointSum) ? midpointSum / 2 : map.range[0] / 2 + map.range[1] / 2;
    const legend = map.categories
      ? `<div class="volume-map-categories" style="display:flex;flex-wrap:wrap;gap:8px;font-size:10px">${map.categories.map(category =>
        `<span style="display:inline-flex;align-items:center;gap:4px"><i style="width:10px;height:10px;background:${escape(category.color)}"></i>${escape(category.label)}</span>`).join("")}</div>`
      : `<div class="volume-map-scale" style="--map-low:${volumeMapColor(map.range[0], map.range, map.diverging)};--map-mid:${volumeMapColor(midpoint, map.range, map.diverging)};--map-high:${volumeMapColor(map.range[1], map.range, map.diverging)}"><span>${escape(format(map.range[0]))}</span><i></i><span>${escape(format(map.range[1]))} ${escape(map.unit)}</span></div>`;
    return `<figure class="volume-field-map" data-testid="volume-report-map-${escape(map.id)}"><figcaption><strong>${escape(map.title)}</strong></figcaption>${matrix
      ? `<div class="volume-confusion-scroll"><table><thead><tr><th>A / B</th>${map.columns!.map(label => `<th>${escape(label)}</th>`).join("")}</tr></thead><tbody>${map.rows!.map((label, y) => `<tr><th>${escape(label)}</th>${map.columns!.map((column, x) => {
        const value = map.values[x + y * map.width]; return `<td style="background:${volumeMapColor(value, map.range, false)};color:${value != null && map.range[1] > 0 && value / map.range[1] > .55 ? "white" : "#193f53"}" title="${escape(label)} → ${escape(column)}: ${escape(value)}">${escape(value)}</td>`;
      }).join("")}</tr>`).join("")}</tbody></table></div>`
      : `<svg viewBox="0 0 ${map.width} ${map.height}" preserveAspectRatio="xMidYMid meet" shape-rendering="crispEdges" role="img" aria-label="${escape(map.title)}" style="image-rendering:pixelated">${map.values.map((value, i) => {
        const category = value === null ? undefined : categories.get(value);
        const color = category?.color ?? volumeMapColor(value, map.range, map.diverging);
        const label = category?.label ?? (value === null ? "Invalid sample" : format(value));
        return `<rect x="${i % map.width}" y="${map.height - 1 - Math.floor(i / map.width)}" width="1" height="1" fill="${escape(color)}"><title>${escape(label)}${map.unit ? ` ${escape(map.unit)}` : ""}</title></rect>`;
      }).join("")}</svg>`}
      ${legend}<p>${escape(map.caption)}</p></figure>`;
  }).join("");
}

export const VOLUME_REPORT_MAP_STYLES = `.volume-report-maps{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:12px;margin:18px 0}.volume-field-map{min-width:0;margin:0;padding:14px;border:1px solid #d5e5ea;border-radius:10px;background:#f8fcfc;break-inside:avoid}.volume-field-map figcaption{font-size:12px;color:#214b60;margin-bottom:12px}.volume-field-map svg{display:block;width:100%;height:180px;max-height:180px}.volume-field-map p{font-size:10px;line-height:1.6;color:#658090;margin:9px 0 0}.volume-map-scale{display:flex;align-items:center;gap:8px;font-size:9px;color:#4e7183;margin-top:12px;font-variant-numeric:tabular-nums}.volume-map-scale i{flex:1;min-width:20px;height:7px;border-radius:4px;background:linear-gradient(to right,var(--map-low),var(--map-mid),var(--map-high))}.volume-confusion-scroll{overflow:auto;max-height:330px}.volume-field-map:has(.volume-confusion-scroll){grid-column:1/-1}.volume-confusion-scroll table{table-layout:auto!important;font-size:10px;width:100%;border-collapse:collapse}.volume-confusion-scroll th,.volume-confusion-scroll td{padding:9px 6px!important;text-align:center;border:1px solid #d1e2e8;min-width:44px}.volume-confusion-scroll thead th{background:#e8f2f5;width:auto!important;font-size:9px}.volume-confusion-scroll tbody th{background:#e8f2f5;font-weight:600}.volume-confusion-scroll td{font-variant-numeric:tabular-nums}@media print{.volume-confusion-scroll{overflow:visible;max-height:none}.volume-confusion-scroll td,.volume-confusion-scroll th{min-width:0;padding:4px!important}.volume-field-map svg{height:150px}}`;
