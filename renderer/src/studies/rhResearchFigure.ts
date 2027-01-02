import type { StudyProfile } from "./studyProfile";

const escape = (text: string) => text.replace(/[<>&"']/g, char =>
  ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[char]!);

export function rhResearchFigure(title: string, profile: StudyProfile, caption: string) {
  const all = profile.series.flatMap(series => series.values.filter((value): value is number =>
    value !== null && Number.isFinite(value)));
  if (!all.length || !profile.x.length) throw Error("No finite figure data.");
  const lx = Math.min(...profile.x), hx = Math.max(...profile.x);
  const ly = Math.min(0, ...all), hy = Math.max(0, ...all);
  const plot = { left: 102, right: 820, top: 104, bottom: 448 };
  const px = (value: number) => plot.left + (plot.right - plot.left) * (value - lx) / (hx - lx || 1);
  const py = (value: number) => plot.bottom - (plot.bottom - plot.top) * (value - ly) / (hy - ly || 1);
  const ticks = Array.from({length: 6}, (_, i) => {
    const f = i / 5, x = lx + f * (hx - lx), y = ly + f * (hy - ly);
    return `<path d="M${plot.left} ${py(y)}H${plot.right}" stroke="#d7dee8"/>
    <text x="92" y="${py(y) + 5}" text-anchor="end">${Number(y.toPrecision(4))}</text>
    <text x="${px(x)}" y="472" text-anchor="middle">${Number(x.toPrecision(4))}</text>`;
  }).join("");
  const traces = profile.series.map((series, index) => {
    const color = /^#[0-9a-f]{6}$/i.test(series.color) ? series.color : "#164e63";
    let connected = false;
    const points = series.values.map((y, i) => {
      if (y === null || !Number.isFinite(y)) { connected = false; return ""; }
      const command = connected ? "L" : "M";
      const x = px(profile.x[i]).toFixed(2), ordinate = py(y).toFixed(2);
      if (series.pointsOnly) return `M${x},${ordinate}h.01`;
      connected = true;
      return command === "L" && series.step ? "H"+x+"V"+ordinate : command+x+","+ordinate;
    }).join("");
    return `<path d="${points}" fill="none" stroke="${color}" stroke-width="${series.pointsOnly ? 4 : 2.8}" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="${102 + 250 * index}" y="77" fill="${color}">${escape(series.label)}</text>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="575" viewBox="0 0 900 575">
  <title>${escape(title)}</title><desc>${escape(caption)}</desc><rect width="900" height="575" fill="white"/>
  <g font-family="Georgia, serif" fill="#17283c" font-size="16"><text x="102" y="44" font-size="26">${escape(title)}</text>
  <text x="24" y="95">${escape(profile.unit)}</text>${ticks}
  <path d="M102 104V448H820" fill="none" stroke="#17283c"/>${traces}
  <text x="461" y="505" text-anchor="middle">${escape(profile.axis)}</text>
  <text x="102" y="548" font-size="14">${escape(caption)}</text></g></svg>`;
}
