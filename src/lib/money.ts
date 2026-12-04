const MAX_RUPIAH = 1_000_000_000;

export function isValidRupiah(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_RUPIAH;
}
