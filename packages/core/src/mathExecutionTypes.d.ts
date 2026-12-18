export type Provider = "native" | "sage" | "python" | "wolfram";
export type Method =
  | "differentiate" | "simplify" | "factor" | "rank" | "determinant" | "inverse"
  | "rationalRoots" | "derivativeGcd" | "quadrature" | "integrate" | "expand" | "limit"
  | "evaluate" | "eigenvalues" | "evaluate50" | "singularValues" | "root" | "minimum"
  | "interpolate" | "ode" | "fullSimplify" | "solve" | "linearCases" | "integral01" | "rowReduce";
export type Request = { method: Method; digits?: number; point?: string; outer?: "sin" | "cos" | "exp" | "sqrtSquare"; rows: string[][]; domain: "real" | "positive" };
