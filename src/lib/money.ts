import { bnDigits, groupIndian } from "./bn";

/** Paisa integer -> "৳১,২৫০" (Bangla digits, storefront). Shows paisa only when not whole. */
export function taka(paisa: number): string {
  return "৳" + bnDigits(plain(paisa));
}

/** Paisa integer -> "৳1,250" (English digits, admin). */
export function takaEn(paisa: number): string {
  return "৳" + plain(paisa);
}

function plain(paisa: number): string {
  const whole = Math.trunc(paisa / 100);
  const frac = Math.abs(paisa % 100);
  return groupIndian(whole) + (frac ? "." + String(frac).padStart(2, "0") : "");
}

/** "1,250.50" / "১২৫০" / 1250 -> 125050 paisa */
export function toPaisa(input: string | number): number {
  if (typeof input === "number") return Math.round(input * 100);
  const clean = input.replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/[^0-9.]/g, "");
  if (!clean) return 0;
  return Math.round(parseFloat(clean) * 100);
}

export function paisaToNumber(paisa: number): number {
  return paisa / 100;
}

export function savePercent(price: number, compareAt?: number | null): number {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}
