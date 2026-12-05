import type { GeometryScene, Point3, Segment3 } from "./types";

const escapeXml = (text: string) => text.replace(/[<>&"']/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
const color = (value: number | undefined, fallback: number) => `#${(value ?? fallback).toString(16).padStart(6, "0")}`;
const finite = (point: Point3) => [point.x, point.y, point.z].every(Number.isFinite);

/** Export the current planar construction, including edits, as a standalone vector image. */
export const constructionDiagramSvg = (scene: GeometryScene, title: string): string => {
  const points = (scene.points ?? []).filter(finite);
  const segments: Segment3[] = (scene.segments ?? []).filter(s => finite(s.a) && finite(s.b));
  for (const line of scene.lines ?? []) {
    if (!finite(line.origin) || !finite(line.direction)) continue;
    const half = (line.length ?? 6) / 2;
    segments.push({ a: { x: line.origin.x - half * line.direction.x, y: line.origin.y - half * line.direction.y, z: line.origin.z - half * line.direction.z },
      b: { x: line.origin.x + half * line.direction.x, y: line.origin.y + half * line.direction.y, z: line.origin.z + half * line.direction.z }, color: line.color, opacity: line.opacity });
  }
  const all = [...points, ...segments.flatMap(s => [s.a, s.b])];
  if (!all.length) throw new Error("The construction has no finite geometry to export.");
  const z = all[0].z;
  if (all.some(p => Math.abs(p.z - z) > 1e-7)) throw new Error("SVG diagram export requires an XY-plane construction. Use a scene screenshot for 3D geometry.");
  const minX = Math.min(...all.map(p => p.x)), maxX = Math.max(...all.map(p => p.x));
  const minY = Math.min(...all.map(p => p.y)), maxY = Math.max(...all.map(p => p.y));
  const scale = Math.min(860 / Math.max(maxX - minX, 1e-6), 620 / Math.max(maxY - minY, 1e-6));
  const centerX = (minX + maxX) / 2, centerY = (minY + maxY) / 2;
  const xy = (p: Point3) => [500 + (p.x - centerX) * scale, 430 - (p.y - centerY) * scale];
  const fmt = (n: number) => n.toFixed(3);
  const strokes = segments.map(s => {
    const [x1, y1] = xy(s.a), [x2, y2] = xy(s.b);
    return `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${color(s.color, 0x334155)}" stroke-opacity="${s.opacity ?? 1}"/>`;
  });
  const markers = points.map(p => {
    const [x, y] = xy(p);
    const right = p.x >= centerX, above = p.y >= centerY;
    return `<g><circle cx="${fmt(x)}" cy="${fmt(y)}" r="4" fill="${color(p.color, 0x0f172a)}"/><text x="${fmt(x + (right ? 11 : -11))}" y="${fmt(y + (above ? -12 : 23))}" text-anchor="${right ? "start" : "end"}">${escapeXml(p.label ?? p.id ?? "")}</text></g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="800" viewBox="0 0 1000 800" role="img" aria-labelledby="title">
<title id="title">${escapeXml(title)}</title><rect width="1000" height="800" fill="white"/>
<style>text{font-family:Arial,sans-serif;font-size:20px;fill:#0f172a;paint-order:stroke;stroke:white;stroke-width:4px;stroke-linejoin:round}</style>
<text x="40" y="42" style="font-size:23px">${escapeXml(title)}</text>
<g stroke-width="2" stroke-linecap="round">${strokes.join("\n")}</g>${markers.join("\n")}
</svg>`;
};
