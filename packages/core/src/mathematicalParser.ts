import { MATHEMATICAL_AST_LIMITS as L, MATHEMATICAL_FUNCTIONS, validateMathematicalAst,
  type MathematicalAst, type MathematicalNode, type MathematicalSymbol, type MathematicalCallName, mathematicalCallArity } from "./mathematicalAst";
import { makeExactInteger, makeExactRational } from "./mathematicalExactArithmetic";

export type MathematicalSourceSpan = Readonly<{ start: number; end: number }>;
export type MathematicalParseDiagnostic = Readonly<{ code: "syntax" | "scope" | "limit"; message: string; span: MathematicalSourceSpan }>;
export type MathematicalParseResult =
  | Readonly<{ ok: true; ast: MathematicalAst; spans: readonly Readonly<{ path: string; span: MathematicalSourceSpan }>[] }>
  | Readonly<{ ok: false; diagnostic: MathematicalParseDiagnostic }>;
const functions = new Set<string>(MATHEMATICAL_FUNCTIONS);
const constants = new Set(["pi", "e", "i"]);
const constructors = new Set(["integer", "rational", "decimal", "symbol", "add", "multiply"]);
const reserved = (s: string) => functions.has(s) || constants.has(s) || constructors.has(s);
type Token = { text: string; kind: "number" | "name" | "punct" | "end"; start: number; end: number };
class ParseError extends Error {
  readonly diagnostic: MathematicalParseDiagnostic;
  constructor(diagnostic: MathematicalParseDiagnostic) { super(diagnostic.message); this.diagnostic=diagnostic; }
}
function fail(code: MathematicalParseDiagnostic["code"], message: string, span: MathematicalSourceSpan): never {
  throw new ParseError(Object.freeze({ code, message, span: Object.freeze({ start: span.start, end: span.end }) }));
}
const numPattern = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const namePattern = /^[A-Za-z][A-Za-z0-9_]*/;
const span = (start: number, end: number) => ({ start, end });
function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    if (/\s/.test(source[i])) { i++; continue; }
    const start = i, ch = source[i];
    const rest = source.slice(i);
    const number = /^[0-9.]$/.test(ch) ? numPattern.exec(rest)?.[0] : undefined;
    const name = /^[A-Za-z]$/.test(ch) ? namePattern.exec(rest)?.[0] : undefined;
    let kind: Token["kind"], value: string;
    if (number) { kind = "number"; value = number; }
    else if (name) { kind = "name"; value = name; }
    else if ("+-*/^=(),[]²³−×÷".includes(ch)) { kind = "punct"; value = ch; }
    else return fail("syntax", "Unexpected character.", span(i, i + 1));
    i += value.length;
    const normalized = value === "−" ? "-" : value === "×" ? "*" : value === "÷" ? "/" : value;
    tokens.push({ kind, text: normalized, start, end: i });
    if (tokens.length > L.maxNodes * 10) fail("limit", "Too many tokens.", span(start, i));
  }
  tokens.push({ kind:"end", text:"", start:i, end:i });
  return tokens;
}
/** Decimal/scientific lexemes are approximate, but normalized without Number rounding. */
function decimalText(text: string, at: MathematicalSourceSpan): string {
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [mantissa, exponent = "0"] = unsigned.toLowerCase().split("e");
  if (exponent.length > 5 || Math.abs(Number(exponent)) > L.maxDigits) fail("limit", "Decimal exponent exceeds limit.", at);
  const [whole, fraction = ""] = mantissa.split(".");
  const digits = whole + fraction;
  if (digits.length > L.maxDigits) fail("limit", "Too many numeric digits.", at);
  const point = whole.length + Number(exponent);
  const expanded = point <= 0 ? "0." + "0".repeat(-point) + digits :
    point >= digits.length ? digits + "0".repeat(point - digits.length) : digits.slice(0,point) + "." + digits.slice(point);
  const [a,b = ""] = expanded.split(".");
  const normalized = (a.replace(/^0+(?=\d)/,"") || "0") + (b.replace(/0+$/,"") ? "."+b.replace(/0+$/,"") : "");
  if (normalized.replace(".","").length > L.maxDigits) fail("limit", "Decimal exceeds digit limit.", at);
  return negative && normalized !== "0" ? "-" + normalized : normalized;
}
function numeric(token: Token): MathematicalNode {
  if (token.text.length > L.maxDigits + 8) fail("limit", "Numeric literal exceeds digit limit.", token);
  if (!/[.eE]/.test(token.text)) {
    if (token.text.length > L.maxDigits) fail("limit", "Integer exceeds digit limit.", token);
    return makeExactInteger(token.text.replace(/^0+(?=\d)/,""));
  }
  return { kind:"decimal", value:decimalText(token.text,token) };
}
type Located = { node: MathematicalNode; span: MathematicalSourceSpan; children: readonly Located[] };
class Parser {
  private index = 0;
  private count = 0;
  private readonly tokens: readonly Token[];
  private readonly symbols: readonly MathematicalSymbol[];
  constructor(tokens: readonly Token[], symbols: readonly MathematicalSymbol[]) { this.tokens=tokens; this.symbols=symbols; }
  current() { return this.tokens[this.index]!; }
  take() { return this.tokens[this.index++]!; }
  accept(text: string) { if (this.current().text === text && this.current().kind !== "end") return this.take(); }
  expect(text: string) { return this.accept(text) ?? fail("syntax", "Expected '"+text+"'.",this.current()); }
  locate(node: MathematicalNode, start: number,end: number, children: readonly Located[] = []): Located {
    if (++this.count > L.maxNodes) fail("limit","Too many AST nodes.",span(start,end));
    return { node, span:span(start,end), children };
  }
  parse() { const n = this.equation(0); if (this.current().kind !== "end") fail("syntax","Unexpected trailing input.",this.current()); return n; }
  equation(depth: number): Located {
    const a = this.expression(0,depth);
    if (!this.accept("=")) return a;
    const b = this.expression(0,depth+1);
    return this.locate({kind:"equation",left:a.node,right:b.node},a.span.start,b.span.end,[a,b]);
  }
  signedNumber(): Token {
    const minus = this.accept("-");
    const t = this.take();
    if (t.kind !== "number") fail("syntax","Expected numeric literal.",t);
    return minus ? { ...t, text:"-"+t.text,start:minus.start } : t;
  }
  integerToken(): string {
    const t = this.signedNumber();
    if (!/^-?\d+$/.test(t.text)) fail("syntax","Expected integer literal.",t);
    if (t.text.replace("-","").length > L.maxDigits) fail("limit","Integer exceeds digit limit.",t);
    const value = BigInt(t.text).toString();
    return value;
  }
  sequence(close: string, depth: number): Located[] {
    const args: Located[] = [];
    if (this.current().text !== close) {
      do {
        if (args.length >= L.maxItems) fail("limit","Too many arguments.",this.current());
        args.push(this.equation(depth+1));
      } while (this.accept(","));
    }
    return args;
  }
  expression(min: number, depth: number): Located {
    if (depth >= L.maxDepth * 2 + 8) fail("limit","Expression nesting exceeds limit.",this.current());
    const t = this.take();
    let left: Located;
    if (t.kind === "number") left = this.locate(numeric(t),t.start,t.end);
    else if (t.text === "-" || t.text === "+") {
      const arg = this.expression(3,depth+1);
      left = t.text === "-" ? this.locate({kind:"negate",operand:arg.node},t.start,arg.span.end,[arg]) : {...arg,span:span(t.start,arg.span.end)};
    } else if (t.text === "(") {
      const arg = this.equation(depth+1), close = this.expect(")");
      left = {...arg,span:span(t.start,close.end)};
    } else if (t.text === "[") {
      const args = this.sequence("]",depth), end = this.expect("]").end;
      left = this.locate({kind:"list",args:args.map(a=>a.node)},t.start,end,args);
    } else if (t.kind === "name") {
      if (functions.has(t.text)) {
        this.expect("("); const arg=this.equation(depth+1),arity=mathematicalCallArity(t.text);
        let args:readonly [MathematicalNode]|readonly [MathematicalNode,MathematicalNode]=[arg.node],located=[arg];
        if(arity===2){this.expect(",");const b=this.equation(depth+1);args=[arg.node,b.node];located.push(b);}
        const close=this.expect(")");
        left=this.locate({kind:"call",name:t.text as MathematicalCallName,args},t.start,close.end,located);
      } else if (constructors.has(t.text)) {
        this.expect("(");
        if (t.text === "symbol") {
          const id = this.take();
          if (id.kind !== "name" || !this.symbols.some(s=>s.id===id.text)) fail("scope","Unknown symbol ID.",id);
          left = this.locate({kind:"symbol",id:id.text},t.start,this.expect(")").end);
        } else if (t.text === "add" || t.text === "multiply") {
          const args = this.sequence(")",depth), end = this.expect(")").end;
          if (args.length < 2) fail("syntax","Expected at least two arguments.",span(t.start,end));
          left = this.locate({kind:t.text,args:args.map(a=>a.node)},t.start,end,args);
        } else {
          let node: MathematicalNode;
          if (t.text === "integer") node = makeExactInteger(this.integerToken());
          else if (t.text === "decimal") { const tok = this.signedNumber(); node = {kind:"decimal",value:decimalText(tok.text,tok)}; }
          else {
            const n = this.integerToken(); this.expect(","); const d = this.integerToken();
            if (d === "0") fail("syntax","Rational denominator must be nonzero.",span(t.start,this.current().end));
            node = makeExactRational(n,d);
          }
          left = this.locate(node,t.start,this.expect(")").end);
        }
      } else if (constants.has(t.text)) left = this.locate({kind:"constant",name:t.text as "pi"|"e"|"i"},t.start,t.end);
      else {
        const symbol = this.symbols.find(s=>s.name===t.text);
        if (!symbol) return fail("scope","Unknown symbol or function '"+t.text+"'.",t);
        left = this.locate({kind:"symbol",id:symbol.id},t.start,t.end);
      }
    } else return fail("syntax","Expected expression.",t);

    while (true) {
      const next = this.current();
      if ((next.text === "²" || next.text === "³") && min <= 5) {
        this.take(); const e = this.locate(makeExactInteger(next.text === "²" ? "2" : "3"),next.start,next.end);
        left = this.locate({kind:"power",base:left.node,exponent:e.node},left.span.start,next.end,[left,e]); continue;
      }
      const implicit = next.kind === "name" || next.text === "(";
      const op = implicit ? "*" : next.text;
      const bp = op === "+" || op === "-" ? 1 : op === "*" || op === "/" ? 2 : op === "^" ? 4 : -1;
      if (bp < min) break;
      if (!implicit) this.take();
      const right = this.expression(op === "^" ? bp : bp+1,depth+1);
      let node: MathematicalNode, children = [left,right];
      if (op === "^") node = {kind:"power",base:left.node,exponent:right.node};
      else if (op === "/") node = {kind:"divide",numerator:left.node,denominator:right.node};
      else if (op === "-") {
        const neg = this.locate({kind:"negate",operand:right.node},next.start,right.span.end,[right]);
        node = {kind:"add",args:[left.node,neg.node]}; children=[left,neg];
      } else node = {kind:op === "+" ? "add" : "multiply",args:[left.node,right.node]};
      left = this.locate(node,left.span.start,right.span.end,children);
    }
    return left;
  }
}

