# PharmFlow complete implementation prompt

Copy everything between **BEGIN PROMPT** and **END PROMPT** into your coding session, or attach this file and ask the coding agent to follow it. Open the existing PharmFlow repository as the workspace. Attach the proposal, requirements review and technical report if available.

Database credentials are deliberately not included. The generated application must be ready to configure and run; database-dependent features require a reachable MySQL instance, valid credentials, migrations and user creation.

---

## BEGIN PROMPT

You are my senior full-stack software engineer. Build **PharmFlow**, a complete, working Pharmacy Inventory and Expiry Alert System, inside my current project workspace.

Implement the actual backend and frontend. Do not stop after describing an architecture, generating a UI mockup, scaffolding empty folders, or suggesting that I implement the remaining features. Work through the implementation, run the checks available in your environment, fix failures, and provide exact setup and run instructions.

### 1. Project context

Current project position: the repository is initialized and has a project README and initial folders. Application implementation has not started according to our current project status. Inspect the workspace before assuming its current contents.

The pharmacy currently depends on manual or semi-manual stock recording, physical stock checks, manual expiry monitoring, visual reordering decisions and basic billing. This causes inaccurate stock counts, unnoticed expiry, stock-outs and difficulty identifying the batch that should be dispensed first.

PharmFlow must centralize medicines and batches, support First-Expiry-First-Out (FEFO) selection, record basic sales, maintain accurate stock, and provide expiry alerts, low-stock alerts, dashboards and reports.

### 2. How to work

1. Inspect the repository, README, relevant project documents and applicable repository instructions before changing files. Preserve existing team details, documentation, Git history and unrelated work.
2. Create a short implementation plan and then execute it. Do not ask me to confirm routine implementation choices already resolved in this prompt.
3. Use this prompt as the requested implementation baseline. If project documents contain unresolved business rules, use the explicit defaults below and document them as implementation assumptions awaiting client validation. Do not invent client approvals.
4. If existing application code is present, extend it coherently instead of discarding it. Explain material conflicts before making destructive changes.
5. Do not request database passwords or other secrets in chat. Generate `.env.example` files and document exactly where I must configure values locally.
6. Implement complete features with proper error paths. Do not leave TODOs, empty controllers, mocked production APIs, hardcoded dashboard figures or buttons without functionality.
7. Use synthetic fixtures only in tests and the explicitly requested development seed. Normal application screens must obtain their data from the real backend and database.
8. Run available lint, unit, component and build checks. Run database integration and end-to-end checks when the environment supports them. Distinguish checks passed, checks failed and checks not run.
9. Missing database credentials must not stop you from writing the complete implementation, migrations, seed scripts, tests and documentation. Do not claim database integration passed without a database.
10. Do not push to GitHub, create remote issues or pull requests, deploy, or alter repository permissions unless separately requested. Prepare the local project first.

### 3. Technology stack

Keep this stack:

| Area | Required choice |
|---|---|
| Frontend | React 19, JavaScript and Vite |
| Styling | CSS3 and Bootstrap 5 |
| Routing | React Router with protected routes |
| Backend | Node.js with Express 5 and JavaScript ES modules |
| Database | MySQL 8 with InnoDB; use MySQL 8.4 as the development baseline |
| Database access | `mysql2/promise`, parameterized SQL and a connection pool |
| Authentication | JWT, role-based API authorization and secure password hashing |
| Password hashing | Argon2id through a maintained library |
| Validation | A maintained schema-validation library, such as Zod |
| Version control | Git and GitHub |

Use Node.js 24 LTS as the initial runtime baseline. Verify that the selected stable Vite and other package versions support it. Select compatible stable versions, record them in the manifests and generate real npm lockfiles by installing dependencies. Do not fabricate lockfiles. If dependency installation is unavailable, clearly report that limitation.

Use npm in both applications. Do not replace the stack with TypeScript, Next.js, Firebase, MongoDB, Supabase, Django, Laravel, Spring Boot or a hosted backend service. Do not introduce microservices, Kubernetes, Redis or message queues for this project.

