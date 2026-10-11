import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { authService, permit } from "./modules/auth/service.js";
import { businessDate, fail } from "./utils/domain.js";
import * as schemas from "./utils/validation.js";
import { checkMigrations } from "./utils/migrations.js";
import { inventory, batchList } from "./modules/inventory/service.js";
import {
  detail,
  createMedicine,
  updateMedicine,
  receiveBatch,
} from "./modules/medicines/service.js";
import {
  preview,
  recordSale,
  saleDetail,
  saleColumns,
} from "./modules/sales/service.js";
import { paged } from "./modules/inventory/repository.js";
import { dashboard } from "./modules/dashboard/service.js";
import { csvReport } from "./modules/reports/csv.js";
export function createApp({
  pool,
  env,
  clock = () => new Date(),
  saleHooks = {},
  logger = console,
  monitor = null,
}) {
  const app = express(),
    auth = authService(pool, env),
    management = permit("PHARMACIST", "STOCK_MANAGER"),
    manager = permit("STOCK_MANAGER"),
    cashier = permit("BILLING_CASHIER");
  const today = () => businessDate(env.PHARMACY_TIMEZONE, clock());
  const ok = (res, data, meta) => res.json({ data, ...(meta ? { meta } : {}) });
  app.disable("x-powered-by");
  app.use(helmet());
  app.use((req, res, next) => {
    req.requestId = randomUUID();
    res.set("X-Request-ID", req.requestId);
    const start = Date.now();
    res.on("finish", () =>
      logger.info(
        JSON.stringify({
          event: "http",
          requestId: req.requestId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - start,
        }),
      ),
    );
    next();
  });
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.get("/api/health/live", (_req, res) => ok(res, { status: "live" }));
  app.get("/api/health/ready", async (req, res) => {
    try {
      await pool.query("SELECT 1");
      await checkMigrations(pool);
      ok(res, { status: "ready" });
    } catch {
      res
        .status(503)
        .json({
          error: {
            code: "NOT_READY",
            message: "Database or migrations unavailable",
          },
          requestId: req.requestId,
        });
    }
  });
  // Same-origin browser traffic only. No credentialed cross-origin CORS is enabled.
  app.use("/api", (req, _res, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      if (
        req.get("Origin") !== new URL(env.APP_ORIGIN).origin ||
        req.get("Sec-Fetch-Site") === "cross-site"
      )
        fail(403, "INVALID_ORIGIN", "Request origin is not permitted");
      if (!req.is("application/json"))
        fail(415, "CONTENT_TYPE", "Use application/json");
    }
    next();
  });
  app.use(express.json({ limit: "32kb" }));
  app.use(cookieParser());
  app.post(
    "/api/auth/login",
    rateLimit({
      windowMs: 15 * 60000,
      limit: 10,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      handler: (req, res) =>
        res
          .status(429)
          .json({
            error: {
              code: "RATE_LIMITED",
              message: "Too many login attempts. Try again later.",
            },
            requestId: req.requestId,
          }),
    }),
    async (req, res) =>
      ok(res, await auth.login(schemas.login.parse(req.body), res)),
  );
  app.use("/api", auth.authenticate);
  app.get("/api/auth/me", (req, res) => ok(res, { user: req.user }));
  app.get("/api/auth/csrf", (req, res) =>
    ok(res, { csrfToken: req.session.csrf_token }),
  );
  app.use("/api", (req, res, next) =>
    ["GET", "HEAD", "OPTIONS"].includes(req.method)
      ? next()
      : auth.csrf(req, res, next),
  );
  app.post("/api/auth/logout", async (req, res) => {
    await auth.logout(req, res);
    ok(res, { loggedOut: true });
  });
  app.post("/api/auth/activity", async (req, res) => {
    await auth.activity(req);
    ok(res, { active: true });
  });
  function safeMedicine(req, row) {
    if (req.user.role !== "BILLING_CASHIER") return row;
    const {
      id,
      code,
      name,
      genericName,
      dosageForm,
      strength,
      stockUnit,
      sellingPrice,
      availableQuantity,
    } = row;
    return {
      id,
      code,
      name,
      genericName,
      dosageForm,
      strength,
      stockUnit,
      sellingPrice,
      availableQuantity,
    };
  }
  app.get("/api/medicines", async (req, res) => {
    const result = await inventory(
      pool,
      today(),
      schemas.query.parse(req.query),
    );
    result.data = result.data.map((r) => safeMedicine(req, r));
    res.json(result);
  });
  app.post("/api/medicines", manager, async (req, res) => {
    const id = await createMedicine(pool, schemas.medicine.parse(req.body));
    res.status(201);
    ok(res, await detail(pool, id, today()));
  });
  app.get("/api/medicines/:id", async (req, res) =>
    ok(
      res,
      safeMedicine(
        req,
        await detail(pool, schemas.id.parse(req.params.id), today()),
      ),
    ),
  );
  app.patch("/api/medicines/:id", manager, async (req, res) => {
    const id = schemas.id.parse(req.params.id);
    await updateMedicine(pool, id, schemas.medicinePatch.parse(req.body));
    ok(res, await detail(pool, id, today()));
  });
  app.get("/api/medicines/:id/batches", management, async (req, res) => {
    const id = schemas.id.parse(req.params.id);
    await detail(pool, id, today());
    res.json(
      await batchList(
        pool,
        today(),
        env.EXPIRY_ALERT_DAYS,
        schemas.query.parse(req.query),
        { medicineId: id },
      ),
    );
  });
  app.post("/api/medicines/:id/batches", manager, async (req, res) => {
    const result = await receiveBatch(
      pool,
      env,
      schemas.id.parse(req.params.id),
      schemas.receipt.parse(req.body),
      req.user.id,
      clock,
    );
    res.status(201);
    ok(res, result);
  });
  app.get("/api/inventory", management, async (req, res) =>
    res.json(await inventory(pool, today(), schemas.query.parse(req.query))),
  );
  app.get("/api/sales/preview", cashier, async (req, res) =>
    ok(
      res,
      await preview(
        pool,
        env,
        schemas.sale.parse({
          medicineId: req.query.medicineId,
          quantity: Number(req.query.quantity),
        }),
        clock,
      ),
    ),
  );
  app.post("/api/sales", cashier, async (req, res) => {
    const key = z
      .string()
      .regex(/^[a-zA-Z0-9_-]{16,128}$/)
      .parse(req.get("Idempotency-Key"));
    const result = await recordSale(
      pool,
      env,
      schemas.sale.parse(req.body),
      req.user,
      key,
      { ...saleHooks, clock },
    );
    res.status(result.replayed ? 200 : 201);
    ok(res, result.sale, { replayed: result.replayed });
  });
  app.get("/api/sales", async (req, res) => {
    const q = schemas.query.parse(req.query),
      own = req.user.role === "BILLING_CASHIER";
    const params = own ? [req.user.id] : [];
    let where = own ? "s.cashier_id=?" : "1=1";
    if (q.search) {
      where += " AND (s.receipt_reference LIKE ? OR s.medicine_name LIKE ?)";
      params.push(`%${q.search}%`, `%${q.search}%`);
    }
    res.json(
      await paged(
        pool,
        `SELECT ${saleColumns} FROM sales s WHERE ${where}`,
        params,
        q,
        "s.created_at DESC,s.id DESC",
      ),
    );
  });
  app.get("/api/sales/:id", async (req, res) =>
    ok(res, await saleDetail(pool, schemas.id.parse(req.params.id), req.user)),
  );
  app.get("/api/alerts/expiry", management, async (req, res) => {
    const q = schemas.query.parse(req.query);
    if (q.status && !["NEAR_EXPIRY", "EXPIRED"].includes(q.status))
      fail(422, "VALIDATION_ERROR", "Choose near-expiry or expired alerts");
    const result = await batchList(pool, today(), env.EXPIRY_ALERT_DAYS, q, {
      alerts: true,
    });
    res.json({
      ...result,
      meta: {
        ...result.meta,
        lastSuccessfulScan: monitor?.lastSuccessfulScan ?? null,
        businessDate: today(),
      },
    });
  });
  app.get("/api/alerts/low-stock", management, async (req, res) => {
    const q = schemas.query.parse(req.query);
    res.json(
      await inventory(pool, today(), {
        ...q,
        stock: q.stock === "OUT_OF_STOCK" ? "OUT_OF_STOCK" : "LOW_STOCK",
      }),
    );
  });
  app.get("/api/dashboard", management, async (_req, res) =>
    ok(
      res,
      await dashboard(
        pool,
        today(),
        env.EXPIRY_ALERT_DAYS,
        schemas.query.parse({}),
      ),
    ),
  );
  for (const type of ["inventory", "expiry", "low-stock"])
    app.get(`/api/reports/${type}`, management, async (req, res) => {
      const q = schemas.query.parse(req.query),
        date = today(),
        exporting = q.format === "csv";
      const result =
        type === "expiry"
          ? await batchList(pool, date, env.EXPIRY_ALERT_DAYS, q, { exporting })
          : await inventory(
              pool,
              date,
              type === "low-stock"
                ? {
                    ...q,
                    stock:
                      q.stock === "OUT_OF_STOCK" ? "OUT_OF_STOCK" : "LOW_STOCK",
                  }
                : q,
              exporting,
            );
      const metadata = {
        generatedAt: new Date().toISOString(),
        timezone: env.PHARMACY_TIMEZONE,
        businessDate: date,
        filters: q,
      };
      if (exporting) {
        res
          .type("text/csv")
          .attachment(`pharmflow-${type}-${date}.csv`)
          .send(csvReport(result, metadata));
      } else res.json({ ...result, meta: { ...result.meta, ...metadata } });
    });
  app.use("/api", (_req, _res) =>
    fail(404, "NOT_FOUND", "API route not found"),
  );
  if (env.SERVE_FRONTEND) {
    const dist = fileURLToPath(
      new URL("../../frontend/dist/", import.meta.url),
    );
    app.use(express.static(dist));
    app.get("/{*path}", (_req, res) => res.sendFile(`${dist}/index.html`));
  }
  app.use((error, req, res, _next) => {
    let status = error.status ?? 500,
      code = error.code ?? "INTERNAL_ERROR",
      message = error.message,
      details = error.details;
    if (error instanceof z.ZodError) {
      status = 422;
      code = "VALIDATION_ERROR";
      message = "Please correct the highlighted fields";
      details = error.issues.map((i) => ({
        field: i.path.join("."),
        message: i.message,
      }));
    } else if (error.code === "ER_DUP_ENTRY") {
      status = 409;
      code = "DUPLICATE_RECORD";
      message = "That medicine code or medicine/batch number already exists";
    } else if (
      [
        "ECONNREFUSED",
        "ETIMEDOUT",
        "ENOTFOUND",
        "ER_ACCESS_DENIED_ERROR",
        "ER_NO_SUCH_TABLE",
        "ER_BAD_DB_ERROR",
        "PROTOCOL_CONNECTION_LOST",
      ].includes(error.code)
    ) {
      status = 503;
      code = "DATABASE_UNAVAILABLE";
      message =
        "Database unavailable or setup incomplete. Contact the system operator.";
    } else if (
      ["ER_LOCK_DEADLOCK", "ER_LOCK_WAIT_TIMEOUT"].includes(error.code)
    ) {
      status = 503;
      code = "RETRY_TRANSACTION";
      message =
        "Inventory is busy. Retry this request using the same submission key.";
    }
    if (status >= 500) {
      logger.error(
        JSON.stringify({
          event: "request_failed",
          requestId: req.requestId,
          code,
        }),
      );
      if (status === 500) message = "Unexpected server error";
    }
    res
      .status(status)
      .json({ error: { code, message, details }, requestId: req.requestId });
  });
  return app;
}