/** Scope is explicit: IDs are not inferred from arbitrary source text. Spans are UTF-16 offsets. */
export function parseMathematicalExpression(source: string, symbols: readonly MathematicalSymbol[] = []): MathematicalParseResult {
  const end = typeof source === "string" ? source.length : 0;
  try {
    if (typeof source !== "string") fail("syntax","Expected expression text.",span(0,0));
    if (source.length > L.maxJsonLength) fail("limit","Expression text exceeds limit.",span(0,end));
    let scope: readonly MathematicalSymbol[];
    try { scope = validateMathematicalAst({schemaVersion:1,symbols,root:makeExactInteger("0")}).symbols; }
    catch { return fail("scope","Invalid symbol table.",span(0,0)); }
    const parsed = new Parser(tokenize(source),scope).parse();
    const ast = validateMathematicalAst({schemaVersion:1,symbols:scope,root:parsed.node});
    const spans: {path:string;span:MathematicalSourceSpan}[] = [];
    function visit(n: Located, path: string) {
      spans.push(Object.freeze({path,span:Object.freeze(n.span)}));
      n.children.forEach((c,i)=>visit(c,path+"/"+i));
    }
    visit(parsed,"root");
    return Object.freeze({ok:true,ast,spans:Object.freeze(spans)});
  } catch (e) {
    return Object.freeze({ok:false,diagnostic:e instanceof ParseError ? e.diagnostic :
      Object.freeze({code:"limit",message:"Expression exceeds portable AST or arithmetic limits.",span:Object.freeze(span(0,end))})});
  }
}

