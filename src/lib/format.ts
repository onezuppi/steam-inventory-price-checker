export const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

/** Prices are never really zero, so zero means "not known". */
export const priceOrDash = (value: number) => (value > 0 ? currency.format(value) : "-");

export const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export const shortDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short" });

const signOf = (value: number) => (value > 0 ? "+" : value < 0 ? "-" : "");

export const signedCurrency = (value: number) => `${signOf(value)}${currency.format(Math.abs(value))}`;

export const signedPercent = (value: number) => `${signOf(value)}${Math.abs(value).toFixed(2)}%`;

export const percentOfSteam = (value: number | null) => (value === null ? "-" : `${value.toFixed(1)}%`);

export type Tone = "gain" | "loss" | "flat";

export const toneOf = (value: number): Tone => (value > 0 ? "gain" : value < 0 ? "loss" : "flat");
