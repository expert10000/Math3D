export function torusSweep(
  minR: number,
  maxR: number,
  r: number,
  total: number,
  signal?: AbortSignal,
  progress?: (completed: number) => void,
) {
  if (
    ![minR, maxR, r].every((x) => Number.isFinite(x) && Math.abs(x) <= 1e9) ||
    minR >= maxR ||
    r < 1e-9 ||
    !Number.isInteger(total) ||
    total < 2 ||
    total > 256
  )
    throw Error("Expected increasing radii, positive tube and 2–256 samples");
  const rows: Array<{
    R: number;
    r: number;
    valid: boolean;
    reason: string;
    area: number | null;
    outerK: number | null;
    innerK: number | null;
  }> = [];
  for (let i = 0; i < total && !signal?.aborted; i++) {
    const R = i === total - 1 ? maxR : minR + ((maxR - minR) * i) / (total - 1),
      valid = R > r;
    rows.push({
      R,
      r,
      valid,
      reason: valid ? "" : "Requires R > r",
      area: valid ? 4 * Math.PI ** 2 * r * R : null,
      outerK: valid ? 1 / (r * (R + r)) : null,
      innerK: valid ? -1 / (r * (R - r)) : null,
    });
    progress?.(rows.length);
  }
  return {
    schema: "math3d.torus-sweep.v1" as const,
    domain: [minR, maxR],
    total,
    units: { R: "u", r: "u", area: "u^2", outerK: "u^-2", innerK: "u^-2" },
    status: rows.length === total ? "complete" : "partial",
    rows,
  };
}
export type TorusSweep = ReturnType<typeof torusSweep>;
export function sweepCSV(t: TorusSweep) {
  return [
    "R [u],r [u],valid,reason,area [u^2],outerK [u^-2],innerK [u^-2]",
    ...t.rows.map((a) => [a.R, a.r, a.valid, a.reason, a.area, a.outerK, a.innerK].join(",")),
  ].join("\r\n");
}
