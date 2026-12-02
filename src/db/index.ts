import { Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

type AppDb = NeonDatabase<typeof schema> & {
  $client: Pool;
};

const globalForDb = globalThis as unknown as {
  neonPool: Pool | undefined;
  drizzleDb: AppDb | undefined;
};

export function getDb(): AppDb {
  if (globalForDb.drizzleDb) {
    return globalForDb.drizzleDb;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add it to .env.local or your deployment environment."
    );
  }

  const pool = globalForDb.neonPool ?? new Pool({ connectionString });
  const database = drizzle(pool, { schema });

  if (process.env.NODE_ENV !== "production") {
    globalForDb.neonPool = pool;
    globalForDb.drizzleDb = database;
  }

  return database;
}

// Lazy proxy so importing `db` during build/module load does not fail before env vars are checked at query time.
export const db: AppDb = new Proxy({} as AppDb, {
  get(_target, prop, receiver) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

