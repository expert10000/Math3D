export function scriptDefinitionId(line: string): string | null {
  const text = line.trim(); if (!text || text.startsWith("#")) return null;
  return text.match(/^point\s+(\S+)/)?.[1] ?? text.match(/\s+as\s+(\S+)(?:\s|$)/)?.[1] ?? null;
}
export function scriptLineObjectIds(source: string, lineNumber: number): string[] {
  const lines = source.split("\n"), line = lines[lineNumber - 1] ?? "";
  const definition = scriptDefinitionId(line); if (definition) return [definition];
  if (line.trim().startsWith("#")) return [];
  const known = new Set(lines.map(scriptDefinitionId).filter((id): id is string => !!id));
  return [...new Set(line.split(/\s+/).filter(token => known.has(token)))];
}
export function warningObjectIds(message: string, known: readonly string[]): string[] {
  const tokens = message.replace(/\bABC\b/g, "A B C").split(/[^\p{L}\p{N}_]+/u);
  return [...new Set(tokens.filter(token => known.includes(token)))];
}
