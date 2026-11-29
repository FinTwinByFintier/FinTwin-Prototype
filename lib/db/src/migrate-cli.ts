import { pool } from "./index";
import { runMigrations } from "./migrate";

await runMigrations();
console.log("Migrations applied.");
await pool.end();
