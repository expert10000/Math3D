import { curveSection, type SectionInput } from "./curveSection";
type Cut = ReturnType<typeof curveSection>;
type Sign = "negative" | "positive" | "zero" | "unresolved";

// Each gap between consecutive isolating boxes is root-free. Evaluate
// F at its exact rational midpoint, even when the gap is just one grid step.
function signAtMidpoint(coefficients: bigint[], sum: bigint, denominator: bigint): Sign {
  let value = 0n,
    scale = 1n;
  for (let i = coefficients.length - 1; i >= 0; i--) {
    value = value * sum + coefficients[i] * scale;
    scale *= 2n * denominator;
  }
  return value === 0n ? "zero" : value < 0n ? "negative" : "positive";
}
export function sectionSigns(section: Cut) {
  const { input, coefficients, roots } = section;
  const d = BigInt(section.denominator),
    start = BigInt(input.min) * d,
    end = BigInt(input.max) * d;
  const polynomial = coefficients.map(BigInt);
  const spans: { from: string; to: string; sign: Sign }[] = [];
  const widths: Record<Sign, bigint> = { positive: 0n, negative: 0n, zero: 0n, unresolved: 0n };
  let cursor = start;
  function append(right: bigint, uncertain = false) {
    if (right === cursor) return;
    const sign = uncertain ? "unresolved" : signAtMidpoint(polynomial, cursor + right, d);
    spans.push({ from: String(cursor), to: String(right), sign });
    widths[sign] += right - cursor;
    cursor = right;
  }
  for (const root of roots) {
    append(BigInt(root.lo));
    append(BigInt(root.hi), true);
  }
  append(end);
  // Isolated zeroes have zero length. Keep exact parameter bounds separate
  // from their floating point conversion to Euclidean lengths.
  const speed = Math.hypot(input.dx, input.dy);
  function measure(sign: "positive" | "negative" | "zero") {
    const lower = widths[sign],
      upper = lower + (sign === "zero" ? 0n : widths.unresolved);
    return {
      lower: String(lower),
      upper: String(upper),
      length: (Number(lower) / Number(d)) * speed,
      maxLength: (Number(upper) / Number(d)) * speed,
    };
  }
  return {
    spans,
    denominator: String(d),
    negative: measure("negative"),
    positive: measure("positive"),
    zero: measure("zero"),
  };
}
export function archiveSigns(input: SectionInput) {
  const section = curveSection(input);
  return JSON.stringify({ format: "Math3D/section-signs/1", section, analysis: sectionSigns(section) });
}
export function replaySigns(raw: string, expected: SectionInput) {
  if (raw.length > 65536 || raw.trim() !== archiveSigns(expected))
    throw Error("Sign evidence differs from this line or equation.");
  return sectionSigns(curveSection(expected));
}
