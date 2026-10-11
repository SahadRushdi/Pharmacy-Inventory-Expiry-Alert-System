import { loadEnv } from "../src/config/env.js";
import { createPool } from "../src/config/database.js";
import { migrate } from "../src/utils/migrations.js";
const pool = createPool(loadEnv());
try {
  await migrate(pool);
} catch (error) {
  console.error("Migration failed:", error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
