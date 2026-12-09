import type { SagePadicResult } from "@math3d/core";
import hensel from "./sage-padic-zp-sage95.json";
import examples from "./sage-padic-examples-sage109.json";

type PadicExample = {
  label: string;
  detail: string;
  sageVersion: string;
  calculation: keyof SagePadicResult["entries"];
  result: SagePadicResult;
};

export const padicExamples = {
  hensel: {
    label: "Hensel lift of √2",
    detail: "Lift the root 3 modulo 7 of x² − 2 to a root modulo 7⁶.",
    sageVersion: "9.5",
    calculation: "sum",
    result: hensel as SagePadicResult,
  },
  "unit-cancellation": {
    label: "1 and −1 · cancellation",
    detail: "Read the repeating 6s of −1 in base 7. The computed sum is O(7⁶) at six digits.",
    sageVersion: "10.9",
    calculation: "b",
    result: examples["unit-cancellation"] as SagePadicResult,
  },
  "exact-zero": {
    label: "0 and 1 · infinite valuation",
    detail: "Exact zero has valuation ∞ and infinite absolute precision. Every coefficient is exactly zero.",
    sageVersion: "10.9",
    calculation: "a",
    result: examples["exact-zero"] as SagePadicResult,
  },
  "negative-powers": {
    label: "1/25 and 1/5 · negative powers",
    detail: "The product starts at 5⁻³. Its six known digits reach the absolute precision cutoff at 5³.",
    sageVersion: "10.9",
    calculation: "product",
    result: examples["negative-powers"] as SagePadicResult,
  },
  "carry-at-cutoff": {
    label: "7⁶ − 1 and 1 · carry at the cutoff",
    detail: "At six digits the sum appears as O(7⁶). Run at seven digits to reveal the carry into 7⁶.",
    sageVersion: "10.9",
    calculation: "sum",
    result: examples["carry-at-cutoff"] as SagePadicResult,
  },
} satisfies Record<string, PadicExample>;

export type PadicExampleId = keyof typeof padicExamples;
