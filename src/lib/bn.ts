const BN = "০১২৩৪৫৬৭৮৯";

/** 1234 -> "১২৩৪" */
export function bnDigits(input: string | number): string {
  return String(input).replace(/[0-9]/g, (d) => BN[Number(d)]);
}

/** "০১৭১২" -> "01712" */
export function enDigits(input: string): string {
  return input.replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));
}

/** Group with South-Asian commas: 1234567 -> "12,34,567" */
export function groupIndian(n: number): string {
  const neg = n < 0;
  const s = String(Math.abs(Math.trunc(n)));
  if (s.length <= 3) return (neg ? "-" : "") + s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (neg ? "-" : "") + rest + "," + last3;
}
