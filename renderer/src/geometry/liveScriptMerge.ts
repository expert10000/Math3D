export type LiveScriptBuffer = { source: string; base: string; applied: string; resolutions?: Record<string, "local" | "scene"> };
export type LiveScriptConflict = { key: string; line: number; yours: string; scene: string };
type Edit = { start: number; end: number; lines: string[]; side: "local" | "scene" };

/** Line edits with bounded LCS storage. Large rewrites conservatively become one edit. */
function edits(base: string[], next: string[], side: Edit["side"]): Edit[] {
  let first = 0, end = base.length, tail = next.length;
  while (first < end && first < tail && base[first] === next[first]) first++;
  while (end > first && tail > first && base[end - 1] === next[tail - 1]) { end--; tail--; }
  if (end === first && tail === first) return [];
  const n = end - first, m = tail - first;
  if ((n + 1) * (m + 1) > 1_000_000) return [{ start: first, end, lines: next.slice(first, tail), side }];
  const width = m + 1, table = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
    table[i * width + j] = base[first + i] === next[first + j]
      ? 1 + table[(i + 1) * width + j + 1] : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
  }
  const result: Edit[] = [];
  let i = 0, j = 0, edit: Edit | null = null;
  while (i < n || j < m) {
    if (i < n && j < m && base[first + i] === next[first + j]) {
      if (edit) { result.push(edit); edit = null; } i++; j++;
    } else {
      edit ??= { start: first + i, end: first + i, lines: [], side };
      if (j < m && (i === n || table[i * width + j + 1] >= table[(i + 1) * width + j])) edit.lines.push(next[first + j++]);
      else { i++; edit.end = first + i; }
    }
  }
  if (edit) result.push(edit);
  // Keep independent adjacent replacements separate, so choosing the scene's
  // value for A cannot discard an unrelated edit to the next point B.
  return result.flatMap(change => change.end - change.start === change.lines.length
    ? change.lines.map((line, index) => ({ start: change.start + index, end: change.start + index + 1, lines: [line], side })) : [change]);
}
const overlaps = (a: Edit, b: Edit) => a.start === a.end && b.start === b.end ? a.start === b.start
  : a.start === a.end ? b.start < a.start && a.start < b.end
  : b.start === b.end ? a.start < b.start && b.start < a.end : a.start < b.end && b.start < a.end;
const apply = (base: string[], start: number, end: number, changes: Edit[]) => {
  const lines: string[] = []; let cursor = start;
  for (const change of changes) { lines.push(...base.slice(cursor, change.start), ...change.lines); cursor = change.end; }
  return [...lines, ...base.slice(cursor, end)];
};

/** Three-way synchronization. Conflict output retains the user's text without inserting invalid markers. */
export function mergeLiveScript(baseText: string, localText: string, sceneText: string, prefer: "local" | "scene" = "local", resolutions: LiveScriptBuffer["resolutions"] = {}) {
  if (baseText === sceneText || localText === sceneText) return { source: localText, conflicts: [] as LiveScriptConflict[] };
  if (localText === baseText) return { source: sceneText, conflicts: [] as LiveScriptConflict[] };
  const base = baseText.split("\n"), changes = [...edits(base, localText.split("\n"), "local"), ...edits(base, sceneText.split("\n"), "scene")]
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const output: string[] = [], conflicts: LiveScriptConflict[] = []; let cursor = 0;
  for (let index = 0; index < changes.length;) {
    const group = [changes[index++]];
    while (index < changes.length && group.some(change => overlaps(change, changes[index]))) group.push(changes[index++]);
    const start = Math.min(...group.map(change => change.start)), end = Math.max(...group.map(change => change.end));
    output.push(...base.slice(cursor, start));
    const local = group.filter(change => change.side === "local"), remote = group.filter(change => change.side === "scene");
    const yours = apply(base, start, end, local), scene = apply(base, start, end, remote);
    if (local.length && remote.length && yours.join("\n") !== scene.join("\n")) {
      const key = `${start}:${end}`, resolution = resolutions[key];
      if (!resolution) conflicts.push({ key, line: output.length + 1, yours: yours.join("\n"), scene: scene.join("\n") });
      output.push(...((resolution ?? prefer) === "scene" ? scene : yours));
    } else output.push(...(local.length ? yours : scene));
    cursor = end;
  }
  output.push(...base.slice(cursor));
  return { source: output.join("\n"), conflicts };
}
export const createLiveScriptBuffer = (source: string): LiveScriptBuffer => ({ source, base: source, applied: source });

export function synchronizeLiveScript(buffer: LiveScriptBuffer, sceneSource: string) {
  const merged = mergeLiveScript(buffer.base, buffer.source, sceneSource, "local", buffer.resolutions);
  return { ...merged, buffer: { source: merged.source, base: merged.conflicts.length ? buffer.base : sceneSource,
    applied: mergeLiveScript(buffer.base, buffer.applied, sceneSource, "scene").source,
    resolutions: merged.conflicts.length ? buffer.resolutions : undefined } };
}
