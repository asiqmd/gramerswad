import { Client } from "pg";
import { E2E } from "./env";

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const c = new Client({ connectionString: E2E.databaseUrl() });
  await c.connect();
  try {
    return (await c.query(sql, params)).rows as T[];
  } finally {
    await c.end();
  }
}

/** The SMS a customer would have received (SMS_PROVIDER=log stores it in SmsLog). */
export async function lastOtp(phone: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const rows = await query<{ message: string }>(
      `select message from "SmsLog" where phone = $1 and purpose like 'OTP%' order by id desc limit 1`,
      [phone],
    );
    const m = rows[0]?.message.match(/[0-9০-৯]{6}/);
    if (m) return m[0].replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("no OTP SMS for " + phone);
}

export const randomPhone = () => "017" + String(Math.floor(10_000_000 + Math.random() * 89_999_999));
