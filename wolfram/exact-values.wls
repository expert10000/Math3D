(* Fixed development comparison only. No source, file names or symbols from the caller. *)
ClearAll[x, encodeQ, encodeRoot, expression];
encodeQ[n_Integer] := <|"kind" -> "integer", "value" -> ToString[n, InputForm]|>;
encodeQ[n_Rational] := <|"kind" -> "rational", "numerator" -> ToString[Numerator[n], InputForm],
  "denominator" -> ToString[Denominator[n], InputForm]|>;
symbolDeclaration = <|"id" -> "x", "name" -> "x"|>;
symbolNode = <|"kind" -> "symbol", "id" -> "x"|>;
encodeRoot[r_] := Module[{p = MinimalPolynomial[r, x], terms},
  terms = Table[<|"exponent" -> k, "coefficient" -> encodeQ[Coefficient[p, x, k]]|>,
    {k, Reverse[Select[Range[0, Exponent[p, x]], Coefficient[p, x, #] != 0 &]]}];
  <|"kind" -> "algebraic-real", "version" -> 1, "polynomial" -> <|"schemaVersion" -> 1,
    "variable" -> symbolDeclaration, "domain" -> "Q", "terms" -> terms|>,
    "lower" -> encodeQ[Floor[r]], "upper" -> encodeQ[Ceiling[r]]|>];
expression[node_, condition_] := <|"kind" -> "expression", "conditions" -> {condition},
  "expression" -> <|"schemaVersion" -> 1, "symbols" -> {symbolDeclaration}, "root" -> node|>|>;

roots = Sort[x /. Solve[x^2 == 2, x, Reals], Less];
branch = FullSimplify[Sqrt[x^2], Assumptions -> Element[x, Reals]];
den = x - 1;
reduced = Cancel[(x^2 - 1)/den];
excluded = x /. First[Solve[den == 0, x, Reals]];
If[Length[roots] != 2 || branch =!= Abs[x] || reduced =!= 1 + x, Exit[3]];
coeffs = CoefficientList[D[1 - 4 x + x^3, x], x];
answer = <|"version" -> 1, "provider" -> "wolfram", "values" -> <|
  "half" -> encodeQ[1/3 + 1/6], "large" -> encodeQ[(2^80 + 1)/7],
  "negative" -> encodeRoot[First[roots]], "positive" -> encodeRoot[Last[roots]],
  "inverse" -> <|"kind" -> "matrix", "rows" -> Map[encodeQ, Inverse[{{2,1},{1,2}}], {2}]|>,
  "branch" -> expression[<|"kind" -> "call", "name" -> "abs", "args" -> {symbolNode}|>,
    <|"kind" -> "domain", "symbolId" -> "x", "domain" -> "real"|>],
  "reduced" -> expression[<|"kind" -> "add", "args" -> {symbolNode, encodeQ[Coefficient[reduced,x,0]]}|>,
    <|"kind" -> "comparison", "symbolId" -> "x", "relation" -> "neq", "value" -> encodeQ[excluded]|>],
  "derivative" -> <|"kind" -> "tensor", "shape" -> Dimensions[coeffs], "values" -> (encodeQ /@ coeffs)|>
|>|>;
Print["MATH3D_VALUES " <> ExportString[answer, "RawJSON", "Compact" -> True]];
