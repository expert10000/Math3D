import type { MathematicalAst, MathematicalNode } from "./mathematicalAst";
import { checkMathematicalPredicate, type MathematicalAssumptionContext, type MathematicalTruth } from "./mathematicalAssumptions";
import { compareExact, makeExactInteger, negateExact } from "./mathematicalExactArithmetic";

type Requirement = "nonzero" | "positive" | "nonnegative" | "branch" | "defined";
export type MathematicalObligation = Readonly<{
  role: "source-domain"; requirement: Requirement; truth: MathematicalTruth;
  path: readonly number[]; symbolId?: string;
}>;
export type MathematicalDefinedness = Readonly<{
  status: "defined" | "conditional" | "undefined"; obligations: readonly MathematicalObligation[];
}>;
const zero = makeExactInteger("0");
const exact = (n: MathematicalNode) => n.kind === "integer" || n.kind === "rational";

/** Inspect a validated tree. Paths point into the source (substituted tree for substitution).
 * Avoid copying potentially large denominator subtrees into every condition.
 */
export function inspectDefinedness(ast: MathematicalAst, context: MathematicalAssumptionContext): MathematicalDefinedness {
  const obligations: MathematicalObligation[] = [];
  const real = (n: MathematicalNode) => n.kind === "symbol" &&
    checkMathematicalPredicate(context, {kind:"domain",symbolId:n.id,domain:"real"}) === "true";
  function truth(n: MathematicalNode, requirement: Requirement): MathematicalTruth {
    if (requirement === "defined" || requirement === "branch") return "unknown";
    const relation = requirement === "nonzero" ? "neq" : requirement === "positive" ? "gt" : "ge";
    if (n.kind === "symbol")
      return checkMathematicalPredicate(context, {kind:"comparison",symbolId:n.id,relation,value:zero});
    if (exact(n)) {
      const c = compareExact(n, zero);
      return (relation === "neq" ? c !== 0 : relation === "gt" ? c > 0 : c >= 0) ? "true" : "false";
    }
    if (n.kind === "negate" && exact(n.operand)) return truth(negateExact(n.operand),requirement);
    if (n.kind === "constant" && (n.name !== "i" || relation === "neq")) return "true";
    if (n.kind === "power" && n.exponent.kind === "integer" && BigInt(n.exponent.value) > 0n) {
      if (relation === "neq") return truth(n.base, "nonzero");
      if (relation === "ge" && BigInt(n.exponent.value)%2n === 0n && real(n.base)) return "true";
    }
    if (n.kind === "multiply" && relation === "neq") {
      const parts = n.args.map(a => truth(a, requirement));
      return parts.includes("false") ? "false" : parts.includes("unknown") ? "unknown" : "true";
    }
    if (n.kind === "add" && n.args.length === 2) {
      const [x,b] = n.args;
      const offset = exact(b) ? b : b.kind === "negate" && exact(b.operand) ? negateExact(b.operand) : null;
      if (offset && x.kind === "symbol")
        return checkMathematicalPredicate(context, {kind:"comparison",symbolId:x.id,relation,value:negateExact(offset)});
      if (offset && exact(x)) {
        const c = compareExact(x,negateExact(offset));
        return (relation === "neq" ? c !== 0 : relation === "gt" ? c > 0 : c >= 0) ? "true" : "false";
      }
    }
    return "unknown";
  }
  function visit(n: MathematicalNode, path: number[]) {
    const require = (arg: MathematicalNode, index: number, requirement: Requirement) => {
      obligations.push(Object.freeze({ role:"source-domain", requirement, truth:truth(arg,requirement),
        path:Object.freeze([...path,index]), ...(arg.kind === "symbol" ? {symbolId:arg.id} : {}) }));
    };
    switch (n.kind) {
      case "divide": require(n.denominator,1,"nonzero"); visit(n.numerator,[...path,0]); visit(n.denominator,[...path,1]); break;
      case "power": {
        const e = n.exponent;
        if (e.kind === "integer") {
          if (BigInt(e.value) <= 0n) require(n.base,0,"nonzero");
        } else if (e.kind === "negate" && e.operand.kind === "integer" && BigInt(e.operand.value) >= 0n)
          require(n.base,0,"nonzero");
        else require(n.base,0,"defined");
        visit(n.base,[...path,0]); visit(e,[...path,1]); break;
      }
      case "call": {
        const arg = n.args[0];
        if (n.name === "sqrt" || ["ln","log2","log10"].includes(n.name)) {
          const realSquare = arg.kind === "power" && arg.exponent.kind === "integer" &&
            arg.exponent.value === "2" && real(arg.base);
          const isReal = real(arg) || realSquare || exact(arg) || (arg.kind === "negate" && exact(arg.operand));
          if (isReal) require(arg,0,n.name === "sqrt" ? "nonnegative" : "positive");
          else if (context.branchPolicy === "unspecified") require(arg,0,"branch");
          else if (n.name !== "sqrt") require(arg,0,"nonzero");
        } else if (!["abs","sin","cos","sinh","cosh","exp","atan","tanh"].includes(n.name))
          require(arg,0,"defined");
        n.args.forEach((v,i)=>visit(v,[...path,i])); break;
      }
      case "negate": visit(n.operand,[...path,0]); break;
      case "equation": visit(n.left,[...path,0]); visit(n.right,[...path,1]); break;
      case "list": case "multiply": case "add": n.args.forEach((v,i)=>visit(v,[...path,i])); break;
    }
  }
  visit(ast.root,[]);
  return Object.freeze({status:obligations.some(o=>o.truth==="false") ? "undefined" :
    obligations.some(o=>o.truth==="unknown") ? "conditional" : "defined", obligations:Object.freeze(obligations)});
}
