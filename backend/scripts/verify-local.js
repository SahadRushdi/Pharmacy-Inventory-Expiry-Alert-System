// Optional isolated verification using an installed mysqld binary; never touches a service or existing database.
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import net from 'node:net';
import { randomBytes } from "node:crypto";
import mysql from "mysql2/promise";
import { hash } from "../src/utils/password.js";
import { migrate } from "../src/utils/migrations.js";
import { seed } from "../database/seeds/development.js";
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
const binary = process.env.MYSQLD_PATH;
if (!binary)
  throw new Error(
    "Set MYSQLD_PATH to an installed mysqld executable. This runner creates its own temporary database directory.",
  );
const port = Number(process.env.VERIFY_MYSQL_PORT ?? 33307),
  directory = await mkdtemp(join(tmpdir(), "pharmflow-verification-")),
  data = join(directory, "data");
await mkdir(data);
const appPassword = randomBytes(24).toString("hex"),
  testPassword = randomBytes(24).toString("hex");
const env = {
  ...process.env,
  NODE_ENV: "test",
  APP_ORIGIN: "http://localhost:5173",
  DB_HOST: "127.0.0.1",
  DB_PORT: String(port),
  DB_NAME: "pharmflow_test",
  TEST_DB_NAME: "pharmflow_test",
  DB_USER: "pharmflow_verify",
  DB_PASSWORD: appPassword,
  DB_POOL_LIMIT: "10",
  JWT_SECRET: randomBytes(48).toString("hex"),
  COOKIE_SECURE: "false",
  PORT: '5000',
  SERVE_FRONTEND: 'false',
  E2E_PASSWORD: testPassword,
};
const children = [];
const run = (command, args, options = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      windowsHide: true,
      stdio: "inherit",
      env,
      ...options,
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`)),
    );
  });
const start = (command, args, options = {}) => {
  const child = spawn(command, args, {
    windowsHide: true,
    stdio: "ignore",
    env,
    ...options,
  });
  children.push(child);
  return child;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let admin, pool, server;
const assertFree = port => new Promise((resolve,reject) => {
  const probe = net.createServer();
  probe.once('error', () => reject(new Error(`Verification port ${port} is occupied; no existing service will be used.`)));
  probe.listen(port, () => probe.close(resolve));
});
try {
  await assertFree(port);
  if (process.env.VERIFY_BROWSER === 'true') {
    await assertFree(5000);
    await assertFree(5173);
  }
  await run(binary, [
    "--no-defaults",
    "--initialize-insecure",
    `--datadir=${data}`,
  ]);
  server = start(binary, [
    "--no-defaults",
    `--datadir=${data}`,
    `--port=${port}`,
    "--bind-address=127.0.0.1",
    "--mysqlx=0",
    `--log-error=${join(directory, "mysql.log")}`,
  ]);
  for (let i = 0; i < 60; i++) {
    try {
      admin = await mysql.createConnection({
        host: "127.0.0.1",
        port,
        user: "root",
      });
      break;
    } catch {
      await wait(500);
    }
  }
  if (!admin)
    throw new Error(`Isolated MySQL did not start; inspect ${directory}`);
  const [version] = await admin.query("SELECT VERSION() AS version");
  console.log(
    `Isolated MySQL ${version[0].version}; temporary data: ${directory}`,
  );
  await admin.query("CREATE DATABASE pharmflow_test CHARACTER SET utf8mb4");
  await admin.query(
    "CREATE USER 'pharmflow_verify'@'127.0.0.1' IDENTIFIED BY ?",
    [appPassword],
  );
  await admin.query(
    "GRANT SELECT,INSERT,UPDATE,DELETE,CREATE,ALTER,INDEX,REFERENCES ON pharmflow_test.* TO 'pharmflow_verify'@'127.0.0.1'",
  );
  await admin.query("ALTER USER 'root'@'localhost' IDENTIFIED BY ?", [
    randomBytes(32).toString("hex"),
  ]);
  await run(process.execPath, [
    "node_modules/vitest/vitest.mjs",
    "run",
    "tests/integration",
    "--maxWorkers=1",
  ]);
  pool = mysql.createPool({
    host: "127.0.0.1",
    port,
    user: env.DB_USER,
    password: appPassword,
    database: env.DB_NAME,
    timezone: "Z",
    dateStrings: ["DATE"],
  });
  await migrate(pool);
  for (const [name, role] of [
    ["manager", "STOCK_MANAGER"],
    ["cashier", "BILLING_CASHIER"],
    ["pharmacist", "PHARMACIST"],
  ])
    await pool.execute(
      "INSERT INTO users (email,password_hash,role) VALUES (?,?,?)",
      [`${name}@e2e.example.test`, await hash(testPassword), role],
    );
  await seed(pool, { NODE_ENV: 'development', PHARMACY_TIMEZONE: 'Asia/Colombo' });
  const [beforeSeed] = await pool.query('SELECT COUNT(*) AS n FROM batches');
  await seed(pool, { NODE_ENV: 'development', PHARMACY_TIMEZONE: 'Asia/Colombo' });
  const [afterSeed] = await pool.query('SELECT COUNT(*) AS n FROM batches');
  if (beforeSeed[0].n !== afterSeed[0].n) throw new Error('Seed rerun duplicated batches');
  const [unreconciled] = await pool.query('SELECT b.id FROM batches b LEFT JOIN stock_movements m ON m.batch_id=b.id GROUP BY b.id,b.remaining_quantity HAVING b.remaining_quantity<>COALESCE(SUM(m.quantity),0)');
  if (unreconciled.length) throw new Error('Stock movement reconciliation failed');
  console.log('Migration rerun, seed rerun and movement reconciliation passed');
  if (process.env.VERIFY_BROWSER === "true") {
    start(process.execPath, ["src/server.js"]);
    start(
      process.execPath,
      ["node_modules/vite/bin/vite.js", "--host", "localhost"],
      { cwd: resolve("../frontend") },
    );
    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const r = await fetch("http://localhost:5173/api/health/ready");
        if (r.ok) {
          ready = true;
          break;
        }
      } catch { /* The new servers may still be starting. */ }
      await wait(500);
    }
    if (!ready)
      throw new Error("Verification web servers did not become ready");
    await run(
      process.execPath,
      ["node_modules/@playwright/test/cli.js", "test"],
      { cwd: resolve("../frontend") },
    );
    const smoke = createApp({pool,env:loadEnv({...env,NODE_ENV:'development',SERVE_FRONTEND:'true',APP_ORIGIN:'http://localhost:5000'}),logger:{info(){},error(){}}});
    const html = await request(smoke).get('/medicines');
    const missingApi = await request(smoke).get('/api/no-such-route');
    if (html.status!==200 || !html.text.includes('<div id="root">') || !missingApi.headers['content-type'].includes('application/json')) throw new Error('Built frontend serving or API SPA exclusion failed');
    console.log('Built frontend same-origin serving and API SPA exclusion passed');
  }
  await writeFile(
    join(directory, "verification-completed.txt"),
    new Date().toISOString(),
  );
} finally {
  for (const child of children.filter((c) => c !== server)) child.kill();
  await pool?.end();
  if (admin) {
    await admin.query("SHUTDOWN").catch(() => {});
    await admin.end().catch(() => {});
  }
  server?.kill();
}
