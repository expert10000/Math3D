import { expect, it } from "vitest";
import { differenceColor, differenceColorDomain, differencePattern } from "./fieldDifferenceColors";
import { parseFieldDecimal } from "./FieldDecimalInput";

it("uses the nearest rank, keeps signed bounds symmetric, and reports clipped colors", () => {
  const values = [...Array(98).fill(2), -8, 60];
  expect(differenceColorDomain(values, true, "p95")).toEqual({ low: -2, high: 2, below: 1, above: 1 });
  expect(differenceColorDomain(values, true, "p99")).toEqual({ low: -8, high: 8, below: 0, above: 1 });
  expect(differenceColorDomain(values, true, "full")).toEqual({ low: -60, high: 60, below: 0, above: 0 });
  expect(differenceColorDomain([...Array(19).fill(0), 2], false, "p95")).toEqual({
    low: 0, high: 0, below: 0, above: 1,
  });
  expect(differenceColor(2, 0, "grayscale")).not.toBe(differenceColor(0, 0, "grayscale"));
  expect(differenceColor(-2, 2, "grayscale")).toBe(differenceColor(2, 2, "grayscale"));
  expect(differencePattern(-2, -2, 2, false)).toBe("negative");
  expect(differencePattern(2, -2, 2, false)).toBe("positive");
  expect(differencePattern(2, -2, 2, true)).toBe("exceeds");
  expect(differencePattern(3, -2, 2, true)).toBe("saturated");
});

it("accepts local decimal entry and portable scientific notation without coercing invalid strings", () => {
  expect(parseFieldDecimal("0,25", "pl-PL")).toBe(.25);
  expect(parseFieldDecimal("-2,5e-2", "pl-PL")).toBe(-.025);
  expect(parseFieldDecimal("0.25", "pl-PL")).toBe(.25);
  for (const text of ["", "Infinity", "0,1e", "1,000.2", "0x1", "1 000,5"])
    expect(parseFieldDecimal(text, "pl-PL")).toBeNull();
});
