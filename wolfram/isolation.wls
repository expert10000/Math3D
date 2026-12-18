(* Development diagnostic. The owner cancels only after a live kernel has signalled readiness. *)
mode = Last[$ScriptCommandLine];
If[mode === "check",
  If[ValueQ[Global`math3dD04Sentinel] || $Assumptions =!= True || $MaxExtraPrecision === 137, Exit[4]];
  Print["MATH3D_FRESH " <> ToString[$ProcessID, InputForm]];
  Exit[0]
];
If[mode =!= "wait", Exit[2]];
readyFile = $ScriptCommandLine[[-2]];
If[FileNameTake[readyFile] =!= "kernel-ready.txt" || FileExistsQ[readyFile], Exit[2]];
Global`math3dD04Sentinel = 123;
$Assumptions = Global`math3dD04Variable > 0;
$MaxExtraPrecision = 137;
stream = OpenWrite[readyFile, CharacterEncoding -> "ASCII"];
WriteString[stream, ToString[$ProcessID, InputForm] <> "\n"];
Close[stream];
Pause[60];
Exit[5];
