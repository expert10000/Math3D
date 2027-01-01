import type { RHDomainGrid } from "@math3d/core";
import { rhFieldCellMask } from "./rhSurfaceMesh";

/** Intersect triangles of the sampled complex field with a ray in its value plane. */
export function rhPhaseContours(grid: RHDomainGrid, angle: number): string {
  const { size } = grid.region;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const points = grid.cells.map(({ index, sample }) => sample.status === "ok" ? {
    x: index % size, y: Math.floor(index / size),
    along: sample.value.re * cos + sample.value.im * sin,
    across: sample.value.im * cos - sample.value.re * sin,
  } : null);
  const segments: string[] = [];
  const mask = rhFieldCellMask(grid);
  function triangle(a: number, b: number, c: number) {
    const corners = [points[a], points[b], points[c]];
    if (corners.some(p => !p)) return;
    const hits = [];
    for (let i = 0; i < 3; i++) {
      const start = corners[i]!, end = corners[(i + 1) % 3]!;
      if ((start.across > 0) === (end.across > 0)) continue;
      const t = start.across / (start.across - end.across);
      hits.push({ x: start.x + t * (end.x - start.x), y: start.y + t * (end.y - start.y),
        along: start.along + t * (end.along - start.along) });
    }
    if (hits.length !== 2 || hits.every(p => p.along <= 0)) return;
    for (const p of hits) {
      if (p.along >= 0) continue;
      const q = hits.find(point => point !== p)!;
      const t = p.along / (p.along - q.along);
      p.x += t * (q.x - p.x);
      p.y += t * (q.y - p.y);
    }
    segments.push(`M${hits[0].x},${hits[0].y}L${hits[1].x},${hits[1].y}`);
  }
  for (let row = 0; row < size - 1; row++) {
    for (let col = 0; col < size - 1; col++) {
      const a = row * size + col;
      if (mask(grid.cells[a].coordinate, grid.cells[a + size + 1].coordinate)) continue;
      triangle(a, a + 1, a + size);
      triangle(a + 1, a + size + 1, a + size);
    }
  }
  return segments.join("");
}
