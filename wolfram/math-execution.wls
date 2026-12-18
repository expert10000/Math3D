(* No evaluation of user text. The host supplies only Q coefficients and fixed selectors. *)
data = ImportString[Last[$ScriptCommandLine], "RawJSON"];
op = data["method"];
emit[value_] := (Print[ExportString[value, "RawJSON", "Compact" -> True]]; Exit[0]);
If[op == "probe", emit[First[StringCases[$Version, RegularExpression["[0-9]+\\.[0-9]+(?:\\.[0-9]+){0,2}"], 1]]]];
integer[s_] := If[StringStartsQ[s, "-"], -FromDigits[StringDrop[s, 1]], FromDigits[s]];
q[s_] := Divide @@ PadRight[integer /@ StringSplit[s, "/"], 2, 1];
str[n_] := ToString[n, InputForm];
coeff[p_] := If[TrueQ[p == 0], {"0"}, str /@ CoefficientList[p, x]];
rows = Map[q, data["rows"], {2}];
If[op == "rank", emit[str[MatrixRank[rows]]]];
If[op == "determinant", emit[str[Det[rows]]]];
If[op == "inverse", emit[Map[str, Inverse[rows], {2}]]];
p = FromDigits[Reverse[First[rows]], x];
assume = If[data["domain"] == "positive", x > 0, Element[x, Reals]];
outer = Lookup[data, "outer", ""];
If[outer == "sqrtSquare",
  reduced = If[op == "fullSimplify", FullSimplify[Sqrt[p^2], assume], Simplify[Sqrt[p^2], assume]];
  emit[Which[TrueQ[reduced == p], "identity", TrueQ[reduced == -p], "negate", True, "abs"]]];
If[MemberQ[{"sin", "cos", "exp"}, outer],
  {f, g, name} = Switch[outer, "sin", {Sin, Cos, "cos"}, "cos", {Cos, Sin, "sin"}, "exp", {Exp, Exp, "exp"}];
  emit[<|"factor" -> name, "multiplier" -> coeff[Cancel[D[f[p], x]/g[p]]]|>]];
answer = Switch[op,
  "rationalRoots", str /@ Select[x /. Solve[p == 0, x, Rationals], data["domain"] == "real" || # > 0 &],
  "derivativeGcd", With[{h = PolynomialGCD[p, D[p, x]]}, coeff[Expand[h/Last[CoefficientList[h, x]]]]],
  "differentiate", coeff[D[p, x]],
  "simplify", coeff[Simplify[p, assume]],
  "fullSimplify", coeff[FullSimplify[p, assume]],
  "expand", coeff[Expand[p]],
  "factor", With[{f = FactorList[Factor[p]]},
    Join[{{str[f[[1, 1]]]}}, Flatten[ConstantArray[coeff[First[#]], Last[#]] & /@ Rest[f], 1]]],
  "integrate", coeff[Integrate[p, x, Assumptions -> assume]],
  "limit", str[Limit[p, x -> 0, Direction -> "FromAbove"]],
  "solve", str /@ (x /. Solve[p == 0 && assume, x, Reals]),
  _, Exit[2]];
emit[answer];
