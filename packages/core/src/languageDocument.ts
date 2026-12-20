import { sha256Checksum } from "./documentIdentity";
import { languageFixtures } from "./languageFixtures";

export const languageProfiles = ["WL-Core", "WL-Graphics", "WL-UI", "WL-Notebook", "M3D"] as const;
export type LanguageProfile = (typeof languageProfiles)[number];
export type LanguageEffect = "pure" | "preview" | "session" | "project" | "external";
export type LanguageGrammar = "scene-script" | "journey" | "math3d";
export type LanguageMetadata = {
  grammar: LanguageGrammar;
  version: number;
  profiles: readonly LanguageProfile[];
  extensions?: readonly string[];
  [field: string]: unknown;
};
export type LanguageValue =
  number | string | boolean | null | readonly LanguageValue[] | { readonly [field: string]: LanguageValue };
export const languageFormats = {
  "scene-script": "text/plain",
  journey: "text/math3d-journey",
  math3d: "text/math3d-language",
} as const;

export function validateReservedHeads(names: readonly string[]) {
  const seen = new Set<string>();
  for (const name of names) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/.test(name) || seen.has(name.toLowerCase()))
      throw Error("Invalid or duplicate reserved head " + name);
    seen.add(name.toLowerCase());
  }
}
export const reservedLanguageHeads = Object.freeze([
  ...new Set<string>(["Pi", "E", "I", ...languageFixtures.map((f) => f.head)]),
]);
validateReservedHeads(reservedLanguageHeads);

export function validateLanguageMetadata(data: unknown): LanguageMetadata {
  const m = data as LanguageMetadata;
  if (
    !m ||
    typeof m.grammar !== "string" ||
    !Object.hasOwn(languageFormats, m.grammar) ||
    !Number.isSafeInteger(m.version) ||
    m.version < 1 ||
    !Array.isArray(m.profiles) ||
    new Set(m.profiles).size !== m.profiles.length ||
    m.profiles.some((p) => !languageProfiles.includes(p)) ||
    (m.grammar === "math3d" ? !m.profiles.includes("WL-Core") : m.profiles.length > 0) ||
    (m.extensions !== undefined &&
      (!Array.isArray(m.extensions) || m.extensions.some((e) => typeof e !== "string" || !e.trim())))
  )
    throw Error("Invalid language metadata.");
  return structuredClone(m);
}

/** Loading is inert. Metadata is a sidecar, never a header injected into legacy text. */
export function openLanguageBuffer(bytes: Uint8Array, host?: LanguageGrammar, metadata?: unknown) {
  const meta = metadata === undefined ? undefined : validateLanguageMetadata(metadata);
  const grammar = meta?.grammar ?? host;
  if (!grammar || !Object.hasOwn(languageFormats, grammar))
    throw Error("Choose Scene Script, Journey or Math3D Language before pasting.");
  const original = bytes.slice(),
    source = new TextDecoder("utf-8", { fatal: true }).decode(original);
  const bom = original[0] === 239 && original[1] === 187 && original[2] === 191;
  const readOnly = !!meta && (meta.version !== 1 || !!meta.extensions?.length);
  return {
    grammar,
    source,
    meta,
    readOnly,
    sourceId: crypto.randomUUID(),
    sessionId: crypto.randomUUID(),
    originalHash: sha256Checksum(original),
    originalFormat: languageFormats[grammar],
    originalBytes: () => original.slice(),
    save(text: string) {
      if (text === source) return original.slice();
      if (readOnly) throw Error("Unsupported language version or extension. Read only.");
      return new TextEncoder().encode((bom ? "\uFEFF" : "") + text);
    },
  };
}
export function parseLanguageBuffer<T>(
  buffer: ReturnType<typeof openLanguageBuffer>,
  text: string,
  parsers: Record<LanguageGrammar, (source: string) => T>,
) {
  if (buffer.readOnly) throw Error("Cannot evaluate this language version or extension.");
  return parsers[buffer.grammar](text);
}
