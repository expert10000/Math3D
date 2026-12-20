import { curveTerms } from "./planeCurveEvidence";

const choose = (n: number, k: number) => {
  let r = 1n;
  for (let i = 1; i <= k; i++) r = (r * BigInt(n - i + 1)) / BigInt(i);
  return r;
};

function coordinate(v: number) {
  if (!Number.isInteger(v) || Math.abs(v) > 1000) throw Error("Use integer coordinates from −1000 to 1000.");
  return BigInt(v);
}

// Exact coefficients of F(a+u,b+v). Keep translation separate from the input coefficient cap.
export function translateCurve(source: string, a: number, b: number) {
  const x = coordinate(a), y = coordinate(b);
  const c = Array.from({ length: 9 }, () => Array<bigint>(9).fill(0n));
  for (const [m, n, k] of curveTerms(source))
    for (let i = 0; i <= m; i++)
      for (let j = 0; j <= n; j++)
        c[i][j] += BigInt(k) * choose(m,i) * choose(n,j) * x ** BigInt(m-i) * y ** BigInt(n-j);
  const terms = c.flatMap((row,i) => row.flatMap((v,j) => v ? [{ i, j, coefficient: String(v) }] : []));
  const order = Math.min(...terms.map(t => t.i + t.j));
  return { c, order, cone: terms.filter(t => t.i + t.j === order) };
}

function ratio(p: bigint, q: bigint) {
  let a = p < 0n ? -p : p, b = q < 0n ? -q : q;
  while (b) [a,b] = [b, a % b];
  if (q < 0n) a = -a;
  return String(p/a) + (q === a ? "" : "/" + String(q/a));
}

function tangentCone(c: bigint[][]) {
  // A u² + B uv + C v². C=0 contributes a vertical direction lost in a slope-only chart.
  const A = c[2][0], B = c[1][1], C = c[0][2], D = B*B - 4n*A*C;
  const lines: { label:string; dx:number; dy:number }[] = [];
  if (!C) {
    lines.push({ label:"vertical", dx:0, dy:1 });
    if (B) lines.push({ label:"slope " + ratio(-A,B), dx:1, dy:Number(-A)/Number(B) });
  } else if (D === 0n) {
    lines.push({ label:"slope " + ratio(-B,2n*C), dx:1, dy:Number(-B)/Number(2n*C) });
  } else if (D > 0n) {
    // Use the product of the roots to avoid cancellation in the small root.
    const s = B < 0n ? 1 : -1;
    const q = (Number(-B) + s*Math.sqrt(Number(D)))/2;
    for (const [sign,dy] of [[s,q/Number(C)],[-s,Number(A)/q]]) {
      lines.push({ label:"slope (" + (-B) + (sign > 0 ? " + " : " − ") + "√" + D + ")/(" + (2n*C) + ")", dx:1, dy });
    }
  }
  return { discriminant: String(D), lines,
    kind: D < 0n ? "Isolated real point" : D === 0n ? "Repeated tangent" : "Ordinary node" };
}

export function inspectPoint(source:string, x:number, y:number) {
  const { c, order, cone } = translateCurve(source,x,y);
  const common = { source, x, y, order, residual:String(c[0][0]), cone };
  if (!order) return { ...common, kind:"Off curve" as const };
  if (order > 2) return { ...common, kind:"Higher multiplicity" as const };
  if (order === 2) return { ...common, ...tangentCone(c) };
  const p = c[1][0], q = c[0][1], norm2 = p*p+q*q;
  const h = 2n*(c[2][0]*q*q-c[1][1]*p*q+c[0][2]*p*p);
  // Restrict F to the tangent through the point. All-zero restriction means a line component.
  let contact: number | null = null;
  for (let d=2; d<=8; d++) {
    let v=0n;
    for (let i=0; i<=d; i++) v+=c[i][d-i]*(-q)**BigInt(i)*p**BigInt(d-i);
    if (v) { contact=d; break; }
  }
  return { ...common, kind:"Regular point" as const, gradient:[String(p),String(q)],
    lines:[{label:p+" u + "+q+" v = 0",dx:Number(-q),dy:Number(p)}],
    contact, curvature:Number(h)/Number(norm2)**1.5,
    center:h ? [ratio(BigInt(x)*h-norm2*p,h),ratio(BigInt(y)*h-norm2*q,h)] : null };
}

export function pointReceipt(source:string, x:number, y:number) {
  return JSON.stringify({ format:"Math3D/implicit-point/1", result:inspectPoint(source,x,y) });
}
export function replayPoint(text:string, source:string) {
  if(text.length > 32768) throw Error("Point file too large.");
  const {result} = JSON.parse(text);
  if(result?.source!==source) throw Error("Select the original equation to replay this point.");
  const {x,y} = result;
  if(pointReceipt(source,x,y)!==text.trim()) throw Error("Point evidence differs from the native calculation.");
  return {x:x as number,y:y as number};
}
