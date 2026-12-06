export type DiagramRect = { x: number; y: number; width: number; height: number };
export type DiagramLabelAnchor = { x: number; y: number; width: number; height: number };

const overlap = (a: DiagramRect, b: DiagramRect, gap = 4) =>
  Math.max(0, Math.min(a.x + a.width + gap, b.x + b.width) - Math.max(a.x - gap, b.x)) *
  Math.max(0, Math.min(a.y + a.height + gap, b.y + b.height) - Math.max(a.y - gap, b.y));

/** Deterministic screen-space placement, including coincident points and narrow viewports. */
export function layoutDiagramLabels(anchors: DiagramLabelAnchor[], viewport: DiagramRect): DiagramRect[] {
  const placed: DiagramRect[] = [];
  const center = anchors.reduce((sum, p) => ({ x: sum.x + p.x / anchors.length, y: sum.y + p.y / anchors.length }), { x: 0, y: 0 });
  for (const anchor of anchors) {
    let best: DiagramRect = { x: anchor.x, y: anchor.y, width: anchor.width, height: anchor.height };
    let bestScore = Infinity;
    for (const distance of [12, 24, 40, 60, 84, 112, 148, 192]) {
      for (let direction = 0; direction < 16; direction++) {
        const angle = direction * Math.PI / 8;
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const x = anchor.x + dx * (distance + anchor.width / 2) - anchor.width / 2;
        const y = anchor.y + dy * (distance + anchor.height / 2) - anchor.height / 2;
        const rect = { x: Math.max(viewport.x, Math.min(viewport.x + viewport.width - anchor.width, x)),
          y: Math.max(viewport.y, Math.min(viewport.y + viewport.height - anchor.height, y)), width: anchor.width, height: anchor.height };
        const collisions = placed.reduce((sum, p) => sum + overlap(rect, p), 0);
        const dots = anchors.reduce((sum, p) => sum + overlap(rect, { x: p.x - 4, y: p.y - 4, width: 8, height: 8 }), 0);
        const travel = Math.hypot(rect.x + rect.width / 2 - anchor.x, rect.y + rect.height / 2 - anchor.y);
        const inward = dx * (anchor.x - center.x) + dy * (anchor.y - center.y) < 0 ? 8 : 0;
        const score = collisions * 10000 + dots * 1000 + travel + inward;
        if (score < bestScore) { best = rect; bestScore = score; }
      }
    }
    placed.push(best);
  }
  return placed;
}
