import { execSync } from "node:child_process";
import { Client } from "pg";
import { config } from "dotenv";

/**
 * Each run gets its own throwaway database (gs_test_<time>), built from the migrations and
 * dropped afterwards. No existing database is reset or touched.
 */
export default async function setup({ provide }: { provide: (key: string, value: string) => void }) {
  config({ quiet: true });
  const base = process.env.TEST_DATABASE_URL;
  if (!base) throw new Error("TEST_DATABASE_URL is not set");
  const name = `gs_test_${Date.now()}`;
  const admin = new URL(base);
  admin.pathname = "/postgres";
  admin.search = "";
  const c = new Client({ connectionString: admin.toString() });
  await c.connect();
  await c.query(`CREATE DATABASE "${name}"`);
  await c.end();

  const url = new URL(base);
  url.pathname = "/" + name;
  process.env.DATABASE_URL = url.toString();
  execSync("pnpm prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url.toString() }, stdio: "pipe" });
  provide("databaseUrl", url.toString());

  return async () => {
    const c2 = new Client({ connectionString: admin.toString() });
    await c2.connect();
    await c2.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await c2.end();
  };
}

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}
