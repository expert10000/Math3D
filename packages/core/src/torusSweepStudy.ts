import { torusSweep, type TorusSweep } from "./languageSweep";
import { nativeTorusPlot } from "./nativeSurfaceCommands";

function sample(table: TorusSweep, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= table.rows.length)
    throw Error("Select an available sample.");
  const row = table.rows[index];
  if (!row.valid) throw Error("Only ring samples can be measured.");
  const { R, r } = row;
  return {
    index,
    R,
    r,
    area: row.area!,
    volume: 2 * Math.PI ** 2 * R * r * r,
    outerK: row.outerK!,
    innerK: row.innerK!,
  };
}

// Revolve an inscribed regular polygon in the meridian plane. Its centroid
// travels 2πR. This is a profile refinement, not a triangulated surface.
export function studyTorusSweep(table: TorusSweep, index: number, baseline: number) {
  const current = sample(table, index),
    reference = sample(table, baseline);
  const { R, r, area, volume } = current;
  const levels = [8, 16, 32, 64, 128, 256].map((sides) => {
    const distance = 2 * Math.PI * R;
    const a = distance * 2 * sides * r * Math.sin(Math.PI / sides);
    const v = (distance * sides * r * r * Math.sin((2 * Math.PI) / sides)) / 2;
    return {
      sides,
      area: a,
      volume: v,
      relativeAreaError: Math.abs(a - area) / area,
      relativeVolumeError: Math.abs(v - volume) / volume,
    };
  });
  const delta = {
    area: area - reference.area,
    volume: volume - reference.volume,
    outerK: current.outerK - reference.outerK,
    innerK: current.innerK - reference.innerK,
  };
  let command: string | null = null,
    limitation = "";
  try {
    command = nativeTorusPlot(R, r).source;
  } catch (e) {
    limitation = e instanceof Error ? e.message : "Outside Atlas limits.";
  }
  return { current, reference, delta, levels, command, limitation };
}

const schema = "math3d.torus-comparison/1";
export function archiveTorusSweep(table: TorusSweep, index: number, baseline: number) {
  const study = studyTorusSweep(table, index, baseline);
  return JSON.stringify({ schema, table, index, baseline, delta: study.delta, volume: study.current.volume });
}

// Recompute from bounded numeric inputs only. Never run imported commands.
// Preserve the actual prefix of a cancelled sweep, including its original grid.
export function replayTorusSweep(raw: string) {
  if (raw.length > 131072) throw Error("Comparison file too large.");
  const { schema: version, table, index, baseline } = JSON.parse(raw);
  if (
    version !== schema ||
    !Array.isArray(table?.rows) ||
    !Array.isArray(table.domain) ||
    table.domain.length !== 2 ||
    !table.rows.length ||
    table.rows.length > 256
  )
    throw Error("Invalid torus comparison.");
  const restored = torusSweep(table.domain[0], table.domain[1], table.rows[0]?.r, table.total);
  if (table.rows.length < restored.total) {
    restored.rows.length = table.rows.length;
    restored.status = "partial";
  }
  if (archiveTorusSweep(restored, index, baseline) !== raw.trim())
    throw Error("Comparison differs from the recomputed sweep.");
  return { table: restored, index: index as number, baseline: baseline as number };
}
