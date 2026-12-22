import type { Rating } from "../api/types";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function money(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return usd.format(Math.round(v));
}

/** $97k / $1.2M: for tight spaces like cards on a phone. */
export function moneyShort(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const sign = v < 0 ? "-" : "";
  const a = Math.abs(v);
  if (a >= 1_000_000) return `${sign}$${(a / 1_000_000).toFixed(1)}M`;
  if (a >= 1_000) return `${sign}$${Math.round(a / 1_000)}k`;
  return `${sign}$${Math.round(a)}`;
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${(v * 100).toFixed(digits)}%`;
}

/** +20% / -10% / 0%: for what-if adjustments. */
export function signedPct(v: number): string {
  const n = Math.round(v * 100);
  return n > 0 ? `+${n}%` : `${n}%`;
}

export const RATING_LABEL: Record<Rating, string> = {
  great: "Great deal",
  ok: "Worth a look",
  pass: "Pass",
  check_data: "Check data",
};

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
