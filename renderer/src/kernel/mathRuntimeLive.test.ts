// @vitest-environment node
import { it } from "vitest";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defaults, executeMath, local } from "./mathRuntime";
import { parseOperation } from "./mathProviders";
import { capabilities, matrixMethod, supported, type MathBridge } from "../../../src/shared/mathExecution";

it.skipIf(!process.env.MATH3D_SCIENTIFIC_PYTHON)("executes every Python operation through F08 and compares shared Native results", async () => {
  const worker = fileURLToPath(new URL("../../../services/math-execution/python_worker.py", import.meta.url));
  const invoke = (request: unknown) => JSON.parse(execFileSync(process.env.MATH3D_SCIENTIFIC_PYTHON!,
    ["-I", worker], { input: JSON.stringify(request), encoding: "utf8", timeout: 30000 }));
  const python = { version: invoke({ method: "probe" }), available: true };
  const bridge: MathBridge = { probe: async () => python, cancel: async () => {},
    run: async (_, _id, request) => invoke(request) };
  for (const method of capabilities.python) {
    const input = parseOperation(matrixMethod(method) ? "1/2 1; 1 3" : "(x^2-1)/2", method, "real");
    const verify = supported("native", method);
    const result = await executeMath(input, { ...defaults, provider: "python", verify },
      { ...local, python }, bridge, new AbortController().signal);
    assert.equal(result.primary.backendId, "python");
    assert.equal(result.verified, verify ? true : null, method);
  }
  for (const expr of ["sin(x^2)", "cos(x^2)", "exp(x^2)", "sqrt(x^2)"]) {
    for (const domain of ["real","positive"] as const) {
      const input = parseOperation(expr, expr.startsWith("sqrt") ? "simplify" : "differentiate", domain);
      const result = await executeMath(input, { ...defaults, provider: "python", verify:true },
        { ...local, python }, bridge, new AbortController().signal);
      assert.equal(result.verified, true, expr + " " + domain);
    }
  }
}, 180000);
