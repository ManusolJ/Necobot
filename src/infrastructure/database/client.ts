import { env } from "@infrastructure/config/env.config.js";
import { logger } from "@infrastructure/config/logger.config.js";

import {
  DATABASE_IDLE_TIMEOUT_MS,
  DATABASE_APPLICATION_NAME,
  DATABASE_CONNECTION_TIMEOUT_MS,
} from "@shared/constants/config.constants.js";

import * as schema from "./schema/index.js";

import type { PgDatabase } from "drizzle-orm/pg-core";
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";

import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: env.DATABASE_POOL_SIZE,
  idleTimeoutMillis: DATABASE_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: DATABASE_CONNECTION_TIMEOUT_MS,
  application_name: DATABASE_APPLICATION_NAME,
});

pool.on("error", (error) => {
  logger.warn({ err: error }, "Idle database connection lost");
});

/** Shared Drizzle client. Repositories use it by default; pass a transaction instead to join one. */
export const db = drizzle({ client: pool, schema });

/** `db` or an open transaction. Repository functions take one last, so callers can group writes in one transaction. */
export type DbExecutor = PgDatabase<NodePgQueryResultHKT, typeof schema>;

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
