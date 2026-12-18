import type { MathematicalOperation } from "./mathematicalAst";

export const NATIVE_MATHEMATICAL_BACKEND_ID = "math3d-native-math" as const;
export const NATIVE_MATHEMATICAL_BACKEND_VERSION = "1" as const;
export type NativeMathematicalOperationId = MathematicalOperation["type"];

/** Small, bounded in-process profile. Larger jobs need a qualified worker route. */
const limits = Object.freeze({ maxInputBytes: 32 * 1024, maxOutputBytes: 256 * 1024,
  maxMemoryBytes: 8 * 1024 * 1024, maxWorkUnits: 8192 });
export const NATIVE_MATHEMATICAL_OPERATIONS = Object.freeze([
  Object.freeze({ id: "math.symbolic.differentiate", title: "Native symbolic differentiation",
    method: "exact", algorithm: "bounded-real-derivative", ...limits }),
  Object.freeze({ id: "math.symbolic.simplify", title: "Native symbolic simplification",
    method: "exact", algorithm: "bounded-exact-rewrite", ...limits }),
  Object.freeze({ id: "math.numeric.evaluate", title: "Native real numerical evaluation",
    method: "numerical", algorithm: "bounded-real-binary64", ...limits, maxWorkUnits: 4096 }),
] as const satisfies readonly Readonly<{ id: NativeMathematicalOperationId; title: string;
  method: "exact" | "numerical"; algorithm: string; maxInputBytes: number; maxOutputBytes: number;
  maxMemoryBytes: number; maxWorkUnits: number }>[]);

export type NativeMathematicalOperationDefinition = typeof NATIVE_MATHEMATICAL_OPERATIONS[number];
export const getNativeMathematicalOperation = (id: string): NativeMathematicalOperationDefinition | null =>
  NATIVE_MATHEMATICAL_OPERATIONS.find(operation => operation.id === id) ?? null;

