(* Fixed development fixtures. No text from the caller is evaluated. *)
ClearAll[x, y, z];
xyz = {x, y, z};
field = {-y, x, 0};
derivative = D[1/x, x];
gradient = Grad[x^2 + y^2 + z^2, xyz];
If[!TrueQ[FullSimplify[derivative == -1/x^2, Assumptions -> x != 0]] ||
   !TrueQ[gradient == 2 xyz], Exit[3]];
result = <|"version" -> 1, "provider" -> "wolfram", "domain" -> {-4,4},
  "derivative" -> <|"coefficient" -> Simplify[x^2 derivative], "power" -> -2, "exclude" -> {0}|>,
  "gradientDiagonal" -> MapThread[Coefficient, {gradient, xyz}],
  "divergence" -> Div[field, xyz], "curl" -> Curl[field, xyz]|>;
Print["MATH3D_FIELD " <> ExportString[result, "RawJSON", "Compact" -> True]];
