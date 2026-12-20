/** UTF-16 offsets match selectionStart. Lines and columns start at one, ends are exclusive. */
export type LanguageSpan = { start: number; end: number; line: number; column: number };
export type SyntaxNode = {
  kind:
    | "integer"
    | "decimal"
    | "string"
    | "symbol"
    | "list"
    | "call"
    | "group"
    | "binary"
    | "unary"
    | "program";
  text: string;
  span: LanguageSpan;
  args: SyntaxNode[];
};
export type LanguageCode =
  | "LANG001"
  | "LANG002"
  | "LANG003"
  | "LANG004"
  | "LANG005"
  | "LANG006"
  | "LANG007"
  | "LANG008"
  | "LANG009"
  | "LANG010";
export class LanguageError extends Error {
  readonly code: LanguageCode;
  readonly span: LanguageSpan;
  constructor(code: LanguageCode, message: string, span: LanguageSpan) {
    super(code + " at " + span.line + ":" + span.column + " · " + message);
    this.code = code;
    this.span = span;
  }
}
export const syntaxLimits = Object.freeze({ characters: 4096, tokens: 768, depth: 48 });
type Token = LanguageSpan & {
  text: string;
  kind: "symbol" | "integer" | "decimal" | "string" | "operator" | "end";
};
const priority: Record<string, number> = {
  "=": 0,
  ":=": 0,
  "/.": 1,
  "->": 2,
  ":>": 2,
  "==": 3,
  ">": 3,
  "<": 3,
  ">=": 3,
  "<=": 3,
  "+": 4,
  "-": 4,
  "*": 5,
  "/": 5,
  ".": 6,
  "^": 7,
};
const atStart = { start: 0, end: 0, line: 1, column: 1 };
export function parseLanguage(source: string) {
  if (typeof source !== "string" || source.length > syntaxLimits.characters)
    throw new LanguageError("LANG010", "Source exceeds 4096 characters", atStart);
  let offset = 0,
    line = 1,
    column = 1;
  const mark = () => ({ start: offset, line, column });
  function advance() {
    const c = source[offset++];
    if (c === "\r") {
      if (source[offset] === "\n") offset++;
      line++;
      column = 1;
    } else if (c === "\n") {
      line++;
      column = 1;
    } else column++;
  }
  const tokens: Token[] = [],
    comments: LanguageSpan[] = [];
  const lex =
    /[a-zA-Z][a-zA-Z0-9]*|\d+(?:\.\d+)?|\.\d+|\/\.(?!\d)|->|:>|:=|==|>=|<=|_(?!_)|[.,;+\-*/^=<>()[\]{}]/y;
  while (offset < source.length) {
    const begin = mark();
    if (/\s/.test(source[offset])) {
      advance();
      continue;
    }
    if (source.startsWith("(*", offset)) {
      let depth = 0;
      do {
        if (source.startsWith("(*", offset)) {
          advance();
          advance();
          if (++depth > syntaxLimits.depth)
            throw new LanguageError("LANG010", "Comment depth exceeded", { ...begin, end: offset });
        } else if (source.startsWith("*)", offset)) {
          advance();
          advance();
          depth--;
        } else advance();
      } while (depth && offset < source.length);
      if (depth) throw new LanguageError("LANG001", "Unclosed comment", { ...begin, end: offset });
      comments.push({ ...begin, end: offset });
      continue;
    }
    if (tokens.length >= syntaxLimits.tokens)
      throw new LanguageError("LANG010", "Token limit exceeded", { ...begin, end: offset });
    let kind: Token["kind"];
    if (source[offset] === '"') {
      advance();
      while (offset < source.length && source[offset] !== '"') {
        if (source[offset] === "\\") {
          advance();
          if (offset === source.length || !'"\\nrt'.includes(source[offset]))
            throw new LanguageError("LANG001", "Invalid string escape", { ...begin, end: offset });
        }
        advance();
      }
      if (offset === source.length)
        throw new LanguageError("LANG001", "Unclosed string", { ...begin, end: offset });
      advance();
      kind = "string";
    } else {
      lex.lastIndex = offset;
      const t = lex.exec(source)?.[0];
      if (!t)
        throw new LanguageError(source[offset] === "_" ? "LANG004" : "LANG001", "Unsupported token", {
          ...begin,
          end: offset + 1,
        });
      kind = /^[A-Za-z]/.test(t)
        ? "symbol"
        : /^\d|^\.\d/.test(t)
          ? t.includes(".")
            ? "decimal"
            : "integer"
          : "operator";
      column += t.length;
      offset += t.length;
    }
    tokens.push({ ...begin, end: offset, text: source.slice(begin.start, offset), kind });
  }
  const eof: Token = { ...mark(), end: offset, text: "", kind: "end" };
  let pos = 0;
  const current = () => tokens[pos] ?? eof,
    take = () => tokens[pos++] ?? eof;
  function expect(text: string) {
    if (current().text !== text) throw new LanguageError("LANG001", "Expected " + text, current());
    return take();
  }
  function node(
    kind: SyntaxNode["kind"],
    text: string,
    start: LanguageSpan,
    args: SyntaxNode[] = [],
  ): SyntaxNode {
    return {
      kind,
      text,
      span: { start: start.start, line: start.line, column: start.column, end: tokens[pos - 1].end },
      args,
    };
  }
  const implicit = new Set<number>();
  function expression(min: number, depth: number): SyntaxNode {
    if (depth > syntaxLimits.depth)
      throw new LanguageError("LANG010", "Expression depth exceeded", current());
    const first = take();
    let left: SyntaxNode;
    if (first.text === "-" || first.text === "+")
      left = node("unary", first.text, first, [expression(7, depth + 1)]);
    else if (first.text === "(") {
      const arg = expression(0, depth + 1);
      expect(")");
      left = node("group", "()", first, [arg]);
    } else if (
      first.text === "{" ||
      (first.kind === "symbol" && current().text === "[" && tokens[pos + 1]?.text !== "[")
    ) {
      const list = first.text === "{",
        end = list ? "}" : "]";
      if (!list) take();
      const args: SyntaxNode[] = [];
      if (current().text !== end) {
        args.push(expression(0, depth + 1));
        while (current().text === ",") {
          take();
          args.push(expression(0, depth + 1));
        }
      }
      expect(end);
      left = node(list ? "list" : "call", list ? "List" : first.text, first, args);
    } else if (first.text === "_" || (first.kind === "symbol" && current().text === "_")) {
      const blank = first.text === "_" ? first : take();
      const type = current();
      const args =
        type.kind === "symbol" && type.start === blank.end ? [node("symbol", take().text, type)] : [];
      const pattern = node("call", "Blank", blank, args);
      left =
        first === blank
          ? pattern
          : node("call", "Pattern", first, [
              { kind: "symbol", text: first.text, span: first, args: [] },
              pattern,
            ]);
    } else if (first.kind === "end" || first.kind === "operator")
      throw new LanguageError("LANG001", "Expected expression", first);
    else left = node(first.kind, first.text, first);
    while (true) {
      const next = current();
      if (next.text === "[" && tokens[pos + 1]?.text === "[") {
        take();
        take();
        const index = expression(0, depth + 1);
        expect("]");
        expect("]");
        left = node("call", "Part", left.span, [left, index]);
        continue;
      }
      const product = next.kind === "symbol" || next.text === "(" || next.text === "{";
      const op = product ? "*" : next.text;
      const p = Object.hasOwn(priority, op) ? priority[op] : -1;
      if (p < min) break;
      if (product) implicit.add(next.start);
      else take();
      const right = expression(p + (["^", "=", "->", ":>", ":="].includes(op) ? 0 : 1), depth + 1);
      left = node("binary", op, left.span, [left, right]);
    }
    return left;
  }
  const statements: SyntaxNode[] = [];
  let suppressed = false;
  do {
    statements.push(expression(0, 1));
    suppressed = current().text === ";";
    if (!suppressed) break;
    take();
  } while (current().kind !== "end");
  if (current().kind !== "end") throw new LanguageError("LANG001", "Unexpected token", current());
  const root = node("program", suppressed ? ";" : "", statements[0].span, statements);
  // Left-associated chains must also fit the budget before lowering or traversal.
  const stack = [{ n: root, d: 0 }];
  while (stack.length) {
    const { n, d } = stack.pop()!;
    if (d > syntaxLimits.depth) throw new LanguageError("LANG010", "Expression depth exceeded", n.span);
    for (const child of n.args) stack.push({ n: child, d: d + 1 });
  }
  const normalized = tokens.map((t) => (implicit.has(t.start) ? "* " : "") + t.text).join(" ");
  return { source, root, comments, tokens, normalized, suppressed };
}

/** Command bar and strict exports must fit one atomic session program. */
export function parseSessionProgram(source: string) {
  const parsed = parseLanguage(source);
  if (source.length > 1024 || parsed.tokens.length > 256)
    throw new LanguageError("LANG010", "Use at most 1024 characters and 256 tokens", parsed.root.span);
  return parsed;
}