Use a modular monolith: one Express application with separated feature modules and one React application. Use Bootstrap styling consistently; do not mix unrelated component frameworks. Use React state to control interactive UI components so DOM ownership is unambiguous.

### 4. Repository layout

There must be exactly two **application folders** at the repository root:

- `backend/`
- `frontend/`

Root files such as `README.md`, `.gitignore` and `.nvmrc` are allowed. Preserve existing non-application folders and repository metadata; do not delete them merely to enforce this layout. Put newly created backend documentation, SQL and backend tests under `backend/`. Put frontend and browser tests under `frontend/`. Do not create separate server, client, shared, database or documentation applications at the root.

Use the following organization, adapting small details when it improves clarity:

**Backend**

```text
backend/package.json
backend/package-lock.json
backend/.env.example
backend/README.md
backend/src/app.js
backend/src/server.js
backend/src/config/env.js
backend/src/config/database.js
backend/src/middleware/
backend/src/modules/auth/
backend/src/modules/medicines/
backend/src/modules/batches/
backend/src/modules/inventory/
backend/src/modules/sales/
backend/src/modules/alerts/
backend/src/modules/dashboard/
backend/src/modules/reports/
backend/src/jobs/
backend/src/utils/
backend/database/migrations/
backend/database/seeds/
backend/scripts/
backend/tests/unit/
backend/tests/integration/
backend/docs/API.md
backend/docs/ASSUMPTIONS.md
backend/docs/VERIFICATION.md
```

Within feature modules, separate routes, controllers, validation schemas, services and repositories where appropriate. Controllers handle HTTP; services implement business rules; repositories handle SQL. Keep transactions in the service layer and pass the same acquired connection into all repositories participating in a transaction.

**Frontend**

```text
frontend/package.json
frontend/package-lock.json
frontend/.env.example
frontend/index.html
frontend/vite.config.js
frontend/README.md
frontend/src/main.jsx
frontend/src/App.jsx
frontend/src/api/
frontend/src/auth/
frontend/src/components/common/
frontend/src/components/layout/
frontend/src/features/auth/
frontend/src/features/dashboard/
frontend/src/features/medicines/
frontend/src/features/batches/
frontend/src/features/inventory/
frontend/src/features/sales/
frontend/src/features/alerts/
frontend/src/features/reports/
frontend/src/hooks/
frontend/src/utils/
frontend/src/styles/
frontend/src/test/
frontend/e2e/
```

Do not create files that contain only empty boilerplate to match the suggested structure. Organize actual functionality into readable modules. Keep `app.js` separate from `server.js` so integration tests can exercise the Express application without automatically starting listeners or scheduled jobs.

### 5. Scope and explicit implementation defaults

Implement the seven core modules described below. The following decisions are **development defaults**, not claims of client approval:

- One pharmacy location.
- Business timezone: `Asia/Colombo`; currency: LKR.
- Quantities are whole numbers in the medicine's defined stock unit. No pack-to-tablet conversion or fractional dispensing in this version.
- A medicine has one current selling unit price. Capture the price used at the time of each sale.
- One basic sale contains one medicine and may allocate stock across several batches of that medicine. A multi-medicine shopping cart is outside this version.
- Near-expiry window: 90 calendar days by default, configurable on the server.
- Conservative expiry rule: a batch whose expiry date is **today or earlier is blocked from sale**. A batch is eligible only when its expiry date is later than the pharmacy's current business date. Document this convention for client review.
- Near-expiry means positive-stock batches with `today < expiry_date <= today + configured_days`.
- Low stock means an active medicine's available quantity is **less than or equal to** its reorder level, including zero stock.
- Alerts are in-app only. No email, SMS or external notification integration.
- Reports export to CSV initially, with a printable browser view if practical. PDF and Excel generation are not required.
- FEFO allocation is mandatory. Cashiers cannot override it.
- Accounts are provisioned through a documented backend CLI. Do not invent a fourth administrator role or public registration.
- Default session lifetime: 8 hours; inactivity timeout: 30 minutes. Both are server-configurable.

