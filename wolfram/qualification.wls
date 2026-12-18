(* Development qualification only. No user expressions or project data. *)
ClearAll[x];
answer = TimeConstrained[Module[{primitive, definite},
  primitive = Integrate[Sin[x]^2, x];
  definite = Integrate[Sin[x]^2, {x, 0, Pi}];
  <|"kernelVersion" -> $Version, "kernelPath" -> First[$CommandLine],
    "system" -> $SystemID, "arithmetic" -> ToString[2 + 2, InputForm],
    "largeInteger" -> ToString[2^80 + 1, InputForm],
    "primitive" -> ToString[primitive, InputForm],
    "primitiveVerified" -> TrueQ[FullSimplify[D[primitive, x] == Sin[x]^2]],
    "definite" -> ToString[definite, InputForm],
    "definiteVerified" -> SameQ[definite, Pi/2]|>
], 20, $Aborted];
If[!AssociationQ[answer], Exit[3]];
Print["MATH3D_D02 " <> ExportString[answer, "RawJSON", "Compact" -> True]];
