# PharmFlow HTTP API

Base path `/api`. Same-origin cookie authentication; mutations require `Content-Type: application/json`, exact configured `Origin`, and `X-CSRF-Token` except login. All protected requests validate the current active user, role, token issuer/audience/HS256 signature, session revocation, absolute expiry and inactivity. Authentication JWT is never returned in JSON.

Success: `{ "data": ... }`; lists add `meta: { page, pageSize, total }`. Errors: `{ "error": { "code", "message", "details": [{"field","message"}] }, "requestId" }`. Field details are present for schema validation. IDs and money are strings; quantities/counts are integers. Event timestamps serialize as UTC ISO strings; business dates are YYYY-MM-DD.

## Roles

ALL = any authenticated role; MANAGEMENT = PHARMACIST or STOCK_MANAGER; MANAGER = STOCK_MANAGER; CASHIER = BILLING_CASHIER. A cashier sees only availability/pricing master fields, advisory FEFO allocations, and their own sales; general batch detail is management-only.

## Routes

| Method/path | Role | Input / behavior |
|---|---|---|
| GET /health/live | Public | Process liveness |
| GET /health/ready | Public | Database and migration checksums; 503 if not ready |
| POST /auth/login | Public | `{email,password}`; HttpOnly session cookie and `{user,csrfToken}`; 10 attempts/IP/15 minutes |
| GET /auth/me | ALL | `{user:{id,email,role}}`; does not extend inactivity |
| GET /auth/csrf | ALL | `{csrfToken}` bound to current session |
| POST /auth/activity | ALL | `{}`; records explicit human activity |
| POST /auth/logout | ALL | `{}`; revokes session and clears matching cookie |
| GET /medicines | ALL | Search, category, stock, pagination, sorting |
| POST /medicines | MANAGER | Medicine payload below; 201 |
| GET /medicines/:id | ALL | Master detail plus permitted availability fields |
| PATCH /medicines/:id | MANAGER | Nonempty subset of allowed medicine fields |
| GET /medicines/:id/batches | MANAGEMENT | Paginated batches, search/category/status filters; expiry ordering |
| POST /medicines/:id/batches | MANAGER | Receipt payload below; 201 and receipt ID |
| GET /inventory | MANAGEMENT | Medicine totals and stock status |
| GET /sales/preview | CASHIER | Required medicineId and positive integer quantity query parameters |
| POST /sales | CASHIER | Sale payload and Idempotency-Key; 201 new, 200 replay |
| GET /sales | ALL | Own history for cashiers, all for management; search/pagination; newest first |
| GET /sales/:id | ALL | Receipt and allocations, ownership-scoped; concealed unauthorized IDs return 404 |
| GET /alerts/expiry | MANAGEMENT | Near-expiry/expired positive stock, urgent first |
| GET /alerts/low-stock | MANAGEMENT | Available <= reorder; optional OUT_OF_STOCK filter |
| GET /dashboard | MANAGEMENT | Snapshot counts, replenishment/expiry lists, businessDate |
| GET /reports/inventory | MANAGEMENT | Same inventory filters; JSON or CSV |
| GET /reports/expiry | MANAGEMENT | Batch filters including NORMAL/DEPLETED; JSON or CSV |
| GET /reports/low-stock | MANAGEMENT | Low-stock filters; JSON or CSV |

## Query parameters

List endpoints share strict query parsing: `page` (default 1, max 1,000,000), `pageSize` (default 20, max 100), `search` (max 150), `category` (max 80), `stock` (IN_STOCK, LOW_STOCK, OUT_OF_STOCK), `status` (NEAR_EXPIRY, EXPIRED, NORMAL, DEPLETED), `sort` (name, code, availableQuantity, expiryDate), `direction` (asc/desc), `format` (json/csv). Unknown parameters fail validation. Only the applicable parameters affect each route: stock affects medicine lists; status affects batch lists; format selects CSV only on report routes. Sales supports search/pagination only. Batch ordering is always expiry date, received date, ID ascending; medicine sorting supports name/code/availableQuantity and falls back to name for expiryDate. Stable ID tie-breaks are always applied. Empty results return an empty array and total zero.

Medicine search covers code/name/generic name. Low-stock includes out-of-stock; IN_STOCK means strictly above reorder. Alert expiry status may only be NEAR_EXPIRY or EXPIRED; report expiry also supports NORMAL/DEPLETED. Every CSV includes metadata rows for timestamp, business timezone/date and filters, then a header and **all** matching records (not just the current page). More than 50,000 matches returns 422; narrow filters. UTF-8 BOM, quoted fields and escaped quotes support spreadsheet use. Text formula prefixes are apostrophe-neutralized.

## Payloads and validation

```json
{
  "code":"MED-001", "name":"Example medicine", "genericName":"Optional generic",
  "category":"Example category", "dosageForm":"Tablet", "strength":"10mg",
  "stockUnit":"tablet", "sellingPrice":"12.50", "reorderLevel":20
}
```

Medicine code max 40; name/genericName max 150; category/dosageForm/strength max 80; stockUnit max 40. Required strings are trimmed/nonempty; genericName may be empty. Price is a positive decimal string with at most two decimals and eight integer digits. Reorder level is an integer 0–100,000,000. Unknown keys are rejected. Stock-unit edits are rejected once any batch or sale exists. No active/deactivation, deletion or balance-setting fields are accepted.

```json
{"batchNumber":"BATCH-A","receivedDate":"2026-10-04","expiryDate":"2027-01-31","quantity":50}
```

Batch number max 80 and unique per medicine. Quantity integer 1–100,000,000; received date cannot be in the future; expiry must be later than both receipt and today's pharmacy date. Dates must be explicit valid YYYY-MM-DD values. Duplicated batch receipts are rejected; there is no batch edit API.

```json
{"medicineId":"1","quantity":8}
```

POST /sales additionally requires `Idempotency-Key` of 16–128 ASCII letters, digits, hyphens or underscores (UUID recommended). Keys are scoped to the signed-in cashier. Canonical medicineId/quantity is hashed. Same key/request returns the same sale, even if later price or stock changes; a changed payload returns 409. Prices, cashier IDs, allocations and timestamps cannot be supplied by the client. A successful sale includes receiptReference, medicine snapshot, quantity, unitPrice, amount, cashierId, createdAt, businessDate and allocations with batchId/batchNumber/expiryDate/quantity. `meta.replayed` indicates recovery.

## Representative errors

```json
{"error":{"code":"VALIDATION_ERROR","message":"Please correct the highlighted fields","details":[{"field":"quantity","message":"Invalid input"}]},"requestId":"generated-uuid"}
```

400 malformed JSON; 401 missing/invalid/expired/revoked/idle session or invalid credentials; 403 role/origin/CSRF failure; 404 missing or inaccessible record; 409 duplicate code/batch, insufficient stock, unavailable medicine, stock-unit lock or changed idempotency payload; 413 oversized body; 415 unsupported content type; 422 validation/dates/export limit; 429 login throttling; 503 unavailable database/migrations or exhausted lock retries. Internal errors use generic 500 messages and safe logging. Retry uncertain or 503 sale failures with the **same** key. Definitive validation/stock failures need a corrected preview before a new submission.