Do not implement e-commerce, supplier management, purchase orders, patient records, prescription management, diagnosis, medicine recommendations, payroll, accounting, multi-branch support, a mobile application, barcode hardware integrations or a full POS system.

Stock adjustment, disposal/write-off, medicine deactivation, GUI account management and sale returns/cancellation require further business decisions. Record them as deferred extensions, rather than adding incomplete screens or silent stock-editing shortcuts. Read-only sale detail and history may be included for transaction traceability, with the permissions below.

### 6. Roles and permissions

Use exactly these role identifiers:

- `PHARMACIST`
- `STOCK_MANAGER`
- `BILLING_CASHIER`

Enforce authorization on the backend, not only in navigation or buttons.

| Capability | Pharmacist | Stock Manager | Billing Cashier |
|---|---|---|---|
| Login, own session, logout | Yes | Yes | Yes |
| View medicine availability and selling price | Yes | Yes | Yes |
| Create and edit medicine master data | No | Yes | No |
| View inventory and batch details | Yes | Yes | Only the information needed for FEFO sales |
| Receive a new batch | No | Yes | No |
| View expiry and low-stock alerts | Yes | Yes | No |
| View management dashboard | Yes | Yes | No |
| Generate and export inventory reports | Yes | Yes | No |
| Request a FEFO preview and record a sale | No | No | Yes |
| View sale history and details | All sales | All sales | Own sales only |

The cashier landing page is the basic sales screen. Other roles land on the dashboard. Enforce ownership checks for cashier sale-detail endpoints. Do not expose account administration or password hashes through any public response.

### 7. Functional modules

#### A. User access control

- Login using email and password, with clear validation and generic invalid-credential errors.
- Hash passwords using Argon2id; never store or log plaintext passwords.
- Put the authentication JWT in an HttpOnly cookie. Do not put it in localStorage, sessionStorage or a JavaScript-readable cookie.
- Validate the signature, configured issuer and audience, expiry and an explicit algorithm allowlist.
- Maintain server-side session records so logout revokes the session immediately. Reject inactive accounts, revoked sessions, expired sessions and idle sessions on protected requests.
- Load current role and account status from the server-side account record so a stale token cannot preserve old permissions.
- Use CSRF protection for authenticated state-changing requests. Prefer a maintained implementation or a clearly documented synchronizer-token approach tied to the session. The frontend may keep the CSRF token in memory and obtain it again after a page reload; it must not gain access to the authentication JWT.
- Protect login against cross-origin requests and brute-force attempts. Restrict accepted request content types and validate the request origin where applicable.
- For production HTTPS, use Secure and HttpOnly cookie flags and an appropriate SameSite policy. Support local HTTP development with Secure disabled only in development.
- Implement session restoration on reload, authorized route handling, forbidden pages and logout with cookie clearing using matching cookie attributes.
- Background dashboard polling must not keep an otherwise inactive human session alive forever. Document which user activity refreshes inactivity time.
- Supply a CLI to create an account with a chosen role and another documented way to deactivate an account if needed. Read passwords through a hidden prompt or environment variable, not a password argument exposed in shell history.

#### B. Medicine management

- Stock Manager can create, view, edit and search medicines.
- Fields: immutable ID, unique medicine code, medicine name, optional generic name, category, dosage form, strength, stock unit, selling unit price, reorder level and timestamps.
- Use simple category/form text or controlled lists; avoid an unnecessary category-management module.
- Validate required fields, length limits, nonnegative reorder level, and a positive selling price with at most two decimal places.
- Search by medicine code, name and generic name. Filter by category and stock condition.
- Paginate lists and provide stable sorting. Handle duplicate medicine codes with a useful conflict response.
- Do not make medicine names globally unique because different strengths and forms may share a name.
- Do not allow a stock-unit change once batches or sales exist, because that would reinterpret recorded quantities.
- No hard deletion of medicines referenced by batches or transactions.

