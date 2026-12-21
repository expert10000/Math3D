import type { SyntaxNode } from "./languageParser";

export function localName(n: SyntaxNode, fn = false) {
  return n.kind === (fn ? "call" : "symbol") && /^[a-z][a-zA-Z0-9]{0,62}$/.test(n.text);
}
export function readPattern(n?: SyntaxNode) {
  if (n?.kind !== "call") return;
  const named = n.text === "Pattern";
  if (named && (n.args.length !== 2 || !localName(n.args[0]))) return;
  const blank = named ? n.args[1] : n;
  if (blank.kind !== "call" || blank.text !== "Blank" || blank.args.length > 1) return;
  const type = blank.args[0];
  if (type && (type.kind !== "symbol" || !["Integer", "Rational", "List", "Symbol"].includes(type.text)))
    return;
  return { name: named ? n.args[0].text : undefined, type: type?.text };
}
