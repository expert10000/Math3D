import { parseSessionProgram, type SyntaxNode } from "./languageParser";
import { commandRegistry } from "./languageRegistry";

export type NativePackage = {
  namespace: string;
  version: string;
  profile: "native/1";
  requires: string[];
  exports: { name: string; body: string }[];
  views: { name: string; min: number; max: number; initial: number }[];
};
const reserved = new Set(commandRegistry.flatMap((c) => [c.head, ...c.aliases]));
const validName = (s: unknown): s is string =>
  typeof s === "string" && /^[a-z][a-zA-Z0-9]{0,29}$/.test(s) && !reserved.has(s);
const shape = (v: unknown, keys: string) =>
  !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).sort().join(" ") === keys;
const pin = /^[a-z][a-zA-Z0-9]{0,29}@1\.\d{1,4}\.\d{1,4}$/;

// No code loading or evaluation. Only a closed, one-argument arithmetic grammar
// survives import. The only other calls are direct, pinned dependency exports.
export function resolvePackages(input: unknown) {
  if (!Array.isArray(input) || input.length > 8) throw Error("Expected at most eight packages");
  const index = new Map<string, NativePackage>(),
    names = new Set<string>(),
    namespaces = new Set<string>();
  for (const p of input as NativePackage[]) {
    if (
      !shape(p, "exports namespace profile requires version views") ||
      p.profile !== "native/1" ||
      !validName(p.namespace) ||
      typeof p.version !== "string" ||
      !pin.test(p.namespace + "@" + p.version) ||
      namespaces.has(p.namespace) ||
      !Array.isArray(p.requires) ||
      p.requires.length > 8 ||
      !p.requires.every((v) => typeof v === "string" && pin.test(v)) ||
      !Array.isArray(p.views) ||
      p.views.length > 4 ||
      !Array.isArray(p.exports) ||
      !p.exports.length ||
      p.exports.length > 4
    )
      throw Error("Invalid package, duplicate namespace or unsupported version");
    for (const f of p.exports) {
      if (
        !shape(f, "body name") ||
        !validName(f.name) ||
        names.has(f.name) ||
        f.name === "x" ||
        typeof f.body !== "string" ||
        f.body.length > 128
      )
        throw Error("Invalid or conflicting package export");
      names.add(f.name);
    }
    for (const v of p.views) {
      if (
        !shape(v, "initial max min name") ||
        !p.exports.some((f) => f.name === v.name) ||
        ![v.min, v.max, v.initial].every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 1000) ||
        v.min >= v.max ||
        v.initial < v.min ||
        v.initial > v.max
      )
        throw Error("Invalid package view");
    }
    namespaces.add(p.namespace);
    index.set(p.namespace + "@" + p.version, p);
  }
  const done = new Set<string>(),
    visiting = new Set<string>(),
    definitions: string[] = [];
  function visit(key: string) {
    const p = index.get(key);
    if (!p) throw Error("Missing pinned dependency " + key);
    if (visiting.has(key)) throw Error("Package cycle");
    if (done.has(key)) return p;
    visiting.add(key);
    const allowed = new Set(p.requires.flatMap((k) => visit(k).exports.map((f) => f.name)));
    for (const f of p.exports) {
      const { root, suppressed } = parseSessionProgram(f.body);
      let calls = 0;
      function validate(n: SyntaxNode): void {
        if ((n.kind === "integer" && n.text.length <= 6) || (n.kind === "symbol" && n.text === "x")) return;
        if (
          n.kind === "group" ||
          (n.kind === "unary" && ["+", "-"].includes(n.text)) ||
          (n.kind === "binary" && ["+", "-", "*", "/"].includes(n.text)) ||
          (n.kind === "binary" &&
            n.text === "^" &&
            n.args[1].kind === "integer" &&
            Number(n.args[1].text) <= 8) ||
          (n.kind === "call" && allowed.has(n.text) && n.args.length === 1 && ++calls <= 1)
        ) {
          n.args.forEach(validate);
          return;
        }
        throw Error("Package body must be pure arithmetic in x");
      }
      if (root.args.length !== 1 || suppressed) throw Error("Expected one package expression");
      validate(root.args[0]);
      definitions.push(f.name + "[x_]:=" + f.body);
    }
    visiting.delete(key);
    done.add(key);
    return p;
  }
  for (const k of index.keys()) visit(k);
  const source = definitions.join(";");
  if (source) parseSessionProgram(source);
  return {
    source,
    pins: [...done],
    views: [...index.values()].flatMap((p) => p.views.map((v) => ({ ...v }))),
  };
}
