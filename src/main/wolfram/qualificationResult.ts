export function readWolframQualification(stdout: string) {
  const prefix = "MATH3D_D02 ";
  const lines = stdout.split(/\r?\n/).filter(line => line.startsWith(prefix));
  if (lines.length !== 1) throw Error("Missing or duplicate qualification result.");
  const data = JSON.parse(lines[0].slice(prefix.length)) as Record<string, unknown>;
  const field = (name: string) => {
    const value = data?.[name];
    if (typeof value !== "string" || !value.trim() || value.length > 2048) throw Error("Invalid " + name);
    return value;
  };
  if (field("arithmetic") !== "4" || field("largeInteger") !== (2n ** 80n + 1n).toString() ||
      data.primitiveVerified !== true || data.definiteVerified !== true ||
      field("definite").replace(/\s/g,"") !== "Pi/2" || field("primitive").includes("Integrate["))
    throw Error("Wolfram exact reference mismatch.");
  return { kernelVersion: field("kernelVersion"), kernelPath: field("kernelPath"), system: field("system"),
    arithmetic: field("arithmetic"), largeInteger: field("largeInteger"), primitive: field("primitive"),
    definite: field("definite"), primitiveVerified: true, definiteVerified: true };
}
