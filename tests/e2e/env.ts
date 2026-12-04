/** Settings shared by the e2e server, its database setup and the specs. Test-only values. */
export const E2E = {
  url: "http://localhost:3200",
  dbName: "gramer_swad_e2e",
  adminEmail: "e2e-owner@gramerswad.test",
  adminPassword: "e2e-owner-password-1",
  databaseUrl() {
    const base = process.env.TEST_DATABASE_URL;
    if (!base) throw new Error("TEST_DATABASE_URL is not set");
    const u = new URL(base);
    u.pathname = "/" + this.dbName;
    return u.toString();
  },
  serverEnv(): Record<string, string> {
    return {
      DATABASE_URL: this.databaseUrl(),
      SITE_URL: this.url,
      SESSION_SECRET: "e2e-session-secret-e2e-session-secret-0001",
      CRON_SECRET: "e2e-cron-secret-0123456789",
      STEADFAST_WEBHOOK_TOKEN: "e2e-webhook-token-0123456789",
      SMS_PROVIDER: "log",
      COURIER_PROVIDER: "mock",
      UPLOAD_DIR: "./tests/.e2e-uploads",
      ADMIN_EMAIL: this.adminEmail,
      ADMIN_PASSWORD: this.adminPassword,
      SEED_SAMPLE: "1",
      FB_PIXEL_ID: "",
      GA4_ID: "",
    };
  },
};
