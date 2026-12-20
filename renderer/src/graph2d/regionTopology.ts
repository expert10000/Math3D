import type { Region } from "./regionStudy";

// Exterior = empty cells reachable from any window edge by a face walk.
// Corner contacts are reported as ambiguous instead of assigning a genus.
export function labelCells({ mask, grid, measures, world }: Region) {
  const labels = new Int32Array(mask.length);
  const origin = world([0, 0]),
    next = world([1, 1]),
    dA = (next[0] - origin[0]) * (next[1] - origin[1]);
  const parts: { id: number; area: number; centroid: number[]; clipped: boolean }[] = [];
  let holes = 0,
    components = 0,
    empty = 0;
  for (let k = 0; k < mask.length; k++) {
    if (labels[k]) continue;
    const id = mask[k] ? ++components : --empty;
    const queue = [k];
    labels[k] = id;
    let clipped = false,
      sx = 0,
      sy = 0;
    function visit(n: number) {
      if (!labels[n] && mask[n] === mask[k]) {
        queue.push(n);
        labels[n] = id;
      }
    }
    for (const at of queue) {
      const x = at % grid,
        y = Math.floor(at / grid);
      sx += x + 0.5;
      sy += y + 0.5;
      if (x * y === 0 || x === grid - 1 || y === grid - 1) clipped = true;
      if (x > 0) visit(at - 1);
      if (x < grid - 1) visit(at + 1);
      if (y > 0) visit(at - grid);
      if (y < grid - 1) visit(at + grid);
    }
    if (id < 0 && !clipped) holes++;
    if (id > 0)
      parts.push({
        id,
        area: queue.length * dA,
        centroid: world([sx / queue.length, sy / queue.length]),
        clipped,
      });
  }
  return {
    labels,
    parts,
    components,
    holes: measures.pinch ? null : holes,
    chi: measures.pinch ? null : components - holes,
  };
}

// For each directed boundary edge, the incident occupied cell is on the left.
export function componentEdges({edges,grid}:Region,labels:Int32Array){
 return edges.map(({a:[x,y],b:[u,v]})=>{
 const i=Math.floor((x+u-v+y)/2),j=Math.floor((y+v+u-x)/2)
 return labels[j*grid+i]
 })
}