#### C. Batch and inventory management

- Stock Manager can record a new batch against an existing medicine.
- Fields: ID, medicine ID, batch number, received date, expiry date, received quantity, remaining quantity, received-by account and timestamps.
- Require an integer quantity greater than zero and a batch number unique within the medicine.
- Require an explicit valid `YYYY-MM-DD` expiry date later than the current business date. Do not guess a day from a month-only label.
- Reject a future received date and invalid date combinations.
- Initially reject repeated receipt of the same medicine/batch-number pair with a helpful message. Repeated receipts into an existing batch require a future receiving-workflow decision.
- Do not allow arbitrary remaining-quantity edits or overwriting historical receipt quantities. Adjustments and disposal are deferred.
- Display per-medicine and per-batch stock, days until expiry and status.
- Distinguish **physical quantity** (all recorded remaining batch quantities) from **available quantity** (eligible, positive, non-expired stock).
- Derive medicine totals from batches; do not maintain an independent stock total that can drift out of sync.
- Expired stock remains visible in physical inventory but is excluded from sale availability.

#### D. Expiry alert center

- Separate near-expiry and expired positive-stock batches.
- Show medicine, batch number, remaining quantity, expiry date and days remaining or days overdue.
- Provide search, pagination and status filtering. Sort urgent batches first.
- Calculate status on the server using the shared business-date utility, not the browser clock or the database server's implicit local date.
- Fetch fresh alerts when opening the screen, after stock changes, and periodically while the screen is active.
- Include one configurable backend periodic monitoring task, sharing the same alert service. Prevent overlapping executions, catch failures, release connections and stop the task during shutdown.
- Keep persisted inventory as the source of truth. The periodic task must not change stock, create duplicate notifications or determine sale eligibility from stale cached values.
- Expose the latest successful scan timestamp if useful; do not describe a failed scan as current.

#### E. Low-stock monitoring

- Aggregate available quantity per medicine and compare it with the reorder level using the inclusive rule above.
- Show medicine code/name, available quantity, reorder level and stock status.
- Include medicines with no batches and medicines whose remaining stock is entirely expired.
- Distinguish out-of-stock from low-stock visually and with text.
- Keep the low-stock page, dashboard counts and report results consistent by reusing backend business logic.

#### F. FEFO guidance and basic sales

- Cashier can search medicine availability, enter a positive integer quantity, preview allocation and confirm a sale.
- Allocate from eligible batches ordered by earliest expiry, then received date, then batch ID for a deterministic tie-break.
- A single medicine sale may consume several batches. Example: a sale of eight units uses five from the earliest eligible batch and three from the next.
- A preview is advisory. Recalculate and revalidate inside the sale transaction at submission; never trust preview quantities, browser prices or a client-supplied batch allocation.
- Obtain the current selling price from the database and store a sale-time price snapshot.
- Store quantity, line/total amount, cashier, timestamp and all batch allocations. Use server-generated IDs and human-readable receipt references.
- Return a useful confirmation with medicine, quantity, total and batch allocation. Show a simple printable sale summary, without adding payments, taxes or accounting features.
- Require an idempotency key for sale submission. The frontend must retain the same key when retrying an ambiguous network failure, and create a new key for a genuinely new sale.
- Retrying the same key with the same canonical request must return the original sale without deducting stock again. Reusing the key for a different request must return a conflict. Scope keys to the authenticated cashier and enforce uniqueness in MySQL.

**Transaction correctness is mandatory:**

1. Acquire one connection and begin a transaction.
2. Serialize stock-changing operations for the medicine by locking its medicine row, then lock eligible batch rows in the agreed deterministic order.
3. Recheck stock, price and expiry eligibility against the authoritative business date. Define the transaction's business-date boundary consistently, including midnight tests.
4. Reject insufficient stock or unavailable medicines without making partial changes.
5. Write the sale and allocations, decrement balances and append stock-movement records in that same transaction.
6. Commit only when every step succeeds. Roll back on any failure and release the connection in `finally`.

