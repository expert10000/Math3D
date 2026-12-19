(* No evaluation of user text. The host supplies only Q coefficients and fixed selectors. *)
data = ImportString[Last[$ScriptCommandLine], "RawJSON"];
op = data["method"];
measureWorker = TrueQ[Lookup[data,"measureWorker",False]];
startTime = AbsoluteTime[];
emit[value_] := (Print[ExportString[If[measureWorker,
  <|"value"->value,"solveMs"->N[1000 (AbsoluteTime[]-startTime)]|>,value], "RawJSON", "Compact" -> True]]; Exit[0]);
If[op == "probe", emit[First[StringCases[$Version, RegularExpression["[0-9]+\\.[0-9]+(?:\\.[0-9]+){0,2}"], 1]]]];
integer[s_] := If[StringStartsQ[s, "-"], -FromDigits[StringDrop[s, 1]], FromDigits[s]];
q[s_] := Divide @@ PadRight[integer /@ StringSplit[s, "/"], 2, 1];
str[n_] := ToString[n, InputForm];
If[op == "linearCases",
  If[!TrueQ[Resolve[ForAll[{a,b,x}, Equivalent[a*x == b,
      (a != 0 && a*x == b) || (a == 0 && b == 0)]], Reals]] ||
      Solve[a*x == b, x] =!= {{x -> b/a}}, Exit[3]];
  emit[{
    <|"condition" -> "a \:2260 0","rank" -> 1,"augmentedRank" -> 1,"status" -> "unique","solution" -> "x = b/a"|>,
    <|"condition" -> "a = 0 and b = 0","rank" -> 0,"augmentedRank" -> 0,"status" -> "free","solution" -> "x \:2208 R"|>,
    <|"condition" -> "a = 0 and b \:2260 0","rank" -> 0,"augmentedRank" -> 1,"status" -> "inconsistent","solution" -> "\:2205"|>
  }]];
coeff[p_] := If[TrueQ[p == 0], {"0"}, str /@ CoefficientList[p, x]];
rows = Map[q, data["rows"], {2}];
If[op == "rowReduce", emit[Map[str,RowReduce[rows],{2}]]];
If[op == "rank", emit[str[MatrixRank[rows]]]];
If[op == "determinant", emit[str[Det[rows]]]];
If[op == "inverse", emit[Map[str, Inverse[rows], {2}]]];
p = FromDigits[Reverse[First[rows]], x];
If[op == "integral01", emit[str[Integrate[p, {x,0,1}]]]];
If[op == "solve",
  roots = Sort[DeleteDuplicates[Function[rule, RootReduce[x /. rule]] /@ Solve[p == 0, x, Reals]], Less];
  (* Dyadic open isolators. Refine until disjoint and separated from zero. *)
  isolate[t_] := Module[{d = 1024, lo, hi, mult},
    While[d <= 2^96,
      lo = (Floor[d*t]-1)/d; hi = (Ceiling[d*t]+1)/d;
      If[TrueQ[(t == 0 || lo > 0 || hi < 0) &&
          (And @@ ((# == t || Abs[#-t] > 4/d)& /@ roots))], Break[]];
      d *= 2];
    If[d > 2^96, Exit[4]];
    mult = SelectFirst[Range[Exponent[p,x]], Function[k, TrueQ[RootReduce[D[p,{x,k}] /. x -> t] != 0]]];
    If[!IntegerQ[mult], Exit[5]];
    <|"lower" -> str[lo],"upper" -> str[hi],"multiplicity" -> mult|>];
  selected = Select[Range[Length[roots]], Function[i, data["domain"] == "real" || TrueQ[roots[[i]] > 0]]];
  emit[<|"version" -> 1,"domain" -> data["domain"],"coefficients" -> coeff[p],
    "roots" -> (isolate /@ roots),"selected" -> (#-1& /@ selected)|>]];
assume = If[data["domain"] == "positive", x > 0, Element[x, Reals]];
outer = Lookup[data, "outer", ""];
If[outer == "sqrtSquare",
  reduced = If[op == "fullSimplify", FullSimplify[Sqrt[p^2], assume], Simplify[Sqrt[p^2], assume]];
  emit[Which[TrueQ[reduced == p], "identity", TrueQ[reduced == -p], "negate", True, "abs"]]];
If[MemberQ[{"sin", "cos", "exp"}, outer],
  {f, g, name} = Switch[outer, "sin", {Sin, Cos, "cos"}, "cos", {Cos, Sin, "sin"}, "exp", {Exp, Exp, "exp"}];
  emit[<|"factor" -> name, "multiplier" -> coeff[Cancel[D[f[p], x]/g[p]]]|>]];
answer = Switch[op,
  "rationalRoots", str /@ Select[Function[rule, x /. rule] /@ Solve[p == 0, x, Rationals], data["domain"] == "real" || # > 0 &],
  "derivativeGcd", With[{h = PolynomialGCD[p, D[p, x]]}, coeff[Expand[h/Last[CoefficientList[h, x]]]]],
  "differentiate", coeff[D[p, x]],
  "simplify", coeff[Simplify[p, assume]],
  "fullSimplify", coeff[FullSimplify[p, assume]],
  "expand", coeff[Expand[p]],
  "factor", With[{f = FactorList[Factor[p]]},
    Join[{{str[f[[1, 1]]]}}, Flatten[ConstantArray[coeff[First[#]], Last[#]] & /@ Rest[f], 1]]],
  "integrate", coeff[Integrate[p, x, Assumptions -> assume]],
  "limit", str[Limit[p, x -> 0, Direction -> "FromAbove"]],
  _, Exit[2]];
emit[answer];
