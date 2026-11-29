import app from "./app";
import { logger } from "./lib/logger";
import { runMigrations } from "@workspace/db/migrate";
import { ensureDemoUser } from "./services/seed";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start() {
  // Apply pending migrations and make sure the demo account exists.
  if (process.env.RUN_MIGRATIONS !== "false") {
    await runMigrations();
    logger.info("Database migrations applied");
  }
  await ensureDemoUser();

  // HOST lets a production server listen on localhost only (behind nginx).
  const host = process.env["HOST"] || "0.0.0.0";
  app.listen(port, host, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
  });
}

start().catch((err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});
