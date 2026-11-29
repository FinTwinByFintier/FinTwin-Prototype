import { pool } from '@workspace/db';
import { ensureDemoUser, resetDemoData } from '../services/seed';

/* Seed (or restore) the demo account demo@fintwin.app. */
const id = await ensureDemoUser();
await resetDemoData(id);
console.log(`Demo account ready (user id ${id}).`);
await pool.end();
