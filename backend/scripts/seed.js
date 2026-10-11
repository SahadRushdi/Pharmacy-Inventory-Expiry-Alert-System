import { loadEnv } from "../src/config/env.js";
import { createPool } from "../src/config/database.js";
import { seed } from "../database/seeds/development.js";
const env = loadEnv(),
  pool = createPool(env);
try {
  await seed(pool, env);
  console.log("Synthetic inventory seeded; existing seed records preserved");
} catch (error) {
  console.error("Seed failed:", error.code ?? error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