/** Canonical, fully parenthesized text preserves v1 node structure and literal exactness. */
export function formatMathematicalExpression(input: unknown): string {
  const ast = validateMathematicalAst(input);
  const print = (n: MathematicalNode): string => {
    switch(n.kind) {
      case "integer": return n.value.startsWith("-") ? "integer("+n.value+")" : n.value;
      case "decimal": return n.value.startsWith("-") || (!n.value.includes(".") && n.value.length === L.maxDigits) ? "decimal("+n.value+")" : n.value.includes(".") ? n.value : n.value+".0";
      case "rational": return "rational("+n.numerator+","+n.denominator+")";
      case "constant": return n.name;
      case "symbol": { const s=ast.symbols.find(s=>s.id===n.id)!; return reserved(s.name) ? "symbol("+s.id+")" : s.name; }
      case "negate": return "(-"+print(n.operand)+")";
      case "divide": return "("+print(n.numerator)+"/"+print(n.denominator)+")";
      case "power": return "("+print(n.base)+"^"+print(n.exponent)+")";
      case "equation": return "("+print(n.left)+"="+print(n.right)+")";
      case "call": return n.name+"("+n.args.map(print).join(",")+")";
      case "list": return "["+n.args.map(print).join(",")+"]";
      case "add": case "multiply": return n.args.length === 2 ? "("+n.args.map(print).join(n.kind==="add"?"+":"*")+")" : n.kind+"("+n.args.map(print).join(",")+")";
    }
  };
  return print(ast.root);
}

