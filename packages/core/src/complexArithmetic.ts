// src/math/complex.ts

export type Complex = { re: number; im: number };

export const C = (re = 0, im = 0): Complex => ({ re, im });

export const add = (x: Complex, y: Complex): Complex =>
  C(x.re + y.re, x.im + y.im);

export const sub = (x: Complex, y: Complex): Complex =>
  C(x.re - y.re, x.im - y.im);

export const mul = (x: Complex, y: Complex): Complex =>
  C(x.re * y.re - x.im * y.im, x.re * y.im + x.im * y.re);

export const scale = (z: Complex, s: number): Complex =>
  C(z.re * s, z.im * s);

export const abs2 = (z: Complex): number => z.re * z.re + z.im * z.im;

export const abs = (z: Complex): number => Math.hypot(z.re, z.im);

export const div = (x: Complex, y: Complex): Complex => {
  const magnitude = Math.max(Math.abs(y.re), Math.abs(y.im));
  if (magnitude === 0 || !isFiniteC(x) || !isFiniteC(y)) return C(NaN, NaN);
  const re = y.re / magnitude, im = y.im / magnitude;
  const d = re * re + im * im;
  // Normalize the divisor before squaring. Divide before adding the numerator
  // terms, while retaining subnormal ratios such as MIN_VALUE / MIN_VALUE.
  const normalize = (value: number) => {
    const ratio = value / magnitude;
    return Number.isFinite(ratio) ? ratio / d : (value / d) / magnitude;
  };
  const a = normalize(x.re), b = normalize(x.im);
  return C(
    a * re + b * im,
    b * re - a * im
  );
};

export const isFiniteC = (z: Complex): boolean =>
  Number.isFinite(z.re) && Number.isFinite(z.im);

export const exp = (z: Complex): Complex => {
  const ea = Math.exp(z.re);
  return C(ea * Math.cos(z.im), ea * Math.sin(z.im));
};

export const log = (z: Complex): Complex => {
  const maximum = Math.max(Math.abs(z.re), Math.abs(z.im));
  const minimum = Math.min(Math.abs(z.re), Math.abs(z.im));
  const modulusLog = maximum === 0 ? -Infinity : Math.log(maximum) + Math.log1p((minimum / maximum) ** 2) / 2;
  return C(modulusLog, Math.atan2(z.im, z.re));
};

export const sqrt = (z: Complex): Complex => {
  if (z.re === 0 && z.im === 0) return C(0, 0);
  const maximum = Math.max(Math.abs(z.re), Math.abs(z.im));
  const r = Math.sqrt(maximum) * Math.sqrt(Math.hypot(z.re / maximum, z.im / maximum));
  const theta = Math.atan2(z.im, z.re) * 0.5;
  return C(r * Math.cos(theta), r * Math.sin(theta));
};

export const sin = (z: Complex): Complex =>
  C(Math.sin(z.re) * Math.cosh(z.im), Math.cos(z.re) * Math.sinh(z.im));

export const cos = (z: Complex): Complex =>
  C(Math.cos(z.re) * Math.cosh(z.im), -Math.sin(z.re) * Math.sinh(z.im));

export const tan = (z: Complex): Complex => div(sin(z), cos(z));

export const powReal = (z: Complex, a: number): Complex => {
  if (!isFiniteC(z) || !Number.isFinite(a)) return C(NaN, NaN);
  // The constant power and the value of positive powers at zero must not pass
  // through log(0), whose infinities can create spurious NaNs.
  if (a === 0) return C(1, 0);
  if (z.re === 0 && z.im === 0 && a > 0) return C(0, 0);
  return exp(scale(log(z), a));
};
