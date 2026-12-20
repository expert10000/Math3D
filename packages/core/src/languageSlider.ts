import { constant, heads, items } from "./nativePlotSyntax";

export type SliderSpec = {
  variable: string;
  min: number;
  max: number;
  step: number;
  discrete: boolean;
  initial: number;
};
export function checkSlider(spec: SliderSpec, value: number) {
  const n = (value - spec.min) / spec.step;
  if (
    !Number.isFinite(value) ||
    value < spec.min ||
    value > spec.max ||
    !Number.isFinite(n) ||
    (spec.discrete && Math.abs(Math.round(n) - n) > 1e-7)
  )
    throw Error("Use a value within the slider range and on its step.");
  return value;
}
export function sliderSpec(
  variable: string,
  min: number,
  max: number,
  requested?: number,
  initial = min,
): SliderSpec {
  const step = requested ?? (max - min) / 200;
  const ticks = (max - min) / step;
  if (
    !/^[a-zA-Z][a-zA-Z0-9]{0,62}$/.test(variable) ||
    heads.has(variable) ||
    ["Pi", "E", "I", "True", "False", "constructor", "prototype"].includes(variable) ||
    Object.hasOwn(Object.prototype, variable)
  )
    throw Error("Use a free local slider symbol.");
  if (
    ![min, max, step, ticks].every(Number.isFinite) ||
    min >= max ||
    step <= 0 ||
    ticks < 1 ||
    ticks > 100000 ||
    min + step === min
  )
    throw Error("Use increasing finite bounds and a positive step with at most 100000 intervals.");
  const spec = { variable, min, max, step, discrete: requested !== undefined, initial };
  checkSlider(spec, initial);
  return spec;
}
export function readSlider(tokens: string[]) {
  const parts = items(tokens, "{");
  if (parts.length < 3 || parts.length > 4) throw Error("Expected {symbol,min,max,step}.");
  const [first, lo, hi, step] = parts;
  const [name, initial] = first[0] === "{" ? items(first, "{", 2) : [first];
  if (name.length !== 1) throw Error("Expected a single slider variable.");
  return sliderSpec(
    name[0],
    constant(lo),
    constant(hi),
    step && constant(step),
    initial && constant(initial),
  );
}
