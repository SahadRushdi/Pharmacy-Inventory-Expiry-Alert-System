import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../../auth/Auth";
import { api, invalidate } from "../../api/client";
import { useDebounced, useResource } from "../../hooks/useResource";
import {
  ErrorBanner,
  Field,
  PageTitle,
  Pagination,
  Resource,
  Table,
  money,
  timestamp,
} from "../../components/common/UI";
const allocationColumns = [
  { key: "batchNumber", label: "Batch" },
  { key: "expiryDate", label: "Expiry" },
  { key: "quantity", label: "Allocated quantity" },
];
function pendingFor(userId) {
  try {
    const saved = JSON.parse(sessionStorage.getItem("pharmflow.pendingSale"));
    return saved?.userId === userId ? saved : null;
  } catch {
    return null;
  }
}
export function NewSale() {
  const { user } = useAuth(),
    [pending, setPending] = useState(() => pendingFor(user.id)),
    [search, setSearch] = useState(""),
    [medicineId, setMedicineId] = useState(pending?.body.medicineId ?? ""),
    [quantity, setQuantity] = useState(pending?.body.quantity ?? 1),
    [preview, setPreview] = useState(null),
    [confirmation, setConfirmation] = useState(null),
    [error, setError] = useState(null),
    [busy, setBusy] = useState(false),
    term = useDebounced(search),
    medicines = useResource(
      `/medicines?${new URLSearchParams({ search: term })}`,
    );
  async function getPreview(e) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await api(
        `/sales/preview?${new URLSearchParams({ medicineId, quantity })}`,
      );
      setPreview(r.data);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }
  async function confirm() {
    setBusy(true);
    setError(null);
    const request = pending ?? {
      userId: user.id,
      key: crypto.randomUUID(),
      body: { medicineId, quantity: Number(quantity) },
    };
    try {
      sessionStorage.setItem("pharmflow.pendingSale", JSON.stringify(request));
      setPending(request);
      const r = await api("/sales", {
        method: "POST",
        headers: { "Idempotency-Key": request.key },
        body: request.body,
      });
      setConfirmation(r.data);
      setPending(null);
      sessionStorage.removeItem("pharmflow.pendingSale");
      setPreview(null);
      invalidate();
    } catch (e) {
      setError(e);
      if (
        e.status >= 400 &&
        e.status < 500 &&
        e.status !== 401 &&
        e.code !== "IDEMPOTENCY_CONFLICT"
      ) {
        setPending(null);
        sessionStorage.removeItem("pharmflow.pendingSale");
        setPreview(null);
      }
    } finally {
      setBusy(false);
    }
  }
  function fresh() {
    setConfirmation(null);
    setPreview(null);
    setError(null);
    setMedicineId("");
    setQuantity(1);
  }
  return (
    <>
      <PageTitle
        title="Record a sale"
        description="Select one medicine. PharmFlow allocates eligible batches in first-expiry-first-out order."
      />
      <ErrorBanner error={error} />
      {confirmation ? (
        <section className="panel">
          <div className="alert alert-success" role="status">
            Sale recorded successfully
          </div>
          <SaleSummary sale={confirmation} />
          <div className="d-flex gap-2 no-print">
            <button className="btn btn-primary" onClick={fresh}>
              New sale
            </button>
            <button
              className="btn btn-outline-primary"
              onClick={() => window.print()}
            >
              Print summary
            </button>
            <Link
              className="btn btn-outline-secondary"
              to={`/sales/${confirmation.id}`}
            >
              Sale detail
            </Link>
          </div>
        </section>
      ) : (
        <div className="row g-4">
          <div className="col-lg-6">
            <form className="panel" onSubmit={getPreview}>
              <h2>Medicine & quantity</h2>
              {pending && (
                <div className="alert alert-warning">
                  A sale submission needs confirmation. Retry it below using the
                  original request before starting another sale.
                </div>
              )}
              <fieldset disabled={busy || !!pending}>
                <Field
                  label="Search medicine"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPreview(null);
                  }}
                />
                <ErrorBanner error={medicines.error} />
                <Field
                  label="Medicine"
                  required
                  value={medicineId}
                  onChange={(e) => {
                    setMedicineId(e.target.value);
                    setPreview(null);
                  }}
                >
                  <option value="">Choose a medicine</option>
                  {medicines.data?.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} · {m.strength} · {m.availableQuantity}{" "}
                      {m.stockUnit} available · {money(m.sellingPrice)}
                    </option>
                  ))}
                </Field>
                <Field
                  label="Quantity"
                  type="number"
                  min="1"
                  max="100000000"
                  step="1"
                  required
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    setPreview(null);
                  }}
                />
                <button
                  className="btn btn-primary"
                  disabled={!medicineId || busy}
                >
                  {busy ? "Working…" : "Preview FEFO allocation"}
                </button>
              </fieldset>
            </form>
          </div>
          <div className="col-lg-6">
            <section className="panel">
              <h2>Allocation preview</h2>
              {pending ? (
                <>
                  <p>
                    Medicine ID: {pending.body.medicineId} · Quantity:{" "}
                    {pending.body.quantity}
                  </p>
                  <p>
                    The original submission key is retained. Retrying will
                    recover a completed sale without deducting stock twice.
                  </p>
                  <button
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={confirm}
                  >
                    {busy ? "Confirming…" : "Retry sale confirmation"}
                  </button>
                  <p className="small mt-3">
                    If this cannot be resolved, inspect sale history and contact
                    your operator. Do not submit a replacement sale.
                  </p>
                  <Link to="/sales">View sale history</Link>
                </>
              ) : preview ? (
                <>
                  <p>
                    <strong>{preview.medicineName}</strong> · {preview.quantity}{" "}
                    units
                  </p>
                  <Table
                    columns={allocationColumns}
                    rows={preview.allocations}
                  />
                  <div className="sale-total">
                    <span>Total</span>
                    <strong>{money(preview.amount)}</strong>
                  </div>
                  <p className="small text-secondary">
                    Preview is advisory. Stock, price and expiry are checked
                    again when you confirm.
                  </p>
                  <button
                    className="btn btn-success"
                    onClick={confirm}
                    disabled={busy}
                  >
                    Confirm sale
                  </button>
                </>
              ) : (
                <div className="empty-state">
                  Choose a medicine and quantity to see which batches will be
                  used.
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
export function SaleSummary({ sale }) {
  return (
    <>
      <h2>{sale.receiptReference}</h2>
      <p>
        {sale.medicineName} · {sale.quantity} {sale.stockUnit}
      </p>
      <p className="text-secondary">
        {timestamp(sale.createdAt)} · Asia/Colombo · Cashier #{sale.cashierId}
      </p>
      <Table columns={allocationColumns} rows={sale.allocations} />
      <div className="sale-total">
        <span>
          {sale.quantity} × {money(sale.unitPrice)}
        </span>
        <strong>{money(sale.amount)}</strong>
      </div>
    </>
  );
}
export function SaleHistory() {
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    term = useDebounced(search),
    resource = useResource(
      `/sales?${new URLSearchParams({ search: term, page })}`,
    ),
    { user } = useAuth();
  return (
    <>
      <PageTitle
        title="Sale history"
        description={
          user.role === "BILLING_CASHIER"
            ? "Your recorded sales and batch allocations."
            : "Recorded sales across all cashiers."
        }
      />
      <section className="panel">
        <Field
          label="Search receipt or medicine"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Resource resource={resource}>
          <Table
            rows={resource.data}
            columns={[
              {
                key: "receiptReference",
                label: "Receipt",
                render: (r) => (
                  <Link to={`/sales/${r.id}`}>{r.receiptReference}</Link>
                ),
              },
              { key: "medicineName", label: "Medicine" },
              { key: "quantity", label: "Quantity" },
              {
                key: "amount",
                label: "Amount",
                render: (r) => money(r.amount),
              },
              {
                key: "createdAt",
                label: "Time (Colombo)",
                render: (r) => timestamp(r.createdAt),
              },
            ]}
          />
          <Pagination meta={resource.meta} page={page} onPage={setPage} />
        </Resource>
      </section>
    </>
  );
}
export function SaleDetail() {
  const { id } = useParams(),
    resource = useResource(`/sales/${id}`);
  return (
    <>
      <PageTitle
        title="Sale detail"
        description="Historical price and batch allocation are retained for traceability."
      />
      <Resource resource={resource}>
        {resource.data && (
          <section className="panel">
            <SaleSummary sale={resource.data} />
            <button
              className="btn btn-outline-primary no-print"
              onClick={() => window.print()}
            >
              Print summary
            </button>
          </section>
        )}
      </Resource>
    </>
  );
}
