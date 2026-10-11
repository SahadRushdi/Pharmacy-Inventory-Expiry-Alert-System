# Verification record

Verification performed on 2026-10-04 on Windows, Node.js v24.19.0, npm 11.17.0. Pinned versions include Express 5.2.1, React 19.3.0, Vite 8.3.2, Vitest 5.0.3 and Playwright 1.63.0. See manifests and generated lockfiles for the full dependency set.

## Observed results

| Check | Result |
|---|---|
| Dependency installation and genuine npm lockfiles | Passed in both applications |
| Argon2id native hash/verify | Passed using @node-rs/argon2 |
| Backend lint | Passed |
| Backend unit suite | 11 passed |
| Frontend lint | Passed |
| Frontend component/API behavior suite | 6 passed |
| Vite production build | Passed |
| Isolated MySQL integration | 11 passed on MySQL 8.0.46 |
| Migration rerun/checksum tracking | Passed through isolated runner |
| Development seed rerun | Passed; no duplicate batches |
| Stock-movement reconciliation | Passed for all isolated fixture batches |
| Real browser workflow | 1 scenario passed in Chromium 153 |
| Built frontend served by Express; API excluded from SPA fallback | Passed |
| Desktop/mobile visual inspection | Dashboard and mobile sale history inspected; logo alignment corrected |

Integration covered authentication/origin/CSRF/roles, duplicate codes/batches, receipt/date validation, price snapshots, expired-stock exclusion, multi-batch allocation, concurrent overselling, duplicate key races (same and different medicines), transactional rollback, midnight eligibility, cashier ownership, zero/all-expired stock totals, CSV export beyond the current page, current-role checks, inactivity, account disabling and logout revocation. Tests use real InnoDB transactions, not mocked SQL.

The browser scenario used a real backend and isolated database. It created a medicine, received two batches, rejected expiry today without losing input, restored a session after reload, downloaded CSV, switched roles, previewed FEFO, recorded a sale while deliberately losing the response, recovered it with the same key, and checked forbidden routing and mobile navigation. Component tests additionally cover unavailable-backend behavior, pending-key persistence and exact large-money formatting. The final isolated run also checked Express serving the built frontend on a deep link and returning JSON rather than the SPA for an API request.

## Commands used

```powershell
# backend/
npm run lint
npm test
# frontend/
npm run lint
npm test
npm run build
node node_modules/@playwright/test/cli.js install chromium
# backend/ — isolated database + integration + seed checks + real browser
$env:MYSQLD_PATH='C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe'
$env:VERIFY_BROWSER='true'
node scripts/verify-local.js
Remove-Item Env:MYSQLD_PATH, Env:VERIFY_BROWSER
```

The runner initializes a **new temporary datadir** and binds its own MySQL instance to loopback port 33307. It creates only `pharmflow_test`, a randomly credentialed scoped user and synthetic test accounts. It refuses occupied verification ports, starts hidden child processes, stops its own servers on exit, and does not modify or stop the installed MySQL80 service. Temporary fixture/log directories are retained under the OS temp directory for diagnosis; no generated credentials are printed. Use MYSQLD_PATH pointing to an 8.4 binary to repeat with the baseline version; VERIFY_MYSQL_PORT can select another free test port. Browser mode requires free ports 5000/5173.

For an operator-provided isolated database instead, configure backend DB_HOST/DB_PORT/DB_USER/DB_PASSWORD locally and set TEST_DB_NAME to a dedicated name ending in `_test`; grant only that database to the test user, then run `npm run test:integration`. This suite deletes only its tables in the explicit test database. It refuses a target without the suffix. With TEST_DB_NAME absent, database tests are skipped; that is not a successful integration run.

Standalone browser tests need a running isolated backend/frontend and randomized accounts `manager@e2e.example.test`, `cashier@e2e.example.test`, `pharmacist@e2e.example.test` with E2E_PASSWORD in the local test environment. Without it, the browser test skips. Prefer the provided temporary runner to avoid targeting real inventory.

## Failures encountered and resolved

- Original `argon2` install script failed because a nested Windows shell shim misinterpreted `&` in the workspace directory. Replaced it with maintained @node-rs/argon2 and verified native hashing.
- npm executable shims for lint/build had the same path issue. Scripts now call the packages' Node entrypoints directly.
- Initial lint identified an unused argument and a control-character regex; corrected both and documented explicit CSV neutralization.
- Initial browser assertion treated an option in a closed native select as visible. Changed it to assert attachment; subsequent browser workflow passed.

## Not run / limitations

- MySQL 8.4 binary was not installed; actual integration verification used the available MySQL **8.0.46** binary in an isolated instance. Baseline-version verification remains an operator follow-up.
- No live/development database credentials were supplied or configured. No real staff accounts or pharmacy inventory were created, and ordinary application servers are not left running.
- HTTPS deployment/reverse-proxy behavior, production load testing, other browser engines and backup/restore rehearsal were not performed. No production-readiness claim follows from these checks.
- No authoritative FR-numbered proposal/review document existed; the requirements mapping is explicitly provisional.
