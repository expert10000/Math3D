import { openLanguageBuffer, structuralHash, type LanguageGrammar } from "@math3d/core";

export type SourceRange = { line: number; start: number; end: number };
export type MigrationRow = {
  range: SourceRange;
  label: string;
  code: string;
  issues: string[];
  status: "reversible" | "lossy" | "unsupported";
};
export function migrationSource(
  input: string | Uint8Array,
  grammar: Exclude<LanguageGrammar, "math3d">,
  metadata?: unknown,
) {
  const buffer = openLanguageBuffer(
    typeof input === "string" ? new TextEncoder().encode(input) : input,
    grammar,
    metadata,
  );
  if (buffer.grammar !== grammar || buffer.readOnly)
    throw Error("Unsupported source format, version or profile");
  if (buffer.source.length > 80000) throw Error("Source exceeds the migration preview limit");
  return buffer;
}

export function lineMap(text: string) {
  let offset = 0;
  return text.split("\n").map((raw, i) => {
    const start = offset;
    offset += raw.length + 1;
    return { line: i + 1, start, end: start + raw.replace(/\r$/, "").length };
  });
}

// Offsets use the same UTF-16 indices as textarea.selectionStart. Indexes into
// original bytes stay with the immutable buffer (including BOM and CRLF).
export function mapDraft<T extends MigrationRow>(rows: T[]) {
  let draft = "";
  const mapped = rows.map((row) => {
    if (row.code && draft) draft += ";\n";
    const start = draft.length;
    draft += row.code;
    return { ...row, target: row.code ? { start, end: draft.length } : null };
  });
  return { rows: mapped, draft, draftHash: structuralHash(draft) };
}