All batch receipts and sales must follow the same parent-before-batch locking convention. Implement safe handling of deadlocks and lock timeouts. If retrying a transaction, use bounded retries of the entire transaction and preserve idempotency. Handle simultaneous duplicate idempotency keys correctly; a unique constraint alone is not a complete user-facing retry strategy.

#### G. Dashboard and reports

Management dashboard for Pharmacist and Stock Manager:

- Medicine count.
- Total physical quantity and total available quantity, clearly labelled.
- Low-stock medicine count and out-of-stock medicine count.
- Near-expiry batch count and expired positive-stock batch count.
- Lists of medicines needing replenishment and batches needing expiry attention.
- Links to the relevant filtered screens.

Clearly state that totals across different stock units are aggregate inventory quantities, not monetary values. Avoid implying that a medicine count is a batch count.

Reports:

- Inventory report with medicine-level physical and available quantities and reorder levels.
- Batch expiry report with batch quantity, expiry date and status.
- Low-stock report with available quantity, reorder threshold and status.
- Filtered, paginated on-screen views and CSV exports using the same filters and definitions.
- CSV exports must cover all matching results, not only the current page, with a documented safety limit or streaming approach for large results.
- Escape CSV fields correctly and neutralize spreadsheet-formula injection in text cells beginning with dangerous formula characters.
- Include a generation timestamp and state the pharmacy timezone and filter criteria.

### 8. Database and data integrity

Create actual versioned SQL migrations and a migration runner. Include at least:

- `users` with unique email, password hash, role and active status.
- `sessions` with user link, token/session identifier, expiry, activity time and revocation state; any CSRF session state must be handled consistently.
- `medicines` with unique medicine code and the fields above.
- `batches` with foreign key to medicine and unique `(medicine_id, batch_number)`.
- `sales` with cashier, medicine, quantity, price snapshot, amount, transaction time, receipt reference, idempotency key and canonical request hash, or an equally sound normalized design.
- `sale_allocations` linking each sale to its consumed batches and quantities.
- `stock_movements` recording receipt/sale changes, signed quantity, before/after balance, responsible user, timestamp and relevant sale/batch links.
- `schema_migrations` with applied migration names and checksums.

Use InnoDB, foreign keys, suitable indexes, nonnegative-stock constraints and explicit nullability. Use `utf8mb4`. Explain delete restrictions. Use a suitable exact decimal representation for money; do not calculate sale totals with imprecise floating-point arithmetic. Return money as decimal strings and format it appropriately in the UI.

Use MySQL `DATE` for business dates and a consistent UTC strategy for event timestamps. Convert dates in the pharmacy timezone without accidental timezone shifts. Do not implement date-only arithmetic by subtracting milliseconds and rounding through daylight-saving or timezone boundaries.

Index medicine search/filter fields where useful and batch `(medicine_id, expiry_date)` lookups. Avoid N+1 queries. Whitelist sortable columns; SQL parameters do not protect dynamically concatenated identifiers.

Track migrations so they are not blindly reapplied. MySQL DDL can implicitly commit; do not claim that all schema changes are transactionally reversible. Document recovery from a failed migration. Never drop existing databases, run resets on startup, or overwrite existing records during normal startup.

### 9. API contract

Use `/api` as the base path. Keep JSON request/response naming consistent, preferably camelCase with explicit database mapping. Document all routes, query parameters, role restrictions, validation rules and representative error responses in `backend/docs/API.md`.

Implement at least these endpoint capabilities, resolving exact route names consistently:

