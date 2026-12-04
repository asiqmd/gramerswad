/** Date ranges in Bangladesh time for reports. */
export function dhakaYmd(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(d);
}

export function parseRange(fromRaw?: string, toRaw?: string, defaultDays = 30) {
  const ok = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);
  const today = dhakaYmd();
  const to = ok(toRaw) ? toRaw! : today;
  const fromDefault = dhakaYmd(new Date(new Date(`${to}T12:00:00+06:00`).getTime() - (defaultDays - 1) * 86400_000));
  let from = ok(fromRaw) ? fromRaw! : fromDefault;
  if (from > to) from = to;
  return { from, to, start: new Date(`${from}T00:00:00+06:00`), end: new Date(`${to}T23:59:59.999+06:00`) };
}
