import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { loadEnv } from "../../src/config/env.js";
import { createPool } from "../../src/config/database.js";
import { createApp } from "../../src/app.js";
import { migrate } from "../../src/utils/migrations.js";
import { hash } from "../../src/utils/password.js";
import { recordSale } from "../../src/modules/sales/service.js";
const enabled = Boolean(process.env.TEST_DB_NAME);
if (enabled && !/^[a-zA-Z0-9_]+_test$/.test(process.env.TEST_DB_NAME))
  throw new Error("Refusing integration setup: TEST_DB_NAME must end in _test");
describe.skipIf(!enabled)("isolated MySQL integration", () => {
  let pool, app, env;
  const actors = {};
  const password = "Synthetic integration password 2026!";
  const origin = "http://localhost:5173";
  const quiet = { info() {}, error() {} };
  let sequence = 0;
  beforeAll(async () => {
    env = loadEnv({
      ...process.env,
      NODE_ENV: "test",
      APP_ORIGIN: origin,
      DB_NAME: process.env.TEST_DB_NAME,
      JWT_SECRET:
        "integration-only-signing-secret-012345678901234567890123456789",
      COOKIE_SECURE: "false",
    });
    pool = createPool(env);
    await migrate(pool);
    for (const table of [
      "stock_movements",
      "sale_allocations",
      "sales",
      "batches",
      "sessions",
      "medicines",
      "users",
    ])
      await pool.query(`DELETE FROM ${table}`);
    const encoded = await hash(password);
    for (const [name, role] of [
      ["manager", "STOCK_MANAGER"],
      ["pharmacist", "PHARMACIST"],
      ["cashier", "BILLING_CASHIER"],
      ["other", "BILLING_CASHIER"],
    ]) {
      const [r] = await pool.execute(
        "INSERT INTO users (email,password_hash,role) VALUES (?,?,?)",
        [`${name}@example.test`, encoded, role],
      );
      actors[name] = {
        id: String(r.insertId),
        role,
        email: `${name}@example.test`,
      };
    }
    app = createApp({
      pool,
      env,
      clock: () => new Date("2026-10-04T12:00:00Z"),
      logger: quiet,
    });
    for (const actor of Object.values(actors)) {
      actor.agent = request.agent(app);
      const login = await actor.agent
        .post("/api/auth/login")
        .set("Origin", origin)
        .send({ email: actor.email, password });
      expect(login.status).toBe(200);
      actor.csrf = login.body.data.csrfToken;
      actor.cookie = login.headers['set-cookie'][0].split(';')[0];
    }
  }, 30000);
  afterAll(async () => {
    await pool?.end();
  });
  const write = (actor, method, path, body) =>
    actor.agent[method](path)
      .set("Origin", origin)
      .set("X-CSRF-Token", actor.csrf)
      .send(body);
  async function medicine() {
    const code = `TEST-${++sequence}`;
    const r = await write(actors.manager, "post", "/api/medicines", {
      code,
      name: `Medicine ${sequence}`,
      genericName: "Test",
      category: "Tests",
      dosageForm: "Tablet",
      strength: "1mg",
      stockUnit: "tablet",
      sellingPrice: "0.10",
      reorderLevel: 5,
    });
    expect(r.status).toBe(201);
    return r.body.data;
  }
  async function receipt(
    id,
    quantity = 5,
    expiryDate = "2026-11-01",
    batchNumber = randomUUID(),
  ) {
    const r = await write(
      actors.manager,
      "post",
      `/api/medicines/${id}/batches`,
      { batchNumber, receivedDate: "2026-10-01", expiryDate, quantity },
    );
    expect(r.status).toBe(201);
    return r.body.data;
  }
  const sell = (id, quantity, key = randomUUID(), actor = actors.cashier) =>
    write(actor, "post", "/api/sales", { medicineId: id, quantity }).set(
      "Idempotency-Key",
      key,
    );
  it("enforces login, role, origin, CSRF and live/readiness", async () => {
    expect((await request(app).get("/api/health/ready")).status).toBe(200);
    expect((await request(app).get("/api/inventory")).status).toBe(401);
    expect((await actors.cashier.agent.get("/api/dashboard")).status).toBe(403);
    expect(
      (
        await actors.manager.agent
          .post("/api/auth/activity")
          .set("Origin", origin)
          .send({})
      ).status,
    ).toBe(403);
    expect(
      (
        await actors.manager.agent
          .post("/api/auth/activity")
          .set("Origin", "https://evil.test")
          .set("X-CSRF-Token", actors.manager.csrf)
          .send({})
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .post("/api/auth/login")
          .set("Origin", origin)
          .send({ email: actors.manager.email, password: "wrong" })
      ).status,
    ).toBe(401);
  });
  it("rejects duplicate codes and batch numbers, and reconciles receipts", async () => {
    const m = await medicine();
    const body = {
      code: m.code,
      name: "Duplicate",
      genericName: "",
      category: "Tests",
      dosageForm: "Tablet",
      strength: "1mg",
      stockUnit: "tablet",
      sellingPrice: "1.00",
      reorderLevel: 0,
    };
    expect(
      (await write(actors.manager, "post", "/api/medicines", body)).status,
    ).toBe(409);
    const b = await receipt(m.id, 5, "2026-11-01", "SAME");
    expect(
      (
        await write(actors.manager, "post", `/api/medicines/${m.id}/batches`, {
          batchNumber: "SAME",
          receivedDate: "2026-10-01",
          expiryDate: "2026-11-01",
          quantity: 1,
        })
      ).status,
    ).toBe(409);
    const [rows] = await pool.execute(
      "SELECT SUM(quantity) AS balance FROM stock_movements WHERE batch_id=?",
      [b.id],
    );
    expect(Number(rows[0].balance)).toBe(5);
    expect(
      (
        await write(actors.manager, "patch", `/api/medicines/${m.id}`, {
          stockUnit: "pack",
        })
      ).status,
    ).toBe(409);
  });
  it("blocks future receipt and expiry today", async () => {
    const m = await medicine();
    for (const dates of [
      { receivedDate: "2026-10-05", expiryDate: "2026-11-01" },
      { receivedDate: "2026-10-01", expiryDate: "2026-10-04" },
    ])
      expect(
        (
          await write(
            actors.manager,
            "post",
            `/api/medicines/${m.id}/batches`,
            { batchNumber: "BAD", quantity: 1, ...dates },
          )
        ).status,
      ).toBe(422);
  });
  it("allocates across two batches, snapshots money, and excludes expired stock", async () => {
    const m = await medicine();
    const expired = await receipt(m.id, 20);
    await pool.execute(
      "UPDATE batches SET expiry_date='2026-10-04' WHERE id=?",
      [expired.id],
    );
    const a = await receipt(m.id, 5, "2026-10-20");
    const b = await receipt(m.id, 5, "2026-11-20");
    const r = await sell(m.id, 8);
    expect(r.status).toBe(201);
    expect(r.body.data.amount).toBe("0.80");
    expect(
      r.body.data.allocations.map((x) => [String(x.batchId), x.quantity]),
    ).toEqual([
      [a.id, 5],
      [b.id, 3],
    ]);
    expect(
      (await actors.other.agent.get(`/api/sales/${r.body.data.id}`)).status,
    ).toBe(404);
    expect(
      (await actors.pharmacist.agent.get(`/api/sales/${r.body.data.id}`))
        .status,
    ).toBe(200);
    const stock = await actors.manager.agent.get(`/api/medicines/${m.id}`);
    expect(stock.body.data.physicalQuantity).toBe(22);
    expect(stock.body.data.availableQuantity).toBe(2);
  });
  it("prevents concurrent overselling", async () => {
    const m = await medicine();
    await receipt(m.id, 5);
    const results = await Promise.all([sell(m.id, 4), sell(m.id, 4)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const [rows] = await pool.execute(
      "SELECT SUM(remaining_quantity) AS n FROM batches WHERE medicine_id=?",
      [m.id],
    );
    expect(Number(rows[0].n)).toBe(1);
  });
  it("handles concurrent identical keys and rejects a changed payload", async () => {
    const m = await medicine();
    await receipt(m.id, 10);
    const key = randomUUID();
    const results = await Promise.all([sell(m.id, 4, key), sell(m.id, 4, key)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(results[0].body.data.id).toBe(results[1].body.data.id);
    expect((await sell(m.id, 3, key)).status).toBe(409);
    const [rows] = await pool.execute(
      "SELECT SUM(remaining_quantity) AS n FROM batches WHERE medicine_id=?",
      [m.id],
    );
    expect(Number(rows[0].n)).toBe(6);
  });
  it("handles the same key raced across different medicine locks", async () => {
    const a = await medicine(),
      b = await medicine();
    await receipt(a.id, 5);
    await receipt(b.id, 5);
    const key = randomUUID();
    const results = await Promise.all([sell(a.id, 1, key), sell(b.id, 1, key)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  });
  it("rolls back every sale side effect after injected failure", async () => {
    const m = await medicine();
    const b = await receipt(m.id, 5);
    await expect(
      recordSale(
        pool,
        env,
        { medicineId: m.id, quantity: 3 },
        actors.cashier,
        randomUUID(),
        {
          clock: () => new Date("2026-10-04T12:00:00Z"),
          afterAllocation: () => {
            throw new Error("Controlled test failure");
          },
        },
      ),
    ).rejects.toThrow("Controlled");
    const [stock] = await pool.execute(
      "SELECT remaining_quantity FROM batches WHERE id=?",
      [b.id],
    );
    expect(stock[0].remaining_quantity).toBe(5);
    const [sales] = await pool.execute(
      "SELECT COUNT(*) AS n FROM sales WHERE medicine_id=?",
      [m.id],
    );
    expect(Number(sales[0].n)).toBe(0);
    const [movements] = await pool.execute(
      "SELECT COUNT(*) AS n FROM stock_movements WHERE batch_id=?",
      [b.id],
    );
    expect(Number(movements[0].n)).toBe(1);
  });
  it("captures business date after lock acquisition across midnight", async () => {
    const m = await medicine();
    await receipt(m.id, 5, "2026-10-05");
    await expect(
      recordSale(
        pool,
        env,
        { medicineId: m.id, quantity: 1 },
        actors.cashier,
        randomUUID(),
        { clock: () => new Date("2026-10-04T18:30:00Z") },
      ),
    ).rejects.toThrow("Not enough");
  });
  it("keeps dashboard, alerts and reports consistent including zero/all-expired stock", async () => {
    const empty = await medicine(),
      expired = await medicine(),
      batch = await receipt(expired.id, 9);
    await pool.execute(
      "UPDATE batches SET expiry_date='2026-10-03' WHERE id=?",
      [batch.id],
    );
    const dashboard = await actors.manager.agent.get("/api/dashboard"),
      alerts = await actors.manager.agent.get(
        "/api/alerts/low-stock?pageSize=100",
      ),
      report = await actors.manager.agent.get(
        "/api/reports/low-stock?pageSize=100",
      );
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.lowStockCount).toBe(alerts.body.meta.total);
    expect(report.body.data).toEqual(alerts.body.data);
    for (const id of [empty.id, expired.id])
      expect(alerts.body.data.find((r) => r.id === id).availableQuantity).toBe(
        0,
      );
    const csv = await actors.manager.agent.get(
      "/api/reports/inventory?format=csv&pageSize=1",
    );
    expect(csv.status).toBe(200);
    expect(csv.text).toContain(empty.code);
    expect(csv.text).toContain(expired.code);
  });
  it("reads current role, rejects idle/inactive sessions and revokes logout", async () => {
    const actor = actors.other;
    await pool.execute("UPDATE users SET role='PHARMACIST' WHERE id=?", [
      actor.id,
    ]);
    expect((await actor.agent.get("/api/dashboard")).status).toBe(200);
    await pool.execute(
      "UPDATE sessions SET last_activity_at=DATE_SUB(UTC_TIMESTAMP(3),INTERVAL 31 MINUTE) WHERE user_id=?",
      [actor.id],
    );
    expect((await actor.agent.get("/api/auth/me")).status).toBe(401);
    await pool.execute(
      "UPDATE sessions SET last_activity_at=UTC_TIMESTAMP(3) WHERE user_id=?",
      [actor.id],
    );
    await pool.execute("UPDATE users SET active=0 WHERE id=?", [actor.id]);
    expect((await actor.agent.get("/api/auth/me")).status).toBe(401);
    const logout = await write(actors.cashier, "post", "/api/auth/logout", {});
    expect(logout.status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie',actors.cashier.cookie)).status).toBe(401);
    expect((await actors.cashier.agent.get("/api/auth/me")).status).toBe(401);
  });
});
