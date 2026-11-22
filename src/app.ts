import { env } from "@infrastructure/config/env.config.js";
import { logger } from "@infrastructure/config/logger.config.js";
import { closeDatabase, db } from "@infrastructure/database/client.js";

import { getLogLevel } from "@shared/utils/get-log-level.util.js";

import { assertPiecesLoaded, registerStores } from "./register-stores.js";

import "@sapphire/plugin-scheduled-tasks/register";

import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { GatewayIntentBits } from "discord.js";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { ApplicationCommandRegistries, RegisterBehavior, SapphireClient } from "@sapphire/framework";

ApplicationCommandRegistries.setDefaultBehaviorWhenNotIdentical(RegisterBehavior.BulkOverwrite);

const currentPath = dirname(fileURLToPath(import.meta.url));

const migrationsPath = join(currentPath, "..", "db", "migrations");

const logLevel = getLogLevel(env.LOG_LEVEL);

const client = new SapphireClient({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
  ],
  allowedMentions: { parse: ["users"], repliedUser: true },
  logger: {
    level: logLevel,
  },
  baseUserDirectory: null,
  tasks: {
    bull: {
      connection: {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
      },
    },
  },
});

let shuttingDown = false;

/** Closes the Discord client, then the database pool. Runs once even if both signals arrive. */
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  logger.info({ signal }, "Shutting down");

  try {
    await client.destroy();
    await closeDatabase();
  } catch (error) {
    logger.error({ err: error }, "Shutdown did not complete cleanly");
    process.exit(1);
  }

  process.exit(0);
}

registerStores(client);

process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "Unhandled promise rejection");
});

process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "Uncaught exception");
  process.exit(1);
});

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

try {
  await migrate(db, { migrationsFolder: migrationsPath });
} catch (error) {
  logger.fatal({ err: error }, "Database migration failed");
  process.exit(1);
}

try {
  await client.login(env.BOT_TOKEN);
  assertPiecesLoaded(client);
} catch (error) {
  logger.fatal({ err: error }, "Failed to start the bot");
  process.exit(1);
}
