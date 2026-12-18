(* Fixed closed solids with lengths in metres. *)
ClearAll[rho, theta, phi];
sphere = Volume[Ball[{0, 0, 0}, 2]];
torus = Integrate[rho (2 + rho Cos[theta]), {rho, 0, 1/2}, {theta, 0, 2 Pi}, {phi, 0, 2 Pi}];
coefficient[volume_, power_] := Module[{q = FullSimplify[volume/Pi^power]},
  If[!IntegerQ[Numerator[q]] || !IntegerQ[Denominator[q]], Exit[3]];
  {Numerator[q], Denominator[q], power}];
result = <|"version" -> 1, "provider" -> "wolfram", "unit" -> "m^3",
  "sphere" -> <|"radius" -> 2, "volume" -> coefficient[sphere, 1]|>,
  "torus" -> <|"major" -> 2, "minor" -> 0.5, "volume" -> coefficient[torus, 2]|>|>;
Print["MATH3D_SOLID " <> ExportString[result, "RawJSON", "Compact" -> True]];