| Method and path | Purpose |
|---|---|
| `GET /api/health/live` | Process liveness; no secrets |
| `GET /api/health/ready` | Database and migration readiness; 503 when unavailable |
| `POST /api/auth/login` | Authenticate and issue session cookie |
| `GET /api/auth/me` | Restore session and return safe user details |
| `GET /api/auth/csrf` | Obtain a session-bound CSRF token if required by the chosen strategy |
| `POST /api/auth/logout` | Revoke current session and clear cookie |
| `GET /api/medicines` | Search/filter/paginate permitted medicine information |
| `POST /api/medicines` | Create medicine |
| `GET /api/medicines/:id` | Medicine detail and permitted availability |
| `PATCH /api/medicines/:id` | Edit allowed master fields |
| `GET /api/medicines/:id/batches` | Permitted batch view |
| `POST /api/medicines/:id/batches` | Receive new batch |
| `GET /api/inventory` | Inventory summary |
| `GET /api/sales/preview` | FEFO preview for medicine and quantity |
| `POST /api/sales` | Record idempotent transactional sale |
| `GET /api/sales` | Role-scoped history |
| `GET /api/sales/:id` | Role/ownership-scoped detail |
| `GET /api/alerts/expiry` | Near-expiry/expired batches |
| `GET /api/alerts/low-stock` | Low-stock medicines |
| `GET /api/dashboard` | Consistent management summary |
| `GET /api/reports/inventory` | Inventory JSON/CSV report |
| `GET /api/reports/expiry` | Expiry JSON/CSV report |
| `GET /api/reports/low-stock` | Low-stock JSON/CSV report |

Place static routes such as `/sales/preview` before parameterized routes such as `/sales/:id`.

Use a consistent response envelope, for example `{ data, meta }`, and errors such as `{ error: { code, message, details }, requestId }`. Give correct status codes for authentication failures, forbidden access, validation errors, conflicts, missing records and unavailable dependencies.

Bound page sizes, validate filters, allowlist update fields and prevent mass assignment. Clients must not set role, cashier ID, remaining stock, sale price or audit timestamps through business endpoints.

### 10. Frontend requirements

Build a professional, responsive interface suitable for pharmacy staff using desktop or tablet browsers.

- Use a clean white background, dark blue navigation/headings, light blue accents and clear spacing.
- Use semantic green, amber and red statuses with text/icons so colour is never the only indicator.
- Include a responsive sidebar, page titles, current user and role, and logout.
- Pages: login; management dashboard; medicines list/form/detail; batch receipt and inventory views; expiry alerts; low-stock alerts; cashier sales; authorized sale history/detail; reports; forbidden; not found.
- Use reusable form fields, validation messages, tables, pagination, status badges, loading states, empty states, error banners and confirmation components.
- Show field-level errors without losing user input. Show a clear API-unavailable message when the backend cannot be reached.
- Debounce search and cancel or ignore stale requests. Avoid double fetching loops and unbounded polling.
- Refresh or invalidate related inventory, dashboard and alert data after successful mutations.
- Disable duplicate form submissions while a request is pending, while still supporting idempotent sale recovery after a network failure.
- Handle 401 and 403 consistently. Do not redirect to login before the initial session-restoration request has finished.
- Use labelled inputs, keyboard navigation, visible focus indicators and accessible dialog behaviour.
- Use a shared API client with credentials enabled. Implement one consistent CSRF strategy across the API client and backend.
- Display LKR amounts consistently, and distinguish date-only expiry dates from local event timestamps.
- Keep business rules authoritative on the server; frontend validation improves usability but is not the integrity boundary.
- No real customer or patient data, fabricated testimonials, branding claims or external API dependencies.

### 11. Configuration and running locally

Default development ports:

- Backend: `http://localhost:5000`.
- Frontend: `http://localhost:5173`.

Configure Vite to proxy `/api` to the backend so browser requests are same-origin during development. The frontend should normally use `/api` as its API base URL. Use the same hostname consistently; do not mix `localhost` and `127.0.0.1` in a way that breaks cookies.

Generate `backend/.env.example` with clearly documented values for at least:

