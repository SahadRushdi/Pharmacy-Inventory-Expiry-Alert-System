# PharmFlow

A single-location pharmacy inventory and expiry alert application. React 19 / Vite / Bootstrap 5 frontend, Express 5 backend, MySQL 8 InnoDB storage. Node.js **24 LTS** and MySQL **8.4** are the development baselines. Currency: LKR; business timezone: Asia/Colombo.

## Project structure

```text
backend/                  Express application, SQL migrations, setup scripts, tests and documentation
frontend/                 React application, component tests and browser tests
PharmFlow_Complete_Build_Prompt.md   Original requirements, preserved
```

The supplied workspace contained only the build prompt, with no existing Git repository or team README. This implementation does not initialize Git, push, deploy or alter repository permissions.

## First run

1. Install Node.js 24 and arrange a reachable MySQL 8.4 server. Do not replace or reset an existing MySQL installation. Check `node --version` and `npm --version`.
2. From the project root, install the pinned dependencies:

```powershell
cd backend
npm ci
Copy-Item .env.example .env
cd ../frontend
npm ci
Copy-Item .env.example .env
```

For Bash, use `cp .env.example .env` instead of `Copy-Item`. Scripts invoke Node entrypoints directly so they work in Windows directories containing spaces and `&`.

3. Ask the MySQL operator to create the database and a scoped account. Run these statements in an interactive SQL session (for example `mysql -u root -p`); replace the password locally. The application must not use root.

```sql
CREATE DATABASE pharmflow CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'pharmflow_app'@'localhost' IDENTIFIED BY 'choose-a-unique-local-password';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON pharmflow.* TO 'pharmflow_app'@'localhost';
```

Choose the host restriction appropriate to the actual connection. An operator may use a separate migration account and grant the runtime account only SELECT/INSERT/UPDATE/DELETE. Schema changes and provisioning are explicit CLI actions, never startup actions.

4. Edit `backend/.env` locally. Fill **DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, JWT_SECRET**. Keep `APP_ORIGIN=http://localhost:5173` for local development. Other defaults are documented in [backend/README.md](backend/README.md). Generate a signing secret:

```powershell
cd ../backend
npm run secret:generate
```

Copy the generated value into `JWT_SECRET`. Do not share it. `frontend/.env` contains only `VITE_API_BASE_URL=/api`; never add database or authentication secrets there.

5. Apply migrations, then provision the three roles. From `backend/` in PowerShell:

```powershell
npm run db:migrate
$env:ACCOUNT_EMAIL='manager@example.test'
$env:ACCOUNT_ROLE='STOCK_MANAGER'
npm run user:create
$env:ACCOUNT_EMAIL='pharmacist@example.test'
$env:ACCOUNT_ROLE='PHARMACIST'
npm run user:create
$env:ACCOUNT_EMAIL='cashier@example.test'
$env:ACCOUNT_ROLE='BILLING_CASHIER'
npm run user:create
Remove-Item Env:ACCOUNT_EMAIL, Env:ACCOUNT_ROLE
# Optional: synthetic medicine inventory, never production
npm run db:seed
```

Each successful `user:create` generates a random password and displays it **once**. Store it securely. There are no embedded default account passwords. To choose a password, provide backend-only `ACCOUNT_PASSWORD` through your local environment or an ignored `.env` file (12–256 characters), then remove it after setup. Do not put it in a command argument or shell history. In Bash, set non-secret account options using `export ACCOUNT_EMAIL=...` and `export ACCOUNT_ROLE=...`, run the same npm commands, then `unset ACCOUNT_EMAIL ACCOUNT_ROLE`.

6. Start two terminals:

```powershell
# Terminal 1, backend/
npm run dev
# Terminal 2, frontend/
npm run dev
```

Open **http://localhost:5173**. Backend: **http://localhost:5000**, liveness: `/api/health/live`, readiness: `/api/health/ready`. Use `localhost` consistently in the browser. Vite proxies `/api`; no cross-origin configuration is needed.

Subsequent starts need only the two `npm run dev` commands. Apply new migrations explicitly when updating the application. Neither server startup nor seeding resets an existing database.

## Staff roles

| Capability | Pharmacist | Stock Manager | Billing Cashier |
|---|---|---|---|
| Medicine availability and selling price | Yes | Yes | Yes |
| Create/edit medicines, receive batches | No | Yes | No |
| Inventory, alerts, dashboard, reports | Yes | Yes | No |
| FEFO preview and sale submission | No | No | Yes |
| Sale history/detail | All | All | Own only |

Cashiers land on sales; other roles land on the dashboard. Backend role and ownership enforcement applies independently of the UI. Account management is CLI-only; see [backend/README.md](backend/README.md).

## Behavior and architecture

Controllers/routes validate HTTP inputs; feature services implement business rules; repositories/shared SQL supply inventory queries. Stock-changing services own transactions and pass one connection through all their statements. Medicines are locked before batches, and batches are consumed in expiry/receipt/ID order. Preview allocations are advisory. Idempotent submissions retain their key during uncertain network failures and recover the original result without a second stock deduction.

Physical stock includes expired batches. Available stock excludes batches expiring **today or earlier**. Near expiry covers positive stock expiring within the next 90 calendar days. Low stock includes equality with the reorder level and zero stock. Calendar logic is server-side; database timezone and browser clock do not determine sale eligibility.

JWTs are HttpOnly cookies backed by revocable sessions. CSRF tokens stay in memory. Sessions expire after eight hours or 30 minutes without explicit foreground keyboard/pointer activity. Dashboard and alert polling do not keep sessions alive. Only pending non-secret sale request details and an idempotency key use session storage.

## Builds and production configuration

```powershell
cd frontend
npm run build
cd ../backend
npm start
```

For an **HTTP local build smoke test**, set `SERVE_FRONTEND=true`, `APP_ORIGIN=http://localhost:5000`, `COOKIE_SECURE=false` and retain `NODE_ENV=development` in `backend/.env`; visit port 5000. This tests the production frontend bundle without weakening production cookie enforcement. For a real production environment, use `NODE_ENV=production`, an HTTPS `APP_ORIGIN`, `COOKIE_SECURE=true`, and HTTPS termination. Configure the reverse proxy to preserve same-origin `/api` traffic. `vite preview` is only a bundle preview. Public hosting/deployment is not part of this implementation.

## Checks

```powershell
cd backend
npm run lint
npm test
npm run test:integration
cd ../frontend
npm run lint
npm test
npm run build
npm run test:e2e
```

Integration tests require a dedicated MySQL database named with an `_test` suffix and `TEST_DB_NAME` set. They delete fixture tables in that database. Browser tests require running isolated servers and provisioned test accounts. Unconfigured database/browser suites report skipped tests, which is **not** an integration pass. See [verification instructions and observed results](backend/docs/VERIFICATION.md), including a temporary MySQL runner that leaves existing services untouched.

## Demo checklist

1. Sign in as Stock Manager, create a medicine and receive two batches with different expiry dates.
2. Inspect its physical/available quantities and expiry and low-stock screens.
3. Sign out, sign in as Billing Cashier, request a quantity spanning both batches, preview and confirm.
4. Inspect the receipt and allocations; print the summary if needed.
5. Sign in as Pharmacist and inspect updated inventory, dashboard, reports and CSV export.

See [API documentation](backend/docs/API.md), [business assumptions and provisional FR mapping](backend/docs/ASSUMPTIONS.md), and [operations, migration recovery and backup/restore](backend/README.md).
