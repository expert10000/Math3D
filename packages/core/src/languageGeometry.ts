import { LanguageError, type SyntaxNode, type LanguageSpan } from "./languageParser";

type Properties = Partial<{ width: number; height: number; depth: number; opacity: number; color: string }>;
export type LanguageBox = {
  kind: "M3DBox";
  position: readonly [number, number, number];
  properties: Properties;
};
export type GeometryIntent = { id: string; span: LanguageSpan } & (
  | { kind: "add"; box: LanguageBox }
  | { kind: "set"; properties: Properties }
  | { kind: "setVisibility"; visible: boolean }
  | { kind: "select" }
);
export const sceneHeads = [
  "M3DSceneAdd",
  "M3DSceneSet",
  "M3DSceneHide",
  "M3DSceneShow",
  "M3DSelect",
] as const;
export function isSceneHead(name: string) {
  return sceneHeads.some((head) => head === name);
}
const fields = {
  Width: "width",
  Height: "height",
  Depth: "depth",
  Opacity: "opacity",
  Color: "color",
} as const;
export function checkGeometrySyntax(n: SyntaxNode) {
  const [first, ...rest] = n.args;
  if (n.text === "M3DBox") {
    if (first?.kind !== "list" || first.args.length !== 3)
      throw new LanguageError("LANG005", "Use a box position {x,y,z}", n.span);
  } else {
    if (first?.kind !== "string" || !/^"[A-Za-z][A-Za-z0-9]{0,62}"$/.test(first.text))
      throw new LanguageError("LANG005", "Expected a quoted object ID", n.span);
    if (n.text === "M3DSceneAdd") {
      if (rest.length !== 1 || rest[0].kind !== "call" || rest[0].text !== "M3DBox")
        throw new LanguageError("LANG005", "Use M3DBox for a procedural add", n.span);
      return;
    }
    if (n.text === "M3DSceneSet" ? !rest.length : rest.length !== 0)
      throw new LanguageError("LANG002", "Wrong argument count for " + n.text, n.span);
  }
  const seen = new Set<string>();
  for (const arg of rest) {
    const key = arg.args[0];
    if (
      arg.kind !== "binary" ||
      arg.text !== "->" ||
      key.kind !== "string" ||
      !Object.hasOwn(fields, key.text.slice(1, -1)) ||
      seen.has(key.text)
    )
      throw new LanguageError("LANG003", "Unknown or duplicate box property", arg.span);
    seen.add(key.text);
  }
}

/** The triple is the legacy box position. Dimensions are explicit named properties. */
export function lowerGeometryCommand(
  n: SyntaxNode,
  scalar: (arg: SyntaxNode) => number,
): LanguageBox | GeometryIntent {
  checkGeometrySyntax(n);
  const [first, ...rest] = n.args;
  function number(arg: SyntaxNode) {
    const value = scalar(arg);
    if (!Number.isFinite(value)) throw new LanguageError("LANG005", "Expected a finite coordinate", arg.span);
    return value;
  }
  function properties() {
    const props: Properties = {};
    for (const rule of rest) {
      const [key, arg] = rule.args;
      const field = fields[key.text.slice(1, -1) as keyof typeof fields];
      if (field === "color") {
        if (arg.kind !== "string" || !/^"#[0-9a-fA-F]{6}"$/.test(arg.text))
          throw new LanguageError("LANG005", "Use a #RRGGBB color", arg.span);
        props.color = arg.text.slice(1, -1);
      } else {
        const value = number(arg);
        const [min, max] = field === "opacity" ? [0, 1] : [0.1, 10];
        if (value < min || value > max)
          throw new LanguageError("LANG005", "Use " + field + " between " + min + " and " + max, arg.span);
        props[field] = value;
      }
    }
    return props;
  }
  const target = { id: first.text.slice(1, -1), span: n.span };
  switch (n.text) {
    case "M3DBox": {
      const [x, y, z] = first.args.map(number);
      return { kind: "M3DBox", position: [x, y, z], properties: properties() };
    }
    case "M3DSceneAdd": {
      const box = lowerGeometryCommand(rest[0], scalar);
      if (box.kind !== "M3DBox") throw Error("Expected a procedural box");
      return { ...target, kind: "add", box };
    }
    case "M3DSceneSet":
      return { ...target, kind: "set", properties: properties() };
    case "M3DSceneHide":
    case "M3DSceneShow":
      return { ...target, kind: "setVisibility", visible: n.text === "M3DSceneShow" };
    case "M3DSelect":
      return { ...target, kind: "select" };
    default:
      throw new LanguageError("LANG004", "Unsupported Geometry command", n.span);
  }
}
