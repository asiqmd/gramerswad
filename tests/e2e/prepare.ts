/** Rebuilds the dedicated e2e database (never the dev or production one), then migrates and seeds it. */
import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { Client } from "pg";
import { E2E } from "./env";

async function main() {
  const url = new URL(process.env.DATABASE_URL!);
  if (url.pathname !== "/" + E2E.dbName) throw new Error(`refusing to reset ${url.pathname}: not the e2e database`);
  const admin = new URL(url);
  admin.pathname = "/postgres";
  admin.search = "";
  const c = new Client({ connectionString: admin.toString() });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS "${E2E.dbName}" WITH (FORCE)`);
  await c.query(`CREATE DATABASE "${E2E.dbName}"`);
  await c.end();
  rmSync(process.env.UPLOAD_DIR!, { recursive: true, force: true });
  // storefront data cached by an earlier run would point at the old database's rows and photos
  rmSync(".next/cache/fetch-cache", { recursive: true, force: true });
  execSync("pnpm exec prisma migrate deploy", { stdio: "inherit" });
  execSync("pnpm exec prisma db seed", { stdio: "inherit" });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