```dotenv
NODE_ENV=development
PORT=5000
APP_ORIGIN=http://localhost:5173
DB_HOST=localhost
DB_PORT=3306
DB_NAME=pharmflow
DB_USER=replace_me
DB_PASSWORD=replace_me
DB_POOL_LIMIT=10
JWT_SECRET=replace_with_a_generated_random_secret
JWT_ISSUER=pharmflow
JWT_AUDIENCE=pharmflow-web
SESSION_TTL_HOURS=8
SESSION_IDLE_MINUTES=30
COOKIE_SECURE=false
PHARMACY_TIMEZONE=Asia/Colombo
CURRENCY=LKR
EXPIRY_ALERT_DAYS=90
ALERT_SCAN_INTERVAL_MINUTES=15
```

Generate `frontend/.env.example` containing public settings only, such as:

```dotenv
VITE_API_BASE_URL=/api
```

Explain which extra values are needed for account creation and development seeding. Keep them backend-only. Never place database passwords, JWT signing secrets or seed-user passwords in any `VITE_` variable.

Validate configuration at startup with clear errors, without printing secrets. Reject an unchanged example signing key. Supply a command to generate a cryptographically random signing secret. Fail safely when required configuration is missing; do not silently switch to a mock database or pretend a database-backed action succeeded.

Provide cross-platform scripts:

**Backend:** `dev`, `start`, `lint`, `test`, `test:integration`, `db:migrate`, `db:seed`, `user:create`.

**Frontend:** `dev`, `build`, `preview`, `lint`, `test`, `test:e2e`.

Use Node scripts or portable tools instead of Unix-only inline environment assignments. Document `.env` copying for both Bash and PowerShell. Document the SQL/commands needed to create the database and an appropriately scoped application user; the server must not run as MySQL root. Do not assume permission to change an existing MySQL installation.

The root README must show a complete first-run sequence: install dependencies, create local environment files, configure MySQL, generate the signing key, run migrations, provision users, optionally seed sample inventory, and start the two applications in separate terminals. Explain subsequent starts and production builds separately.

For a local production-mode smoke test, allow Express to serve `frontend/dist` from the same origin behind a configuration flag. Register API routes first, exclude `/api` from the SPA fallback, and use Express 5-compatible route syntax. Do not require a paid hosting service. `vite preview` is a build-preview tool, not the production deployment plan.

### 12. Seed data and account setup

Provide an explicit development seed command that is disabled in production.

- Sample medicines from several categories, using fictional/synthetic inventory only.
- Multiple batches for selected medicines with different expiry dates.
- Normal stock, low stock, zero stock, near-expiry stock and expired stock scenarios.
- Dates calculated relative to the pharmacy business date, so examples do not stop demonstrating expiry behaviour next month.
- Historical expired fixtures may be created only by the seed/test tooling; the normal receiving endpoint must still reject invalid expiry dates.
- Seeded stock must reconcile with stock-movement records.
- Provision at least one user for each role through a setup command or explicit seed configuration. Obtain passwords locally, or generate random development-only passwords and show them once during explicit setup. Do not embed public default credentials in application code.
- Re-running seeds must not duplicate data, reset passwords or overwrite real records. Identify seed-owned records and keep destructive reset commands separate and clearly guarded.

### 13. Tests and verification

Use meaningful tests focused on project risks. Backend tests can use Vitest and Supertest; frontend tests can use Vitest and React Testing Library; browser tests can use Playwright. Select compatible versions and ensure all scripts actually exist.

Unit tests must cover FEFO allocation, insufficient stock, deterministic expiry ties, multi-batch allocation, business-date boundaries, low-stock equality, money calculation and validation rules.

Integration tests must run against an isolated MySQL test database, not SQLite and not mocked SQL for concurrency claims. Refuse destructive setup unless the target is explicitly a test database, such as a name ending in `_test`. Never reset the development or production database.

Required integration scenarios:

