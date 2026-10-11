import { loadEnv } from "./config/env.js";
import { createPool } from "./config/database.js";
import { createApp } from "./app.js";
import { startMonitor } from "./jobs/monitor.js";
const env = loadEnv(),
  pool = createPool(env),
  monitor = startMonitor(pool, env),
  app = createApp({ pool, env, monitor });
const server = app.listen(env.PORT, () =>
  console.log(JSON.stringify({ event: "listening", port: env.PORT })),
);
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => {
    server.closeAllConnections();
    process.exit(1);
  }, 10000);
  timeout.unref();
  await Promise.all([
    new Promise((resolve) => server.close(resolve)),
    monitor.stop(),
  ]);
  await pool.end();
  clearTimeout(timeout);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
