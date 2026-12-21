import { parseGraph2DExpression, type Graph2DExpressionNode } from "@math3d/core";
type Term = [number, number, number];
export function validTerms(a: unknown): a is Term[] {
  return (
    Array.isArray(a) &&
    a.length > 0 &&
    a.length <= 45 &&
    a.every(
      (t, i) =>
        Array.isArray(t) &&
        t.length === 3 &&
        t.every(Number.isSafeInteger) &&
        t[0] >= 0 &&
        t[1] >= 0 &&
        t[0] + t[1] <= 8 &&
        t[2] !== 0 &&
        Math.abs(t[2]) <= 1000000 &&
        (!i || a[i - 1][0] * 10 + a[i - 1][1] < t[0] * 10 + t[1]),
    )
  );
}
function collect(a: Term[]): Term[] {
  const map = new Map<number, Term>();
  for (const [x, y, c] of a) {
    if (x + y > 8 || !Number.isSafeInteger(c) || Math.abs(c) > 1e6)
      throw Error("Curve exceeds degree 8 or coefficient limit");
    const k = x * 10 + y,
      sum = (map.get(k)?.[2] ?? 0) + c;
    if (Math.abs(sum) > 1e6) throw Error("Coefficient limit");
    if (sum) map.set(k, [x, y, sum]);
    else map.delete(k);
  }
  return [...map.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
const product = (a: Term[], b: Term[]) =>
  collect(a.flatMap(([x, y, c]) => b.map(([i, j, d]): Term => [x + i, y + j, c * d])));
export function curveTerms(source: string) {
  const parsed = parseGraph2DExpression(source, ["x", "y"]);
  if (!parsed.ok) throw Error("Expected polynomial in x and y");
  function read(n: Graph2DExpressionNode): Term[] {
    if (n.kind === "number" && /^\d+$/.test(source.slice(n.span.start, n.span.end)))
      return collect([[0, 0, n.value]]);
    if (n.kind === "symbol" && ["x", "y"].includes(n.name)) return n.name === "x" ? [[1, 0, 1]] : [[0, 1, 1]];
    if (n.kind === "unary") return product([[0, 0, n.operator === "-" ? -1 : 1]], read(n.operand));
    if (n.kind === "binary") {
      const a = read(n.left);
      if (
        n.operator === "^" &&
        n.right.kind === "number" &&
        Number.isInteger(n.right.value) &&
        n.right.value >= 1 &&
        n.right.value <= 8
      ) {
        let p = a;
        for (let i = 1; i < n.right.value; i++) p = product(p, a);
        return p;
      }
      const b = read(n.right);
      if (n.operator === "*") return product(a, b);
      if (n.operator === "+" || n.operator === "-")
        return collect([...a, ...b.map(([x, y, c]): Term => [x, y, n.operator === "-" ? -c : c])]);
    }
    throw Error("Only integer polynomials in x and y up to degree 8");
  }
  const terms = read(parsed.ast.root);
  if (!validTerms(terms)) throw Error("Expected nonzero bounded polynomial");
  return terms;
}
export function localCone(terms: Term[]) {
  if (!validTerms(terms)) throw Error("Malformed coefficients");
  const multiplicity = Math.min(...terms.map(([x, y]) => x + y));
  return {
    singular: multiplicity >= 2,
    multiplicity,
    cone: terms.filter(([x, y]) => x + y === multiplicity),
  };
}
