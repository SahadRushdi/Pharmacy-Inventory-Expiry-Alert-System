# Backend setup and operations

Run commands from this folder. `npm ci`, copy `.env.example` to `.env`, configure the database and signing key, then `npm run db:migrate`. The [root README](../README.md) provides the complete first-run sequence.

## Configuration

| Setting | Purpose/default |
|---|---|
| NODE_ENV | development, test, production |
| PORT | 5000 |
| APP_ORIGIN | Exact browser origin; development http://localhost:5173 |
| DB_HOST / DB_PORT | MySQL endpoint, default port 3306 |
| DB_NAME / DB_USER / DB_PASSWORD | Local database and scoped credentials; mandatory |
| DB_POOL_LIMIT | 10; queue bounded to 100 |
| JWT_SECRET | Random signing secret, at least 48 characters; example key rejected |
| JWT_ISSUER / JWT_AUDIENCE | pharmflow / pharmflow-web |
| SESSION_TTL_HOURS / SESSION_IDLE_MINUTES | 8 / 30 |
| COOKIE_SECURE | false only outside production; true required in production |
| PHARMACY_TIMEZONE / CURRENCY | Asia/Colombo / LKR |
| EXPIRY_ALERT_DAYS | 90 calendar days |
| ALERT_SCAN_INTERVAL_MINUTES | 15 |
| SERVE_FRONTEND | false; true serves ../frontend/dist |

Production startup requires HTTPS APP_ORIGIN and secure cookies. Configuration is validated without printing secrets. Startup does not require a successful database connection; readiness returns 503 until the database and migration checksums are correct. Business endpoints fail explicitly if dependencies are unavailable; no fallback inventory exists.

## Commands

`dev` watches the server, `start` runs it, `lint` checks sources, `test` runs units, `test:integration` runs isolated MySQL tests. `db:migrate` applies versioned migrations, `db:seed` adds guarded synthetic inventory, `user:create` creates an account, `user:deactivate` disables an account and revokes sessions, and `secret:generate` emits a random signing key.

User commands read `ACCOUNT_EMAIL`, and creation also needs `ACCOUNT_ROLE` from PHARMACIST/STOCK_MANAGER/BILLING_CASHIER. Optional `ACCOUNT_PASSWORD` must be 12–256 characters; otherwise creation generates and displays a random password once. Duplicate account creation fails without changing passwords. For deactivation, set ACCOUNT_EMAIL and run `npm run user:deactivate`; role/password are unnecessary. There is no account CRUD API.

The development seed requires NODE_ENV=development and an active Stock Manager account. It creates five synthetic medicines, normal/low/zero/near-expiry/expired scenarios, and reconciled receipt movements. It does not create users. Unique seed ownership keys make reruns no-ops for existing fixtures; existing passwords, balances and dates are not reset. Historical expired batches are inserted only by this explicit tool and tests, never receiving APIs.

## Database integrity and migrations

Use MySQL 8.4, InnoDB and utf8mb4. The schema contains foreign keys with RESTRICT deletion, nonnegative balance constraints, medicine code and batch uniqueness, exact decimal money and immutable sale snapshots. Master records cannot be deleted through the API. Receipt/sale history is retained for audit. Inventory totals are derived, not maintained separately.

MySQL DATE values are returned as date strings, event datetimes are consistently UTC, and display uses the pharmacy timezone. A sale captures its business date **after obtaining the medicine lock**, and uses that date throughout its transaction even if the clock crosses midnight before commit. Whole-transaction retries recapture the date. FEFO sorts expiry, receipt date, batch ID; receipts use the same parent-before-batch locking convention. Deadlocks/timeouts receive up to three attempts with jitter. Exhaustion returns 503 so the client can retry with the same key.

Migrations are ordered SQL files, tracked with SHA-256 checksums under schema_migrations. An advisory database lock prevents concurrent runners. Applied migrations must never be edited. The runner supports ordinary semicolon-separated statements; stored routines/delimiter directives are not supported. MySQL DDL implicitly commits, so a failed file can leave partial changes. **Do not rerun blindly or delete migration history.** Back up, inspect the failing statement and SHOW CREATE TABLE, and either restore the pre-migration backup to a separate database or have the operator complete the exact reviewed migration and record its matching checksum after verifying every object. Never use production resets. Changes require a new migration.

## Backups and restore rehearsal

Use `mysql_config_editor set --login-path=pharmflow-backup --host=localhost --user=<backup-user> --password` to prompt locally for credentials; do not put passwords on command lines. Store backups with restrictive filesystem permissions and appropriate retention. The operator should grant backup privileges only as required by their MySQL version and backup process.

```text
mysqldump --login-path=pharmflow-backup --single-transaction --no-tablespaces --set-gtid-purged=OFF --result-file=pharmflow-backup.sql pharmflow
```

Use `--result-file`, not PowerShell output redirection, to preserve encoding. For a restore rehearsal, create a separate `pharmflow_restore_test` database through an authorized operator. Open `mysql --login-path=pharmflow-backup pharmflow_restore_test` with an account authorized for that target and run `SOURCE C:/absolute/path/pharmflow-backup.sql;` (use forward slashes). Verify migration checksums, row counts, and movement sums against batch balances, then use an isolated backend configured against that restore database to check readiness and read-only reports. Never restore over the live database as a test. Backup/restore execution requires operator configuration and is not an automated claim of this build.

## Troubleshooting

- **Connection refused/access denied:** check host, port, database, MySQL service and scoped user host grants. Configure credentials locally; do not paste them into chat. `health/live` can succeed while `health/ready` fails.
- **Cookies/CSRF:** use localhost consistently. APP_ORIGIN must match the browser, including port; mutations require JSON and matching Origin. Development requests use the Vite proxy. Reload to obtain a fresh CSRF token; sign in again after session expiry. Cross-origin credentialed CORS is intentionally not enabled.
- **Port in use:** stop the conflicting process you own or adjust PORT and the Vite proxy together. The frontend uses strict port 5173 to avoid silent origin changes.
- **Migration failure:** inspect the safe CLI error, review schema state and follow recovery above. Readiness detects pending/changed migrations.
- **Windows `&` in directory names:** package scripts invoke Node directly rather than npm-generated command shims. The Argon2id implementation uses a prebuilt native package to avoid nested shell install scripts.
- **Sale response lost:** use Retry sale confirmation. The saved key survives reload within the tab. Do not start a replacement sale until the previous request is resolved. Closing the tab can discard session storage; use sale history and operator assistance before submitting again.

Structured logs include generated request IDs, methods, paths, status codes and timings, without bodies/cookies/passwords. Startup and alert failure events are logged. The expiry job reads inventory without persisting notifications or altering quantities, skips overlapping executions and exposes only its last successful scan. Shutdown stops listeners and the job, waits for in-flight requests and closes the pool, with a 10-second hard deadline. MySQL rolls back disconnected uncommitted transactions.

## Technical references

- [Vite runtime requirements](https://vite.dev/guide/)
- [Node.js release information](https://nodejs.org/en/about/previous-releases)
- [Express 5 migration guidance](https://expressjs.com/en/guide/migrating-5.html)
- [MySQL 8.4 locking reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html)
- [Maintained napi-rs native bindings](https://github.com/napi-rs/node-rs)

Actual resolved dependency versions are pinned in package.json and npm-generated package-lock.json. Argon2id parameters are 19 MiB memory, two iterations, parallelism one and a 32-byte output.
