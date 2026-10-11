# Business assumptions and requirements traceability

These are implementation defaults from the supplied prompt, **not client approvals**.

- One pharmacy, Asia/Colombo, LKR; whole-number quantities in a fixed stock unit. No pack conversion.
- One medicine per sale, possibly spanning batches. One current price per medicine, with historical code/name/unit/price snapshots per sale. No tax/payment/accounting fields.
- Expiry today is unavailable. Positive-stock batches expiring tomorrow through today+90 are near expiry; the window is configurable. An exact calendar expiry date is required.
- Available stock excludes expired stock. Low stock means available <= reorder level, including zero. Inventory and dashboard quantities aggregate unlike stock units and do not represent value.
- FEFO is compulsory. Price and stock are recalculated at submission. Date boundary is taken after acquiring the medicine lock; the transaction uses that date consistently.
- Medicine code and per-medicine batch number are unique under the database's case/accent-insensitive default collation. Names need not be unique. Batch receipts cannot merge into existing batches.
- Accounts are created/deactivated through a local operator CLI, with exactly the three prescribed roles. Deactivation revokes sessions. There is no public signup, password reset UI or fourth role.
- Sessions default to eight hours absolute and 30 minutes inactivity. Foreground pointer/keyboard activity calls an explicit endpoint at most once per minute; polling does not extend inactivity.
- In-app alerts only. CSV export limit is 50,000 matching rows, with explicit rejection above that threshold. Text formula prefixes are neutralized.
- Seed fixtures are synthetic and persist unchanged on reruns; they do not continually shift expiry dates or reset balances after creation.
- New historical stock adjustments, disposal, write-offs, returns, sale cancellation, medicine deactivation UI, GUI account management, repeated receipts, and multi-medicine carts are deferred. No editable balance shortcut is exposed.
- Supplier/purchase orders, patient/prescription data, clinical advice, mobile/barcode integrations, multi-branch inventory, e-commerce and full POS are excluded.

Client review remains needed for expiry-day convention, stock-unit conversions, disposal/audit procedures, returns, repeated receipt policy, account/password recovery and operational backup/retention requirements.

## Provisional FR-01–FR-14 mapping

No proposal or requirements-review document defining the original FR numbers was present. The mapping below is explicitly provisional; reconcile it with the authoritative project requirements when supplied. It does not claim client acceptance or reproduce missing requirements.

| Provisional ID | Implemented capability | Code areas / UI | Verification |
|---|---|---|---|
| FR-01 | Login and revocable sessions | auth service / login, restoration | integration auth; frontend restoration |
| FR-02 | Roles and ownership | permit middleware, sale detail / protected routes | role/ownership integration; protected UI |
| FR-03 | Medicine master creation and edits | medicines service / forms | duplicate and stock-unit integration; browser creation |
| FR-04 | Medicine search and availability | inventory repository / catalogue | integration totals; browser medicine selection |
| FR-05 | Batch receipt | medicines receipt service / receive page | date, duplicate, movement integration; browser receipt |
| FR-06 | Physical and available inventory | shared inventory SQL / inventory and detail | expired-stock integration |
| FR-07 | Expiry monitoring | batch service, monitor / expiry centre | boundary units; dashboard integration |
| FR-08 | Low-stock monitoring | inventory service / low-stock page | threshold units; zero/all-expired integration |
| FR-09 | FEFO guidance | allocation utility, sales preview / cashier page | tie and multi-batch units; browser preview |
| FR-10 | Idempotent sale recording | sales transaction / confirmation | concurrency, key race, rollback integration; browser retry |
| FR-11 | Sale traceability | snapshots, allocations, movements / history, print | ownership and allocation integration |
| FR-12 | Management dashboard | snapshot dashboard service / overview | totals consistency integration |
| FR-13 | Reports and CSV | reports routes, CSV utility / reports | injection/limit units; full export integration; browser download |
| FR-14 | Configurable operation and setup | migrations, seeds, CLI, config / operator docs | config unit; isolated migration and browser runner |