/** Display-only LaTeX; symbol names are validated ASCII and escaped, never raw TeX input. */
export function formatMathematicalLatex(input: unknown): string {
  const ast=validateMathematicalAst(input);
  const wrap=(s:string)=>"\\left("+s+"\\right)";
  const print=(n:MathematicalNode):string=>{
    switch(n.kind){
      case "integer": case "decimal": return n.value;
      case "rational": return "\\frac{"+n.numerator+"}{"+n.denominator+"}";
      case "symbol": {const s=ast.symbols.find(s=>s.id===n.id)!.name; return s.length===1?s:"\\mathrm{"+s.replace(/_/g,"\\_")+"}";}
      case "constant": return n.name==="pi"?"\\pi":n.name;
      case "negate": return "-"+wrap(print(n.operand));
      case "add": return wrap(n.args.map(print).join("+"));
      case "multiply": return wrap(n.args.map(print).join("\\cdot "));
      case "divide": return "\\frac{"+print(n.numerator)+"}{"+print(n.denominator)+"}";
      case "power": return "{"+wrap(print(n.base))+"}^{"+print(n.exponent)+"}";
      case "equation": return wrap(print(n.left)+"="+print(n.right));
      case "list": return "\\left["+n.args.map(print).join(",")+"\\right]";
      case "call": {const a=n.args.map(print).join(","); return n.name==="sqrt"?"\\sqrt{"+a+"}":n.name==="abs"?"\\left|"+a+"\\right|":
        (n.name==="log10"?"\\log_{10}":n.name==="log2"?"\\log_{2}":"\\operatorname{"+n.name+"}")+wrap(a);}
    }
  };
  return print(ast.root);
}
