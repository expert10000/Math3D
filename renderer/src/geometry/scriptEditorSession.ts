import type { LiveScriptBuffer } from "./liveScriptMerge";

export type ScriptSnapshot = { source: string; base: string };
export type ScriptEditorSession = {
  version: 1;
  draft: string;
  sceneSource: string;
  snapshot: ScriptSnapshot | null;
  previousSnapshots: ScriptSnapshot[];
  view: "draft" | "snapshot" | "live";
  live?: LiveScriptBuffer;
};
const snapshot = (value: unknown): value is ScriptSnapshot => !!value && typeof value === "object"
  && typeof (value as ScriptSnapshot).source === "string" && typeof (value as ScriptSnapshot).base === "string";

export const readScriptEditorSession = (key: string): ScriptEditorSession | null => {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (value?.version !== 1 || typeof value.draft !== "string" || typeof value.sceneSource !== "string"
      || (value.snapshot !== null && !snapshot(value.snapshot)) || !Array.isArray(value.previousSnapshots)
      || !value.previousSnapshots.every(snapshot) || !["draft", "snapshot", "live"].includes(value.view)
      || value.live !== undefined && (!value.live || !["source", "base", "applied"].every(key => typeof value.live[key] === "string")
        || value.live.resolutions !== undefined && (!value.live.resolutions || typeof value.live.resolutions !== "object" || Object.values(value.live.resolutions).some(choice => choice !== "local" && choice !== "scene")))) return null;
    return { ...value, previousSnapshots: value.previousSnapshots.slice(-10) };
  } catch { return null; }
};
export const writeScriptEditorSession = (key: string, value: ScriptEditorSession): boolean => {
  try {
    if (!globalThis.localStorage) return false;
    globalThis.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
};
export const retainScriptSnapshot = (history: ScriptSnapshot[], value: ScriptSnapshot | null): ScriptSnapshot[] =>
  !value || value.source === value.base || history.some(entry => entry.source === value.source)
    ? history : [...history, value].slice(-10);

/** Native text edit: Tab inserts two spaces; Shift+Tab outdents selected logical lines. */
export const indentScriptSelection = (text: string, start: number, end: number, outdent = false) => {
  if (start === end && !outdent) return { text: text.slice(0, start) + "  " + text.slice(end), start: start + 2, end: start + 2 };
  const first = start === 0 ? 0 : text.lastIndexOf("\n", start - 1) + 1;
  const last = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const tail = text.indexOf("\n", last);
  const limit = tail < 0 ? text.length : tail;
  const lines = text.slice(first, limit).split("\n");
  let firstDelta = 0, totalDelta = 0;
  const edited = lines.map((line, index) => {
    const remove = outdent ? line.match(/^(?: {1,2}|\t)/)?.[0].length ?? 0 : 0;
    const delta = outdent ? -remove : 2;
    if (index === 0) firstDelta = delta;
    totalDelta += delta;
    return outdent ? line.slice(remove) : "  " + line;
  }).join("\n");
  return { text: text.slice(0, first) + edited + text.slice(limit), start: Math.max(first, start + firstDelta), end: Math.max(first, end + totalDelta) };
};
