import type * as schema from "@infrastructure/database/schema/index.js";

import type { PgDatabase } from "drizzle-orm/pg-core";
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";

/** `db` or an open transaction. Repository functions take one last, so callers can group writes in one transaction. */
export type DbExecutor = PgDatabase<NodePgQueryResultHKT, typeof schema>;
