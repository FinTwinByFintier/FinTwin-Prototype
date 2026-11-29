import fs from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "./index";

/** Locate lib/db/migrations from source (tsx) or from a bundled server (dist). */
export function migrationsFolder(): string {
  const here = typeof __dirname !== "undefined" ? __dirname : process.cwd();
  const candidates = [
    path.resolve(here, "../migrations"),
    path.resolve(process.cwd(), "lib/db/migrations"),
    path.resolve(process.cwd(), "../../lib/db/migrations"),
    path.resolve(here, "../../../lib/db/migrations"),
  ];
  const hit = candidates.find((c) => fs.existsSync(path.join(c, "meta", "_journal.json")));
  if (!hit) throw new Error(`Migrations folder not found (looked in: ${candidates.join(", ")})`);
  return hit;
}

/** Apply pending SQL migrations (idempotent). */
export async function runMigrations(): Promise<void> {
  await migrate(db, { migrationsFolder: migrationsFolder() });
}
