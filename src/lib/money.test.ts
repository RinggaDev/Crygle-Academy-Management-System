import { describe, expect, it } from "vitest";
import { isValidRupiah } from "@/lib/money";

describe("isValidRupiah", () => {
  it("money: accepts 0", () => {
    expect(isValidRupiah(0)).toBe(true);
  });

  it("money: accepts 1000000000", () => {
    expect(isValidRupiah(1_000_000_000)).toBe(true);
  });

  it("money: refuses 1000000001", () => {
    expect(isValidRupiah(1_000_000_001)).toBe(false);
  });

  it("money: refuses negative numbers", () => {
    expect(isValidRupiah(-1)).toBe(false);
    expect(isValidRupiah(-50000)).toBe(false);
  });

  it("money: refuses decimals such as 1500.5", () => {
    expect(isValidRupiah(1500.5)).toBe(false);
  });

  it("money: refuses NaN and Infinity", () => {
    expect(isValidRupiah(Number.NaN)).toBe(false);
    expect(isValidRupiah(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isValidRupiah(Number.NEGATIVE_INFINITY)).toBe(false);
  });
});
