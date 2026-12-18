import React from "react";
import type { Check } from "../kernel/mathVerification";

export function MathCheck({ result }: { result: Check }) {
  return <div aria-label="Independent verification" data-verdict={result.status}>
    <strong>{result.status.replaceAll("-", " ")} · {result.rule}</strong>
    <p>{result.detail}</p>
    {result.residual !== undefined && <p>Residual {result.residual.toPrecision(5)} · tolerance {result.tolerance?.toPrecision(5)}</p>}
  </div>;
}
