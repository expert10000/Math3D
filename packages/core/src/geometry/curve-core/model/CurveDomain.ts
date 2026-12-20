import { isFiniteNumber } from "../../../math";

export type CurveDomain = {
  tMin: number;
  tMax: number;
  includeMin?: boolean;
  includeMax?: boolean;
  closed?: boolean;
  periodic?: boolean;
  breakpoints?: readonly number[];
};

export const isCurveDomain = (value: unknown): value is CurveDomain => {
  if (!value || typeof value !== "object") return false;
  const probe = value as Partial<CurveDomain>;
  if (!isFiniteNumber(probe.tMin) || !isFiniteNumber(probe.tMax)) return false;
  return probe.tMax > probe.tMin && [probe.includeMin, probe.includeMax].every(v => v === undefined || typeof v === "boolean");
};

export const normalizeCurveDomain = (domain: CurveDomain): CurveDomain => {
  if (domain.tMax >= domain.tMin) return domain;
  return { ...reverseCurveDomain(domain), tMin: domain.tMax, tMax: domain.tMin };
};

export const curveDomainSpan = (domain: CurveDomain): number => {
  return Math.max(0, domain.tMax - domain.tMin);
};

export const reverseCurveDomain = (d: CurveDomain): CurveDomain => ({
  ...d, includeMin: d.includeMax, includeMax: d.includeMin,
});

export const curveContainsParameter = (d: CurveDomain, t: number) =>
  Number.isFinite(t) && (t > d.tMin || (t === d.tMin && d.includeMin !== false))
    && (t < d.tMax || (t === d.tMax && d.includeMax !== false));

/** Keep open endpoints out of display samples. This is not a one-sided limit. */
export function curveSamplingBounds(domain: CurveDomain) {
  const offset = (domain.tMax - domain.tMin) * 1e-8;
  const tMin = domain.includeMin === false ? domain.tMin + offset : domain.tMin;
  const tMax = domain.includeMax === false ? domain.tMax - offset : domain.tMax;
  if (!curveContainsParameter(domain,tMin) || !curveContainsParameter(domain,tMax))
    throw new RangeError("Open endpoint cannot be resolved at this precision.");
  return {tMin,tMax};
}
