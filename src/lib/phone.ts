import { enDigits } from "./bn";

const BD_MOBILE = /^01[3-9]\d{8}$/;

/** Normalise any common input to 01XXXXXXXXX, or null if it is not a valid BD mobile number. */
export function normalizePhone(input: string): string | null {
  let s = enDigits(input || "").replace(/[\s\-().]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.startsWith("880")) s = s.slice(2);
  else if (s.startsWith("0088")) s = s.slice(4).replace(/^0?/, "0");
  if (s.length === 10 && s.startsWith("1")) s = "0" + s;
  return BD_MOBILE.test(s) ? s : null;
}

export function isValidPhone(input: string): boolean {
  return normalizePhone(input) !== null;
}

/** 01712345678 -> 01712-345678 */
export function prettyPhone(p: string): string {
  return p.length === 11 ? `${p.slice(0, 5)}-${p.slice(5)}` : p;
}
