import { inject } from "vitest";

// point the app's db client at this run's throwaway database before anything imports it
process.env.DATABASE_URL = inject("databaseUrl");
