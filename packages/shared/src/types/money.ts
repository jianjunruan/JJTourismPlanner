export interface Money {
  amountMinor: number;
  currency: string;
}

export function formatMoney({ amountMinor, currency }: Money, locale = "en-US"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amountMinor / 100);
}