1. Login succeeds with valid credentials and rejects invalid credentials.
2. Protected routes reject unauthenticated requests and disallowed roles.
3. Invalid CSRF requests fail, logout revokes the session, and an inactive user is rejected.
4. Duplicate medicine codes and duplicate medicine/batch pairs are rejected.
5. Receipt quantity, stock balances and movement records reconcile.
6. Expired or depleted batches are not used for sales; a batch expiring today is blocked by the configured convention.
7. A sale spanning two batches records the correct allocations and amount.
8. Two concurrent sales cannot consume more stock than exists. For example, two requests for four units against five available units produce exactly one successful sale.
9. Concurrent identical idempotent requests produce one sale and one set of deductions; different payloads with the same key conflict.
10. A controlled failure during sale processing rolls back sale, allocation, balance and movement changes. Use test dependency injection, never a public failure-trigger endpoint.
11. Cashiers cannot view another cashier's sale details by guessing its ID.
12. Dashboard, alert and report totals agree, including zero batches and all-expired inventory.

Frontend/browser checks must cover login/session restoration, protected routes, medicine creation, batch receipt, sale preview and submission, server validation errors, unavailable backend states, CSV download, and responsive navigation. Test sale retries without duplicate deduction.

Record the commands, environment, observed results and unexecuted checks in `backend/docs/VERIFICATION.md`. Do not invent test output or claim the application is production-ready merely because a frontend build passes.

### 14. Documentation and operational quality

Include:

- Root README with setup, run commands, role permissions and a concise architecture explanation.
- Backend API documentation, database/migration instructions and examples.
- `ASSUMPTIONS.md` listing the development defaults, deferred requirements and client decisions still needed.
- A requirements-to-implementation map for FR-01 through FR-14, including code areas, UI screens and tests.
- A short manual demo checklist: login as Stock Manager, create medicine, receive batches, inspect alerts, login as Cashier, record a FEFO sale, then inspect updated stock and reports.
- Basic backup/restore instructions with secret-safe credential handling and a restore test against a separate database.
- Instructions for database connection errors, CORS/cookie/CSRF issues, occupied ports and migration failures.

Add structured, secret-safe logging and request IDs. Avoid logging authentication cookies, passwords, signing keys or complete sensitive requests. Use Helmet, a request-body size limit, login rate limiting and explicit CORS configuration if cross-origin access is enabled. Never combine credentialed CORS with a wildcard origin.

Handle graceful shutdown: stop accepting requests, stop background jobs, complete or fail in-flight work within a timeout, and close the connection pool. Do not leak database connections on exceptions.

### 15. Completion criteria

The task is complete when the code for both applications exists and is integrated, including:

- Working role-based authentication and session management.
- Working medicine creation/search/editing and batch receipt.
- Correct physical/available stock calculations.
- Expiry and low-stock monitoring.
- Transactional, idempotent FEFO sales with audit movements.
- Real dashboard data, reports and CSV exports.
- Versioned migrations, guarded development seeds and account provisioning.
- Environment templates without real secrets.
- Automated tests and clear verification results.
- Clear commands for configuring and running the backend and frontend.

Once I provide valid database configuration and complete the documented setup, both applications should run without me having to write missing application code.

At the end, give me a concise handover containing:

1. What you implemented and the resulting folder structure.
2. Exact dependency-install and first-run commands for both folders.
3. Exactly which environment values I must fill in.
4. How to provision the three role accounts and load optional sample data.
5. The frontend and backend URLs.
6. Tests/builds actually run and their results, plus any environment-blocked checks.
7. Remaining business assumptions or limitations.

If you have filesystem access, create and edit the files directly. If this is a chat-only environment, provide complete files labelled with their relative paths, in coherent batches. Never substitute pseudocode or “implement similarly” for required functionality, and never omit a file while claiming the application is complete.

Start by inspecting the workspace and then implement the project.

## END PROMPT

---

### Technical sources used to prepare the prompt

These links are supporting references outside the copyable prompt. Version choices should be rechecked when implementation starts.

- Node.js releases: https://nodejs.org/en/about/previous-releases
- React versions: https://react.dev/versions
- Vite getting started: https://vite.dev/guide/
- Express 5 migration guidance: https://expressjs.com/en/guide/migrating-5/
- MySQL InnoDB locking reads: https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html
- OWASP password storage guidance: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
