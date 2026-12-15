import { solveNumericLinearSystem, type NumericLinearOptions, type NumericSystemResult } from "./mathematicalNumericLinearAlgebra";
import { validateExactMathematicalMatrix, validateExactMathematicalVector, solveMathematicalLinearSystem,
  type MathematicalExactMatrix, type MathematicalExactVector, type MathematicalLinearSystemSolution } from "./mathematicalLinearAlgebra";
import type { MathematicalExactValue } from "./mathematicalExactArithmetic";

export type NumericLinearReferenceResult = Readonly<{
  status: "compared" | "unavailable"; reason: string;
  numeric: NumericSystemResult | null; exactStatus: MathematicalLinearSystemSolution["status"] | null;
  exactSolution: MathematicalExactVector | null; maximumAbsoluteDifference: number | null;
  comparisonPrecision: "binary64";
}>;
function toNumber(value: MathematicalExactValue) {
  const numerator = Number(value.kind === "integer" ? value.value : value.numerator);
  const denominator = Number(value.kind === "integer" ? "1" : value.denominator);
  const result = numerator / denominator;
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || !Number.isFinite(result) || (result === 0 && numerator !== 0))
    throw new RangeError("Exact value cannot be safely converted within the bounded binary64 reference subset.");
  return result;
}
/** Opt-in B06 reference from genuinely exact inputs; never infers rational coefficients from rounded floats.
 * The difference includes both input conversion and solve error, and is itself binary64.
 */
export function compareNumericLinearSystemWithExact(matrix: MathematicalExactMatrix, rhs: MathematicalExactVector, options: NumericLinearOptions = {}): NumericLinearReferenceResult {
  const base = { comparisonPrecision: "binary64" as const, maximumAbsoluteDifference: null, exactSolution: null, exactStatus: null, numeric: null };
  let reference: MathematicalLinearSystemSolution | null = null, numeric: NumericSystemResult | null = null;
  try {
    const a=validateExactMathematicalMatrix(matrix), b=validateExactMathematicalVector(rhs);
    if(a.type.rows!==a.type.columns||b.type.length!==a.type.rows)return {...base,status:"unavailable",reason:"square-system-required"};
    if(options.signal?.aborted||options.shouldCancel?.()||(options.deadlineMs!==undefined&&Date.now()>=options.deadlineMs))
      return {...base,status:"unavailable",reason:"cancelled-or-deadline"};
    numeric=solveNumericLinearSystem(a.values.map(row=>row.map(toNumber)),b.values.map(toNumber),options);
    if(numeric.status!=="value"&&numeric.status!=="near-singular")return {...base,numeric,status:"unavailable",reason:"numeric-"+numeric.status};
    // B06 has its own hard work/trace bounds. Do not start it after cancellation or deadline.
    if(options.signal?.aborted||options.shouldCancel?.()||(options.deadlineMs!==undefined&&Date.now()>=options.deadlineMs))
      return {...base,numeric,status:"unavailable",reason:"cancelled-or-deadline"};
    reference=solveMathematicalLinearSystem(a,b,{maxWork:50000});
    if(reference.status!=="unique"||!reference.particular||!numeric.solution)
      return {...base,numeric,exactStatus:reference.status,status:"unavailable",reason:"unique-exact-reference-required"};
    if(options.signal?.aborted||options.shouldCancel?.()||(options.deadlineMs!==undefined&&Date.now()>=options.deadlineMs))
      return {...base,numeric,exactStatus:reference.status,status:"unavailable",reason:"cancelled-or-deadline"};
    const max=Math.max(...reference.particular.values.map((v,i)=>Math.abs(toNumber(v)-numeric!.solution![i])));
    return {...base,status:Number.isFinite(max)?"compared":"unavailable",reason:Number.isFinite(max)?"exact-input-reference":"difference-overflow",
      numeric,exactStatus:reference.status,exactSolution:reference.particular,maximumAbsoluteDifference:Number.isFinite(max)?max:null};
  }catch{return {...base,numeric,exactStatus:reference?.status??null,status:"unavailable",reason:"exact-reference-outside-supported-subset"};}
}
