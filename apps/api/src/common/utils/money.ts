// BigInt-backed minor-unit arithmetic helpers. Prisma returns BigInt for the
// schema's *Minor columns; JSON.stringify can't serialize BigInt directly,
// so every response DTO passes cents through toJsonSafeNumber() first.
export function toJsonSafeNumber(value: bigint | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return typeof value === "bigint" ? Number(value) : value;
}

export function sumMinor(values: Array<bigint | number | null | undefined>): number {
  return values.reduce<number>((total, v) => total + toJsonSafeNumber(v), 0);
}

export function formatMoneyDisplay(minor: bigint | number | null | undefined, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(toJsonSafeNumber(minor) / 100);
}
